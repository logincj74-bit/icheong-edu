# 공지 게시 기능 공동 작업 규격

기준 main 457824b (v0.4.6). Work: 화면·테스트·HANDOFF. Claude: supabase/.
기존 edu_briefings는 week_start UNIQUE인 주간 자료이므로 변경하지 않는다.
공지 원고는 일반 채팅에서 작성하고 원장이 직접 검토·게시한다.

## 저장 모델

- 새 edu_notices: id(uuid), title(앞뒤 공백 제외 1~120자), body(1~10000자), is_pinned(boolean), state(draft/published/trashed), version(bigint, 최초 1), created_at, updated_at, published_at(nullable).
- 본문은 일반 텍스트. HTML·첨부·예약 게시·알림 발송은 이번 범위 밖이다.
- 날짜·version은 서버가 관리한다. 공지에 회원 식별자·학생 기록을 저장하지 않는다.
- RLS 활성화, 클라이언트의 테이블 직접 읽기·쓰기 권한 없음. 공개 조회와 원장 관리 RPC만 사용한다.
- 쓰기 함수는 기존 edu_admin_require()를 재사용한다. 이메일·메타데이터로 권한 판단 금지.
- 공지 휴지통은 state=trashed로 관리. 자동/영구삭제 없음. 복원은 초안으로만 한다.

## RPC (화면은 이 이름·인자만 전송)

### edu_public_list_notices(p_limit integer, p_offset integer)

anon·authenticated 호출 가능. published만 반환한다.
최대 20, offset 음수는 0. 고정 우선 → published_at 내림차순 → id 순.
응답: {records:[{id,title,body,is_pinned,published_at,updated_at}],has_more:boolean}.
초안/휴지통/내부 version/state는 공개 응답에 포함하지 않는다.

### edu_admin_list_notices(p_state text, p_limit integer, p_offset integer)

p_state: draft/published/trashed. 원장만. 최대 20.
정렬: updated_at 내림차순 → id 순.
응답: {records:[{id,title,body,is_pinned,state,version,created_at,updated_at,published_at}],has_more:boolean}.

### edu_admin_save_notice(p_id uuid, p_title text, p_body text, p_is_pinned boolean, p_expected_version bigint)

- 신규: p_id=null, p_expected_version=null. draft로만 생성.
- 기존: p_expected_version 필수. 휴지통 수정 불가.
- 저장 결과는 항상 draft. 게시 중인 공지를 수정·저장하면 공개가 취소되고 다시 게시해야 한다.
- 기존 저장 시 version 증가, updated_at 갱신, published_at=null.
- 응답: {status:"ok",record:관리자 레코드}.

### edu_admin_notice_action(p_id uuid, p_action text, p_expected_version bigint)

- publish: draft → published, published_at=서버 현재시각.
- unpublish: published → draft, published_at=null.
- trash: draft/published → trashed, published_at=null.
- restore: trashed → draft, published_at=null. 자동 재게시 없음.
- 원장만 호출. 행 잠금·version 검사 후 원자적으로 처리. 성공 시 version 증가.
- 응답: {status:"ok",record:관리자 레코드}.

## 오류·검증

- 42501: 원장 권한 없음. 일반/익명 관리 RPC 차단.
- 22023: 잘못된 인자/상태 전환.
- 23514: 제목·본문 길이/형식 위반.
- P0002: 대상 없음.
- 40001: expected_version 불일치. 다른 기기의 변경을 덮어쓰지 않는다.
- 자동 재시도하지 않음. 작성 화면은 오류 시 입력을 유지한다.
- 사용자 입력 title/body를 SQL 또는 HTML로 실행하지 않는다.
- 익명·일반 회원은 공개된 공지만 조회, 초안·휴지통 및 전체 테이블 직접 접근 불가.
- 저장은 게시와 분리. 원장 화면에서 공개 범위·수정 시 게시 취소를 명시한다.
- 테스트: 신규 초안, 공개 조회 차단, 게시·취소·수정 후 초안, 고정 정렬·페이지, 휴지통·초안 복원, 범위, 원장 위조 차단, version 충돌·동시 요청.

## 운영 절차

Claude는 새 마이그레이션·격리/동시성 테스트·기대 스키마를 초안 PR로 제출한다.
운영 DB·main·화면·HANDOFF는 변경하지 않는다. Work가 통합 검토·검사 후 운영에 적용하고 배포한다.
실제 개강 공지 게시/메일·푸시 전송은 개발 검증에 포함하지 않는다.
