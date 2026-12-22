# Claude 최종 검토·배포 인계
담당: [A06 · #162](https://github.com/logincj74-bit/icheong-edu/issues/162). [A02 · #163](https://github.com/logincj74-bit/icheong-edu/issues/163), [A03 · #165](https://github.com/logincj74-bit/icheong-edu/issues/165), [A04 · #161](https://github.com/logincj74-bit/icheong-edu/issues/161), [A05 · #160](https://github.com/logincj74-bit/icheong-edu/issues/160) 산출물 확보 후 검토.
- 최신 main/열린 PR 및 별도 개발 브랜치 확인. 기존 변화 보존, 중복 수정 최소화. 추가 수정은 `claude/...` 브랜치에서 작업하고 PR 제출; main 직접 push 및 force push 금지.
- 공식 원문·모집단위·학년도·환산 공식·입결 비교 기준을 독립적으로 검증. 누백·합격확률은 충분한 표본/검증 전 공개 금지. 전 모집단위·특수학과·간호 예외 정책 확인.
- RLS/RPC, 권한 격리, 개인정보 및 민감정보, 기존 계정·입시자료·성적·브리핑 회귀 검사. 가상 자료 사용. npm run build, npm test, npm run test:browser. 미실행/실패는 기록.
- 수정·재검증 후 버전/PR/테스트/DB 변경/롤백 및 예상 배포 영향 보고. 원장 승인 후 Claude만 main 병합 및 정식 배포, 운영 DB 구조 변경은 별도 원장 승인 후 Claude만. 실제 Pages 및 운영 URL 확인.
- 최종 보고: PR, main SHA, 버전, CI 결과, 운영 URL 확인 결과, 미해결 결함, 데이터 검증 범위. 실제 성공 확인 전 완료 주장 금지.
