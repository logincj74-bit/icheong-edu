# 이청 Edu 출시 준비 — 서버 API 계약

Claude 작성. 기준 main `9371b5d`. 마이그레이션 3개:

| 파일 | 내용 |
|---|---|
| `supabase/migrations/20261216090000_edu_admissions_briefings.sql` | 입시 DB(대학·출처·전형·변경 전후), 주간 브리핑 확장, 자동화 등록 |
| `supabase/migrations/20261216100000_edu_target_universities.sql` | 목표·관심 대학 (본인 기록) |
| `supabase/migrations/20261216110000_edu_mbti_contents.sql` | MBTI 학습코칭 콘텐츠·이력·가져오기 |

Work는 이 문서의 함수 이름·인자·응답만 사용한다. 테이블을 직접 조회하는 것은 아래에 "직접 조회"로 표시한 경우만 허용된다.

## 0. 공통

- 호출: `db.rpc('함수명', { 인자 })`. 성공 응답은 jsonb.
- 목록 응답: `{ records: [...], has_more: boolean }`. 다음 쪽은 `p_offset += p_limit`.
- 원장 판정: 서버의 `edu_admin_require()`가 `edu_admins`의 UUID와 살아 있는 세션을 확인한다. 화면에서 관리 메뉴를 보일지는 기존 `edu_admin_context()`로 정한다.
- 동시 수정: 기존 기록을 저장하거나 상태를 바꿀 때는 받은 `version`을 `p_expected_version`으로 보낸다. 새로 만들 때는 `null`을 보낸다.
- 오류 (`error.code` / `error.message`)

| code | message | 화면 안내 |
|---|---|---|
| 42501 | admin_required | 원장 계정으로 로그인해 주세요 |
| 22023 | invalid_kind · invalid_state · invalid_action · invalid_transition · invalid_field · invalid_value · invalid_filter · invalid_values · version_required · version_not_allowed · record_trashed · invalid_items · invalid_item | 입력값을 확인해 주세요. record_trashed는 "복원한 뒤 수정" |
| 23514 | 형식·길이·필수값 (week_start_monday, title_length, body_length, invalid_source_links, invalid_content, required_value 등) | `error.hint`가 있으면 그대로 보여 준다 |
| 23505 | duplicate · duplicate_week | 같은 기록이 이미 있습니다 |
| 23503 | reference_not_found · university_in_use | 대학·출처를 먼저 등록 / 연결된 전형이 있음 |
| P0002 | not_found | 목록을 새로고침 |
| 40001 | version_conflict | 다른 기기에서 먼저 수정됨, 새로고침 |

- 상태 공통: `draft`(초안·비공개) → `published` → `trashed`. 저장하면 항상 `draft`로 돌아가고 자동으로 다시 게시되지 않는다. `restore`도 `draft`로 돌아간다.

## 1. 대학입시 정보

### 데이터

- 대학 `university`: `id, name(1~80, 고유), region, homepage_url, admission_url(https), version`
- 출처 `source` (기존 `edu_admission_sources`): `id, university, admission_year, title, source_url(https 필수), announced_on(발표일), verified_at(최종 확인일), publisher, doc_kind, published, version`
  - `publisher`: `university`(대학 입학처) · `kcue`(대교협) · `moe`(교육부) · `adiga`(어디가) · `kice`(평가원) · `other`
  - `doc_kind`: `plan`(시행계획) · `guideline`(모집요강) · `result`(입시결과) · `notice`(공지) · `other`
- 전형 `program`: `id, university_id, admission_year(2025~2100), campus, unit(모집단위), round(susi|jeongsi), program_type, program_name(전형명), quota, method(전형방법), csat_minimum(수능최저), essay_date, interview_date, schedule_note, doc_stage(plan|guideline), source_id(필수), verified_on, state, version`
  - `program_type`: `school_record`(교과) · `comprehensive`(종합) · `essay`(논술) · `practical`(실기) · `special`(특별) · `csat`(정시 수능) · `other`
  - **확인되지 않은 값은 null로 둔다. 화면에는 "미확인"으로 표시하고 0으로 바꾸지 않는다.**
  - 같은 대학·학년도·캠퍼스·모집단위·전형명·doc_stage 조합은 휴지통이 아닌 것 중 하나만 둘 수 있다. 시행계획과 모집요강은 각각 저장할 수 있다.
