-- 브리핑 보관함·주제·웹 푸시 (로컬 전용)
\set ON_ERROR_STOP 1
insert into auth.users(id) values ('00000000-0000-0000-0000-0000000000a1'), ('00000000-0000-0000-0000-0000000000a2');
insert into public.edu_briefings(week_start, title, body, published) values ('2027-02-01', '초안', '본문', false), ('2027-02-08', '공개본', '본문', true);

-- 1) 푸시 꺼진 상태에서 공개 → 발송 없음
update public.edu_briefings set published = true where title = '초안';
do $$ begin
  if (select count(*) from edu_private.push_deliveries) <> 0 or (select count(*) from net.calls) <> 0 then raise exception 'FAIL: disabled push enqueued'; end if;
end $$;
update public.edu_briefings set published = false where title = '초안';
update edu_private.push_settings set enabled = true, public_key = repeat('A', 87), private_key = repeat('B', 43);

-- 2) 구독 저장: 회원 본인
select set_config('t.draft', (select id::text from public.edu_briefings where title = '초안'), false);
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', false);
select public.edu_save_push_subscription('https://fcm.googleapis.com/fcm/send/abc', repeat('p', 87), repeat('k', 22));
do $$ begin
  if not public.edu_push_device_status('https://fcm.googleapis.com/fcm/send/abc') then raise exception 'FAIL: device status'; end if;
  begin perform public.edu_save_push_subscription('https://evil.example.com/x', repeat('p', 87), repeat('k', 22)); raise exception 'FAIL: bad endpoint';
  exception when sqlstate '22023' then null; end;
  begin perform count(*) from public.edu_push_subscriptions; raise exception 'FAIL: direct read';
  exception when insufficient_privilege then null; end;
  -- 보관함: 공개본만
  insert into public.edu_briefing_bookmarks(user_id, briefing_id) select auth.uid(), id from public.edu_briefings where title = '공개본';
  if not found then raise exception 'FAIL: published bookmark'; end if;
  begin insert into public.edu_briefing_bookmarks(user_id, briefing_id) values (auth.uid(), current_setting('t.draft')::uuid);
    raise exception 'FAIL: draft bookmark';
  exception when insufficient_privilege then null; end;
  if (select count(*) from public.edu_briefing_bookmarks) <> 1 then raise exception 'FAIL: own bookmark'; end if;
  begin perform public.edu_admin_set_briefing_topics(current_setting('t.draft')::uuid, array['정시']);
    raise exception 'FAIL: non-admin topics';
  exception when others then if sqlerrm like 'FAIL%' then raise; end if; end;
end $$;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', false);
do $$ begin
  if (select count(*) from public.edu_briefing_bookmarks) <> 0 then raise exception 'FAIL: bookmark isolation'; end if;
  if public.edu_push_device_status('https://fcm.googleapis.com/fcm/send/abc') then raise exception 'FAIL: device isolation'; end if;
  perform public.edu_disable_push_subscription('https://fcm.googleapis.com/fcm/send/abc');
end $$;
reset role;
select set_config('request.jwt.claims', '', false);
do $$ begin
  if not (select enabled from public.edu_push_subscriptions limit 1) then raise exception 'FAIL: other user disabled'; end if;
  if has_function_privilege('anon', 'public.edu_save_push_subscription(text,text,text)', 'execute') then raise exception 'FAIL: anon save'; end if;
  if has_function_privilege('authenticated', 'public.edu_claim_push_deliveries()', 'execute') then raise exception 'FAIL: auth claim'; end if;
end $$;

-- 3) 처음 공개될 때 한 번만
update public.edu_briefings set published = true where title = '초안';
update public.edu_briefings set published = false where title = '초안';
update public.edu_briefings set published = true where title = '초안';
do $$ begin
  if (select count(*) from edu_private.push_deliveries) <> 1 then raise exception 'FAIL: deliveries %', (select count(*) from edu_private.push_deliveries); end if;
  if (select count(*) from net.calls) <> 1 then raise exception 'FAIL: wake calls'; end if;
  if (select headers->>'x-edu-webhook' from net.calls limit 1) is distinct from (select webhook_secret from edu_private.push_settings) then raise exception 'FAIL: secret header'; end if;
end $$;

-- 4) 서버 발송: 가져오기 → 410이면 구독 끄기
set role service_role;
do $$ declare b jsonb; begin
  b := public.edu_claim_push_deliveries();
  if jsonb_array_length(b) <> 1 or b->0->>'title' <> '초안' then raise exception 'FAIL: claim %', b; end if;
  perform public.edu_finish_push_delivery((b->0->>'delivery_id')::bigint, 410);
end $$;
reset role;
do $$ begin
  if (select state from edu_private.push_deliveries) <> 'cancelled' or (select enabled from public.edu_push_subscriptions) then raise exception 'FAIL: 410 handling'; end if;
  if not ((public.edu_public_search_briefings('', null, '', 20, 0)->'records'->0) ? 'topics') then raise exception 'FAIL: topics key'; end if;
end $$;
\echo OK: 브리핑 보관함·주제·푸시
