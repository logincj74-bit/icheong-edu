-- 청라 학습코칭앱 MBTI 일반 콘텐츠 내보내기 (읽기 전용, 변경 없음)
-- 실행 위치: 청라 Supabase 프로젝트 heghuzbppjzxixecuuwd 의 SQL Editor (Edu 프로젝트가 아님)
-- 결과: 1행 1열 jsonb 배열. 그대로 Edu 의 edu_admin_import_mbti(p_items) 에 넣으면 모두 초안으로 들어간다.
--
-- 포함 (보관 처리 archived_at 이 없는 행만):
--   cheongla_mbti_introductions          → kind introduction
--   cheongla_mbti_learning_articles      → category groups → kind group / parent_* → kind parent
--   cheongla_mbti_guides                 → kind type (guide jsonb 원본 그대로)
--   cheongla_mbti_operation_references   → kind operation (원장 전용 audience admin)
-- 제외 (개인정보·비공개 원문):
--   cheongla_mbti_preferences   학생별 MBTI
--   cheongla_mbti_prescriptions 학생별 학습 처방
--   cheongla_private.mbti_legacy_catalog  비공개 원문 자료 (원장 결정 전까지 이전하지 않음)
--   cheongla_private.mbti_guide_history   수정 이력 (Edu 에서 새로 시작)
-- audience 는 모두 members(로그인 회원) 로 내보낸다. 전체 공개 여부는 원장이 Edu 에서 정한다.
with items as (
  select 'introduction' kind, 'intro-' || row_number() over (order by i.title, i.id) slug, btrim(i.title) title,
         jsonb_build_object('format', 'text', 'body', i.body) content,
         (row_number() over (order by i.title, i.id))::int sort_order,
         'cheongla:introductions:' || i.id source_ref
  from public.cheongla_mbti_introductions i where i.archived_at is null
  union all
  select case when a.category = 'groups' then 'group' else 'parent' end,
         replace(a.category, '_', '-') || '-' || row_number() over (partition by a.category order by a.title, a.id),
         btrim(a.title), jsonb_build_object('format', 'text', 'body', a.body, 'category', a.category),
         (row_number() over (partition by a.category order by a.title, a.id))::int,
         'cheongla:learning_articles:' || a.id
  from public.cheongla_mbti_learning_articles a where a.archived_at is null
  union all
  select 'type', g.mbti, coalesce(nullif(btrim(g.guide->>'title'), ''), g.mbti), g.guide, 0,
         'cheongla:guides:' || g.mbti
  from public.cheongla_mbti_guides g
  union all
  select 'operation', o.mbti, o.mbti || ' 학습 운영 참고', jsonb_build_object('sections', o.sections), 0,
         'cheongla:operation_references:' || o.mbti
  from public.cheongla_mbti_operation_references o
)
select coalesce(jsonb_agg(jsonb_build_object(
  'kind', kind, 'slug', slug, 'title', left(title, 200), 'content', content,
  'audience', case when kind = 'operation' then 'admin' else 'members' end,
  'sort_order', sort_order, 'source', 'cheongla', 'source_ref', source_ref) order by kind, sort_order, slug), '[]'::jsonb)
from items;

-- 개수 대조용 (내보내기 전후 비교):
-- select (select count(*) from public.cheongla_mbti_introductions where archived_at is null) intro,
--        (select count(*) from public.cheongla_mbti_learning_articles where archived_at is null and category = 'groups') grp,
--        (select count(*) from public.cheongla_mbti_learning_articles where archived_at is null and category <> 'groups') parent,
--        (select count(*) from public.cheongla_mbti_guides) types,
--        (select count(*) from public.cheongla_mbti_operation_references) ops;
