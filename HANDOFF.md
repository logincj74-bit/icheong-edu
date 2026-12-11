# 이청 Edu 개발 인계서

기준일: 2026-12-10
상태: 초기 개발. 정식 배포 전.

## 인프라
- GitHub: https://github.com/logincj74-bit/icheong-edu
- Supabase: atgduegsperebglquevq, 개인 조직, 서울, ACTIVE_HEALTHY.
- 기존 테이블: edu_profiles, edu_exams, edu_scores, edu_favorites, edu_admission_sources, edu_briefings. RLS 적용, 초기 security advisors 지적 0건. 실제 계정별 접근 테스트는 미완료.
- 목표 주소: edu.icheong.com (DNS/Pages 연결 미완료).
- icheong-home의 Edu 소개 영역은 정식 배포 확인 후 연결.
- 청라와 Trip 서버 및 저장소 변경 금지.

## 요구 기능
공식 청라 로고 원본 유지 (기존 청라 앱 assets/cheongla-icon-192-v2.png 및 180-v2.png 확인, 실제 브랜드 자산 검증 필요). 독립 회원 가입, 학원별 권한, 학생/학부모 연결, 모의고사 날짜/기관/회차별 기록, 사진/PDF/엑셀 검증 후 등록, 성적 추이, 대학 공식 전형 데이터, 수능 최저 및 환산점수, 상담 PDF, 월요일 주간 브리핑 검토 후 게시. 전국 대학 자료 미확인 필드는 추정 금지. PWA 및 이후 스토어 출시.
## 다음 작업
1. 최신 main과 기존 파일 확인, 기능 브랜치 생성.
2. 초기 프런트엔드, 공개용 Supabase 키 연결 및 이메일 인증 리디렉션 설정.
3. 회원 인증과 실제 계정별 RLS 검증. 학원/학부모/관리자 권한은 현재 미구현.
4. 성적 및 입시 데이터 입력/검증, UI 및 자동 브리핑 연동.
5. Pages 테스트 배포, DNS/HTTPS, 실기기 확인 후 홈페이지 연결.
## 주의
시제품 v0.2는 이전 대화에서 제작한 로컬 파일이며 저장소에 등록되었다고 가정하지 말 것. 공식 데이터 초기 35개 행은 전국 완성본 아님. 운영 중인 타 서비스에 손대지 말 것. 유료 인프라 변경은 비용 확인. 실제 테스트 결과만 기록.

## v0.3 테스트판 (2026-12-10)
- 추가: index.html, app.js, manifest.webmanifest. 기존 청라 아이콘 경로 사용. 이메일 가입/로그인/로그아웃, 본인 시험 등록·조회, 공개 브리핑 조회 코드 작성.
- 공개용 Supabase 키만 사용. DB 변경 없음.
- 정적 검사: HTML ID 연결, 중복 ID, manifest JSON, 비밀 키 패턴 확인. 실제 브라우저/인증/RLS 계정 격리 미검증.
- 아직 성적 입력, 비밀번호 복구, 학원/학부모 권한, 자동 수집, 완전한 PWA 오프라인 기능 미구현.
- Pages 활성화 및 Auth Site URL/Redirect URLs 설정 후 가상 테스트 계정으로 검증할 것. 실학생 데이터 입력 금지.
- 기존 청라, Trip, 홈페이지 변경 없음.

## v0.4 인증 개발 후보 (2026-12-11)
- 회원 비밀번호 재설정 요청/복구 화면, 프로필 조회 및 저장 구현. 기존 시험 및 브리핑 유지.
- 기존 DB 스키마 및 정책 조회 완료, 6개 테이블 RLS 활성 확인. DB 변경 없음.
- HTML ID 중복 및 JS 참조 정적 검사 통과. 실제 이메일 인증/복구, 로그인 및 RLS 계정 격리 미검증.
- Auth URL 설정은 연결 도구에서 지원하지 않아 Dashboard 설정 필요. 회원 탈퇴 미구현. 검증 전 병합 금지.
