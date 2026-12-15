# 공식 대학입시 자료 일괄 등록 (C3)

Claude 작성. 기존의 대학·출처·전형·변경 테이블과 `edu_admin_save_admission` 검사를 그대로 쓴다. 새 테이블은 없다.

## 1. 서식 (CSV, UTF-8, 첫 줄 머리글)

- `docs/templates/admissions-programs.csv`: 전형 한 줄 = 대학 + 전형 + 출처
- `docs/templates/admissions-changes.csv`: 변경 전후 한 줄 (선택)
- 예시 행은 가짜 대학(`예시대학교`, `.invalid` 주소)이다. 실제 자료로 바꿔 쓴다.

| 열 | 필수 | 값 |
|---|---|---|
| university | ● | 대학명 (Edu에 같은 이름이 있으면 그 대학에 연결) |
| region, homepage_url, admission_url | | 지역, https 주소 |
| admission_year | ● | 2027 또는 2028 등 (2025~2100). **학년도가 다르면 다른 전형으로 저장된다** |
| campus | | 캠퍼스 |
| unit | ● | 모집단위(학과) |
| round | ● | `수시`/`정시` (또는 susi/jeongsi) |
| program_type | ● | `교과`·`종합`·`논술`·`실기`·`특별`·`수능`·`기타` |
| program_name | ● | 전형명 |
| quota | | 모집인원 정수. **모르면 빈 칸(미확인), 0은 0명** |
| method, csat_minimum, schedule_note | | 전형방법, 수능최저학력기준, 일정 메모 (원문 그대로) |
| essay_date, interview_date, verified_on, announced_on | | `YYYY-MM-DD` |
| doc_stage | ● | `시행계획` / `모집요강` (같은 전형도 단계별로 따로 저장) |
| source_title, source_url | ● | 공식 원문 제목, https 원문 주소 |
| verified_at | | 최종 확인 시각 (예: `2027-06-01T09:00:00+09:00`) |
| publisher | | `대학`·`대교협`·`교육부`·`어디가`·`평가원`·`기타` |
| doc_kind | | `시행계획`·`모집요강`·`입시결과`·`공지`·`기타` |

변경 CSV는 위 전형을 `university, admission_year, campus, unit, program_name, doc_stage`로 찾는다. 그리고 `field, before_value, after_value, source_url, announced_on, note`를 기록한다. 이전 값과 변경 값 중 하나는 있어야 한다.

## 2. 절차 (일반 ChatGPT, 원장 승인 후)

1. 변환과 사전 검사: `node scripts/admissions-csv-to-json.mjs --programs 전형.csv --changes 변경.csv --out payload.json`
   - 형식 오류가 있으면 행 번호와 사유를 출력하고 종료 코드 1로 끝난다.
   - 미확인 칸은 '참고'로만 알린다.
2. 미리보기: 원장 로그인 상태에서 `edu_admin_import_admissions({p_payload, p_dry_run: true})`를 호출한다.
   - DB는 바뀌지 않고 보고서만 돌아온다.
3. 보고서를 확인한다.
   - `errors`가 있으면 원문과 CSV를 고친다.
   - `conflicts`는 이미 있는 전형의 값이 다른 경우다. 덮어쓰지 않으니 원장이 관리 화면에서 직접 수정한다.
4. 적용: `p_dry_run: false`로 호출한다.
   - 오류가 한 행이라도 있으면 전체가 취소된다.
   - 다시 실행해도 중복이 생기지 않는다(unchanged / existing / skipped).
5. 새 전형은 **초안**, 새 출처는 **비공개**로 들어간다. 원장이 원문과 대조한 뒤 관리 화면에서 게시한다.

## 3. 응답

```json
{ "status": "ok | dry_run | invalid", "applied": true,
  "counts": { "universities": {"created":1,"existing":0}, "sources": {"created":3,"existing":0},
              "programs": {"created":4,"unchanged":0,"conflict":0}, "changes": {"created":1,"skipped":0} },
  "errors": [{"section":"programs","row":5,"code":"22023","message":"invalid_value"}],
  "conflicts": [{"section":"programs","row":2,"id":"…","state":"draft","key":"대학 / 2028 / 캠퍼스 / 학과 / 전형 / guideline","fields":["quota","method"]}] }
```

- 행 번호(`row`)는 JSON 배열의 순서다(1부터). CSV에서는 머리글 다음 줄부터 세면 같다.
- 원장이 아니면 `42501 admin_required`, payload 형식이 틀리면 `22023 invalid_payload`를 돌려준다.
- 한도: 대학·출처 500, 전형·변경 3000행. 넘으면 나눠서 넣는다.

## 4. 원칙

- 공식 원문(대학 입학처·대교협·교육부·어디가·평가원)에 있는 값만 입력한다. 추정값과 미확인 값은 빈 칸으로 둔다.
- 시행계획과 확정 모집요강을 구분한다. 변경 전후는 원문 표현 그대로 적는다.
- 운영 DB 적용과 게시는 별도 승인 뒤에 한다.

## 5. 검증

`run_local.sh` 13단계(`admissions_import_e2e.sh`, 합성 자료)에서 다음을 확인했다.

