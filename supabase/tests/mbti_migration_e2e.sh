#!/usr/bin/env bash
# MBTI 이전 전 과정 검증 (테스트 DB 전용, 합성 문서)
#  청라 모형 DB → 내보내기 SQL → 검증 도구 → Edu edu_admin_import_mbti → 재실행 skipped → 청재 비교
set -euo pipefail
edu="$1"; here="$(cd "$(dirname "$0")" && pwd)"; root="$here/../.."
cdb="${edu}_cheongla"; tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"; dropdb --if-exists "$cdb" 2>/dev/null' EXIT
m='99999999-9999-9999-9999-999999999999'
dropdb --if-exists "$cdb" 2>/dev/null; createdb "$cdb"
node "$here/mbti_synthetic.mjs" | psql -X -q -v ON_ERROR_STOP=1 -d "$cdb" >/dev/null
psql -X -q -At -v ON_ERROR_STOP=1 -d "$cdb" -f "$root/supabase/inspect/cheongla_mbti_export.sql" > "$tmp/cheongla.json"

node "$root/scripts/mbti-migration-report.mjs" --cheongla "$tmp/cheongla.json" --out "$tmp/r" > "$tmp/totals.json"
node -e '
const r=require(process.argv[1]);const t=r.totals,c=r.coverage_cheongla;
const ok=t.cheongla===48&&t.imported===48&&t.invalid===0&&!c.missing_types.length&&!c.missing_temperaments.length&&!c.missing_articles.length&&!c.missing_operation.length&&c.sections===20*11-1+20+54;
console.log("검증 도구:",JSON.stringify(t),"항목",c.sections);if(!ok)process.exit(1);' "$tmp/r/report.json"

psql -X -q -d "$edu" -c "insert into auth.users(id,email) values ('$m','m@test.invalid') on conflict do nothing;
  insert into public.edu_admins(user_id) values ('$m') on conflict do nothing;" >/dev/null
imp() { psql -X -q -At -v ON_ERROR_STOP=1 -d "$edu" -v items="$(cat "$1")" <<SQL
set role authenticated;
select set_config('request.jwt.claims','{"sub":"$m","session_id":"$m","role":"authenticated"}',false) \gset
select (r->>'imported')||'/'||(r->>'skipped')||'/'||(r->>'conflict') from (select public.edu_admin_import_mbti(:'items'::jsonb) r) x;
SQL
}
first="$(imp "$tmp/r/batch-001.json")"; again="$(imp "$tmp/r/batch-001.json")"
echo "가져오기: $first / 재실행: $again"
[ "$first" = "48/0/0" ] && [ "$again" = "0/48/0" ] || { echo "FAIL: 가져오기 결과"; exit 1; }
row="$(psql -X -At -d "$edu" -c "select count(*) filter (where state='draft'), count(*) filter (where audience='admin'),
  count(*) filter (where kind='operation'), (select count(*) from public.edu_mbti_contents where content::text like '%archived_at%')
  from public.edu_mbti_contents")"
[ "$row" = "48|21|20|0" ] || { echo "FAIL: 저장 상태 $row"; exit 1; }
echo "저장: 초안 48, 원장 전용 21(운영 20 + 여섯 그룹), 휴지통 항목 없음"

# Edu 기존 목록을 넣으면 도구도 skipped 로 예측
psql -X -At -d "$edu" -c "select jsonb_agg(jsonb_build_object('kind',kind,'slug',slug,'state',state,'source',source,'source_ref',source_ref)) from public.edu_mbti_contents" > "$tmp/edu.json"
# 청재 후보: INTJ 는 본문 동일, ENFP 는 다름, 청재에만 있는 문서 1개
node -e '
const a=require(process.argv[1]);const pick=s=>JSON.parse(JSON.stringify(a.find(i=>i.kind==="type"&&i.slug===s)));
const same=pick("INTJ"),diff=pick("ENFP");diff.content.sections[0].body="청재 본문";
const extra={...pick("ISTP"),kind:"parent",slug:"cheongjae-parent",title:"청재 학부모"};
const out=[same,diff,extra].map((i,n)=>({...i,source:"cheongjae",source_ref:"cheongjae:"+n}));
require("fs").writeFileSync(process.argv[2],JSON.stringify(out));' "$tmp/cheongla.json" "$tmp/cheongjae.json"
node "$root/scripts/mbti-migration-report.mjs" --cheongla "$tmp/cheongla.json" --cheongjae "$tmp/cheongjae.json" --edu "$tmp/edu.json" --out "$tmp/r2" >/dev/null
node -e '
const r=require(process.argv[1]),t=r.totals,c=r.compare;
const ok=t.skipped===48&&t.conflict===2&&t.imported===1&&c.same.includes("type:INTJ")&&c.different.some(d=>d.key==="type:ENFP"&&d.shared_sections===10)&&c.only_cheongjae.includes("parent:cheongjae-parent")&&c.same_body_other_key.length===1;
console.log("청재 비교: 동일",c.same.length,"/ 다름",c.different.length,"/ 청재에만",c.only_cheongjae.length,"/ 예측",JSON.stringify({i:t.imported,s:t.skipped,c:t.conflict}));
if(!ok)process.exit(1);' "$tmp/r2/report.json"
echo "mbti migration e2e: PASS"
