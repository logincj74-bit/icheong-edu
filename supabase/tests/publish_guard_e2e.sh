#!/usr/bin/env bash
# 품질 보고서 → 가져오기 → DB 게시 안전장치 연결 (테스트 DB 전용, 합성 자료)
#  보류 행은 보고서에서 분리 · 나머지는 검토 정보와 함께 초안 등록 · 문서 버전 관계 저장 · 미확인 관계 문서는 최신으로 단정하지 않음
set -euo pipefail
db="$1"; here="$(cd "$(dirname "$0")" && pwd)"; root="$here/../.."; tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
m='99999999-9999-9999-9999-999999999999'
psql -X -q -d "$db" -c "insert into auth.users(id,email) values ('$m','m@test.invalid') on conflict do nothing;
  insert into public.edu_admins(user_id) values ('$m') on conflict do nothing;" >/dev/null
node "$root/scripts/admissions-quality-report.mjs" --programs "$here/fixtures/admissions-guard-programs.csv" \
  --out-json "$tmp/r.json" --out-payload "$tmp/p.json" --out-held "$tmp/h.json" >/dev/null
python3 - "$tmp" <<'PY'
import json,sys,hashlib
t=sys.argv[1]; r=json.load(open(t+'/r.json')); p=open(t+'/p.json','rb').read()
assert r['summary']['errors']==0 and r['summary']['held_excluded']==1, r['summary']
assert hashlib.sha256(p).hexdigest()==r['summary']['payload_sha256'], '지문 불일치'
d=json.loads(p); assert [x['unit'] for x in d['programs']]==['가학과','다학과'], d['programs']
assert [x['unit'] for x in json.load(open(t+'/h.json'))['rows']]==['나학과']
PY
psql -X -q -At -v ON_ERROR_STOP=1 -d "$db" -v payload="$(cat "$tmp/p.json")" <<SQL >/dev/null
set role authenticated;
select set_config('request.jwt.claims','{"sub":"$m","session_id":"$m","role":"authenticated"}',false) \gset
select public.edu_admin_import_admissions(:'payload'::jsonb, false)->>'status' = 'ok' as ok \gset
\if :ok
\else
  select 1/0;
\endif
SQL
v() { psql -X -At -d "$db" -c "$1"; }
[ "$(v "select string_agg(unit||':'||review_status||':'||coalesce(source_page,'')||':'||quota||':'||state, ',' order by unit) from public.edu_admission_programs")" \
  = "가학과:verified:12:10:draft,다학과:unconfirmed:5:0:draft" ] || { echo "FAIL: 전형 검토 정보"; exit 1; }
[ "$(v "select b.attachment_id||':'||b.supersede_relation||':'||(b.supersedes_source_id = a.id)||':'||a.file_sha256 from public.edu_admission_sources a, public.edu_admission_sources b
       where a.source_url like '%/a.pdf' and b.source_url like '%/b.pdf'")" = "fileSeq=2:unconfirmed:true:$(printf 'a%.0s' $(seq 64))" ] || { echo "FAIL: 문서 버전 관계"; exit 1; }
echo "publish_guard_e2e ok"