- 변경 `change`: `id, program_id, field(변경 항목), before_value, after_value, source_id, announced_on, note, version`. 이전 값과 변경 값 중 하나는 반드시 있어야 한다.

### 공개 조회 (비로그인 포함)

```js
db.rpc('edu_public_list_universities', { p_query: '고려', p_limit: 50, p_offset: 0 })
// records: [{id, name, region, homepage_url, admission_url}]  — 게시된 전형이 있는 대학만
db.rpc('edu_public_list_programs', { p_filter: { admission_year: 2028, university_id, round, program_type, query }, p_limit: 20, p_offset: 0 })
// records: [{id, university_id, university, admission_year, campus, unit, round, program_type, program_name,
//            quota, method, csat_minimum, essay_date, interview_date, schedule_note, doc_stage, verified_on,
//            updated_at, published_at, source:{title, source_url, announced_on, verified_at, publisher, doc_kind, ...},
//            changes:[{field, before_value, after_value, announced_on, note, source:{...}}]}]
```

필터의 키는 모두 선택이다. `query`는 대학·모집단위·전형명·캠퍼스에서 찾는다.

### 원장

```js
db.rpc('edu_admin_list_admissions', { p_kind: 'university'|'source'|'program', p_filter: {...}, p_limit, p_offset })
//  program 은 p_filter.state 필수(draft|published|trashed). admission_year·university_id 선택.
//  관리 레코드에는 state, version, source_id, created_at 이 더 들어 있다. university 는 program_count 포함.
db.rpc('edu_admin_save_admission', { p_kind, p_id: null|id, p_values: {...}, p_expected_version: null|version })
//  → {status:'ok', id, record}
//  p_values 는 해당 종류의 전체 값이다(수정할 때 빠진 키는 null 로 저장된다). 허용되지 않은 키를 보내면 22023 invalid_field.
//  출처는 새로 만들면 비공개(published=false)다. 전형은 저장하면 초안이 된다.
db.rpc('edu_admin_admission_action', { p_kind, p_id, p_action, p_expected_version })
//  program: publish | unpublish | trash | restore     → {status, record}
//  source:  publish | unpublish                        → {status}
//  change:  delete                                     → {status}
//  university: delete (연결된 전형이 있으면 23503 university_in_use)
```

### 일괄 등록 (C3)

```js
db.rpc('edu_admin_import_admissions', { p_payload: { universities, sources, programs, changes }, p_dry_run: true })
// 형식·절차·응답: docs/ADMISSIONS_IMPORT.md. CSV 변환: scripts/admissions-csv-to-json.mjs
```

### 게시 안전장치 (마이그레이션 `20261218090000_edu_admissions_publish_guard`, 운영 적용 전)

새 키는 모두 **선택**입니다. 기존 화면·호출은 그대로 동작합니다. 수정할 때 새 키를 보내지 않으면 기존 값이 유지됩니다. 이 점은 "빠진 키는 null"이라는 기존 규칙의 예외입니다.

**전형 `program` 추가 값**

| 키 | 값 | 기본 |
|---|---|---|
| `review_status` | `verified` 검증 완료 · `unconfirmed` 미확인 · `source_conflict` 원문 불일치 · `needs_university` 대학 확인 필요 · `correction_confirmed` 정정 발표 확인 · `change_applied` 변경 자료 반영 | `unconfirmed` |
| `source_page` | PDF 쪽 번호. `12`, `12-13`, `14,31` 형식, 40자 이하 | null |
| `source_excerpt` | 원문 표현 그대로, 2000자 이하 (원장 레코드에만 포함) | null |
| `doc_version` | 문서 버전, 80자 이하 | null |
| `correction_notice` | 정정 공지 여부 (boolean) | false |

