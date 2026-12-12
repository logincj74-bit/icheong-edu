-- edu_score_goals: 다음 시험 목표 (과목 × 지표 × 시행기관, 본인만)
--
-- 전제: 기준선 + elective + delete_my_account 상태 (main 9e78dd2).
-- 운영 적용은 원장 승인 후. 적용 전 확인 (읽기 전용, 0 이어야 함):
--   select count(*) from pg_class where relname = 'edu_score_goals';
-- 되돌리기 (저장된 목표는 사라짐):
--   drop table public.edu_score_goals; drop function public.edu_score_goals_touch();
--
-- 규칙
-- - 목표 하나 = (user_id, subject, metric, provider) 한 행. 같은 조합은 하나만 (upsert 대상).
-- - provider = ''  : 전체 기관 목표. provider = '대성 더 프리미엄' 등 : 그 기관 목표. 둘은 따로 저장된다.
-- - 목표 없음(미입력)은 행이 없는 것. target 은 null 불가, 0 은 저장 가능 → 0과 미입력이 구분된다.
-- - 범위는 edu_scores 와 같다: 모든 지표 0 이상, 백분위 0~100, 등급 1~9 정수.
-- - 회원 탈퇴 시 auth.users ON DELETE CASCADE 로 함께 삭제된다 (delete_my_account 의 남은 행 확인 대상).

begin;

create table public.edu_score_goals (
  id         uuid        not null default gen_random_uuid(),
  user_id    uuid        not null,
  subject    text        not null,
  metric     text        not null,
  provider   text        not null default '',
  target     numeric     not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint edu_score_goals_pkey primary key (id),
  constraint edu_score_goals_user_id_fkey foreign key (user_id)
    references auth.users(id) on delete cascade,
  constraint edu_score_goals_user_subject_metric_provider_key
    unique (user_id, subject, metric, provider),
  constraint edu_score_goals_subject_check
    check (char_length(subject) between 1 and 40 and subject = btrim(subject)),
  constraint edu_score_goals_metric_check
    check (metric in ('raw_score', 'standard_score', 'percentile', 'grade')),
  constraint edu_score_goals_provider_check
    check (char_length(provider) <= 80 and provider = btrim(provider)),
  constraint edu_score_goals_target_check check (target >= 0),
  constraint edu_score_goals_percentile_check
    check (metric <> 'percentile' or target <= 100),
  constraint edu_score_goals_grade_check
    check (metric <> 'grade' or (target between 1 and 9 and target = trunc(target)))
);

comment on table public.edu_score_goals is
  '다음 시험 목표. provider 빈 문자열 = 전체 기관. 목표 없음은 행 없음.';

-- 수정 시각 자동 갱신
create function public.edu_score_goals_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
revoke all on function public.edu_score_goals_touch() from public, anon, authenticated;
create trigger edu_score_goals_touch before update on public.edu_score_goals
  for each row execute function public.edu_score_goals_touch();

alter table public.edu_score_goals enable row level security;
create policy own_rows on public.edu_score_goals as permissive for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

revoke all on public.edu_score_goals from public, anon, authenticated, service_role;
grant select, insert, update, delete on public.edu_score_goals to authenticated;
grant select, insert, update, delete, truncate, references, trigger
  on public.edu_score_goals to service_role;

commit;
