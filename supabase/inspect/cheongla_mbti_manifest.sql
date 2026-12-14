-- 청라 MBTI 이전 후보 지문(manifest) — 읽기 전용, 변경 없음
-- 실행 위치: 청라 Supabase(heghuzbppjzxixecuuwd) SQL Editor. 결과(jsonb 배열)를 cheongla-manifest.json 으로 저장한다.
-- 내보내기 SQL(cheongla_mbti_export.sql)과 같은 대상·같은 규칙이다(아래 with 절은 그 파일과 글자 그대로 같아야 하며
-- tests/mbti-verify.test.mjs 가 확인한다). 원문 본문은 들어 있지 않고 지문과 개수만 있다.
--   content_sha256 : 가져올 content(jsonb)의 jsonb::text SHA-256 — Edu 에 저장된 content 와 같은 방식으로 계산
--   section_sha256 : 항목마다 SHA-256(title + 줄바꿈 + body), 항목 순서대로
with lib as (
  select l.code, l.content,
         coalesce((select jsonb_agg(s order by (s->>'id')::int) from jsonb_array_elements(l.content->'sections') s
                   where s->>'archived_at' is null and s->>'purged_at' is null and (s->>'id')::int <> 12), '[]') main_sections,
         coalesce((select jsonb_agg(s order by (s->>'id')::int) from jsonb_array_elements(l.content->'sections') s
                   where s->>'archived_at' is null and s->>'purged_at' is null and (s->>'id')::int = 12), '[]') op_sections,
         case when l.code ~ '^[IE][NS][TF][JP]$' then 'type' else 'group' end kind
  from cheongla_private.mbti_library l
  where l.archived_at is null and l.purged_at is null and l.content is not null
),
art as (
  select a.code, a.content,
         coalesce((select jsonb_agg(s order by (s->>'id')::int) from jsonb_array_elements(a.content->'sections') s
                   where s->>'archived_at' is null and s->>'purged_at' is null), '[]') sections
  from cheongla_private.mbti_articles a
  where a.archived_at is null and a.purged_at is null and a.content is not null
),
items as (
  select kind, case when kind = 'type' then code else 'temperament-' || code end slug,
         btrim(content->>'title') title, jsonb_set(content, '{sections}', main_sections) content, 'members' audience,
         case when kind = 'type' then 100 else 10 end + (select count(*) from lib l2 where l2.code < lib.code)::int sort_order,
         'cheongla:mbti_library:' || code source_ref
  from lib where jsonb_array_length(main_sections) > 0
  union all
  select 'operation', code, btrim(content->>'title') || ' · 원장 상담 가이드', jsonb_set(content, '{sections}', op_sections),
         'admin', 0, 'cheongla:mbti_library:' || code || '#12'
  from lib where jsonb_array_length(op_sections) > 0
  union all
  select case when code like 'intro_%' then 'introduction' when code = 'groups' then 'group' else 'parent' end,
         case when code = 'groups' then 'six-groups' else replace(code, '_', '-') end,
         btrim(content->>'title'), jsonb_set(content, '{sections}', sections),
         case when code = 'groups' then 'admin' else 'members' end,
         case code when 'intro_learning' then 1 when 'intro_letter' then 2 when 'groups' then 1 when 'parent_overview' then 1
                   when 'parent_sj' then 2 when 'parent_sp' then 3 when 'parent_nf' then 4 when 'parent_nt' then 5 else 9 end,
         'cheongla:mbti_articles:' || code
  from art
)
select coalesce(jsonb_agg(jsonb_build_object(
  'source', 'cheongla', 'source_ref', source_ref, 'kind', kind, 'slug', slug, 'audience', audience,
  'title_sha256', encode(sha256(convert_to(left(title, 200), 'UTF8')), 'hex'),
  'sections', jsonb_array_length(content->'sections'),
  'content_sha256', encode(sha256(convert_to(content::text, 'UTF8')), 'hex'),
  'section_sha256', (select coalesce(jsonb_agg(encode(sha256(convert_to(coalesce(s->>'title', '') || chr(10) || coalesce(s->>'body', ''), 'UTF8')), 'hex')
                      order by o), '[]'::jsonb) from jsonb_array_elements(content->'sections') with ordinality x(s, o)))
  order by source_ref), '[]'::jsonb)
from items;