- `source_conflict`·`needs_university`는 `source_page`와 `source_excerpt`가 둘 다 있어야 합니다. 없으면 23514 `review_evidence_required`.
  - 공백만 있는 값(스페이스·탭·줄바꿈·전각 공백)은 빈 값으로 보며 근거로 인정하지 않습니다. DB 제약도 같습니다.
- `review_confirmed`(boolean, 저장되지 않음): 원장의 재검증 확인. 아래 "재검토 규칙"을 참고합니다.
- 공개 레코드에는 `review_status, source_page, doc_version, correction_notice`가 들어갑니다. `source_excerpt`는 원장 레코드에만 들어갑니다.

**출처 `source` 추가 값**

| 키 | 값 |
|---|---|
| `attachment_id` | 첨부파일 식별자 (예: `fileSeq=…`), 200자 이하 |
| `doc_version` | 문서 버전 |
| `file_sha256` | 파일 SHA-256 지문, 64자리 16진수 (소문자로 저장) |
| `corrected_on` | 정정 발표일 |
| `supersedes_source_id` | 이전 문서의 출처 id |
| `supersede_relation` | 이전 문서와의 관계: `unconfirmed`(관계 미확인) · `correction`(정정본) · `replacement`(대체) · `separate`(별도 문서) |

- 날짜 기준: `announced_on` = 최초 발표일, `corrected_on` = 정정 발표일, `verified_at` = 최종 확인일.
- `supersedes_source_id`와 `supersede_relation`은 함께 넣어야 합니다. 자기 자신은 지정할 수 없습니다.
- 정정본인지 확인되지 않은 문서는 `unconfirmed`로 둡니다. 화면에서 "최신"으로 표시하지 않습니다.

**재검토 규칙** (검증 완료·정정 발표 확인·변경 자료 반영 자료)

- 아래 핵심 값이 하나라도 바뀌면 `review_status`가 자동으로 `unconfirmed`(재검토)로 바뀝니다.
  - 핵심 값: 모집인원, 모집단위, 캠퍼스, 전형명·유형·수시/정시, 학년도·대학, 전형방법, 수능최저, 논술·면접 일정·일정 메모, 문서 단계, 공식 출처(`source_id`), 문서 버전, 원문 쪽 번호, 원문 표현
  - 저장 응답의 `record`에 `review_reset: true`와 `previous_review_status`가 함께 옵니다.
- 같은 저장에서 `review_status`와 `review_confirmed: true`를 함께 보낸 경우에만 핵심 값을 바꾸면서 상태를 유지합니다. 이것이 원장의 명시적 재검증입니다.
  - 폼이 `review_status: 'verified'`를 늘 다시 보내더라도 `review_confirmed`가 없으면 재검토로 바뀝니다.
  - `review_confirmed`는 그 저장 한 번에만 적용됩니다.
- 바뀐 값이 없거나 핵심이 아닌 값(정정 공지 표시, 확인일 등)만 바꾸면 상태를 유지합니다.
- 게시·게시 취소·휴지통·복원은 검토 상태를 바꾸지 않습니다.
- 출처 문서가 바뀌면 그 출처를 쓰는 검증 상태 전형이 모두 재검토로 바뀝니다. 이때 버전은 +1 되고 게시 상태는 그대로입니다.
  - 문서가 바뀐 것으로 보는 경우: `source_url` 변경, 또는 기존 `attachment_id`·`doc_version`·`file_sha256` 값의 변경
  - 처음 값을 채우는 것(null → 값)은 변경으로 보지 않습니다.
- 이전 화면은 `review_status`를 보내지 않으므로, 핵심 값을 고치면 자동으로 재검토가 됩니다(호환).

**게시 규칙**

