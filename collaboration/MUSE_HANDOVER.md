# 뮤즈 업무 인계
담당: [A01 · #164](https://github.com/logincj74-bit/icheong-edu/issues/164), [A03 · #165](https://github.com/logincj74-bit/icheong-edu/issues/165), [A04 · #161](https://github.com/logincj74-bit/icheong-edu/issues/161).
1. GitHub 접근 가능 여부와 최신 main을 확인. AGENTS.md, HANDOFF.md, MASTER_PLAN.md, TASK_BOARD.md를 읽는다.
2. A01에서 ChatGPT와 수집 담당 확정. 지정된 대학 공식 원문 및 CSV를 기존 수집 규칙에 따라 작성한다.
3. 최신 main으로부터 `muse/admission-compass-<task>` 생성. 기존 이청 Edu 모바일 UI·계정·성적·입시정보 보존. 메뉴, 시험 선택, 지원 가능 대학 탐색, 환산/입결/출처/자료부족 화면 구현. ChatGPT의 함수 인터페이스 합의 후 연동. 합성 데이터로 검증한다.
4. 브랜치/PR, 변경 파일, 기준 SHA, 구현 화면, 테스트 명령/결과, 미해결 사항, 데이터 증빙과 PR을 이슈에 기록. 운영 DB 구조 변경 시 SQL·롤백 초안만 작성. main 병합·정식 배포하지 않는다.
