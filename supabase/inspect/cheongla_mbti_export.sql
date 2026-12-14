-- 청라 학습코칭앱 MBTI 현행 콘텐츠 내보내기 (읽기 전용, 변경 없음)  — v2
-- 실행 위치: 청라 Supabase 프로젝트 heghuzbppjzxixecuuwd 의 SQL Editor (Edu 프로젝트가 아님)
-- 결과: 1행 1열 jsonb 배열(이전 후보). scripts/mbti-migration-report.mjs 로 검증한 뒤
--       Edu 의 edu_admin_import_mbti(p_items) 에 300개 이하로 나눠 넣는다. 모두 초안으로 들어간다.
--
-- 대상 (현재 청라앱 화면이 읽는 원장 전용 비공개 표):
--   cheongla_private.mbti_library   16유형 + 기질 종합편 NF·NT·SJ·SP = 20문서 × 12항목
--     - 1~11항목 → type(16유형, slug=MBTI) / group(기질 종합편, slug=temperament-NF 등), audience members
--     - 12항목 '원장 상담 가이드' → operation(slug=유형 또는 NF 등), audience admin (원장 전용으로 분리)
--   cheongla_private.mbti_articles  소개 2 · 여섯 그룹 1 · 학부모 5 = 8문서
--     - intro_learning·intro_letter → introduction / parent_* → parent (members)
--     - groups(여섯 그룹, 원문에 '원장용 참고 자료' 명시) → group six-groups, audience admin
-- 문서 JSON(title, frontmatter, source{filename,sha256,pages}, curriculum, sections[{id,title,body}] 등)은 그대로 둔다.
-- 휴지통(archived_at)·영구삭제(purged_at)된 문서와 항목은 내보내지 않는다.
--
-- 제외 (개인정보·은퇴 자료):
--   cheongla_mbti_preferences(학생별 MBTI), cheongla_mbti_prescriptions(학생별 처방),
--   cheongla_private.mbti_legacy_catalog(비공개 원문), 이력 테이블,
--   은퇴한 예전 표(cheongla_mbti_guides·introductions·learning_articles·operation_references) — 현행 화면이 쓰지 않음
-- 전체 공개(public) 여부는 원장이 Edu 에서 게시할 때 정한다.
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
  'kind', kind, 'slug', slug, 'title', left(title, 200), 'content', content, 'audience', audience,
  'sort_order', sort_order, 'source', 'cheongla', 'source_ref', source_ref) order by kind, sort_order, slug), '[]'::jsonb)
from items;

-- 개수 대조 (내보내기 전, 같은 SQL Editor 에서 실행):
-- select
--   (select count(*) from cheongla_private.mbti_library where archived_at is null and purged_at is null) library_docs,
--   (select count(*) from cheongla_private.mbti_library l, jsonb_array_elements(l.content->'sections') s
--     where l.archived_at is null and l.purged_at is null and s->>'archived_at' is null and s->>'purged_at' is null) library_sections,
--   (select count(*) from cheongla_private.mbti_articles where archived_at is null and purged_at is null) article_docs,
--   (select count(*) from cheongla_private.mbti_articles a, jsonb_array_elements(a.content->'sections') s
--     where a.archived_at is null and a.purged_at is null and s->>'archived_at' is null and s->>'purged_at' is null) article_sections;
-- 기대값(2026-11 배포 기록): 문서 20 / 항목 240, 문서 8 / 항목 54 — 다르면 휴지통 처리분인지 확인
