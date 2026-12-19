import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

from test_prod_config import valid_config

REPO = Path(__file__).resolve().parents[2]
REVISION = "1" * 40
ACTIVE_API_REVISION = "2" * 40
ACTIVE_WEB_REVISION = "3" * 40


def upstream_config(base):
    return (
        f"upstream hanbis_api {{\n    server 127.0.0.1:{base};\n    server 127.0.0.1:{base + 1};\n    keepalive 16;\n}}\n"
        f"upstream hanbis_web {{\n    server 127.0.0.1:{base + 10};\n    server 127.0.0.1:{base + 11};\n    keepalive 16;\n}}\n"
    )


BLUE = upstream_config(18100)
GREEN = upstream_config(18200)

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
def image_id(service, tag):
    active_revision = ("2" if service == "api" else "3") * 40
    version = "active" if tag == "main-" + active_revision else "new"
    return f"sha256:{version}-{service}"


if command == "docker":
    if args[:2] == ["image", "inspect"]:
        if "{{.Id}}" in args:
            ref = args[-1]
            service = "api" if "hanbis-api" in ref else "web"
            print(image_id(service, ref.split(":")[-1]))
        elif args[-1] == "sha256:active-api":
            print("2" * 40)
        elif args[-1] in ("sha256:active-web", "sha256:active-web-alternate"):
            print("3" * 40)
        elif args[-1].endswith(":latest"):
            print(("2" if mode == "latest-mismatch" and args[-1].endswith("web:latest") else "1") * 40)
        else:
            print(args[-1].split(":main-")[-1])
    elif args[0] == "ps":
        service = next(arg.split("=")[-1] for arg in args if arg.startswith("label=com.docker.compose.service="))
        if mode != "no-active-slot":
            print(f"active-{service}")
    elif args[0] == "inspect":
        if args[-1].startswith("active-"):
            service = args[-1][7:].removesuffix("-replica")
            revision = ("2" if service == "api" else "3") * 40
            image_id = f"sha256:active-{service}"
            if mode == "active-mixed" and args[-1].endswith("-replica"):
                image_id = f"sha256:active-{service}-alternate"
            print(f"{image_id} ghcr.io/0tak2/hanbis-{service}:main-{revision}")
        else:
            service = args[-1].removesuffix("-replica")
            tag = os.environ[service.upper() + "_IMAGE_TAG"]
            actual_id = image_id(service, tag)
            if mode == "web-image-mismatch" and service == "web":
                actual_id = "sha256:incorrect-image"
            print("true healthy 0 " + actual_id)
    elif args[0] == "port":
        service = args[1].removesuffix("-replica")
        replica = args[1].endswith("-replica")
        variable = service.upper() + ("_REPLICA_PORT" if replica and mode != "duplicate-port" else "_PORT")
        print("127.0.0.1:" + os.environ[variable])
    elif args[0] == "compose":
        if "--format" in args and "config" in args:
            config = json.loads(Path(os.environ["TEST_CONFIG"]).read_text())
            services = ("api", "api-replica", "web", "web-replica") if "-p" in args else ("postgres", "redis")
            if "-p" in args:
                for service in services:
                    config["services"][service]["ports"][0]["published"] = os.environ[service.upper().replace("-", "_") + "_PORT"]
            print(json.dumps({"services": {name: config["services"][name] for name in services}}))
        elif "exec" in args:
            print("simulated backup")
        elif "ps" in args:
            service = args[-1]
            print(service)
elif command == "curl":
    url = args[-1]
    port = int(url.split(":")[2].split("/")[0])
    service = "api" if url.endswith("/health") else "web"
    first_port = int(os.environ[service.upper() + "_PORT"])
    if mode == "candidate-unhealthy" and port != 18082:
        sys.exit(1)
    if mode == "stabilization-failed" and port != 18082 and (state / "slept").exists():
        sys.exit(1)
    if mode == "proxy-unhealthy" and port == 18082:
        sys.exit(1)
    print("HTTP/1.1 200 OK\\r\\n")
    if port == 18082:
        config = Path(os.environ["NGINX_CONFIG_PATH"]).read_text()
        if str(first_port) not in config:
            sys.exit(1)
        if mode == "wrong-proxy-upstream" and service == "web":
            first_port = 18110 if first_port == 18210 else 18210
        print(f"X-Hanbis-Upstream: 127.0.0.1:{first_port}\\r\\n\\r\\n")
