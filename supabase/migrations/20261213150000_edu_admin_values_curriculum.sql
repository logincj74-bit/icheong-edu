-- 관리자 목록 values 에 체제·과목·지표 제공 (관리자 수정 화면의 체제별 입력 제한 표시용)
--
-- 전제: main 31c7f2b (20261213090000_edu_curriculum_2028 까지 운영 적용됨). 기존 마이그레이션은 다시 실행하지 않는다.
-- 테이블·권한·RLS 변경 없음. 관리자 함수 2개만 교체 (create or replace, 실행 권한 유지).
--
-- 1. edu_admin_list_records (일반 목록만, 휴지통 목록은 그대로)
--    scores values: curriculum, subject + 기존 raw_score, standard_score, percentile, grade, elective
--    goals  values: curriculum, subject, metric, provider + 기존 target
--    exams  values: 변화 없음 (curriculum 은 이미 포함, 수정 가능)
-- 2. edu_admin_update_record
--    scores·goals 의 curriculum·subject·metric·provider 는 읽기 전용. 현재 값과 같으면 무시하고,
--    다르면 22023 readonly_field. 목록 values 를 그대로 돌려보내도 동작한다.
--    goals 에 target 없이 읽기 전용 칸만 보내도 target 이 지워지지 않도록 수정.
--    응답 values 에도 같은 읽기 전용 칸을 포함.
--
-- 운영 적용 전 확인 (읽기 전용, 1 이어야 함):
--   select count(*) from information_schema.columns
--     where table_schema = 'public' and table_name = 'edu_scores' and column_name = 'curriculum';
-- 되돌리기: 20261213090000_edu_curriculum_2028.sql 의 두 함수 정의를 다시 실행.

begin;