- `edu_admin_admission_action('program', id, 'publish', v)`: `review_status`가 `source_conflict`·`needs_university`이면 22023 `review_hold`. 상태와 버전은 바뀌지 않습니다.
- 같은 규칙이 테이블 트리거에도 걸려 있습니다. SQL 편집기, service_role, 일괄 등록 등 어떤 경로로도 보류 전형은 published가 될 수 없습니다.
- `unconfirmed`는 기존 자료와의 호환을 위해 서버가 게시를 허용합니다. **Work 화면은 미확인 자료를 게시하기 전에 경고와 원장 확인 창을 반드시 구현해야 합니다.** 확인 없이 publish를 호출하지 않습니다.
- 게시 중인 전형을 수정하면 기존처럼 초안으로 돌아갑니다. 보류 상태로 바꾸면 다시 게시할 수 없습니다.
- 휴지통·복원은 기존과 같습니다(복원은 초안).
- 기존 게시 자료는 마이그레이션으로 내리거나 지우지 않습니다. 모두 `unconfirmed`로 시작합니다.

**일괄 등록**

- `programs[]`에 위 전형 키를 넣을 수 있습니다.
- `sources[]`에 위 출처 키를 넣을 수 있습니다. 이전 문서는 `supersedes_source_url`(같은 학년도 출처 주소)로 지정하며, 없는 주소이면 행 오류 `supersedes_source_not_found`가 됩니다.
- 보류 상태 전형 행은 행 오류 `review_hold_not_importable`이 되고, 기존 규칙대로 전체가 취소됩니다. 보류 행은 원장 화면에서 하나씩 저장합니다(초안, 게시 불가).
- **파일 지문 충돌 = 전체 취소 정책**: 이미 있는 출처와 주소는 같은데 `file_sha256`이 다르면 다른 문서로 봅니다.
  - 해당 출처 행은 `errors[{section:'sources', message:'source_file_changed', detail:{source_id, source_url, stored_sha256, input_sha256}}]`가 됩니다.
  - 그 주소를 쓰는 전형·변경 행도 각각 `source_file_changed` 행 오류가 됩니다.
  - 기존 규칙대로 묶음 전체가 취소되며, 미리보기와 적용의 결과가 같습니다. 기존 출처·전형의 내용, 게시 상태, 검토 상태는 바뀌지 않습니다.
  - 처리 방법: 원장이 원문을 확인한 뒤 결정합니다.
    - 새 문서이면 다른 `source_url`(첨부 주소)로 새 출처를 만들고 `supersedes`를 연결합니다.
    - 같은 문서가 갱신된 것이면 기존 출처를 원장 화면에서 수정합니다. 수정하면 그 출처를 쓰는 검증 전형은 재검토로 바뀝니다.
    - 그다음 다시 가져옵니다.
- 이미 있는 전형과 검토 정보가 다르면 `conflicts`의 `fields`에 표시하며, 덮어쓰지 않습니다. 이 비교는 입력에 해당 키가 있을 때만 합니다.

**Work 화면 요구사항**

1. 전형 편집에 검토 상태 선택, 원문 쪽 번호, 원문 표현, 문서 버전, 정정 공지를 추가합니다. 원문 불일치·대학 확인 필요를 고르면 쪽 번호와 원문 표현을 필수로 받습니다.
2. 목록과 게시 버튼: 보류 상태면 게시 버튼을 막고 사유를 표시합니다. 서버 `review_hold` 오류도 같은 문구로 안내합니다. **미확인이면 경고 문구와 원장 확인 창이 필수입니다.**
6. 전형 수정: 검증 상태 자료의 핵심 값을 바꿀 때 "재검증 확인" 체크를 둡니다. 체크했을 때만 `review_confirmed: true`를 보냅니다. 응답의 `review_reset`이 true이면 "재검토 필요"를 안내합니다.
7. 일괄 등록 결과의 `source_file_changed`는 저장된 지문과 입력 지문을 나란히 보여 줍니다.
3. 출처 편집에 첨부 식별자, 문서 버전, SHA-256, 정정 발표일, 이전 문서 연결, 관계를 추가합니다. 관계가 "미확인"이면 최신 표시를 하지 않습니다.
4. 공개 화면: `review_status`(검증 완료·정정 발표 확인 등), 원문 쪽 번호, 정정 공지 여부를 출처 옆에 표시합니다. 미확인 자료에는 "공식 원문 확인 중" 표시를 붙입니다.
5. 일괄 등록 화면: `conflicts`의 `file_sha256`·검토 항목을 별도로 강조합니다.

