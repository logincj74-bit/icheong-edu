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