elif command == "sleep":
    (state / "slept").touch()
elif command == "sudo" and args == ["-n", "nginx", "-t"] and mode == "nginx-test-failed":
    if "18200" in Path(os.environ["NGINX_CONFIG_PATH"]).read_text():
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

    def deploy(self, tag=REVISION, mode="ok", component="all"):
        return subprocess.run(
            ["bash", str(REPO / "ops/deploy.sh"), tag, component], cwd=REPO,
            env={**self.env, "TEST_MODE": mode}, capture_output=True, text=True,
            timeout=60,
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
        self.assertFalse(any("gateway" in command for command in commands))
        self.assertTrue(any("--force-recreate" in command and command[-4:] == ["api", "api-replica", "web", "web-replica"] for command in commands))
        for port, path in ((18200, "/health"), (18201, "/health"), (18210, "/"), (18211, "/")):
            self.assertTrue(any(command[0] == "curl" and command[-1] == f"http://127.0.0.1:{port}{path}" for command in commands))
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
        for mode in ("nginx-test-failed", "proxy-unhealthy", "wrong-proxy-upstream"):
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

    def test_api_only_reuses_active_web_image_and_runs_migration(self):
        result = self.deploy("latest", component="api")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(self.config.read_text(), GREEN)
        commands = self.commands()
        self.assertIn(["docker", "pull", "ghcr.io/0tak2/hanbis-api:latest"], commands)
        self.assertIn(["docker", "image", "tag", "sha256:active-web", f"ghcr.io/0tak2/hanbis-web:main-{ACTIVE_WEB_REVISION}"], commands)
        self.assertFalse(any(command[:2] == ["docker", "pull"] and "hanbis-web" in command[-1] for command in commands))
        self.assertTrue(any("run" in command and "migrate" in command for command in commands))
        self.assertIn(f"웹 SHA: {ACTIVE_WEB_REVISION}", result.stdout)

    def test_web_only_reuses_active_api_without_migration(self):
        self.config.write_text(GREEN)
        result = self.deploy(component="web")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(self.config.read_text(), BLUE)
        commands = self.commands()
        self.assertIn(["docker", "image", "tag", "sha256:active-api", f"ghcr.io/0tak2/hanbis-api:main-{ACTIVE_API_REVISION}"], commands)
        self.assertIn(["docker", "pull", f"ghcr.io/0tak2/hanbis-web:main-{REVISION}"], commands)
        self.assertFalse(any(command[:2] == ["docker", "pull"] and "hanbis-api" in command[-1] for command in commands))
        self.assertFalse(any("migrate" in command or "exec" in command for command in commands))
        self.assertIn(f"서버 SHA: {ACTIVE_API_REVISION}", result.stdout)

    def test_partial_deployment_requires_active_consistent_replicas(self):
        for mode in ("no-active-slot", "active-mixed"):
            with self.subTest(mode=mode):
                result = self.deploy(mode=mode, component="api")
                self.assertNotEqual(result.returncode, 0)
                self.assertEqual(self.config.read_text(), BLUE)
                self.assertFalse(any("up" in command for command in self.commands()))

    def test_partial_deployment_checks_each_service_image(self):
        result = self.deploy(mode="web-image-mismatch", component="api")
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(self.config.read_text(), BLUE)
        self.assertFalse(any("reload" in command for command in self.commands()))

    def test_replicas_must_publish_distinct_reserved_ports(self):
        result = self.deploy(mode="duplicate-port")
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(self.config.read_text(), BLUE)
        self.assertFalse(any("reload" in command for command in self.commands()))

    def test_invalid_component_is_rejected(self):
        result = self.deploy(component="database")
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(self.commands(), [])

    def test_dev_tag_is_rejected(self):
        result = self.deploy(f"dev-{REVISION}")
        self.assertNotEqual(result.returncode, 0)
        self.assertEqual(self.commands(), [])


if __name__ == "__main__":
    unittest.main()
