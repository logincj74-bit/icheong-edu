# 회원 탈퇴 처리 (Edu)

마이그레이션: `migrations/20261211180000_edu_delete_my_account.sql`
테스트: `tests/account_deletion_test.sql`, `tests/concurrent_deletion_test.sh` (`run_local.sh` 4단계)

## 1. 탈퇴 시 데이터 처리

근거는 2026-12-11 운영 조회 결과(`tests/expected_latest_schema.json`)의 외래 키입니다. 모든 삭제는 한 트랜잭션에서 일어나고, 도중에 실패하면 아무것도 지워지지 않습니다.

| 데이터 | 테이블 | 처리 | 근거 |
|---|---|---|---|
| 인증 계정 | `auth.users` | **삭제** (본인 행만) | 탈퇴 함수가 직접 삭제 |
| 프로필 | `edu_profiles` | **삭제** | `user_id → auth.users ON DELETE CASCADE` |
| 모의고사 | `edu_exams` | **삭제** | `user_id → auth.users ON DELETE CASCADE` |
| 과목별 성적(선택과목 포함) | `edu_scores` | **삭제** | `(exam_id, user_id) → edu_exams ON DELETE CASCADE` |
| 관심 대학 | `edu_favorites` | **삭제** | `user_id → auth.users ON DELETE CASCADE` |
| 공개 입시자료 | `edu_admission_sources` | 변화 없음 | 회원 참조 없음 |
| 주간 브리핑 | `edu_briefings` | 변화 없음 | 회원 참조 없음 |
| Supabase 인증 내부 기록(세션, 로그인 수단 등) | `auth.*` | Supabase 구조에 따름 | 운영 확인 필요 (`inspect/delete_account_prod_check.sql`의 3번) |

Edu 테이블에는 탈퇴 뒤에도 보존하는 항목이 없습니다. 탈퇴 함수는 삭제 뒤 `public` 스키마에서 `user_id` 컬럼이 있는 모든 테이블을 다시 확인합니다. 본인 행이 하나라도 남아 있으면 탈퇴 전체를 취소합니다. 그래서 나중에 cascade 없이 추가된 테이블 때문에 일부만 지워지는 일이 없습니다.

## 2. 탈퇴 후 보관 항목 (2026-12-12 확인)

아래는 현재 운영 설정과 서비스 요금제 기준입니다. 요금제나 로그 설정이 바뀌면 보관 기간과 체험판 안내를 다시 확인합니다.