## 2. 입시 주간 브리핑

기존 `edu_briefings` 행과 app.js의 직접 조회(`published = true`)는 그대로 동작한다. 추가된 열은 `admission_year, universities(text[]), version, updated_at, trashed_at, origin(admin|automation)`이다.

```js
// 공개 (비로그인 포함)
db.rpc('edu_public_search_briefings', { p_query: '최저', p_admission_year: 2028, p_university: '고려대학교', p_limit: 10, p_offset: 0 })
// records: [{id, week_start, title, body, source_links, admission_year, universities, updated_at}] 최신 주부터

// 원장
db.rpc('edu_admin_list_briefings', { p_state: 'draft'|'published'|'trashed', p_limit, p_offset })
db.rpc('edu_admin_save_briefing', { p_id: null|id, p_values: {
  week_start: '2027-01-04',          // 월요일만 허용 (23514 week_start_monday). 같은 주가 이미 있으면 23505 duplicate_week
  title, body,                        // 1~120자 / 1~20000자
  source_links: [{ title, url }],     // url 은 https, 최대 30개
  admission_year: 2028,               // 선택
  universities: ['고려대학교'] },     // 선택, 대학 이름 최대 30개
  p_expected_version })               // → {status, record}. 저장하면 항상 비공개 초안
db.rpc('edu_admin_briefing_action', { p_id, p_action: 'publish'|'unpublish'|'trash'|'restore', p_expected_version })
```

### 월요일 브리핑 자동화 등록 규격 (서버 전용)

- 함수: `edu_ingest_briefing_draft(p_payload jsonb)`. 실행 권한은 **service_role만** 있다.
  - 브라우저와 ChatGPT 화면에서는 호출할 수 없다.
  - 비밀 키를 둔 서버(예: Supabase Edge Function, 별도 서버)에서만 호출한다.
  - 비밀 키를 GitHub이나 프런트엔드에 넣지 않는다.
- payload는 원장 저장과 같다: `{week_start, title, body, source_links, admission_year, universities}`
- 결과
  - `created`: 새 초안을 만들었다.
  - `updated`: 자동화가 만든 초안의 내용을 갱신했다.
  - `unchanged`: 같은 내용이라 그대로 두었다. 같은 실행을 다시 해도 안전하다.
  - `locked`: 원장이 저장·게시·휴지통 처리한 주여서 덮어쓰지 않았다.
- 결과는 언제나 비공개 초안이다. 원장이 검토하고 게시해야 공개된다.

### 자동화 수신 경로 (C2) — 자세한 내용은 `docs/BRIEFING_AUTOMATION.md`

- 자동화(서버 호출 가능 시): `POST /functions/v1/edu-briefing-ingest`, `Authorization: Bearer <EDU_INGEST_TOKEN>`, 본문 `{request_id, briefing}`.
  - Edge Function 이 service_role 로 `edu_ingest_briefing(p_request_id, p_payload)` 를 호출한다. 브라우저용이 아니다(CORS 없음).
- 원장 수동 경로(서버 호출 불가 시): 관리자 화면에서 자동화 결과 JSON 을 붙여 넣는다.
```js
db.rpc('edu_admin_ingest_briefing', { p_request_id: 'wk-2028-2027-01-04', p_payload: briefing })
// → {status: created|updated|unchanged|locked|failed, id, version?, code?, message?, request_id, attempts, replayed}
db.rpc('edu_admin_list_ingest_log', { p_limit: 20, p_offset: 0 })
// → {records:[{request_id, channel: edge|manual, week_start, status, briefing_id, error_code, error_message, attempts, created_at, updated_at}], has_more}
```
- 같은 `request_id` + 같은 내용 → 이전 결과(`replayed: true`, 중복 없음). 같은 `request_id` + 다른 내용 → `failed / request_id_reused`.
- 등록 실패(`failed`)는 기록만 남고 브리핑은 바뀌지 않는다. 같은 `request_id` 로 다시 보내면 재시도된다(`attempts` 증가).
- `source_links` 항목에 선택으로 `publisher`(university·kcue·moe·adiga·kice·other), `announced_on`(발표일), `verified_at`(확인일),
  `change_type`(new 신규·changed 변경·correction 정정·reference 참고), `note`(500자) 를 넣을 수 있다. 원장 저장에도 같은 규칙.

