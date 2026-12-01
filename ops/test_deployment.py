#!/usr/bin/env python3
import importlib.util
import http.client
import json
import os
from pathlib import Path
import re
import shlex
import socket
import ssl
import subprocess
import tempfile
import time
import unittest
import urllib.error
import urllib.request


ROOT = Path(__file__).resolve().parents[1]
ENGINE = [os.environ.get("CONTAINER_BIN", "docker")]
COMPOSE = [os.environ["COMPOSE_BIN"]] if os.environ.get("COMPOSE_BIN") else ["docker", "compose"]


def run(arguments, *, env=None, check=True, input=None):
    result = subprocess.run(arguments, cwd=ROOT, env=env, input=input, capture_output=True, text=True)
    if check and result.returncode:
        raise RuntimeError(f"명령 실패: {shlex.join(arguments)}\n{result.stdout}\n{result.stderr}")
    return result


def free_port():
    with socket.socket() as connection:
        connection.bind(("127.0.0.1", 0))
        return connection.getsockname()[1]


class DeploymentTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temporary = tempfile.TemporaryDirectory(prefix="hanbis-deployment-")
        cls.addClassCleanup(cls.temporary.cleanup)
        cls.directory = Path(cls.temporary.name)
        cls.project = f"hanbis-check-{os.getpid()}"
        cls.values = {
            "IMAGE_TAG": os.environ.get("TEST_IMAGE_TAG", "0" * 40),
            "API_IMAGE": "hanbis-test-api",
            "WEB_IMAGE": "hanbis-test-web",
            "VM_PRIVATE_IP": "127.0.0.1",
            "POSTGRES_PORT": str(free_port()),
            "POSTGRES_PASSWORD": "a" * 64,
            "HTTP_PORT": f"127.0.0.1:{free_port()}",
            "HTTPS_PORT": f"127.0.0.1:{free_port()}",
            "SITE_HOST": "hanbis.test",
            "TLS_CERT_PATH": str(cls.directory / "origin.pem"),
            "TLS_KEY_PATH": str(cls.directory / "origin.key"),
            "ADMIN_API_KEY": "b" * 64,
            "R2_ACCOUNT_ID": "unused",
            "R2_ACCESS_KEY_ID": "unused",
            "R2_SECRET_ACCESS_KEY": "unused",
            "R2_BUCKET": "unused",
            "CDN_BASE_URL": "https://cdn.hanbis.test",
        }
        cls.env = {**os.environ, **cls.values}
        cls.env_file = cls.directory / "test.env"
        cls.env_file.write_text("".join(f"{key}={value}\n" for key, value in cls.values.items()))
        cls.compose = COMPOSE + ["--env-file", str(cls.env_file), "-p", cls.project, "-f", str(ROOT / "compose.prod.yaml")]
        if Path(ENGINE[0]).name == "podman":
            override = cls.directory / "podman.json"
            mounts = [
                {"type": "bind", "source": str(ROOT / "ops/nginx" / source), "target": target, "read_only": True}
                for source, target in (
                    ("15-resolver.envsh", "/docker-entrypoint.d/15-resolver.envsh"),
                    ("default.conf.template", "/etc/nginx/templates/default.conf.template"),
                )
            ]
            override.write_text(json.dumps({"services": {"gateway": {"security_opt": ["label=disable"], "volumes": mounts}}}))
            cls.compose += ["-f", str(override)]
        cls.addClassCleanup(lambda: run(cls.compose + ["down", "--volumes", "--remove-orphans"], env=cls.env, check=False))
        run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1", "-subj", "/CN=hanbis.test", "-addext", "subjectAltName=DNS:hanbis.test,IP:127.0.0.1", "-keyout", cls.values["TLS_KEY_PATH"], "-out", cls.values["TLS_CERT_PATH"]])
        if os.environ.get("TEST_BUILD") == "1":
            for application in ("api", "web"):
                print(f"{application} 이미지 빌드 중", flush=True)
                run(ENGINE + ["build", "-f", f"apps/{application}/Dockerfile", "-t", f"hanbis-test-{application}:{cls.values['IMAGE_TAG']}", "."])
        config = json.loads(run(cls.compose + ["config", "--format", "json"], env=cls.env).stdout)
        for image in {config["services"][name]["image"] for name in ("postgres", "gateway")}:
            run(ENGINE + ["pull", image])
        try:
            run(cls.compose + ["up", "-d", "--wait", "--wait-timeout", "180", "--pull", "never"], env=cls.env)
        except RuntimeError:
            print(run(cls.compose + ["logs", "--no-color", "--tail", "80"], env=cls.env, check=False).stdout, flush=True)
            raise
        cls.context = ssl.create_default_context(cafile=cls.values["TLS_CERT_PATH"])
        cls.origin = "https://" + cls.values["HTTPS_PORT"]

    def compose_run(self, *arguments, **kwargs):
        return run(self.compose + list(arguments), env=self.env, **kwargs)

    def sql(self, query):
        return self.compose_run("exec", "-T", "postgres", "psql", "-U", "hanbis", "-d", "hanbis", "-Atc", query).stdout.strip()

    def request(self, path, *, method="GET", headers=None, data=None):
        request = urllib.request.Request(self.origin + path, method=method, headers={"Host": "hanbis.test", **(headers or {})}, data=data)
        try:
            with urllib.request.urlopen(request, context=self.context, timeout=15) as response:
                return response.status, response.read()
        except urllib.error.HTTPError as response:
            with response:
                return response.code, response.read()

    def wait_for_route(self, path):
        deadline = time.monotonic() + 20
        consecutive = 0
        statuses = []
        while time.monotonic() < deadline:
            try:
                status = self.request(path)[0]
            except (urllib.error.URLError, TimeoutError):
                status = None
            statuses.append(status)
            consecutive = consecutive + 1 if status == 200 else 0
            if consecutive == 3:
                return
            time.sleep(0.5)
        self.fail(f"{path}가 20초 안에 정상 복제본으로 수렴하지 않았습니다: {statuses}")

    def test_01_초기화와_복제본_기동(self):
        for service in ("api", "web"):
            self.assertEqual(2, len(self.compose_run("ps", "--status", "running", "-q", service).stdout.split()))
        self.assertEqual("2", self.sql("SELECT count(*) FROM hanbis WHERE id IN (1, 2)"))
        logs = self.compose_run("logs", "--no-color", "migrate").stdout
        self.assertEqual(1, logs.count("db:migrate"))
        self.assertEqual(1, logs.count("db:seed"))
        self.compose_run("exec", "-T", "gateway", "nginx", "-t")

    def test_02_HTTPS_프록시와_관리자_인증(self):
        self.assertEqual(200, self.request("/")[0])
        self.assertEqual(200, self.request("/api/hanbis")[0])
        self.assertEqual(401, self.request("/api/admin/hanbis")[0])
        self.assertEqual(200, self.request("/api/admin/hanbis", headers={"x-admin-api-key": self.values["ADMIN_API_KEY"]})[0])
        connection = http.client.HTTPConnection(self.values["HTTP_PORT"])
        try:
            connection.request("GET", "/api/hanbis?date=2026-12-02", headers={"Host": "hanbis.test"})
            response = connection.getresponse()
            self.assertEqual(308, response.status)
            self.assertEqual("https://hanbis.test/api/hanbis?date=2026-12-02", response.getheader("Location"))
        finally:
            connection.close()

    def test_03_두_API와_웹으로_요청_분산(self):
        for path in ("/health", "/opengraph-image"):
            for _ in range(12):
                self.assertEqual(200, self.request(path)[0])
        time.sleep(1)
        logs = self.compose_run("logs", "--no-color", "gateway").stdout
        for path in ("/health", "/opengraph-image"):
            addresses = set(re.findall(rf'"GET {re.escape(path)} HTTP/1\.1" 200 upstream=([^\s]+)', logs))
            self.assertEqual(2, len(addresses), f"{path}: {addresses}")

    def test_04_복제본_중단과_재생성_후_복구(self):
        for service, path in (("api", "/health"), ("web", "/opengraph-image")):
            container = self.compose_run("ps", "-q", service).stdout.split()[0]
            run(ENGINE + ["stop", container])
            try:
                self.wait_for_route(path)
                for _ in range(5):
                    self.assertEqual(200, self.request(path)[0], f"{service} 복제본 중단 후 {path}")
                run(ENGINE + ["rm", container])
                self.compose_run("up", "-d", "--no-deps", "--wait", "--wait-timeout", "90", service)
                time.sleep(6)
                self.wait_for_route(path)
                for _ in range(6):
                    self.assertEqual(200, self.request(path)[0], f"{service} 복제본 재생성 후 {path}")
            except Exception:
                print(self.compose_run("ps", "-a").stdout, flush=True)
                print(self.compose_run("logs", "--no-color", "--tail", "100", "gateway", "api", "web").stdout, flush=True)
                raise
            finally:
                self.compose_run("up", "-d", "--no-deps", "--wait", "--wait-timeout", "90", service)

    def test_05_DB_재시작과_백업_복원(self):
        self.sql("CREATE TABLE deployment_probe (value text); INSERT INTO deployment_probe VALUES ('preserved')")
        try:
            backup = self.directory / "test.dump"
            run(["bash", "ops/backup-db.sh", str(self.env_file), str(backup)], env={**self.env, "COMPOSE_PROJECT_NAME": self.project})
            self.sql("DELETE FROM deployment_probe")
            with backup.open("rb") as dump:
                result = subprocess.run(self.compose + ["exec", "-T", "postgres", "pg_restore", "-U", "hanbis", "-d", "hanbis", "--clean", "--if-exists", "--no-owner", "--exit-on-error"], env=self.env, stdin=dump, capture_output=True)
            self.assertEqual(0, result.returncode, result.stderr.decode())
            self.compose_run("restart", "postgres")
            self.compose_run("up", "-d", "--no-deps", "--wait", "postgres")
            self.assertEqual("preserved", self.sql("SELECT value FROM deployment_probe"))
        finally:
            self.sql("DROP TABLE IF EXISTS deployment_probe")

    def test_06_초기화_실패시_API_기동_차단(self):
        project = self.project + "-failed"
        override = self.directory / "failed.json"
        override.write_text(json.dumps({"services": {"migrate": {"command": ["sh", "-c", "exit 23"]}}}))
        command = self.compose + ["-p", project, "-f", str(override)]
        env = {**self.env, "POSTGRES_PORT": str(free_port())}
        try:
            result = run(command + ["up", "-d", "api"], env=env, check=False)
            self.assertNotEqual(0, result.returncode)
            self.assertEqual("", run(command + ["ps", "--status", "running", "-q", "api"], env=env).stdout.strip())
        finally:
            run(command + ["down", "--volumes", "--remove-orphans"], env=env, check=False)

    def test_07_개발은_로컬_DB만_실행(self):
        command = COMPOSE + ["-p", self.project + "-dev", "-f", str(ROOT / "compose.dev.yaml")]
        env = {**self.env, "POSTGRES_PORT": str(free_port())}
        config = json.loads(run(command + ["config", "--format", "json"], env=env).stdout)
        self.assertEqual(["postgres"], list(config["services"]))
        self.assertEqual("127.0.0.1", config["services"]["postgres"]["ports"][0]["host_ip"])
        try:
            run(command + ["up", "-d", "--wait"], env=env)
            output = run(command + ["exec", "-T", "postgres", "psql", "-U", "hanbis", "-d", "hanbis", "-Atc", "SELECT 1"], env=env).stdout.strip()
            self.assertEqual("1", output)
        finally:
            run(command + ["down", "--volumes"], env=env, check=False)

    def test_08_운영_필수값과_공개_DB_주소_거부(self):
        env = {**self.env, "VM_PRIVATE_IP": ""}
        self.assertNotEqual(0, run(self.compose + ["config", "--quiet"], env=env, check=False).returncode)
        spec = importlib.util.spec_from_file_location("prod_config", ROOT / "ops/check-prod-config.py")
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        config = json.loads(self.compose_run("config", "--format", "json").stdout)
        for address in ("0.0.0.0", "127.0.0.1", "8.8.8.8", "::"):
            config["services"]["postgres"]["ports"][0]["host_ip"] = address
            with self.assertRaises(ValueError):
                module.validate(config)
        config["services"]["postgres"]["ports"][0]["host_ip"] = "10.0.0.10"
        module.validate(config)


if __name__ == "__main__":
    unittest.main(verbosity=2)
