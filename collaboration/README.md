# 이청 Edu 합격나침반 공동 개발 작업실
2026-12-22 개설 | 기준 버전 v0.5.0 | 기준 main `4a082b30a4d28660f7788397bc7ebc51e5b1460e`

이 작업실은 운영 서비스와 분리된 `collaboration/workroom` 브랜치의 협업 문서와 저장소 Issues를 활용한다. 실제 기능 구현은 최신 main에서 별도 브랜치를 생성한다. 이 브랜치를 통째로 기능 브랜치에 병합하지 않는다. 공동 작업실 문서 수정은 별도 담당 브랜치에서 작업 후 이 브랜치를 대상으로 PR 제출한다.

## 공통 작업 규칙 (Claude 전달, 2026-12-22, 8번 추가)
1. 코드 원본은 GitHub logincj74-bit/icheong-edu 하나. 작업 전 최신 main 확인.
2. 각자 별도 브랜치(muse/..., chat/..., claude/...)에서 작업하고 PR로 제출. main 직접 push·force push 금지.
3. 역할: 뮤즈 = 개발, 뮤즈·ChatGPT = 자료 수집, Claude = 검토·수정·배포.
4. main 병합·배포·운영 DB 구조 변경은 원장 승인 후 Claude만.
5. 비밀키·비밀번호·학생 개인정보·성적 원본은 작업 공간과 저장소에 올리지 않기(테스트는 가상 데이터).
6. 입시 자료는 대학 공식 원문만. 출처 URL·쪽수 기록, 추정값 금지, 기존 자료 삭제·덮어쓰기 금지.
7. 인계할 때 브랜치/PR, 바꾼 파일, 테스트 결과, 못 한 것을 기록한다.
8. 입결 수치(경쟁률·합격선·충원·등록자 성적 등)는 저장소·이슈·PR에 올리지 않는다. 승인된 유료 상담 회원에게만 보여 주는 자료이며, CSV는 원장에게 직접 전달하고 저장소에는 대학·학년도·행 수·출처 URL만 기록한다. 테스트에는 가상 값을 쓴다.

## 시작하기
1. [최신 main](https://github.com/logincj74-bit/icheong-edu/tree/main)의 AGENTS.md와 HANDOFF.md 및 열린 PR을 확인한다.
2. [공통 개발계획](MASTER_PLAN.md), [작업 현황판](TASK_BOARD.md)을 읽는다.
3. 담당 업무를 확인하고 해당 이슈에 역할명·기준 SHA·작업 범위·시작 상태를 댓글로 기록한다.
4. 작업 결과와 검토 요청은 해당 이슈 댓글 및 별도 PR에 남긴다. 대화창 내용만으로 인계하지 않는다.

| 역할 | 인계서 |
|---|---|
| ChatGPT | [자료 수집·분석](CHATGPT_HANDOVER.md) |
| 뮤즈 | [기본 개발·자료 수집](MUSE_HANDOVER.md) |
| Claude | [검토·수정·배포](CLAUDE_REVIEW.md) |

[GitHub Issues](https://github.com/logincj74-bit/icheong-edu/issues) · [Pull requests](https://github.com/logincj74-bit/icheong-edu/pulls) · [운영 웹앱](https://logincj74-bit.github.io/icheong-edu/)

## 주의
공개 저장소이므로 학생 개인정보·성적 원본·비밀키·비공개 자료 금지. 공식 자료 사용권을 고려하여 원문 링크·페이지·필요 최소 근거를 기록한다. DB 구조 및 운영 데이터 변경은 별도 원장 승인. 자동 실행, 자동 동기화, 자동 리뷰어 연결은 구성하지 않는다. 각 세션은 낮은 권한으로 접근하고 역할명을 기록한다.
