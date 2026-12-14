#!/usr/bin/env bash
# 공식 입시자료 일괄 등록 검증 (테스트 DB 전용, 합성 자료)
#  CSV → 변환 도구 → 미리보기(dry_run, 변경 없음) → 적용 → 재실행 unchanged/skipped → 값 변경 conflict(덮어쓰지 않음)
#  → 오류 한 행이면 전체 취소 → 일반 회원 차단
set -euo pipefail
db="$1"; here="$(cd "$(dirname "$0")" && pwd)"; root="$here/../.."; tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
m='99999999-9999-9999-9999-999999999999'; a='11111111-1111-1111-1111-111111111111'
psql -X -q -d "$db" -c "insert into auth.users(id,email) values ('$m','m@test.invalid'),('$a','a@test.invalid') on conflict do nothing;
  insert into public.edu_admins(user_id) values ('$m') on conflict do nothing;" >/dev/null
node "$root/scripts/admissions-csv-to-json.mjs" --programs "$here/fixtures/admissions-programs.csv" \
  --changes "$here/fixtures/admissions-changes.csv" --out "$tmp/p.json" 2>/dev/null
call() { # $1 user, $2 payload file, $3 dry_run, $4 jq-like python expr
  psql -X -q -At -v ON_ERROR_STOP=1 -d "$db" -v payload="$(cat "$2")" <<SQL 2>&1
set role authenticated;
select set_config('request.jwt.claims','{"sub":"$1","session_id":"$1","role":"authenticated"}',false) \gset
select public.edu_admin_import_admissions(:'payload'::jsonb, $3);
SQL
}
get() { python3 -c "import json,sys;r=json.loads(sys.stdin.read().strip().splitlines()[-1]);print(($1,) if not isinstance(($1),tuple) else ($1))"; }
count() { psql -X -At -d "$db" -c "select (select count(*) from public.edu_universities)||'/'||(select count(*) from public.edu_admission_sources)||'/'||(select count(*) from public.edu_admission_programs)||'/'||(select count(*) from public.edu_admission_changes)"; }

r="$(call $m "$tmp/p.json" true)"
[ "$(echo "$r" | get "r['status'],r['counts']['programs']['created'],r['counts']['changes']['created']")" = "('dry_run', 4, 1)" ] \
  && [ "$(count)" = "0/0/0/0" ] || { echo "FAIL: 미리보기 $r / $(count)"; exit 1; }
echo "미리보기: 전형 4·변경 1 생성 예정, DB 변화 없음"

r="$(call $m "$tmp/p.json" false)"
[ "$(echo "$r" | get "r['status'],r['applied']")" = "('ok', True)" ] && [ "$(count)" = "1/3/4/1" ] || { echo "FAIL: 적용 $r"; exit 1; }
row="$(psql -X -At -d "$db" -c "select quota, coalesce(method,'(미확인)'), state from public.edu_admission_programs p where unit='국어국문학과'")"
zero="$(psql -X -At -d "$db" -c "select quota from public.edu_admission_programs where unit='경영학과' and admission_year=2028 and doc_stage='guideline'")"
pub="$(psql -X -At -d "$db" -c "select bool_or(published) from public.edu_admission_sources")"
[ "$row" = "|(미확인)|draft" ] && [ "$zero" = "0" ] && [ "$pub" = "f" ] || { echo "FAIL: 저장값 $row / $zero / $pub"; exit 1; }
echo "적용: 대학 1·출처 3·전형 4(초안)·변경 1, 빈 칸은 null, 0 은 0, 출처 비공개"

r="$(call $m "$tmp/p.json" false)"
[ "$(echo "$r" | get "r['counts']['programs']['unchanged'],r['counts']['changes']['skipped'],r['counts']['sources']['existing']")" = "(4, 1, 3)" ] \
  && [ "$(count)" = "1/3/4/1" ] || { echo "FAIL: 재실행 $r"; exit 1; }
echo "재실행: 전형 4 unchanged, 변경 1 skipped, 중복 없음"

python3 - "$tmp/p.json" "$tmp/c.json" <<'PY'
import json,sys
d=json.load(open(sys.argv[1])); d['programs'][1]['quota']=12; d['programs'][1]['method']='논술 100'; json.dump(d,open(sys.argv[2],'w'))
PY
r="$(call $m "$tmp/c.json" false)"
fields="$(echo "$r" | get "r['counts']['programs']['conflict'],sorted(r['conflicts'][0]['fields'])")"
quota="$(psql -X -At -d "$db" -c "select coalesce(quota::text,'null') from public.edu_admission_programs where unit='국어국문학과'")"
[ "$fields" = "(1, ['method', 'quota'])" ] && [ "$quota" = "null" ] || { echo "FAIL: 충돌 $r / $quota"; exit 1; }
echo "값이 다른 기존 전형: conflict(quota, method) 보고, 덮어쓰지 않음"

python3 - "$tmp/p.json" "$tmp/bad.json" <<'PY'
import json,sys
d=json.load(open(sys.argv[1]))
d['programs'].append(dict(d['programs'][0], unit='신설학과'))
d['programs'].append(dict(d['programs'][0], unit='오류학과', essay_date='2027-13-40'))
d['programs'].append(dict(d['programs'][0], unit='없는출처', source_url='https://none.invalid/x.pdf'))
json.dump(d,open(sys.argv[2],'w'))
PY
r="$(call $m "$tmp/bad.json" false)"
[ "$(echo "$r" | get "r['status'],r['applied'],len(r['errors']),sorted(e['message'] for e in r['errors'])")" = "('invalid', False, 2, ['invalid_value', 'source_not_found'])" ] \
  && [ "$(count)" = "1/3/4/1" ] || { echo "FAIL: 오류 취소 $r / $(count)"; exit 1; }
echo "오류 2행 포함: 전체 취소(신설학과도 저장 안 됨), 행 번호·사유 보고"

r="$(call $a "$tmp/p.json" true || true)"
echo "$r" | grep -q admin_required || { echo "FAIL: 회원 차단 $r"; exit 1; }
echo "일반 회원: admin_required"
echo "admissions import e2e: PASS"