## 3. 목표 대학·성적 분석

### 목표·관심 대학: `edu_target_universities` (직접 조회, 본인 행만 RLS)

| 열 | 설명 |
|---|---|
| admission_year | 지원 학년도, 2027~2100 |
| priority | 1·2·3 = 목표 대학 순위, null = 관심 대학. 같은 학년도에 같은 순위는 하나만 (23505) |
| university | 대학 이름, 1~80자 (필수) |
| university_id | 입시 DB 대학과 연결 (선택). 대학이 삭제되면 null |
| department | 목표 학과 (선택) |
| program_type | 희망 전형 (선택). 1장의 코드와 같다 |
| note | 메모, 최대 500자 |

```js
db.from('edu_target_universities').select('*').order('admission_year').order('priority', { nullsFirst: false })
db.from('edu_target_universities').insert({ admission_year: 2028, priority: 1, university: '고려대학교', department: '경영학과', program_type: 'school_record' })
db.from('edu_target_universities').update({ priority: 2 }).eq('id', id)
db.from('edu_target_universities').delete().eq('id', id)
```

- `user_id`는 서버가 로그인 회원으로 채운다. 다른 회원의 id를 보내면 거부된다.
- 순위를 맞바꿀 때는 중복을 피하도록 한쪽을 먼저 null로 바꾼 뒤 다른 쪽을 옮긴다.
- 회원이 탈퇴하면 함께 삭제된다. 기존 `delete_my_account`가 남은 행을 확인하는 검사에 자동으로 포함된다.

### 이미 있는 기능 (새로 만들지 않음)

- 관심 대학(간단): 기존 `edu_favorites`
- 목표 점수: 기존 `edu_score_goals` (과목·지표·기관별, `curriculum`으로 선택형과 통합형을 구분)
- 성적 변화·과목별·기관별 비교: 기존 `edu_exams`와 `edu_scores`를 직접 조회해 화면에서 계산한다.
  - **`curriculum`(selective|integrated)이 다른 성적은 같은 그래프나 평균으로 묶지 않는다.**
  - 시험일과 시행기관은 그래프에 구분해서 표시한다.
- 합격 가능성이나 합격 확률은 서버가 만들지 않는다. 검증된 대학별 환산 기준이 없으므로 화면에서도 표시하지 않는다.

## 4. MBTI 학습코칭

### 데이터 `edu_mbti_contents` (직접 조회 불가, RPC만)

- `kind`
  - `introduction`: 소개글
  - `group`: 그룹 학습성향
  - `type`: 16유형 학습법. slug는 MBTI 4글자
  - `parent`: 학부모 자료
  - `operation`: 원장 상담 가이드·운영 참고. slug는 MBTI 4글자 또는 NF·NT·SJ·SP, 항상 원장 전용
- `slug`: 영문·숫자·`-`·`_`, 1~60자. 휴지통이 아닌 것 중 같은 `kind`+`slug`는 하나만.
- `content`: JSON 객체(최대 300KB). 원본 구조를 그대로 담는다.
  - 청라 현행 문서: `{title, frontmatter, curriculum, source:{filename,sha256,pages}, sections:[{id,title,body}]}`. 소개·그룹·유형·학부모·운영 모두 같은 구조다.
  - Edu에서 새로 작성하는 글도 이 구조를 권장한다.
- `audience`: `public`(비로그인 포함) · `members`(로그인 회원) · `admin`(원장만, operation은 항상 admin)
- `sort_order`: 정렬 순서. `source`: `cheongla` · `cheongjae` · `edu`

### 공개

```js
db.rpc('edu_public_list_mbti', { p_kind: null|'type'|... })  // records: [{id, kind, slug, title, audience, sort_order, updated_at}]  본문 제외
db.rpc('edu_public_get_mbti', { p_kind: 'type', p_slug: 'INTJ' }) // {record:{..., content}}; 볼 수 없으면 P0002
```

