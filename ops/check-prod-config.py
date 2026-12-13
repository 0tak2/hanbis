#!/usr/bin/env python3
import ipaddress
import json
import re
import sys
from urllib.parse import urlsplit


def validate(config):
    services = config["services"]
    address = ipaddress.ip_address(services["postgres"]["ports"][0]["host_ip"])
    private_networks = ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16")
    if not any(address in ipaddress.ip_network(network) for network in private_networks):
        raise ValueError("VM_PRIVATE_IP는 VM에 할당된 RFC 1918 사설 IPv4여야 합니다.")
    password = services["postgres"]["environment"]["POSTGRES_PASSWORD"]
    if not re.fullmatch(r"[a-fA-F0-9]{64}", password):
        raise ValueError("POSTGRES_PASSWORD는 openssl rand -hex 32로 생성하세요.")
    redis_password = services["redis"]["environment"]["REDIS_PASSWORD"]
    if not re.fullmatch(r"[a-fA-F0-9]{64}", redis_password):
        raise ValueError("REDIS_PASSWORD는 PostgreSQL 비밀번호와 별도로 openssl rand -hex 32로 생성하세요.")
    if len(services["api"]["environment"]["ADMIN_API_KEY"]) < 32:
        raise ValueError("ADMIN_API_KEY는 32자 이상이어야 합니다.")
    for service in ("api", "web"):
        if not re.fullmatch(r"[a-f0-9]{40}", services[service]["image"].rsplit(":", 1)[-1]):
            raise ValueError("IMAGE_TAG는 게시된 커밋의 전체 SHA여야 합니다.")
    host = services["gateway"]["environment"]["SITE_HOST"]
    if not re.fullmatch(r"(?=.{1,253}$)(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}", host):
        raise ValueError("SITE_HOST에는 스킴·포트 없는 DNS 호스트 이름을 입력하세요.")
    cdn = urlsplit(services["api"]["environment"]["CDN_BASE_URL"])
    if cdn.scheme != "https" or not cdn.hostname or cdn.query or cdn.fragment or cdn.username or cdn.password:
        raise ValueError("CDN_BASE_URL은 쿼리·인증정보 없는 HTTPS URL이어야 합니다.")


if __name__ == "__main__":
    try:
        validate(json.load(sys.stdin))
    except (ValueError, KeyError, IndexError, TypeError) as error:
        print(f"운영 설정 오류: {error}", file=sys.stderr)
        sys.exit(1)