create or replace function public.edu_admin_list_records(p_kind text, p_deleted boolean, p_limit integer, p_offset integer)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_limit  integer := least(greatest(coalesce(p_limit, 20), 1), 20);
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_rows   jsonb;
begin
  perform public.edu_admin_require();
  if p_kind is null or p_kind not in ('exams', 'scores', 'goals') then
    raise exception using errcode = '22023', message = 'invalid_kind';
  end if;

  if p_kind = 'exams' and not coalesce(p_deleted, false) then
    select coalesce(jsonb_agg(r order by ord), '[]') into v_rows from (
      select row_number() over (order by e.exam_date desc, e.created_at desc, e.id) ord,
        jsonb_build_object(
          'key', jsonb_build_object('id', e.id),
          'label', format('%s · %s · %s %s회', e.exam_date, e.provider, e.title, e.round_no),
          'summary', format('%s · %s학년도 · %s · 성적 %s과목', public.edu_admin_member_label(e.user_id), e.admission_year,
                            public.edu_curriculum_label(e.curriculum),
                            (select count(*) from public.edu_scores s where s.exam_id = e.id)),
          'deleted_at', null,
          'values', jsonb_build_object('curriculum', e.curriculum, 'exam_date', e.exam_date, 'provider', e.provider, 'title', e.title,
                                       'admission_year', e.admission_year, 'round_no', e.round_no)) r
      from public.edu_exams e
      order by e.exam_date desc, e.created_at desc, e.id
      limit v_limit + 1 offset v_offset) x;
  elsif p_kind = 'exams' then
    select coalesce(jsonb_agg(r order by ord), '[]') into v_rows from (
      select row_number() over (order by t.deleted_at desc, t.trash_id) ord,
        jsonb_build_object(
          'key', jsonb_build_object('trash_id', t.trash_id),
          'label', format('%s · %s · %s %s회', t.exam_date, t.provider, t.title, t.round_no),
          'summary', format('%s · %s학년도 · %s · 함께 옮긴 성적 %s과목', public.edu_admin_member_label(t.user_id),
                            t.admission_year, public.edu_curriculum_label(t.curriculum),
                            (select count(*) from public.edu_scores_trash s where s.exam_trash_id = t.trash_id)),
          'deleted_at', t.deleted_at) r
      from public.edu_exams_trash t
      order by t.deleted_at desc, t.trash_id
      limit v_limit + 1 offset v_offset) x;
  elsif p_kind = 'scores' and not coalesce(p_deleted, false) then
    select coalesce(jsonb_agg(r order by ord), '[]') into v_rows from (
      select row_number() over (order by e.exam_date desc, e.id, s.subject) ord,
        jsonb_build_object(
          'key', jsonb_build_object('exam_id', s.exam_id, 'subject', s.subject),
          'label', format('%s%s · %s %s %s', s.subject, coalesce(' (' || s.elective || ')', ''),
                          e.exam_date, e.provider, e.title),
          'summary', format('%s · 원점수 %s · 표준점수 %s · 백분위 %s · 등급 %s',
                            public.edu_admin_member_label(s.user_id), public.edu_admin_num(s.raw_score),
                            public.edu_admin_num(s.standard_score), public.edu_admin_num(s.percentile),
                            public.edu_admin_num(s.grade)),
          'deleted_at', null,
          'values', jsonb_build_object('curriculum', s.curriculum, 'subject', s.subject,
                                       'raw_score', s.raw_score, 'standard_score', s.standard_score,
                                       'percentile', s.percentile, 'grade', s.grade, 'elective', s.elective)) r
      from public.edu_scores s join public.edu_exams e on e.id = s.exam_id
      order by e.exam_date desc, e.id, s.subject
      limit v_limit + 1 offset v_offset) x;
  elsif p_kind = 'scores' then
    select coalesce(jsonb_agg(r order by ord), '[]') into v_rows from (
      select row_number() over (order by s.deleted_at desc, s.trash_id) ord,
        jsonb_build_object(
          'key', jsonb_build_object('trash_id', s.trash_id),
          'label', format('%s%s · %s', s.subject, coalesce(' (' || s.elective || ')', ''),
                          coalesce(format('%s %s %s', e.exam_date, e.provider, e.title),
                                   format('%s %s %s', et.exam_date, et.provider, et.title),
                                   '시험 정보 없음')),
          'summary', format('%s · 원점수 %s · 표준점수 %s · 백분위 %s · 등급 %s · %s',
                            public.edu_admin_member_label(s.user_id), public.edu_admin_num(s.raw_score),
                            public.edu_admin_num(s.standard_score), public.edu_admin_num(s.percentile),
                            public.edu_admin_num(s.grade),
                            case when s.exam_trash_id is not null then '시험과 함께 이동 (시험 복원 시 함께 복원)'
                                 when e.id is null then '연결 시험 없음 (시험 복원 후 복원 가능)'
                                 else '개별 이동' end),
          'deleted_at', s.deleted_at) r
      from public.edu_scores_trash s
      left join public.edu_exams e on e.id = s.exam_id
      left join public.edu_exams_trash et on et.id = s.exam_id
      order by s.deleted_at desc, s.trash_id
      limit v_limit + 1 offset v_offset) x;
  elsif p_kind = 'goals' and not coalesce(p_deleted, false) then
    select coalesce(jsonb_agg(r order by ord), '[]') into v_rows from (
      select row_number() over (order by g.updated_at desc, g.id) ord,
        jsonb_build_object(
          'key', jsonb_build_object('id', g.id),
          'label', format('%s %s · %s', g.subject, g.metric, coalesce(nullif(g.provider, ''), '전체 기관')),
          'summary', format('%s · %s · 목표 %s', public.edu_admin_member_label(g.user_id), public.edu_curriculum_label(g.curriculum), g.target),
          'deleted_at', null,
          'values', jsonb_build_object('curriculum', g.curriculum, 'subject', g.subject, 'metric', g.metric,
                                       'provider', g.provider, 'target', g.target)) r
      from public.edu_score_goals g
      order by g.updated_at desc, g.id
      limit v_limit + 1 offset v_offset) x;
  else
    select coalesce(jsonb_agg(r order by ord), '[]') into v_rows from (
      select row_number() over (order by t.deleted_at desc, t.trash_id) ord,
        jsonb_build_object(
          'key', jsonb_build_object('trash_id', t.trash_id),
          'label', format('%s %s · %s', t.subject, t.metric, coalesce(nullif(t.provider, ''), '전체 기관')),
          'summary', format('%s · %s · 목표 %s', public.edu_admin_member_label(t.user_id), public.edu_curriculum_label(t.curriculum), t.target),
          'deleted_at', t.deleted_at) r
      from public.edu_score_goals_trash t
      order by t.deleted_at desc, t.trash_id
      limit v_limit + 1 offset v_offset) x;
  end if;

  return jsonb_build_object(
    'records', coalesce((select jsonb_agg(v) from jsonb_array_elements(v_rows) with ordinality a(v, n)
                         where n <= v_limit), '[]'::jsonb),
    'has_more', jsonb_array_length(v_rows) > v_limit);
end;
$$;

