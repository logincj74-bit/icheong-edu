-- Edu 에 들어온 이전 콘텐츠 지문 (읽기 전용). Edu SQL Editor 에서 실행하고 결과를 edu-manifest.json 으로 저장한다.
-- 청라 manifest 와 같은 방식으로 계산하므로 scripts/mbti-migration-verify.mjs 로 원본과 1:1 대조한다. 본문은 들어 있지 않다.
select coalesce(jsonb_agg(jsonb_build_object(
  'source', source, 'source_ref', source_ref, 'kind', kind, 'slug', slug, 'audience', audience, 'state', state, 'version', version,
  'title_sha256', encode(sha256(convert_to(title, 'UTF8')), 'hex'),
  'sections', coalesce(jsonb_array_length(case when jsonb_typeof(content->'sections') = 'array' then content->'sections' end), 0),
  'content_sha256', encode(sha256(convert_to(content::text, 'UTF8')), 'hex'),
  'section_sha256', (select coalesce(jsonb_agg(encode(sha256(convert_to(coalesce(s->>'title', '') || chr(10) || coalesce(s->>'body', ''), 'UTF8')), 'hex')
                      order by o), '[]'::jsonb)
                     from jsonb_array_elements(case when jsonb_typeof(content->'sections') = 'array' then content->'sections' else '[]' end)
                     with ordinality x(s, o)))
  order by source, source_ref), '[]'::jsonb)
from public.edu_mbti_contents where source in ('cheongla', 'cheongjae');
