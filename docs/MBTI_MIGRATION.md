# MBTI 학습코칭 콘텐츠 이전 절차 (C1)

Claude 작성. 학원 원문은 GitHub에 올리지 않는다. 이 문서·도구·테스트에는 합성 문서만 들어 있다.

## 1. 조사 결과 (청라 cheongla-coaching main 4783eca)

| 현재 청라 화면 | 저장 위치 (원장 전용 비공개) | 문서 / 항목 | Edu 로 가져올 때 |
|---|---|---|---|
| 유형별 학습법 16 + 기질 종합편 NF·NT·SJ·SP | `cheongla_private.mbti_library` | 20 / 240 (문서마다 12항목) | 1~11항목 → `type`(16유형) · `group`(`temperament-NF` 등), 12항목 '원장 상담 가이드' → `operation`(원장 전용) |
| MBTI 학습법 소개 | `cheongla_private.mbti_articles` intro_learning, intro_letter | 2 / 13 | `introduction` (`intro-learning`, `intro-letter`) |
| 여섯 그룹 학습성향 (SJ·SP·NFJ·NFP·NTJ·NTP) | 같은 표 `groups` | 1 / 10 | `group` `six-groups`, **원장 전용**(원문에 '원장용 참고 자료' 명시) |
| 학부모 안내 (종합·SJ·SP·NF·NT) | 같은 표 parent_* | 5 / 31 | `parent` (`parent-overview`, `parent-sj` …) |

- 12개 항목: 유형·기질 이해 / 태도 방향성 / 강점·점검 행동 / 학습 능력·운영 설계 / 국어 / 수학 / 영어 / 과학탐구 / 사회탐구 / 학생 조언 / 학부모 조언 / 원장 상담 가이드. 과목별 학습전략은 5~9항목에 있다.
- 문서 JSON 구조 `{code, kind, temperament, category, title, frontmatter, curriculum, source:{filename, sha256, pages}, sections:[{id, title, body}]}` 와 출처 해시를 그대로 보존한다. 본문은 표(`| … |`)를 포함한 텍스트다.
- 출력: 청라는 같은 문서 JSON으로 인쇄·PDF를 만든다. Edu 화면도 `sections` 를 순서대로 출력하면 같은 내용이 된다.
- PR #46의 첫 내보내기 SQL은 은퇴한 예전 표(`cheongla_mbti_guides` 등)를 읽었다. 이번 v2로 교체했다.

**이전하지 않는 것**: 학생별 MBTI(`cheongla_mbti_preferences`), 학생별 처방(`cheongla_mbti_prescriptions`), 비공개 원문(`mbti_legacy_catalog`), 수정 이력, 은퇴한 예전 표, 휴지통·영구삭제된 문서와 항목.

## 2. 절차 (원장 승인 후 일반 ChatGPT)

1. 청라 SQL Editor에서 `supabase/inspect/cheongla_mbti_export.sql` 아래의 **개수 대조** 쿼리를 실행한다.
   - 기대값은 20/240, 8/54다.
2. 같은 곳에서 본 쿼리를 실행한다. 결과 JSON을 `cheongla.json`으로 저장한다.
   - 이 파일에는 학원 원문이 들어 있으므로 GitHub에 올리지 않는다.
   - 정상이면 이전 후보는 48개다(본문 28, 원장 상담 가이드 20).
3. Edu 원장 화면 또는 SQL에서 현재 MBTI 목록을 받는다(`edu_admin_list_mbti`의 draft·published·trashed를 합친 것). `edu.json`으로 저장한다.
4. 청재영어 원문이 확보되면 같은 형식(`source: 'cheongjae'`, `source_ref: 'cheongjae:<원본 식별자>'`)의 `cheongjae.json`을 만든다.
5. 검증 도구를 실행한다.
   `node scripts/mbti-migration-report.mjs --cheongla cheongla.json [--cheongjae cheongjae.json] --edu edu.json --out report`
   - `report/report.md`
     - 항목별 예상 결과(imported / skipped / conflict)
     - 빠진 유형·문서
     - 형식 오류
     - 출처 안의 중복
     - 청라↔청재 비교: 본문 동일 / 다름 / 한쪽에만 있음 / 주소는 다르나 본문 동일
   - `report/batch-001.json` …: 가져오기에 그대로 넣을 묶음(300개 이하). 형식 오류가 있는 항목은 빠진다.
   - 형식 오류나 출처 안의 중복이 있으면 종료 코드 1로 끝난다. 이때는 가져오지 않는다.
