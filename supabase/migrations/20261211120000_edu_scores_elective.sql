-- edu_scores.elective: 선택과목명 (예: 생활과 윤리, 일본어Ⅰ, 한문Ⅰ)
--
-- 전제: 20261211000000_edu_baseline.sql 상태 (운영 2026-12-11 조회 결과와 같음).
-- 운영 적용은 원장 승인 후. 적용 전 아래 '적용 전 확인'을 먼저 실행한다.
--
-- 설계
-- - subject 값('국어', '수학', '영어', '한국사', '탐구 1', '탐구 2', '제2외국어·한문')은 영역 칸으로 그대로 둔다.
--   기본키 (exam_id, subject)와 기존 화면 코드가 바뀌지 않는다.
-- - elective 는 빈값 허용, 기본값 없음. 기존 성적 행은 elective = null 로 그대로 보존된다.
--   (PostgreSQL 11+ 에서 기본값 없는 컬럼 추가는 테이블을 다시 쓰지 않는다.)
-- - 선택과목명 앞뒤 공백 금지, 1~40자.
-- - 영어·한국사는 선택과목이 없으므로 elective 를 넣을 수 없다.
-- - 같은 시험에서 '탐구 1'과 '탐구 2'의 선택과목이 같으면 거부한다.
--   띄어쓰기만 다른 이름('생활과 윤리' / '생활과윤리')도 같은 과목으로 본다.
-- - RLS 정책과 권한은 테이블 단위라 새 컬럼에도 그대로 적용된다. 정책 변경 없음.
-- - 학년도별 선택과목 목록(2028학년도 통합사회·통합과학 등)은 공식 원문 확인 후 별도 작업.
--
-- 적용 전 확인 (운영, 읽기 전용): 0이 나와야 한다.
--   select count(*) from information_schema.columns
--    where table_schema = 'public' and table_name = 'edu_scores' and column_name = 'elective';
--
-- 되돌리기 (필요 시, 입력된 선택과목명은 사라짐):
--   begin;
--   drop index public.edu_scores_inquiry_elective_uniq;
--   alter table public.edu_scores drop column elective;
--   commit;

begin;

alter table public.edu_scores
  add column elective text;

alter table public.edu_scores
  add constraint edu_scores_elective_check
    check (elective is null
           or (char_length(elective) between 1 and 40 and elective = btrim(elective))),
  add constraint edu_scores_elective_subject_check
    check (elective is null or subject not in ('영어', '한국사'));

comment on column public.edu_scores.elective is
  '선택과목명. 영어·한국사는 null. 같은 시험의 탐구 1·2는 서로 다른 과목이어야 함.';

-- 같은 시험(exam_id)의 탐구 1·2 행 사이에서 선택과목명 중복 차단.
-- exam_id 는 한 사용자 소유이므로 다른 계정의 기록과는 서로 영향을 주지 않는다.
create unique index edu_scores_inquiry_elective_uniq
  on public.edu_scores using btree (exam_id, (regexp_replace(elective, '\s', '', 'g')))
  where subject in ('탐구 1', '탐구 2') and elective is not null;

commit;
