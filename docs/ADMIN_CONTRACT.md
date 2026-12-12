# 원장 관리자 기능 호출 규격 초안

Work 브랜치 feature/edu-admin-console. 기준 main 5d01ff8.
Claude는 supabase/를 맡고 Work는 app.js, index.html, admin.js와 HANDOFF.md를 맡는다.

## 서버 호출

- edu_admin_context() → {"is_admin":true|false}
- edu_admin_list_records(p_kind text, p_deleted boolean, p_limit integer, p_offset integer)
  → {"records":[{"key":json object,"label":text,"summary":text,"deleted_at":text|null,"values":json object}],"has_more":boolean}
- edu_admin_record_action(p_kind text, p_key jsonb, p_action text)
  → {"status":"ok"}
- kind는 exams, scores, goals. key는 실제 PK 객체.
- action은 trash, restore, purge. purge는 휴지통 행에만 허용.
- values는 수정 화면의 현재 값이다. exams는 exam_date/provider/title/admission_year/round_no, scores는 subject/elective/raw_score/standard_score/percentile/grade, goals는 target/metric만 제공한다.
- edu_admin_update_record(p_kind text, p_key jsonb, p_values jsonb)로 수정한다. scores는 subject 변경 불가, 나머지 점수·elective만 허용. exams는 위 허용 필드, goals는 target만 허용한다.
- 삭제·복원·영구삭제 호출에는 p_patch를 보내지 않는다. 휴지통 key는 trash_id만 돌려보낸다.
- 모든 함수는 서버의 권한 테이블로 요청자를 검증. 역할은 사용자 수정 가능한 메타데이터에서 읽지 않는다.
- 목록은 개인정보 최소 표시. 페이지당 최대 20개. SELECT 권한을 다른 회원에게 넓히지 않는다.
- 중복 복원 23505, 권한 42501, 이미 삭제되거나 없는 대상 P0002를 UI에서 안내한다.
- 시험 휴지통 이동 시 연결 성적의 가시성·목표의 영향, 복원·영구삭제 원자성을 정의하고 테스트한다.
- 권한 확인 실패는 관리자 화면을 닫는다. 목록 조회 실패는 기존 목록을 비우고 재시도 안내. 서버 적용 전 운영에 UI를 배포하지 않는다.

## 다음 통합 범위

Work가 시험 정보·점수·목표의 수정 화면을 기존 입력 흐름과 연결한다.
Work 수정 화면은 PR #23의 edu_admin_update_record와 p_values를 사용한다.
브리핑·입시자료 게시와 회원 승인 관리의 추가 RPC는 이번 개인 기록 처리와 분리해 후속 인계한다.
관리자 최초 지정은 Work가 원장님의 실제 Edu 인증 계정을 확인한 뒤 UUID로 적용한다.
회원 탈퇴는 기존 영구삭제 절차이며 일반 기록 복원과 혼동하지 않는다.
