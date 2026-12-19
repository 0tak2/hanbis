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
    if address != ipaddress.ip_address("127.0.0.1") and not any(address in ipaddress.ip_network(network) for network in private_networks):
        raise ValueError("VM_PRIVATE_IP는 127.0.0.1 또는 RFC 1918 사설 IPv4여야 합니다.")
    password = services["postgres"]["environment"]["POSTGRES_PASSWORD"]
    if not re.fullmatch(r"[a-fA-F0-9]{64}", password):
        raise ValueError("POSTGRES_PASSWORD는 openssl rand -hex 32로 생성하세요.")
    if len(services["api"]["environment"]["ADMIN_API_KEY"]) < 32:
        raise ValueError("ADMIN_API_KEY는 32자 이상이어야 합니다.")
    api = services["api"]["environment"]
    if api["NODE_ENV"] != "production":
        raise ValueError("NODE_ENV는 production이어야 합니다.")
    auth_secrets = [
        api["AUTH_ACCESS_TOKEN_SECRET"],
        api["AUTH_REFRESH_TOKEN_SECRET"],
    ]
    if any(len(secret) < 32 for secret in auth_secrets):
        raise ValueError("AUTH_ACCESS_TOKEN_SECRET, AUTH_REFRESH_TOKEN_SECRET는 각각 32자 이상이어야 합니다.")
    if len(set(auth_secrets)) != len(auth_secrets):
        raise ValueError("인증 키 두 개는 용도별로 서로 달라야 합니다.")
    redis_password = services["redis"]["environment"]["REDIS_PASSWORD"]
    if not re.fullmatch(r"[a-fA-F0-9]{64}", redis_password):
        raise ValueError("REDIS_PASSWORD는 openssl rand -hex 32로 생성하세요.")
    if services["redis"].get("ports"):
        raise ValueError("Redis는 호스트 포트를 공개할 수 없습니다.")
    redis_url = urlsplit(api["REDIS_URL"])
    try:
        redis_port = redis_url.port
    except ValueError:
        raise ValueError("REDIS_URL은 내부 Redis 서비스 주소를 사용해야 합니다.") from None
    if redis_url.scheme != "redis" or redis_url.hostname != "redis" or redis_url.username not in (None, "") or redis_port != 6379 or redis_url.path not in ("", "/") or redis_url.query or redis_url.fragment:
        raise ValueError("REDIS_URL은 내부 Redis 서비스 주소를 사용해야 합니다.")
    if redis_url.password != redis_password:
        raise ValueError("REDIS_URL과 REDIS_PASSWORD가 일치해야 합니다.")
    for service, target in (("api", 4000), ("web", 3000)):
        replicas = (services[service], services[f"{service}-replica"])
        published_ports = []
        for replica in replicas:
            ports = replica["ports"]
            if len(ports) != 1 or ports[0]["host_ip"] != "127.0.0.1" or ports[0]["target"] != target:
                raise ValueError(f"{service}는 루프백 포트만 게시해야 합니다.")
            published_ports.append(int(ports[0]["published"]))
        if published_ports[1] != published_ports[0] + 1:
            raise ValueError(f"{service}는 두 복제본에 연속된 포트를 사용해야 합니다.")
        if replicas[0]["image"] != replicas[1]["image"]:
            raise ValueError(f"{service} 복제본은 같은 운영 이미지를 사용해야 합니다.")
        if not re.fullmatch(r"(?:main-)?[a-f0-9]{40}", replicas[0]["image"].rsplit(":", 1)[-1]):
            raise ValueError("IMAGE_TAG는 게시된 전체 SHA 또는 main-<SHA>여야 합니다.")
    site_url = urlsplit(api["SITE_URL"])
    host = site_url.hostname or ""
    if not re.fullmatch(r"(?=.{1,253}$)(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}", host):
        raise ValueError("SITE_HOST에는 스킴·포트 없는 DNS 호스트 이름을 입력하세요.")
    try:
        site_port = site_url.port
    except ValueError:
        raise ValueError("SITE_URL은 스킴·호스트 외에 인증정보·포트·경로가 없는 HTTPS URL이어야 합니다.") from None
    if site_url.scheme != "https" or site_port is not None or site_url.path not in ("", "/") or site_url.query or site_url.fragment or site_url.username or site_url.password:
        raise ValueError("SITE_URL은 스킴·호스트 외에 인증정보·포트·경로가 없는 HTTPS URL이어야 합니다.")
    if services["web"]["environment"]["SITE_URL"] != api["SITE_URL"]:
        raise ValueError("웹과 API의 SITE_URL이 같아야 합니다.")
    cdn = urlsplit(services["api"]["environment"]["CDN_BASE_URL"])
    if cdn.scheme != "https" or not cdn.hostname or cdn.query or cdn.fragment or cdn.username or cdn.password:
        raise ValueError("CDN_BASE_URL은 쿼리·인증정보 없는 HTTPS URL이어야 합니다.")


if __name__ == "__main__":
    try:
        if len(sys.argv) == 3:
            with open(sys.argv[1]) as shared, open(sys.argv[2]) as application:
                services = {**json.load(shared)["services"], **json.load(application)["services"]}
            validate({"services": services})
        else:
            validate(json.load(sys.stdin))
    except (ValueError, KeyError, IndexError, TypeError) as error:
        print(f"운영 설정 오류: {error}", file=sys.stderr)
        sys.exit(1)
