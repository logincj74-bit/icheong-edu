-- 청라 MBTI 원본 개수 (읽기 전용). 청라 SQL Editor 에서 실행하고 결과(jsonb 1개)를 cheongla-counts.json 으로 저장한다.
-- 휴지통(archived_at)·영구삭제(purged_at) 문서와 항목은 세지 않는다(내보내기 SQL 과 같은 기준).
select jsonb_build_object(
  'library_docs', (select count(*) from cheongla_private.mbti_library where archived_at is null and purged_at is null and content is not null),
  'library_sections', (select count(*) from cheongla_private.mbti_library l, jsonb_array_elements(l.content->'sections') s
    where l.archived_at is null and l.purged_at is null and s->>'archived_at' is null and s->>'purged_at' is null),
  'article_docs', (select count(*) from cheongla_private.mbti_articles where archived_at is null and purged_at is null and content is not null),
  'article_sections', (select count(*) from cheongla_private.mbti_articles a, jsonb_array_elements(a.content->'sections') s
    where a.archived_at is null and a.purged_at is null and s->>'archived_at' is null and s->>'purged_at' is null));
