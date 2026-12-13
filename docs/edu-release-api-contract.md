# Edu release API contract — frontend proposal v1

Status: **Claude agreement/implementation pending**. Main 9371b5d. No new SQL or auth changes by Work. New adapters handle PGRST202/42883/42P01/PGRST205 as “연동 준비 중”, and never substitute fixture data in production. Existing APIs below remain authoritative. This proposal is not evidence of a deployed API.

## Existing contracts reused

- Auth/admin/SSO/notices/scores/exams/goals: unchanged existing code and migration contracts.
- `edu_favorites`: select id,university,admission_year filtered user_id; upsert {user_id,university,admission_year}, onConflict `user_id,university,admission_year`; delete id+user_id. RLS own rows remains mandatory. No major/track/target columns invented.
- `edu_admission_sources`: published=true; id,university,admission_year,title,source_url,announced_on,verified_at, sorted announced_on descending, 20 per page. Frontend fallback supports year/university only; other filters explicitly unavailable.
- `edu_briefings`: published=true; title,body,week_start,source_links; week_start descending; 20 per page. Until year metadata exists, year filter is a title/body keyword filter, not an authoritative year classification.

## Proposed public RPCs for Claude

1. `edu_release_list_admissions(p_query text,p_year integer,p_region text,p_period text,p_type text,p_department text,p_limit integer,p_offset integer)`
   - empty text means no filter; period ''/early/regular. Server clamp limit1..20, offset>=0; parameterized search; published/approved only.
   - `{records:[{id,university,admission_year,title,region,department,admission_type,quota,minimum_score,essay_at,interview_at,before,after,source_url,announced_on,verified_at}],has_more:boolean}`
   - unknown fields null, quota 0 preserved. Source HTTPS, no credentials. Date/time nullable ISO; distinguish confirmed/tentative in data before extending schedule display. No inferred admissions probability.
2. `edu_release_list_content(p_kind text,p_category text,p_type text,p_limit integer,p_offset integer)`
   - kind coaching/materials; categories intro,six_groups,types,subjects,self_directed,time,focus,exam,parents; p_type '' or 16 uppercase MBTI types.
   - `{records:[{id,title,body,source_url,updated_at}],has_more:boolean}`. Plain text only; body/source provenance/content rights checked by Claude. Do not assume a six-group definition or transfer private academy records.
   - Frontend first page currently 20; pagination required before more than20 approved records per filter.

## Work not claiming complete (Claude handoff)

- Structured goal-university plans (major, selection track, target score, year, current-score mapping), university calendar API and content editing RPCs: need server design and an agreed extension. Current UI explicitly says pending; frontend does not save these fields to localStorage or pretend persistence.
- Admin member/content controls: preserve existing edu_admin_require and edu_admins UUID. Do not expose all profiles or allow email/user_metadata-based role promotion. Need separate list/update/trash/restore contracts plus version conflict test; no UI-only security.
- Course/MBTI content migration requires review and source licence. No access to other apps' auth or personal data in this PR.

## Security/error gates

Public responses only published records; private read/write must check auth.uid/RLS, unauthorized42501. Reject unknown fields22023; ranges23514; absentP0002; optimistic conflict40001. No secrets/tokens/personal data in responses, logs or fixtures. Request limit and stable pagination on server. Logout/account switch discards stale private responses. Claude owns SQL and concurrency/security tests (PostgreSQL16+17).

## Approval before activation

Claude returns implementation PR/SHA, exact response example with synthetic data, migration order, tests and rollback. Work aligns adapter and browser fixture. General ChatGPT integrates and deploys after passing checks; Work does not merge or change production DB.

## Proposed private goal-plan RPCs (frontend form prepared, disabled if absent)

- `edu_release_list_plans()` → `{records:[{id,version,university,major,admission_type,admission_year,curriculum,subject,metric,target}]}` only auth.uid rows.
- `edu_release_save_plan(p_id uuid|null,p_expected_version bigint|null,p_values jsonb)` → `{status:'ok'}`. New needs null id/version; existing must compare version. Fields above except id/version only. University/major/type 1..100 trimmed; year2027..2100; curriculum+subject+metric rules same score goals; targetgrade1..9integer/percentile0..100/other>=0, null forbidden, 0 preserved.
- `edu_release_delete_plan(p_id,p_expected_version)` → `{status:'ok'}`. Ownership and version check; atomic. Delete with account cascades and delete_my_account residual scan must include this table. Old response after logout ignored.40001 keeps form values; no automatic overwrite/retry.
- Contract is still a proposal. No private plan RPC is considered available until Claude supplies migration/tests and Work aligns it. Existing favorite and score-goal APIs remain separate.
