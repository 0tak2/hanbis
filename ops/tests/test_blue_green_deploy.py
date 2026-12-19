import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

from test_prod_config import valid_config

REPO = Path(__file__).resolve().parents[2]
REVISION = "1" * 40
BLUE = "upstream hanbis_backend {\n    server 127.0.0.1:18080;\n}\n"
GREEN = "upstream hanbis_backend {\n    server 127.0.0.1:18081;\n}\n"

FAKE_COMMAND = '''#!/usr/bin/env python3
import json
import os
from pathlib import Path
import sys

command = Path(sys.argv[0]).name
args = sys.argv[1:]
state = Path(os.environ["HANBIS_DEPLOY_STATE_DIR"])
mode = os.environ["TEST_MODE"]
with (state / "commands").open("a") as log:
    log.write(json.dumps([command, *args]) + "\\n")
if command == "docker":
    if args[:2] == ["image", "inspect"]:
        if mode == "latest-mismatch" and args[-1].endswith("web:latest"):
            print("2" * 40)
        else:
            print("1" * 40)
    elif args[0] == "inspect":
        print("true healthy 0")
    elif args[0] == "compose":
        if "--format" in args and "config" in args:
            print(Path(os.environ["TEST_CONFIG"]).read_text())
        elif "exec" in args:
            print("simulated backup")
        elif "ps" in args:
            print("api1\\napi2\\nweb1\\nweb2\\ngateway")
elif command == "curl":
    url = args[-1]
    if mode == "candidate-unhealthy" and ":18081" in url:
        sys.exit(1)
    if mode == "stabilization-failed" and ":18081" in url and (state / "slept").exists():
        sys.exit(1)
    if mode == "proxy-unhealthy" and ":18082" in url:
        sys.exit(1)
    if ":18082" in url:
        config = Path(os.environ["NGINX_CONFIG_PATH"]).read_text()
        if str(os.environ["SLOT_PORT"]) not in config:
            sys.exit(1)
    print("HTTP/1.1 200 OK\\r\\nX-Hanbis-Revision: " + "1" * 40)
    print("X-Hanbis-Slot: " + os.environ["DEPLOY_SLOT"] + "\\r\\n\\r\\n")
elif command == "sleep":
    (state / "slept").touch()
elif command == "sudo" and args == ["-n", "nginx", "-t"] and mode == "nginx-test-failed":
    if "18081" in Path(os.environ["NGINX_CONFIG_PATH"]).read_text():
        sys.exit(1)
'''


class BlueGreenDeployTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.state = self.root / "state"
        self.state.mkdir()
        self.config = self.root / "upstream.conf"
        self.config.write_text(BLUE)
        env_file = self.root / "hanbis.env"
        env_file.touch()
        fixture = self.root / "config.json"
        fixture.write_text(json.dumps(valid_config()))
        binary_dir = self.root / "bin"
        binary_dir.mkdir()
        fake = binary_dir / "command"
        fake.write_text(FAKE_COMMAND)
        fake.chmod(0o755)
        for command in ("docker", "git", "curl", "sudo", "sleep", "flock"):
            (binary_dir / command).symlink_to(fake)
        self.env = {
            **os.environ,
            "PATH": str(binary_dir) + os.pathsep + os.environ["PATH"],
            "HANBIS_ENV_FILE": str(env_file),
            "HANBIS_DEPLOY_STATE_DIR": str(self.state),
            "NGINX_CONFIG_PATH": str(self.config),
            "NGINX_PROBE_URL": "http://127.0.0.1:18082",
            "TEST_CONFIG": str(fixture),
        }

    def deploy(self, tag=REVISION, mode="ok"):
        return subprocess.run(
            ["bash", str(REPO / "ops/deploy.sh"), tag], cwd=REPO,
            env={**self.env, "TEST_MODE": mode}, capture_output=True, text=True,
            timeout=30,
        )

    def commands(self):
        log = self.state / "commands"
        return [json.loads(line) for line in log.read_text().splitlines()] if log.exists() else []

    def test_latest_pulls_immutable_main_images_and_waits_before_switch(self):
        result = self.deploy("latest")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(self.config.read_text(), GREEN)
        commands = self.commands()
        self.assertIn(["docker", "pull", f"ghcr.io/0tak2/hanbis-api:main-{REVISION}"], commands)
        reload_index = commands.index(["sudo", "-n", "systemctl", "reload", "nginx"])
        self.assertEqual(commands[:reload_index].count(["sleep", "5"]), 12)
        self.assertFalse(any("stop" in command for command in commands))
        self.assertFalse((self.state / "nginx.previous").exists())

    def test_second_deployment_targets_blue(self):
        self.config.write_text(GREEN)
        result = self.deploy(f"main-{REVISION}")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(self.config.read_text(), BLUE)
        self.assertTrue(any("hanbis-blue" in command and "up" in command for command in self.commands()))

    def test_latest_mismatch_does_not_start_candidate(self):
        result = self.deploy("latest", "latest-mismatch")
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(self.config.read_text(), BLUE)
        self.assertFalse(any("up" in command for command in self.commands()))

    def test_stabilization_failure_leaves_active_config_untouched(self):
        result = self.deploy(mode="stabilization-failed")
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(self.config.read_text(), BLUE)
        commands = self.commands()
        self.assertFalse(any("reload" in command for command in commands))
        self.assertTrue(any("hanbis-green" in command and "stop" in command for command in commands))

    def test_failed_switch_restores_prior_upstream(self):
        for mode in ("nginx-test-failed", "proxy-unhealthy"):
            with self.subTest(mode=mode):
                result = self.deploy(mode=mode)
                self.assertNotEqual(result.returncode, 0)
                self.assertEqual(self.config.read_text(), BLUE)
                self.assertFalse((self.state / "nginx.previous").exists())
                self.assertIn(["sudo", "-n", "systemctl", "reload", "nginx"], self.commands())

    def test_interrupted_switch_is_restored_before_retry(self):
        self.config.write_text(GREEN)
        (self.state / "nginx.previous").write_text(BLUE)
        result = self.deploy(mode="candidate-unhealthy")
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(self.config.read_text(), BLUE)
        commands = self.commands()
        self.assertLess(commands.index(["sudo", "-n", "systemctl", "reload", "nginx"]),
                        commands.index(["docker", "pull", f"ghcr.io/0tak2/hanbis-api:main-{REVISION}"]))

    def test_dev_tag_is_rejected(self):
        result = self.deploy(f"dev-{REVISION}")
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(self.commands(), [])


if __name__ == "__main__":
    unittest.main()