- 미리보기를 해도 DB가 바뀌지 않는다.
- 적용: 대학 1, 출처 3(비공개), 전형 4(초안, 2027·2028 구분, 시행계획·모집요강 구분), 변경 1
- 빈 칸은 null, 0은 0으로 저장된다.
- 다시 실행하면 unchanged/skipped로 끝나고 중복이 생기지 않는다.
- 값이 다른 행은 conflict로 보고하고 덮어쓰지 않는다.
- 오류가 있는 행이 섞이면 전체가 취소된다.
- 일반 회원은 차단된다.

## 품질 검증 보고서 (2026-12-14 추가)

`scripts/admissions-quality-report.mjs`는 DB에 접속하지 않고, 자료를 고치지 않습니다. 기존 변환기의 오류·참고를 그대로 포함하며, 아래 검사를 추가합니다.

```bash
node scripts/admissions-quality-report.mjs --programs 전형.csv [--changes 변경.csv] [--totals 합계.csv] \
  --out-json report.json --out-md report.md     # 오류가 있으면 종료 코드 1
```

### 전형 CSV 선택 열 (DB로 보내지 않음)

| 열 | 값 | 용도 |
|---|---|---|
| quota_kind | 정원내 / 정원외 | 합계를 정원 내·외로 나눠 계산. 비어 있으면 어느 합계에도 확정 반영하지 않음 |
| review_status | 검증 완료 / 미확인 / 원문 불일치 / 대학 확인 필요 / 정정 발표 확인 / 변경 자료 반영 | 비어 있으면 미확인 |
| source_page | 12, 12-13, 14,31 | PDF 쪽 번호 |
| source_excerpt | 원문 표현 그대로 | 원문 불일치·대학 확인 필요일 때 필수 |
| doc_version | 예: 1차, 정정본 | 문서 버전 |
| correction_notice | 예 / 아니오 | 정정 공지 여부 |
| review_note | 자유 기재 | 검토 메모 |

### 합계 CSV (`--totals`)

열: `university, admission_year, campus, doc_stage, scope(전체|수시|정시|전형|모집단위), scope_value, quota_kind, declared_quota, complete(예|아니오), source_url, source_page, note`

- 원문에 적힌 합계와 행에서 더한 값을 비교합니다.
- `complete=예`이고, 빈 모집인원과 정원구분 미표시가 없을 때만 **합계 불일치(확정)**로 봅니다. 그 외에는 **참고(자료 미완성)**로 표시합니다.

### 검사 항목과 판정

| 검사 | 판정 |
|---|---|
| 모집인원 합계(대학 전체·수시·정시·전형·모집단위, 정원 내·외 분리) | 위 규칙 |
| 학년도 혼용(출처 제목의 학년도 ≠ admission_year, 같은 출처의 여러 학년도) | 오류 |
| 같은 전형 중복(완전 일치는 기존 오류, 공백·괄호·“전형” 차이는 확인) | 오류 / 확인 |
| 캠퍼스 누락(같은 대학의 다른 행에는 있음), 캠퍼스 표기 중복(서울 / 서울캠퍼스) | 확인 |
| 전형방법 반영비율: 단계별 % 합 ≠ 100, 100% 초과 | 확인 |
| 수능최저 표현: 등급 1~9, 영역 수 1~6, “합” 뒤 숫자, 합의 범위 | 확인 |
| 공식 출처 누락 | 오류 |
| 발표일·확인일 누락 | 확인 |
| 원문 불일치·대학 확인 필요 | **게시 보류**(쪽 번호·원문 표현이 없으면 오류) |

- 수능최저 검사는 표현 형식만 봅니다. 서로 다른 원문 표현 가운데 어느 쪽이 맞는지는 판단하지 않습니다(예: 원문 두 곳의 표현이 다른 경우).
- 분류:
  - 행: `ok`(정상) / `review`(미확인·확인 필요) / `hold`(게시 보류)
  - 요약 항목: 전체 대학 수, 전형 수, 정상, 미확인, 중복, 충돌, 합계 불일치, 출처 누락, 게시 보류
- 자동 수정은 하지 않습니다. 빈 값은 null로 유지합니다.

### 가져오기 차단 규칙 (PR #63 보완)

- 오류가 하나라도 있으면 가져오기 입력(payload)을 만들지 않습니다(`summary.importable=false`, `payload=null`). 여기서 오류는 변환기 오류와 품질 검사 오류를 모두 포함합니다.
  - 품질 검사 오류의 예: 학년도 불일치, 확정 합계 불일치, 합계 단계 혼합, 원문 불일치 자료의 쪽 번호·원문 표현 누락, 잘못된 합계 CSV
- 보고서 JSON(`--out-json`)에는 payload를 넣지 않습니다.
- 가져오기 입력은 `--out-payload`로만 받으며, 오류가 0일 때만 파일을 씁니다.
- 게시 보류 행(원문 불일치·대학 확인 필요)은 가져오기 입력에서 빠집니다.
  - 이 행에 딸린 변경 전후 기록도 함께 빠집니다.
  - 보류 행은 `--out-held` 파일(보류 묶음)로 따로 남기며, 이 파일은 가져오기 입력이 아닙니다.
