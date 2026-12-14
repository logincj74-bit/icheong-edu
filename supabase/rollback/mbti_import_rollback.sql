-- MBTI 이전 되돌리기 (Edu SQL Editor, 원장 승인 후). 학원 원문이 들어간 초안만 대상으로 하며 다른 MBTI·회원 데이터는 건드리지 않는다.
-- 대상: source 가 cheongla·cheongjae 이고, 가져온 뒤 아무도 고치거나 게시하지 않은 초안(version = 1, state = 'draft').
--       원장이 수정·게시한 콘텐츠는 대상에서 빠진다(0단계에서 따로 보여 준다).
-- 0단계(미리보기)만 먼저 실행해 개수를 확인한다.

-- 0. 미리보기
select source, state, version > 1 as edited, count(*) from public.edu_mbti_contents
where source in ('cheongla', 'cheongjae') group by 1, 2, 3 order by 1, 2, 3;

-- 1. 숨기기(휴지통, 되돌릴 수 있음): 원장 화면 휴지통에서 복원 가능. 이력에 trash 를 남긴다.
begin;
with t as (
  update public.edu_mbti_contents set state = 'trashed', version = version + 1, updated_at = now()
  where source in ('cheongla', 'cheongjae') and state = 'draft' and version = 1
  returning *)
insert into public.edu_mbti_content_history(content_id, action, actor_id, after_row)
select id, 'trash', null, to_jsonb(t) from t;
commit;

-- 2. 다시 가져오려면(선택, 영구삭제 — 원장 별도 승인): 가져오기는 source_ref 가 이미 있으면 휴지통 행이어도 skipped 로 본다.
--    1단계에서 휴지통으로 옮긴 행(version = 2, 마지막 이력이 actor 없는 trash)만 지운다.
-- begin;
-- delete from public.edu_mbti_content_history h using public.edu_mbti_contents c
--   where h.content_id = c.id and c.source in ('cheongla', 'cheongjae') and c.state = 'trashed' and c.version = 2
--     and not exists (select 1 from public.edu_mbti_content_history x where x.content_id = c.id and x.actor_id is not null and x.action <> 'import');
-- delete from public.edu_mbti_contents c
--   where c.source in ('cheongla', 'cheongjae') and c.state = 'trashed' and c.version = 2
--     and not exists (select 1 from public.edu_mbti_content_history x where x.content_id = c.id);
-- commit;
