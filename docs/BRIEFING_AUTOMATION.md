# 주간 입시 브리핑 자동화 수신 (C2)

매주 월요일 2028학년도 입시 주간 브리핑 작업의 결과를 이청 Edu 에 **비공개 초안**으로 등록하는 방법이다.
기존 자동화 작업을 새로 만들지 않는다. 기존 작업의 결과를 받는 수신 경로만 제공한다.

## 1. 경로 두 가지

| 경로 | 언제 | 호출 | 인증 |
|---|---|---|---|
| A. 서버 호출 | 자동화가 HTTP POST 를 보낼 수 있을 때 | Edge Function `edu-briefing-ingest` → `edu_ingest_briefing` | `EDU_INGEST_TOKEN` (서버 비밀 값) |
| B. 수동 가져오기 | 자동화가 서버 호출을 못 할 때 (현재 기본) | 관리자 화면 → `edu_admin_ingest_briefing` | 원장 로그인 (`edu_admin_require`) |

**확인 결과**: ChatGPT 예약 작업이 인증 헤더를 붙인 POST 를 운영 서버로 보낼 수 있는지는 이 개발 환경에서 확인할 수 없었다.
확인되기 전까지는 B 경로를 쓴다. 자동화 결과를 아래 JSON 형식으로 출력하게 하고, 원장이 관리자 화면에 붙여 넣는다.
A 경로를 쓰려면 토큰을 자동화 설정의 비밀 값 저장 기능에 넣을 수 있어야 한다. 프롬프트 본문·대화·GitHub 에 토큰을 적으면 안 된다.

## 2. 보낼 JSON

```json
{
  "request_id": "wk-2028-2027-01-04",
  "briefing": {
    "week_start": "2027-01-04",
    "title": "2028학년도 입시 주간 브리핑 (1월 1주)",
    "body": "본문 (최대 20000자)",
    "admission_year": 2028,
    "universities": ["대학 이름"],
    "source_links": [
      { "title": "자료 제목", "url": "https://공식주소",
        "publisher": "university|kcue|moe|adiga|kice|other",
        "announced_on": "2026-12-30", "verified_at": "2027-01-03T09:00:00+09:00",
        "change_type": "new|changed|correction|reference", "note": "변경 요약 (선택)" }
    ]
  }
}
```

- `week_start` 는 월요일. `request_id` 는 영문·숫자·`._:-` 8~100자. 한 번의 실행마다 고정 값(예: `wk-학년도-주시작일`, 재실행이면 `-r2` 추가).
- 확인되지 않은 수치·날짜는 넣지 않는다(키를 빼거나 null).
- `change_type` 로 신규 자료와 변경 사항을 구분한다. 변경 전후 비교는 본문과 `note` 에 적는다.

## 3. 결과와 재시도

| status | 뜻 | 자동화 동작 |
|---|---|---|
| created / updated | 초안 생성·갱신 | 끝. 원장이 검토 후 게시 |
| unchanged | 같은 내용 | 끝 |
| locked | 원장이 저장·게시·휴지통 처리한 주 → 덮어쓰지 않음 | 끝. 바꿀 내용은 원장에게 알림 |
| failed (422) | 형식 오류 | 고쳐서 **새 request_id** 로 |
| failed (503, retry=true) | 일시 오류 | **같은 request_id** 로 잠시 후 재시도 |
| request_id_reused | 같은 request_id 에 다른 내용 | 새 request_id 로 |

같은 요청을 여러 번 보내도 브리핑은 1건이다(`replayed: true`). 수신 기록(`edu_briefing_ingest_log`)에는 결과·오류·시도 횟수·내용 해시만 남고 본문은 남지 않는다.

## 4. 배포 (운영 적용 담당자, 원장 승인 후)

1. 마이그레이션 `20261217110000_edu_briefing_ingest.sql` 적용.
2. A 경로를 쓸 때만:
   - 토큰 생성: `openssl rand -base64 48`
   - `supabase secrets set EDU_INGEST_TOKEN=...`
   - `supabase functions deploy edu-briefing-ingest --no-verify-jwt`
3. 토큰을 바꾸면 secrets 를 다시 설정한다. 노출이 의심되면 즉시 교체한다. 토큰이 없거나 32자 미만이면 함수는 모든 요청을 503 으로 거부한다.

## 5. 되돌리기

- 함수: `supabase functions delete edu-briefing-ingest`
- DB: 마이그레이션 머리말의 drop 문. 이미 등록된 초안 브리핑은 그대로 남는다.
