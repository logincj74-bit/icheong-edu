-- 주간 브리핑 자동화 수신: 요청 기록·재시도·수동 가져오기, 출처 발표일·확인일·자료 구분
--
-- 전제: 20261217100000_edu_admissions_import 적용 후. 기존 마이그레이션은 다시 실행하지 않는다.
-- 규격: docs/BRIEFING_AUTOMATION.md. 기존 edu_ingest_briefing_draft(초안 전용·원장 작업분 locked)를 그대로 재사용한다.
--
-- 설계
-- 1. edu_briefing_check 교체(같은 서명): source_links 항목에 publisher·announced_on·verified_at·
--    change_type(new/changed/correction/reference)·note 를 선택으로 허용하고 형식을 검사한다. 기존 항목(title·url)은 그대로 통과.
-- 2. edu_briefing_ingest_log: 자동화 요청 기록. request_id(자동화가 정하는 고유값) 별 1행.
--    결과·오류 코드·시도 횟수·payload 해시만 저장하고 본문은 저장하지 않는다. 클라이언트 직접 접근 없음.
-- 3. edu_briefing_ingest_run(내부): 같은 request_id·같은 내용이면 이전 결과를 그대로 돌려준다(replayed, 중복 없음).
--    같은 request_id 에 다른 내용이면 request_id_reused 실패. 이전 실패는 다시 시도(attempts + 1).
--    등록 실패는 예외 대신 failed 로 기록하고 돌려준다(기록은 남고 브리핑 변경은 되돌려진다).
-- 4. 호출 경로
--    edu_ingest_briefing(request_id, payload)       service_role 전용 → Edge Function edu-briefing-ingest 가 호출
--    edu_admin_ingest_briefing(request_id, payload) 원장 전용 → 자동화가 서버 호출을 못 할 때 원장이 결과 JSON 을 붙여 넣는 수동 경로
--    edu_admin_list_ingest_log(limit, offset)       원장 전용 → 수신 기록 확인
--    결과는 언제나 비공개 초안. 게시는 원장이 edu_admin_briefing_action 으로 한다.
--
-- 되돌리기:
--   drop function public.edu_ingest_briefing(text, jsonb), public.edu_admin_ingest_briefing(text, jsonb),
--     public.edu_admin_list_ingest_log(integer, integer), public.edu_briefing_ingest_run(text, jsonb, text);
--   drop table public.edu_briefing_ingest_log;
--   (edu_briefing_check 는 20261216090000 의 정의로 다시 만들면 된다. 새 선택 항목이 든 기존 브리핑은 그대로 남는다.)

begin;

