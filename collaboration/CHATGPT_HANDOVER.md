# ChatGPT 업무 인계
담당: [A01 · #164](https://github.com/logincj74-bit/icheong-edu/issues/164), [A02 · #163](https://github.com/logincj74-bit/icheong-edu/issues/163), [A05 · #160](https://github.com/logincj74-bit/icheong-edu/issues/160).
1. 최신 main과 AGENTS.md/HANDOFF.md 및 공동 인벤토리를 읽는다.
2. 공식 자료를 수집하고 자료 단위 담당자를 뮤즈와 분리한다. 미확보/충돌은 기록. 기존 의대 39개교 완료 등 과거 기록은 현재 현황 확인 후 활용한다.
3. 공식 환산 함수 및 검증용 합성 사례를 별도 브랜치 `chat/admission-engine-<task>`에서 작성한다. 먼저 뮤즈와 함수 입출력 계약을 이슈로 공유한다.
4. 자료와 코드를 공통 이슈/PR로 인계한다. 자료 수집도 `chat/...` 브랜치에서 작업한다. 인계 시 브랜치/PR, 변경 파일, 테스트 결과, 못 한 일을 기록한다. 운영 DB 직접 수정, 실제 학생 자료 공개, main 병합 및 배포 금지.
5. 원문 근거와 실제 테스트 결과, 분석 한계를 기록한다. 검증 없는 합격확률 출력 금지.
