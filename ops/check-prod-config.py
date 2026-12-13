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
    if services["redis"].get("ports"):
        raise ValueError("Redis는 호스트 포트를 공개할 수 없습니다.")
    api = services["api"]["environment"]
    if len(api["ADMIN_API_KEY"]) < 32:
        raise ValueError("ADMIN_API_KEY는 32자 이상이어야 합니다.")
    if api["NODE_ENV"] != "production":
        raise ValueError("NODE_ENV는 production이어야 합니다.")
    auth_secrets = [api["AUTH_ACCESS_TOKEN_SECRET"], api["AUTH_REFRESH_TOKEN_SECRET"], api["AUTH_CHALLENGE_SECRET"]]
    if any(len(secret) < 32 for secret in auth_secrets):
        raise ValueError("AUTH_ACCESS_TOKEN_SECRET, AUTH_REFRESH_TOKEN_SECRET, AUTH_CHALLENGE_SECRET는 각각 32자 이상이어야 합니다.")
    if len(set(auth_secrets)) != len(auth_secrets):
        raise ValueError("인증 키 세 개는 용도별로 서로 달라야 합니다.")
    if not api["AUTH_ISSUER"] or not api["AUTH_AUDIENCE"]:
        raise ValueError("AUTH_ISSUER와 AUTH_AUDIENCE가 필요합니다.")
    if not api["RESEND_API_KEY"].startswith("re_") or not api["EMAIL_FROM"]:
        raise ValueError("RESEND_API_KEY와 EMAIL_FROM이 필요합니다.")
    redis_url = urlsplit(api["REDIS_URL"])
    try:
        redis_port = redis_url.port
    except ValueError:
        raise ValueError("REDIS_URL은 내부 Redis 서비스 주소를 사용해야 합니다.") from None
    if redis_url.scheme != "redis" or redis_url.hostname != "redis" or redis_url.username not in (None, "") or redis_port != 6379 or redis_url.path not in ("", "/") or redis_url.query or redis_url.fragment:
        raise ValueError("REDIS_URL은 내부 Redis 서비스 주소를 사용해야 합니다.")
    if redis_url.password != redis_password:
        raise ValueError("REDIS_URL과 REDIS_PASSWORD가 일치해야 합니다.")
    for service in ("api", "web"):
        if not re.fullmatch(r"[a-f0-9]{40}", services[service]["image"].rsplit(":", 1)[-1]):
            raise ValueError("IMAGE_TAG는 게시된 커밋의 전체 SHA여야 합니다.")
    host = services["gateway"]["environment"]["SITE_HOST"]
    if not re.fullmatch(r"(?=.{1,253}$)(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}", host):
        raise ValueError("SITE_HOST에는 스킴·포트 없는 DNS 호스트 이름을 입력하세요.")
    site_url = urlsplit(api["SITE_URL"])
    try:
        site_port = site_url.port
    except ValueError:
        raise ValueError("SITE_URL은 SITE_HOST와 같은 HTTPS 호스트여야 합니다.") from None
    if site_url.scheme != "https" or site_url.hostname != host.lower() or site_port is not None or site_url.path not in ("", "/") or site_url.query or site_url.fragment or site_url.username or site_url.password:
        raise ValueError("SITE_URL은 SITE_HOST와 같은 HTTPS 호스트여야 합니다.")
    if services["web"]["environment"]["SITE_URL"] != api["SITE_URL"]:
        raise ValueError("웹과 API의 SITE_URL이 같아야 합니다.")
    cdn = urlsplit(api["CDN_BASE_URL"])
    if cdn.scheme != "https" or not cdn.hostname or cdn.query or cdn.fragment or cdn.username or cdn.password:
        raise ValueError("CDN_BASE_URL은 쿼리·인증정보 없는 HTTPS URL이어야 합니다.")


if __name__ == "__main__":
    try:
        validate(json.load(sys.stdin))
    except (ValueError, KeyError, IndexError, TypeError) as error:
        print(f"운영 설정 오류: {error}", file=sys.stderr)
        sys.exit(1)
