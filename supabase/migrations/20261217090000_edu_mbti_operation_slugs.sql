-- MBTI 원장 운영 참고(operation)의 slug 에 기질 종합편 코드(NF·NT·SJ·SP) 허용
--
-- 전제: 20261216110000_edu_mbti_contents 적용 후 (운영 적용 완료). 기존 마이그레이션은 다시 실행하지 않는다.
-- 이유: 청라 현행 학습법 문서 20개(16유형 + 기질 종합편 4개)의 12번 항목 '원장 상담 가이드'를
--       원장 전용 operation 으로 분리해 가져온다. 기질 종합편의 operation slug 가 NF 등 두 글자이기 때문.
-- type 은 계속 MBTI 4글자만 허용. 기존 행에 영향 없음(허용 범위만 넓어짐).
--
-- 되돌리기 (NF·NT·SJ·SP operation 행이 있으면 먼저 정리해야 함):
--   alter table public.edu_mbti_contents drop constraint edu_mbti_contents_type_slug_check,
--     add constraint edu_mbti_contents_type_slug_check check (kind not in ('type', 'operation') or slug ~ '^[IE][NS][TF][JP]$');

begin;
alter table public.edu_mbti_contents
  drop constraint edu_mbti_contents_type_slug_check,
  add constraint edu_mbti_contents_type_slug_check check (
    (kind <> 'type' or slug ~ '^[IE][NS][TF][JP]$')
    and (kind <> 'operation' or slug ~ '^[IE][NS][TF][JP]$' or slug in ('NF', 'NT', 'SJ', 'SP')));
commit;