6. Edu 원장 로그인 상태에서 묶음마다 `edu_admin_import_mbti({p_items})`를 호출한다.
   - 응답의 imported/skipped/conflict를 보고서의 예상과 대조한다.
   - 다시 실행해도 skipped만 나오므로 안전하다.
7. 모두 초안으로 들어간다. 원장이 원문과 대조한 뒤 게시하고 공개 범위(public/members)를 정한다. operation과 여섯 그룹은 원장 전용으로 남겨 둔다.
8. 청라와 청재가 같은 kind·slug인데 본문이 다르면 conflict다. 덮어쓰지 않고 원장이 비교해 수동으로 합친다.
9. 청라앱과 청재영어앱의 MBTI 메뉴는 제거하지 않는다.

## 3. 필요한 DB 변경

`20261217090000_edu_mbti_operation_slugs.sql`: 기질 종합편의 원장 상담 가이드(`operation` slug NF·NT·SJ·SP)를 허용한다. 6단계 전에 적용해야 한다.

## 4. 검증

`supabase/tests/run_local.sh` 12단계(`mbti_migration_e2e.sh`)에서 다음 흐름을 확인했다.

- 합성 청라 모형 DB(20문서×12항목 + 8문서, 휴지통 문서·항목 포함) → 내보내기 SQL → 검증 도구 → Edu 가져오기
- 결과
  - 48개를 가져오고, 다시 실행하면 48개 모두 skipped
  - 휴지통 항목은 제외
  - 원장 전용은 21개
  - 청재 비교: 동일·다름·청재에만 있음을 판별

## 이전 전후 대조와 되돌리기 (C1 보완)

원문 본문은 GitHub·대화창에 올리지 않고 지문(SHA-256)과 개수만 비교한다.

1. 청라 DB에서 읽기 전용으로 세 개를 실행해 로컬(비공개 폴더)에 저장
   - `supabase/inspect/cheongla_mbti_counts.sql` → counts.json (원본 문서·항목 수: 실제 운영 기준 library 20/240, article 8/54)
   - `supabase/inspect/cheongla_mbti_manifest.sql` → manifest.json (후보별 title·content·항목 지문, 청라 DB가 계산)
   - `supabase/inspect/cheongla_mbti_export.sql` → cheongla.json (기존 내보내기, 후보 CTE 는 manifest 와 같아야 하며 단위 검사가 확인)
2. 가져오기 전: `node scripts/mbti-migration-verify.mjs --counts counts.json --manifest manifest.json --cheongla cheongla.json --out v1`
   - 원본 28문서·294항목이 후보 48개(원문서 28·항목 294)로 모두 들어갔는지, 내보낸 파일이 잘리거나 바뀌지 않았는지 확인
3. 기존 보고서·배치(`mbti-migration-report.mjs`)로 초안 가져오기 (원장 승인 후)
4. 가져온 뒤: Edu 에서 `supabase/inspect/edu_mbti_import_manifest.sql` → edu-manifest.json, 위 명령에 `--edu-manifest edu-manifest.json`(청재가 있으면 `--cheongjae`) 추가
   - 후보마다 개수·제목·항목 본문·content 지문·공개 범위(원장 전용)가 같아야 통과. 하나라도 다르면 종료 코드 1 → 게시 중단
5. 실패 시 되돌리기: `supabase/rollback/mbti_import_rollback.sql`
   - 0단계 미리보기 → 1단계: 손대지 않은 학원 초안만 휴지통(복원 가능), 원장이 고친 것·Edu 자체 콘텐츠는 그대로
   - 2단계(주석, 원장 별도 승인): 다시 가져오려면 1단계에서 옮긴 행만 영구삭제. 가져오기는 휴지통 행도 skipped 로 보므로 이 단계 없이 재가져오기는 중복 없이 건너뛴다

검사: `tests/mbti-verify.test.mjs`(단위), `supabase/tests/mbti_migration_e2e.sh`(합성 청라 DB → 대조 → 변형 감지 → 되돌리기). 합성 자료는 보관 항목 1개를 빼서 293항목이다.