| 항목 | 현재 상태 | 결정할 것 |
|---|---|---|
| Supabase Auth 감사 로그 (`auth.audit_log_entries`) | DB 기록 스위치 꺼짐, 읽기 전용 조회 0건. 별도의 Supabase 접속 로그는 Free 기준 1일 보관 | DB 기록 설정을 유지하고 변경 시 안내를 재검토. [Auth 감사 로그](https://supabase.com/docs/guides/auth/audit-logs) · [요금제](https://supabase.com/pricing) |
| Supabase DB 백업 | 현재 Free 요금제에서 자동 DB 백업 미제공 | 요금제 변경 시 백업 보관 기준 재확인. [DB 백업 문서](https://supabase.com/docs/guides/platform/backups) |
| Resend 메일 발송 기록 | 인증·재설정 메일의 수신 주소, 제목, 본문은 30일 보관. 반송·스팸 신고 주소는 별도 수신거부 목록에서 제거할 때까지 남을 수 있음 | 제거 요청은 운영자가 Suppressions에서 처리. [요금제](https://resend.com/pricing) · [수신거부 목록](https://resend.com/changelog/suppression-list-support) |
| 탈퇴 처리 기록(누가 언제 탈퇴했는지) | 별도 탈퇴 기록 테이블을 사용하지 않음 | 현재 운영 방식 유지 |
| 법정 보존 의무 | 현재 결제가 없어 거래 기록은 생기지 않음. 다른 보존 의무는 확인되지 않음 | 법률 검토. 유료화 시 다시 검토 |
| 브라우저에 남은 로그인 정보·화면 캐시 | 서버에서 지울 수 없음 | 화면에서 로컬 로그아웃·캐시 삭제 (아래 3-3) |

## 3. Work 화면 연결 방법

### 3-1. 호출

```js
const { data, error } = await db.rpc('delete_my_account', { p_confirm: '탈퇴' });
```

- 로그인한 본인만 탈퇴됩니다. 대상 회원을 고르는 인자는 없습니다.
- 서버는 같은 회원의 활성 세션이 최근 5분 이내에 생성됐고 JWT에 최근 비밀번호 인증 이력이 있는지 확인합니다. 오래된 세션을 토큰만 새로 발급해 연장해도 이 조건을 충족하지 않습니다.
- `p_confirm`은 정확히 `'탈퇴'`여야 합니다. 앞뒤 공백도 허용하지 않습니다. 사용자가 확인란에 입력한 값을 그대로 보내면 됩니다.

### 3-2. 응답

| 경우 | `data` / `error.code` | 화면 처리 |
|---|---|---|
| 성공 | `data = {"status":"deleted","deleted":{"profiles":1,"exams":2,"scores":3,"favorites":1}}` | 완료 안내(삭제 건수 표시 가능) → 3-3 |
| 이미 탈퇴됨 (재요청, 이중 클릭) | `data = {"status":"already_deleted"}` | 성공과 같게 처리 → 3-3 |
| 로그인 정보 없음 | `error.code = '28000'`, `message = 'not_authenticated'` | 다시 로그인 안내 |
| 최근 비밀번호 인증 필요 | `error.code = '28000'`, `message = 'recent_password_required'` | 비밀번호를 다시 확인해 주세요 |
| 확인 문구 불일치 | `error.code = '22023'`, `message = 'confirmation_required'` | "탈퇴를 정확히 입력해 주세요" |
| 남은 기록 때문에 취소 | `error.code = 'P0001'`, `message = 'residual_rows'`, `details`에 테이블명 | "처리 중 문제가 생겨 탈퇴가 취소되었습니다. 관리자에게 문의" (데이터는 그대로) |
| 익명 호출 | `error.code = '42501'` | 로그인 화면으로 |
| 그 밖의 오류 | 그 외 코드 | 일반 오류 안내. 이 경우에도 데이터는 그대로 (전체 취소) |

`error.hint`에는 한국어 안내가 들어 있습니다. HTTP 상태 코드는 PostgREST 기본 동작을 따르며 운영에서 확인하지 않았습니다. 화면에서는 `error.code`로 구분해 주세요.

### 3-3. 성공 후 (`deleted` 또는 `already_deleted`)

1. `await db.auth.signOut({ scope: 'local' })` — 계정이 이미 없으므로 서버 로그아웃 대신 기기 로그아웃을 씁니다.
2. 화면에 들고 있던 프로필·시험·성적 데이터를 비웁니다.
3. 탈퇴 완료 화면을 보여 줍니다.

탈퇴 직후에도 기존 접근 토큰은 만료 전까지 형식상 유효합니다. 하지만 계정과 기록이 없어 조회 결과가 비어 있고, 새 기록을 만들면 외래 키 오류로 막힙니다 (테스트 7번).

### 3-4. 권장 화면 순서

1. 안내: 삭제되는 항목(프로필, 모의고사, 성적, 관심 대학)과 되돌릴 수 없다는 점
2. 본인 확인: 비밀번호를 다시 입력받아 `signInWithPassword`로 재인증 (서버는 Supabase가 발급한 세션과 인증 방식·시간을 확인하며 비밀번호를 전달받지 않습니다)
3. 확인란에 `탈퇴` 입력 → 호출 → 3-2, 3-3

## 4. 운영 적용 절차 (원장 승인 후)

1. `inspect/delete_account_prod_check.sql` 실행
   - `existing_function = 0`, `postgres_can_delete_auth_users = true`
   - `fks_to_auth_users`에 삭제를 막는 참조가 없는지 확인
2. 마이그레이션 실행
3. `inspect/edu_schema_inspect.sql` 결과를 `tests/expected_latest_schema.json`과 비교 (`compare_schema.py`). 차이는 `functions` 항목의 `delete_my_account` 하나뿐이어야 함
4. 테스트 계정으로 롤백 검증 (실제 삭제되지 않음):

```sql
begin;
set local role authenticated;
select set_config('request.jwt.claims', jsonb_build_object(
  'sub', '<테스트 계정 UUID>', 'role', 'authenticated',
  'session_id', '<최근 비밀번호 로그인 세션 UUID>',
  'amr', jsonb_build_array(jsonb_build_object('method', 'password',
    'timestamp', floor(extract(epoch from statement_timestamp()))))
)::text, true);
select public.delete_my_account('탈퇴');   -- status = deleted 와 삭제 건수 확인
reset role;
select count(*) from auth.users where id = '<테스트 계정 UUID>';   -- 0
rollback;                                  -- 반드시 rollback
```

## 5. 확인하지 못한 것

- PostgreSQL 17과 실제 Supabase Auth 환경에서의 실행. 로컬 테스트는 PostgreSQL 16과 Supabase 흉내(`tests/supabase_stub.sql`)로 했습니다.
- 운영 `auth.users`를 참조하는 Supabase 내부 외래 키의 삭제 동작 (확인 SQL 3번으로 확인 필요)
- 위탁·국외 이전 및 만 14세 미만 보호자 동의에 관한 정식 운영 검토
