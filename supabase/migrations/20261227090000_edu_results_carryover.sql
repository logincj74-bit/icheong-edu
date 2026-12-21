-- 입결 표에 수시이월 칸 추가 (원장 승인 2026-12-21).
-- carryover: 수시에서 정시로 이월된 인원, final_quota: 이월을 반영한 정시 최종 모집인원.
-- 기존 행·함수는 바꾸지 않는다(관리 저장 함수는 두 칸을 건드리지 않음).
-- 입결 표가 없는 이전 상태(안전장치 업그레이드 시험)에서는 아무것도 하지 않는다.
-- 롤백 SQL: alter table public.edu_admission_results drop column carryover, drop column final_quota;
begin;
do $m$ begin
  if to_regclass('public.edu_admission_results') is null then return; end if;
  alter table public.edu_admission_results
    add column if not exists carryover integer check (carryover >= 0),
    add column if not exists final_quota integer check (final_quota >= 0);
  comment on column public.edu_admission_results.carryover is '수시이월 인원(공식 발표값만)';
  comment on column public.edu_admission_results.final_quota is '수시이월 반영 정시 최종 모집인원(공식 발표값만)';
end $m$;
commit;