create or replace function public.edu_admin_update_record(p_kind text, p_key jsonb, p_values jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_admin   uuid := public.edu_admin_require();
  v_id      uuid;
  v_allowed text[];
  v_bad     text;
  v_rec     jsonb;
  v_cur     jsonb;
begin
  if p_kind is null or p_kind not in ('exams', 'scores', 'goals') then
    raise exception using errcode = '22023', message = 'invalid_kind';
  end if;
  if p_key is null or jsonb_typeof(p_key) <> 'object' or p_values is null or jsonb_typeof(p_values) <> 'object'
     or p_values = '{}'::jsonb then
    raise exception using errcode = '22023', message = 'invalid_key';
  end if;
  v_allowed := case p_kind
    when 'exams'  then array['curriculum', 'exam_date', 'provider', 'title', 'admission_year', 'round_no']
    when 'scores' then array['curriculum', 'subject', 'raw_score', 'standard_score', 'percentile', 'grade', 'elective']
    else array['curriculum', 'subject', 'metric', 'provider', 'target'] end;
  select k into v_bad from jsonb_object_keys(p_values) k where k <> all (v_allowed) limit 1;
  if v_bad is not null then
    raise exception using errcode = '22023', message = 'invalid_field', detail = v_bad;
  end if;

  -- 목록 values 를 그대로 돌려보내도 되도록 읽기 전용 칸(curriculum·subject·metric·provider)은 현재 값과 같을 때만 허용
  if p_kind = 'scores' then
    v_id := public.edu_admin_key_uuid(p_key, 'exam_id');
    select jsonb_build_object('curriculum', curriculum, 'subject', subject) into v_cur
      from public.edu_scores where exam_id = v_id and subject = p_key ->> 'subject';
  elsif p_kind = 'goals' then
    v_id := public.edu_admin_key_uuid(p_key, 'id');
    select jsonb_build_object('curriculum', curriculum, 'subject', subject, 'metric', metric, 'provider', provider)
      into v_cur from public.edu_score_goals where id = v_id;
  end if;
  if p_kind <> 'exams' then
    if v_cur is null then raise exception using errcode = 'P0002', message = 'not_found'; end if;
    select k into v_bad from jsonb_object_keys(v_cur) k
      where p_values ? k and p_values -> k is distinct from v_cur -> k limit 1;
    if v_bad is not null then
      raise exception using errcode = '22023', message = 'readonly_field', detail = v_bad,
        hint = '체제·과목·지표·기관은 수정할 수 없습니다.';
    end if;
  end if;

  if p_kind = 'exams' then
    v_id := public.edu_admin_key_uuid(p_key, 'id');
    update public.edu_exams set
      curriculum     = case when p_values ? 'curriculum' then p_values ->> 'curriculum' else curriculum end,
      exam_date      = case when p_values ? 'exam_date' then (p_values ->> 'exam_date')::date else exam_date end,
      provider       = case when p_values ? 'provider' then btrim(p_values ->> 'provider') else provider end,
      title          = case when p_values ? 'title' then btrim(p_values ->> 'title') else title end,
      admission_year = case when p_values ? 'admission_year' then (p_values ->> 'admission_year')::integer
                            else admission_year end,
      round_no       = case when p_values ? 'round_no' then (p_values ->> 'round_no')::integer else round_no end
    where id = v_id
    returning jsonb_build_object('curriculum', curriculum, 'exam_date', exam_date, 'provider', provider, 'title', title,
                                 'admission_year', admission_year, 'round_no', round_no) into v_rec;
  elsif p_kind = 'scores' then
    v_id := public.edu_admin_key_uuid(p_key, 'exam_id');
    update public.edu_scores set
      raw_score      = case when p_values ? 'raw_score' then (p_values ->> 'raw_score')::numeric else raw_score end,
      standard_score = case when p_values ? 'standard_score' then (p_values ->> 'standard_score')::numeric
                            else standard_score end,
      percentile     = case when p_values ? 'percentile' then (p_values ->> 'percentile')::numeric else percentile end,
      grade          = case when p_values ? 'grade' then (p_values ->> 'grade')::integer else grade end,
      elective       = case when p_values ? 'elective' then nullif(btrim(p_values ->> 'elective'), '') else elective end
    where exam_id = v_id and subject = p_key ->> 'subject'
    returning jsonb_build_object('curriculum', curriculum, 'subject', subject, 'raw_score', raw_score, 'standard_score', standard_score, 'percentile', percentile,
                                 'grade', grade, 'elective', elective) into v_rec;
  else
    v_id := public.edu_admin_key_uuid(p_key, 'id');
    update public.edu_score_goals
      set target = case when p_values ? 'target' then (p_values ->> 'target')::numeric else target end
    where id = v_id
    returning jsonb_build_object('curriculum', curriculum, 'subject', subject, 'metric', metric, 'provider', provider,
                                 'target', target) into v_rec;
  end if;

  if v_rec is null then raise exception using errcode = 'P0002', message = 'not_found'; end if;
  return jsonb_build_object('status', 'ok', 'values', v_rec);
exception
  when invalid_text_representation or invalid_datetime_format or datetime_field_overflow
       or numeric_value_out_of_range then
    raise exception using errcode = '22023', message = 'invalid_value', detail = sqlerrm;
end;
$$;

commit;
