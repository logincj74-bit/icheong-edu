-- Storage 첨부파일 목록(읽기 전용, JSON). 내려받은 백업 폴더와 scripts/storage-backup-verify.mjs 로 대조한다.
-- 파일 내용은 DB 에 없으므로 크기와 eTag(단일 업로드면 MD5)만 기록한다. 파일 이름 외 개인정보는 출력하지 않는다.
select coalesce(jsonb_agg(jsonb_build_object('bucket', bucket_id, 'name', name,
  'size', (metadata->>'size')::bigint, 'etag', trim(both '"' from metadata->>'eTag'), 'mimetype', metadata->>'mimetype') order by bucket_id, name), '[]'::jsonb)
from storage.objects where bucket_id in ('edu-materials');