### 원장

```js
db.rpc('edu_admin_list_mbti', { p_state: 'draft'|'published'|'trashed', p_kind: null|kind, p_limit, p_offset })
db.rpc('edu_admin_save_mbti', { p_id: null|id, p_values: { kind, slug, title, content, audience, sort_order }, p_expected_version })
db.rpc('edu_admin_mbti_action', { p_id, p_action: 'publish'|'unpublish'|'trash'|'restore'|'purge', p_expected_version })
//  purge(영구삭제)는 휴지통에 있는 것만 가능하며, 이력도 함께 지워진다.
db.rpc('edu_admin_mbti_history', { p_id, p_limit: 20 })  // records: [{action, actor, before, after, created_at}] 최신순
db.rpc('edu_admin_import_mbti', { p_items: [...] })      // 아래 "이전 절차" 참고
```

- 출력용: `edu_public_get_mbti` 또는 관리 목록의 `content`를 그대로 인쇄하거나 PDF로 만든다. 서버가 따로 출력물을 만들지는 않는다.

### 청라 콘텐츠 이전 절차

`docs/MBTI_MIGRATION.md`를 따른다 (C1, 내보내기 SQL v2와 검증 도구).

- `type`·`group`·`introduction`·`parent`·`operation`의 content는 청라 현행 문서 JSON `{title, frontmatter, curriculum, source, sections:[{id,title,body}]}`이다.
  - 화면은 `sections`를 순서대로 표시하고 출력한다.
  - 본문에는 `| … |` 표가 포함될 수 있다.
- `operation` slug는 MBTI 4글자 또는 NF·NT·SJ·SP다(마이그레이션 `20261217090000`).

## 5. 테스트용 가상 데이터

`supabase/tests/release_backend_test.sql`이 만드는 가상 데이터는 화면 개발에도 같은 형태로 쓸 수 있다.

- 회원 `@test.invalid` 3명
- 대학 `테스트대학교`
- 2028 모집요강 출처, 경영학과 학생부교과 전형, 수능최저 변경 전후 1건
- 브리핑: 2027-01-04 (원장 작성), 2027-01-11 (자동화 초안)
- MBTI: INTJ 유형, 운영 참고, 그룹 1건

실제 대학 수치는 들어 있지 않다.

## 6. 보안 요약

- 새 테이블은 모두 RLS가 켜져 있다.
  - 입시 DB와 MBTI는 클라이언트에 테이블 권한이 없고 RPC로만 접근한다.
  - 목표 대학만 본인 행에 한해 직접 조회할 수 있다.
- 쓰기는 원장만(`edu_admin_require`) 할 수 있다. 이메일이나 사용자 메타데이터로는 판단하지 않는다.
- 자동화 등록은 service_role만 할 수 있고, 결과는 언제나 초안이다.
- 기존 RLS, `delete_my_account`, ICHEONG ONE ID, SSO 함수는 바꾸지 않았다.

## 7. 학습자료 보관함 (C4)

마이그레이션 `20261217120000_edu_management_api.sql`. 테이블 직접 접근은 불가하고 RPC만 쓴다.

- 분류 `category`: `admissions`(입시) · `study`(학습법) · `exam`(시험 대비) · `mbti` · `parent`(학부모) · `etc`
- 공개 범위 `audience`: `public`(비로그인 포함) · `members`(로그인 회원)
- 상태: `draft` → `published`, 휴지통은 `trashed`. 저장하면 항상 초안이 된다(게시 중이면 게시 해제). 휴지통에서 복원해도 초안이 된다.

