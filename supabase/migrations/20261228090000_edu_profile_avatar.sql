-- 프로필 사진 칸 (원장 요청 2026-12-21: 이청Trip처럼 사진·이름 프로필).
-- 사진은 기기에서 256px JPEG로 줄인 data URL로 본인 행에만 저장한다(기존 own_rows RLS 그대로).
-- 저장소 버킷·공개 URL을 만들지 않는다. 기존 행·이름은 바꾸지 않는다.
-- 롤백 SQL: alter table public.edu_profiles drop column avatar_data;
begin;
alter table public.edu_profiles
  add column if not exists avatar_data text
  check (avatar_data is null or (char_length(avatar_data) <= 200000
    and avatar_data ~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$'));
comment on column public.edu_profiles.avatar_data is '프로필 사진(본인만 읽음, 256px 이하 data URL)';
commit;
