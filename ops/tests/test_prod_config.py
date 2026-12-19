from copy import deepcopy
import importlib.util
from pathlib import Path
import unittest

SCRIPT = Path(__file__).resolve().parents[1] / "check-prod-config.py"
spec = importlib.util.spec_from_file_location("check_prod_config", SCRIPT)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


def valid_config():
    redis_password = "d" * 64
    site_url = "https://hanbis.example.com"
    config = {
        "services": {
            "postgres": {
                "ports": [{"host_ip": "10.0.0.10", "published": "5432"}],
                "environment": {"POSTGRES_PASSWORD": "a" * 64},
            },
            "redis": {"environment": {"REDIS_PASSWORD": redis_password}},
            "api": {
                "image": "ghcr.io/0tak2/hanbis-api:" + "1" * 40,
                "ports": [{"host_ip": "127.0.0.1", "target": 4000, "published": "18100"}],
                "environment": {
                    "NODE_ENV": "production",
                    "ADMIN_API_KEY": "b" * 64,
                    "AUTH_ACCESS_TOKEN_SECRET": "c" * 64,
                    "AUTH_REFRESH_TOKEN_SECRET": "e" * 64,
                    "REDIS_URL": f"redis://:{redis_password}@redis:6379",
                    "SITE_URL": site_url,
                    "CDN_BASE_URL": "https://cdn.example.com",
                },
            },
            "web": {
                "image": "ghcr.io/0tak2/hanbis-web:" + "2" * 40,
                "ports": [{"host_ip": "127.0.0.1", "target": 3000, "published": "18110"}],
                "environment": {"SITE_URL": site_url},
            },
        },
    }
    for service, port in (("api", "18101"), ("web", "18111")):
        replica = deepcopy(config["services"][service])
        replica["ports"][0]["published"] = port
        config["services"][f"{service}-replica"] = replica
    return config


class ProdConfigTests(unittest.TestCase):
    def test_valid_production_config(self):
        module.validate(valid_config())

    def test_loopback_and_main_image_tags_are_valid(self):
        config = valid_config()
        config["services"]["postgres"]["ports"][0]["host_ip"] = "127.0.0.1"
        for service in ("api", "api-replica", "web", "web-replica"):
            config["services"][service]["image"] = f"ghcr.io/0tak2/hanbis-{service.removesuffix('-replica')}:main-" + "1" * 40
        module.validate(config)

    def test_application_ports_must_use_loopback_and_two_ports(self):
        config = valid_config()
        config["services"]["api"]["ports"][0]["host_ip"] = "0.0.0.0"
        with self.assertRaisesRegex(ValueError, "루프백"):
            module.validate(config)
        config = valid_config()
        config["services"]["web-replica"]["ports"][0]["published"] = "18112"
        with self.assertRaisesRegex(ValueError, "두 복제본"):
            module.validate(config)

    def test_dev_image_tag_is_rejected(self):
        config = valid_config()
        config["services"]["api"]["image"] = "ghcr.io/0tak2/hanbis-api:dev-" + "1" * 40
        config["services"]["api-replica"]["image"] = config["services"]["api"]["image"]
        with self.assertRaisesRegex(ValueError, "IMAGE_TAG"):
            module.validate(config)

    def test_redis_must_not_publish_a_host_port(self):
        config = valid_config()
        config["services"]["redis"]["ports"] = ["6379:6379"]
        with self.assertRaisesRegex(ValueError, "호스트 포트"):
            module.validate(config)

    def test_redis_url_must_use_internal_service_and_match_password(self):
        password = "d" * 64
        cases = {
            "외부 호스트": f"redis://:{password}@public.example:6379",
            "TLS URL": f"rediss://:{password}@redis:6379",
            "사용자명 포함": f"redis://user:{password}@redis:6379",
            "비밀번호 불일치": f"redis://:{'e' * 64}@redis:6379",
        }
        for case, redis_url in cases.items():
            with self.subTest(case=case):
                config = valid_config()
                config["services"]["api"]["environment"]["REDIS_URL"] = redis_url
                with self.assertRaises(ValueError):
                    module.validate(config)

    def test_redis_password_must_be_64_hex_characters(self):
        config = valid_config()
        secret = "x" * 64
        config["services"]["redis"]["environment"]["REDIS_PASSWORD"] = secret
        config["services"]["api"]["environment"]["REDIS_URL"] = f"redis://:{secret}@redis:6379"
        with self.assertRaisesRegex(ValueError, "REDIS_PASSWORD") as raised:
            module.validate(config)
        self.assertNotIn(secret, str(raised.exception))

    def test_auth_secrets_must_be_at_least_32_characters_and_distinct(self):
        config = valid_config()
        config["services"]["api"]["environment"]["AUTH_REFRESH_TOKEN_SECRET"] = "short"
        with self.assertRaisesRegex(ValueError, "32자 이상"):
            module.validate(config)
        config = valid_config()
        environment = config["services"]["api"]["environment"]
        environment["AUTH_REFRESH_TOKEN_SECRET"] = environment["AUTH_ACCESS_TOKEN_SECRET"]
        with self.assertRaisesRegex(ValueError, "서로 달라야"):
            module.validate(config)

    def test_site_url_must_match_web_host(self):
        config = valid_config()
        config["services"]["api"]["environment"]["SITE_URL"] = "https://other.example.com"
        with self.assertRaisesRegex(ValueError, "SITE_URL"):
            module.validate(config)
        config = valid_config()
        config["services"]["web"]["environment"]["SITE_URL"] = "https://other.example.com"
        with self.assertRaisesRegex(ValueError, "웹과 API"):
            module.validate(config)

    def test_node_environment_must_be_production(self):
        config = valid_config()
        config["services"]["api"]["environment"]["NODE_ENV"] = "development"
        with self.assertRaisesRegex(ValueError, "NODE_ENV"):
            module.validate(config)


if __name__ == "__main__":
    unittest.main()