```js
// 공개 (anon·authenticated)
db.rpc('edu_public_list_materials', { p_category: null|'study', p_query: null|'검색어', p_limit: 20, p_offset: 0 })
// → {records:[{id, category, title, body, source_title, source_url, attachments, audience, published_at, updated_at}], has_more}
db.rpc('edu_public_get_material', { p_id })          // 없거나 볼 수 없으면 P0002 not_found

// 원장
db.rpc('edu_admin_list_materials', { p_state: null|'draft'|'published'|'trashed', p_category, p_limit, p_offset })
// null 이면 휴지통을 뺀 전체. record 에 state, version, created_at, trashed_at 추가
db.rpc('edu_admin_save_material', { p_id: null, p_values: {category, title, body?, source_title?, source_url?, audience?}, p_expected_version: null })
db.rpc('edu_admin_save_material', { p_id, p_values: {...바꿀 키만, attachments?}, p_expected_version })
// → {status, record, removed_files?: ['materials/<id>/old.pdf']}  빠진 첨부 경로 → 화면이 Storage 에서 지운다
db.rpc('edu_admin_material_action', { p_id, p_action: 'publish'|'unpublish'|'trash'|'restore'|'purge', p_expected_version })
// purge(휴지통에서만) → {status, purged: true, files: [경로]}  → 화면이 Storage 에서 지운다
db.rpc('edu_admin_material_history', { p_id, p_limit: 20 })  // → {records:[{id, action, actor, before, after, created_at}]}
```

첨부 파일:
- 비공개 버킷 `edu-materials`. 20MB 이하, 10개까지.
- 허용 형식: pdf, png, jpeg, webp, docx, xlsx, pptx, hwp, hwpx, txt.
- 순서:
  1. 새 자료를 저장해 `id`를 받는다.
  2. `storage.from('edu-materials').upload('materials/<id>/<영문·숫자 파일명>', file)`로 올린다.
  3. `p_values.attachments = [{path, name(표시 이름), size, mime}]`로 다시 저장한다.
- 받기는 `createSignedUrl(path, 300)`로 한다. 공개 URL은 없다. 읽을 수 있는 파일은 게시된 자료에 연결된 파일 중 공개 범위가 맞는 것만이다. 원장은 모든 파일을 읽을 수 있다.
- 업로드·교체·삭제는 원장만 할 수 있다(Storage 정책).

## 8. 회원 관리 (C4, 원장 전용)

```js
db.rpc('edu_admin_list_members', { p_query: null|'이름 또는 이메일 일부', p_limit: 20, p_offset: 0 })
// → {records:[{user_id, email_masked:'al***@ex***.com', display_name, joined_at, last_sign_in_at,
//              status:'active'|'unverified'|'suspended', is_admin, active_sessions, exam_count, target_count}], has_more}
db.rpc('edu_admin_member_action', { p_user_id, p_action: 'sign_out_all' })   // → {status, sessions_ended}
db.rpc('edu_admin_list_audit', { p_limit: 20, p_offset: 0 })
// → {records:[{id, action:'member_sign_out_all', actor, target, detail, created_at}], has_more}
```
- 이메일은 서버에서 가린 값만 돌려준다. 비밀번호·토큰·성적 내용은 돌려주지 않는다. 성적과 목표는 건수만 준다.
- 계정 관리는 "모든 기기 로그아웃" 하나뿐이다. 원장 계정은 대상이 될 수 없다(`22023 admin_target`). 작업은 기록이 남는다.
  - 일반 회원 화면은 이미 받은 토큰이 만료될 때(최대 1시간)까지 유지될 수 있다. 다시 로그인할 때 비밀번호가 필요하다.
- 정지·삭제·이메일 변경은 이 API에 없다. 필요하면 Supabase 대시보드를 쓴다. 회원 본인 탈퇴는 기존 `delete_my_account`를 그대로 쓴다.

## 9. 운영 통계 (C4, 원장 전용)

```js
db.rpc('edu_admin_stats')
// → {generated_at, members:{total, verified, new_7d, new_30d}, admissions:{universities, programs, sources, drafts},
//    briefings:{published, drafts}, materials:{published, public, drafts}, mbti:{published, drafts}, notices:{published},
//    records:{exams, members_with_exams}, briefing_ingest:{last_status, last_at}|null,
//    unavailable:['visitors','service_uptime','app_version','error_rate']}
```
- DB에서 실제로 센 값만 돌려준다. `unavailable`에 든 항목은 화면에 '미연동'으로 표시한다. 수치를 만들어 넣지 않는다.