- `admissions-csv-to-json.mjs`를 직접 실행해도 보류 상태 행이 있으면 오류로 멈춥니다. 보류 행을 섞어서 가져올 수 있는 경로가 없습니다.

### 합계 규칙

- 합계 CSV의 `quota_kind`는 필수입니다: 정원내 / 정원외 / 전체(정원내+정원외).
  - 각 행은 한쪽 합계에만 들어갑니다.
  - 정원구분이 없는 행은 어느 합계에도 넣지 않고 "미완성"으로 처리합니다.
- `doc_stage`를 비워 두었는데 시행계획 행과 모집요강 행이 섞여 있으면 "단계 혼합(계산 불가)" 오류가 됩니다. 두 단계를 섞어서 더하지 않습니다.
- `complete=예`인데 해당 행이 없으면 "확인" 대상이 됩니다(누락 여부 점검). 확정 오류는 아닙니다.
- 모집인원이 빈 칸(null, 미확인)인 경우와 0명인 경우를 구분합니다.
  - 0은 값으로 더합니다.
  - null이 있으면 합계를 "미완성"으로 봅니다.
  - 합계마다 `missing_quota`와 `zero_quota`를 따로 표시합니다.

### 운영 절차

```bash
node scripts/admissions-quality-report.mjs --programs 전형.csv --changes 변경.csv --totals 합계.csv \
  --out-md report.md --out-json report.json --out-payload payload.json --out-held held.json
```

1. `report.md`를 확인합니다. 오류가 0이 아니면 `payload.json`이 만들어지지 않습니다.
2. `payload.json`으로 `edu_admin_import_admissions(p_dry_run => true)`를 실행한 뒤 실제로 가져옵니다. 가져온 자료는 모두 초안이며, 보류 행은 들어가지 않습니다.
3. `held.json`의 행은 원문을 다시 대조합니다. 해소되면 CSV의 `review_status`를 고친 뒤 1번부터 다시 진행합니다.
4. 새 발표 자료는 기존 행을 덮어쓰지 않고 `changes` CSV(변경 전후)로 기록합니다. 변경 내용은 월요일 브리핑의 `source_links[].change_type`과 연결할 수 있습니다.

DB에서 게시를 강제로 막는 설계안: `docs/ADMISSIONS_PUBLISH_GUARD_DESIGN.md` (승인 전 적용하지 않음)

### 게시 안전장치 연계 (2026-12-14 추가)

- 전형 CSV에 검토 열이 하나라도 있으면 payload에 검토·문서 정보가 실립니다. 검토 열은 `review_status, source_page, source_excerpt, doc_version, correction_notice`이고, 출처 쪽 열은 `source_attachment_id, source_file_sha256, source_corrected_on, supersedes_source_url, supersede_relation`입니다. 이 정보는 DB까지 전달됩니다(계약: `docs/edu-release-api-contract.md` "게시 안전장치").
- 운영 DB에 `20261218090000` 마이그레이션을 적용하기 전에는 `--legacy 1`을 붙여 이전 형식 payload를 만듭니다. 붙이지 않으면 DB가 `invalid_field`로 거부합니다. 거부되면 아무것도 저장되지 않습니다.
- 오래된 파일 사용 방지:
  - 두 도구 모두 실행을 시작할 때 지정한 출력 파일(`--out`, `--out-payload`, `--out-held`, `--out-json`, `--out-md`)을 먼저 지웁니다. 검사가 실패하거나 중간에 멈추면 가져오기 파일이 남지 않습니다.
  - 보고서 `summary`에는 `generated_at`, `input_sha256`(입력 CSV별), `payload_sha256`이 들어갑니다. 가져오기 직전에 `sha256sum payload.json`이 `payload_sha256`과 같은지 확인합니다.
- `supersede_relation`: 미확인 / 정정본 / 대체 / 별도 문서. 같은 게시물에서 첨부파일 번호만 다른 문서처럼 관계가 확인되지 않은 경우에는 "미확인"으로 둡니다.

## 정시 군·입결 등록 (2026-12-15 추가)

- 정시 군: programs.csv 의 `csat_group`(가/나/다, 정시 행만)은 전형 등록 입력에 넣지 않고 따로 보낸다.
  `node scripts/admission-results-csv-to-json.mjs --groups programs.csv --out extras.json` → `edu_admin_set_csat_groups(groups, dry_run)`.
  전형을 먼저 등록한 뒤 실행한다(전형 자연 키로 찾음).
- 입결: `--results results.csv [--hold-years 2025]` → `edu_admin_import_results(results, dry_run)`.
  새 행은 초안·미확인. 같은 키 + 같은 값은 unchanged, 값이 다르면 conflict(덮어쓰지 않음). 한 행이라도 오류면 전체 취소.
  일괄 등록은 검증완료를 받지 않는다. 검증완료가 아니면 게시할 수 없다(트리거). 공개 조회 경로는 아직 없다(유료 권한 이후).
- 빈 칸은 원문에 없음(null). 최초합 성적·충원 인원 등 원문에 없는 값을 계산해 넣지 않는다.
