"""운영 조회 결과(expected_prod_schema.json)와 테스트 DB 조회 결과를 비교한다.
server_version, extensions 는 환경 차이라 비교하지 않는다.
사용법: python3 compare_schema.py expected_prod_schema.json actual.json
"""
import json, sys

IGNORED = {"server_version", "extensions"}

def norm(v):
    if isinstance(v, dict):
        return {k: norm(x) for k, x in sorted(v.items())}
    if isinstance(v, list):
        items = [norm(x) for x in v]
        return sorted(items, key=lambda x: json.dumps(x, sort_keys=True, ensure_ascii=False))
    return v

def diff(a, b, path=""):
    out = []
    if isinstance(a, dict) and isinstance(b, dict):
        for k in sorted(set(a) | set(b)):
            if k in IGNORED and not path:
                continue
            if k not in a: out.append(f"+ {path}/{k}: 테스트 DB에만 있음 {json.dumps(b[k], ensure_ascii=False)}")
            elif k not in b: out.append(f"- {path}/{k}: 운영에만 있음 {json.dumps(a[k], ensure_ascii=False)}")
            else: out += diff(a[k], b[k], f"{path}/{k}")
    elif a != b:
        out.append(f"~ {path}: 운영 {json.dumps(a, ensure_ascii=False)} / 테스트 {json.dumps(b, ensure_ascii=False)}")
    return out

expected, actual = (norm(json.load(open(p))) for p in sys.argv[1:3])
d = diff(expected, actual)
print("\n".join(d) if d else "스키마 일치: 운영 조회 결과와 동일")
sys.exit(1 if d else 0)
