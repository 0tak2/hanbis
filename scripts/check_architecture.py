#!/usr/bin/env python3
"""Fail CI on violations of the API and contract architecture rules."""
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
errors = []


def reject(path, message):
    errors.append(f"{path.relative_to(ROOT)}: {message}")


tables = {}
schema = ROOT / "apps/api/src/database/schema.ts"
schema_text = schema.read_text()
if re.search(r"\.array\s*\(|\bjsonb?\s*\(", schema_text):
    reject(schema, "반복 값은 배열·JSON 컬럼 대신 관계 테이블로 정규화해야 함")

table_names = set(re.findall(r"export const (\w+) = pgTable", schema_text))

for path in (ROOT / "apps/api/src").rglob("*.ts"):
    source = path.read_text()
    if re.search(r"['\"](?:class-validator|@prisma/client|node:fs(?:/promises)?)['\"]", source):
        reject(path, "금지된 검증·ORM·런타임 파일시스템 의존성")
    if re.search(r"\.references\s*\(|\bforeignKey\s*\(", source):
        reject(path, "DB 외래 키 선언 금지")
    if path.name.endswith(".controller.ts"):
        if re.search(r"from ['\"][^'\"]*(?:repository|database|storage|drizzle)[^'\"]*['\"]", source):
            reject(path, "컨트롤러는 서비스만 호출해야 함")
    if path.name.endswith(".service.ts") and re.search(r"from ['\"]drizzle-orm", source):
        reject(path, "서비스에서 ORM 직접 접근 금지")
    if path.name.endswith(".repository.ts"):
        imported = set()
        for group in re.findall(r"import\s*{([^}]+)}\s*from\s*['\"][^'\"]*/schema(?:\.js)?['\"]", source):
            imported.update(set(re.findall(r"\b\w+\b", group)) & table_names)
        if len(imported) != 1:
            reject(path, "일반 레포지토리는 정확히 한 테이블만 담당해야 함")
        for table in imported:
            if table in tables:
                reject(path, f"{table} 테이블의 일반 레포지토리가 중복됨")
            tables[table] = path
        if re.search(r"\.(?:leftJoin|rightJoin|innerJoin|fullJoin)\s*\(", source):
            reject(path, "조인은 *.join-repository.ts에만 허용")
    if path.name.endswith((".repository.ts", ".join-repository.ts")):
        if re.search(r"from ['\"][^'\"]*(?:\.service|repository)(?:\.js)?['\"]|withTransaction\s*\(|\.transaction\s*\(", source):
            reject(path, "레포지토리의 서비스·레포지토리 의존 또는 트랜잭션 경계 금지")
    if path.name.endswith(".join-repository.ts") and re.search(r"\.(?:insert|update|delete)\s*\(", source):
        reject(path, "조인 전용 레포지토리는 조회만 담당해야 함")

for path in (ROOT / "apps/api/drizzle").rglob("*.sql"):
    if re.search(r"\bFOREIGN\s+KEY\s*\(", path.read_text(), re.I):
        reject(path, "마이그레이션에 외래 키 제약 금지")

if re.search(r"ocr|scrap|schedul|uuid", schema_text, re.I):
    reject(schema, "제거한 파이프라인 또는 UUID 심볼 금지")

for base in [ROOT / "apps/api/src", ROOT / "apps/web/src", ROOT / "packages/contracts/src"]:
    for path in base.rglob("*.ts*"):
        if any(part in {"node_modules", ".next", "dist"} for part in path.parts):
            continue
        source = path.read_text()
        if re.search(r"from ['\"]@hanbis/contracts['\"]", source):
            reject(path, "contracts는 도메인 subpath로 import해야 함")
        if "packages/contracts/src" in str(path) and (path.stem == "index" or re.search(r"export\s+(?:\*|{[^}]+})\s+from", source)):
            reject(path, "contracts 배럴 export 금지")

if errors:
    print("\n".join(errors), file=sys.stderr)
    sys.exit(1)
print("API·contracts 구조 검사 통과")