create or replace function public.edu_briefing_check(v jsonb) returns void
language plpgsql immutable set search_path = '' as $$
declare l jsonb; u jsonb;
begin
  perform public.edu_require_keys(v, array['week_start', 'title', 'body', 'source_links', 'admission_year', 'universities']);
  if v->>'week_start' is null or extract(isodow from (v->>'week_start')::date) <> 1 then
    raise exception using errcode = '23514', message = 'week_start_monday', hint = '주간 브리핑 날짜는 월요일이어야 합니다.';
  end if;
  if char_length(btrim(coalesce(v->>'title', ''))) not between 1 and 120 then
    raise exception using errcode = '23514', message = 'title_length';
  end if;
  if coalesce(v->>'body', '') !~ '\S' or char_length(v->>'body') > 20000 then
    raise exception using errcode = '23514', message = 'body_length';
  end if;
  if v ? 'source_links' then
    if jsonb_typeof(v->'source_links') <> 'array' or jsonb_array_length(v->'source_links') > 30 then
      raise exception using errcode = '23514', message = 'invalid_source_links';
    end if;
    for l in select value from jsonb_array_elements(v->'source_links') loop
      if jsonb_typeof(l) <> 'object' or coalesce(l->>'url', '') !~ '^https://' or char_length(l->>'url') > 2000
         or char_length(btrim(coalesce(l->>'title', ''))) not between 1 and 200 then
        raise exception using errcode = '23514', message = 'invalid_source_links', hint = '출처는 제목과 https 주소가 필요합니다.';
      end if;
      -- 선택 항목: 발행 기관·발표일·확인일·자료 구분(new 신규 / changed 변경 / correction 정정 / reference 참고)·메모
      if exists (select 1 from jsonb_object_keys(l) k
                 where k not in ('title', 'url', 'publisher', 'announced_on', 'verified_at', 'change_type', 'note'))
         or (l ? 'publisher' and l->>'publisher' is not null
             and l->>'publisher' not in ('university', 'kcue', 'moe', 'adiga', 'kice', 'other'))
         or (l ? 'change_type' and l->>'change_type' is not null
             and l->>'change_type' not in ('new', 'changed', 'correction', 'reference'))
         or char_length(coalesce(l->>'note', '')) > 500 then
        raise exception using errcode = '23514', message = 'invalid_source_links',
          hint = '출처 항목은 title·url·publisher·announced_on·verified_at·change_type·note 만 쓸 수 있습니다.';
      end if;
      perform (l->>'announced_on')::date, (l->>'verified_at')::timestamptz;
    end loop;
  end if;
  perform (v->>'admission_year')::integer;
  if v ? 'universities' and v->'universities' <> 'null'::jsonb then
    if jsonb_typeof(v->'universities') <> 'array' or jsonb_array_length(v->'universities') > 30 then
      raise exception using errcode = '23514', message = 'invalid_universities';
    end if;
    for u in select value from jsonb_array_elements(v->'universities') loop
      if jsonb_typeof(u) <> 'string' or char_length(btrim(u #>> '{}')) not between 1 and 80 then
        raise exception using errcode = '23514', message = 'invalid_universities';
      end if;
    end loop;
  end if;
exception when invalid_datetime_format or datetime_field_overflow or invalid_text_representation then
  raise exception using errcode = '22023', message = 'invalid_value';
end;
$$;

create table public.edu_briefing_ingest_log (
  id            uuid        not null default gen_random_uuid(),
  request_id    text        not null,
  channel       text        not null,
  week_start    date,
  status        text        not null,
  briefing_id   uuid,
  error_code    text,
  error_message text,
  payload_hash  text        not null,
  attempts      integer     not null default 1,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint edu_briefing_ingest_log_pkey primary key (id),
  constraint edu_briefing_ingest_log_request_key unique (request_id),
  constraint edu_briefing_ingest_log_request_check check (request_id ~ '^[A-Za-z0-9._:-]{8,100}$'),
  constraint edu_briefing_ingest_log_channel_check check (channel in ('edge', 'manual')),
  constraint edu_briefing_ingest_log_status_check check (status in ('created', 'updated', 'unchanged', 'locked', 'failed')),
  constraint edu_briefing_ingest_log_error_check check (error_message is null or char_length(error_message) <= 500),
  constraint edu_briefing_ingest_log_attempts_check check (attempts >= 1)
);
create index edu_briefing_ingest_log_recent_idx on public.edu_briefing_ingest_log (updated_at desc);
alter table public.edu_briefing_ingest_log enable row level security;
revoke all on public.edu_briefing_ingest_log from public, anon, authenticated, service_role;
grant select, insert, update, delete, truncate, references, trigger on public.edu_briefing_ingest_log to service_role;

create function public.edu_briefing_ingest_run(p_request_id text, p_payload jsonb, p_channel text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_hash text := encode(sha256(convert_to(coalesce(p_payload::text, ''), 'UTF8')), 'hex');
  g      public.edu_briefing_ingest_log%rowtype;
  r      jsonb;
  v_code text;
  v_msg  text;
  v_week date;
begin
  if p_request_id is null or p_request_id !~ '^[A-Za-z0-9._:-]{8,100}$' then
    raise exception using errcode = '22023', message = 'invalid_request_id', hint = 'request_id 는 영문·숫자·._:- 8~100자입니다.';
  end if;
  perform pg_advisory_xact_lock(hashtext('edu_briefing_ingest'), hashtext(p_request_id));
  select * into g from public.edu_briefing_ingest_log where request_id = p_request_id for update;
  if found and g.payload_hash <> v_hash then
    return jsonb_build_object('status', 'failed', 'code', 'request_id_reused', 'request_id', p_request_id,
                              'message', '같은 request_id 로 다른 내용이 왔습니다. 새 request_id 를 쓰세요.');
  end if;
  if found and g.status <> 'failed' then
    return jsonb_build_object('status', g.status, 'id', g.briefing_id, 'request_id', p_request_id,
                              'attempts', g.attempts, 'replayed', true);
  end if;
  begin
    v_week := (p_payload->>'week_start')::date;
  exception when others then v_week := null;
  end;
  begin
    r := public.edu_ingest_briefing_draft(p_payload);
  exception when others then
    get stacked diagnostics v_code = returned_sqlstate, v_msg = message_text;
    r := jsonb_build_object('status', 'failed', 'code', v_code, 'message', left(v_msg, 500));
  end;
  insert into public.edu_briefing_ingest_log as l (request_id, channel, week_start, status, briefing_id, error_code, error_message, payload_hash)
    values (p_request_id, p_channel, v_week, r->>'status', (r->>'id')::uuid, r->>'code', r->>'message', v_hash)
  on conflict (request_id) do update set channel = excluded.channel, week_start = excluded.week_start, status = excluded.status,
    briefing_id = excluded.briefing_id, error_code = excluded.error_code, error_message = excluded.error_message,
    attempts = l.attempts + 1, updated_at = now()
  returning * into g;
  return r || jsonb_build_object('request_id', p_request_id, 'attempts', g.attempts, 'replayed', false);
end;
$$;
revoke all on function public.edu_briefing_ingest_run(text, jsonb, text) from public, anon, authenticated, service_role;

create function public.edu_ingest_briefing(p_request_id text, p_payload jsonb) returns jsonb
language sql security definer set search_path = '' as $$
  select public.edu_briefing_ingest_run(p_request_id, p_payload, 'edge')
$$;

create function public.edu_admin_ingest_briefing(p_request_id text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.edu_admin_require();
  return public.edu_briefing_ingest_run(p_request_id, p_payload, 'manual');
end;
$$;

create function public.edu_admin_list_ingest_log(p_limit integer, p_offset integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 100);
  v_rows  jsonb;
begin
  perform public.edu_admin_require();
  select jsonb_agg(r order by ord) into v_rows from (
    select row_number() over (order by g.updated_at desc, g.id) ord, jsonb_build_object('request_id', g.request_id,
      'channel', g.channel, 'week_start', g.week_start, 'status', g.status, 'briefing_id', g.briefing_id,
      'error_code', g.error_code, 'error_message', g.error_message, 'attempts', g.attempts,
      'created_at', g.created_at, 'updated_at', g.updated_at) r
    from public.edu_briefing_ingest_log g
    order by g.updated_at desc, g.id
    limit v_limit + 1 offset greatest(coalesce(p_offset, 0), 0)) x;
  return public.edu_page(v_rows, v_limit);
end;
$$;

revoke all on function public.edu_ingest_briefing(text, jsonb), public.edu_admin_ingest_briefing(text, jsonb),
  public.edu_admin_list_ingest_log(integer, integer) from public, anon, authenticated;
grant execute on function public.edu_ingest_briefing(text, jsonb) to service_role;
grant execute on function public.edu_admin_ingest_briefing(text, jsonb), public.edu_admin_list_ingest_log(integer, integer) to authenticated;

commit;
