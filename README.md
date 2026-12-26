# MY FAITH

모바일 우선 빈티지 픽셀 성경 서재.

## 기능
- 성경 읽기: Korean Daily Version(KDV) 본문 API 연동
- 새해 버킷리스트: 연도별 목표와 완료 상태 저장
- 감사일기: 하루 세 가지 감사 + 사진 한 장, 비공개 서버 저장
- AI 신앙 도우미: OpenAI Responses API
- 성경 퀴즈

## Vercel 환경변수
- OPENAI_API_KEY: OpenAI API 키
- OPENAI_MODEL: 선택, 기본값 gpt-6-luna
- MY_PASTOR_ACCESS_CODE: 개인 접근 코드
- DAILYGOD_API_KEY: DailyGod에서 발급한 무료 성경 API 키

Vercel Blob의 비공개 저장소 `my-faith-private`가 프로젝트에 연결되어야 합니다. 연결되면 Vercel OIDC 또는 저장소 연결 환경변수로 인증됩니다.

## 저장
- 감사일기 본문과 사진: Vercel Blob 비공개 저장소 (서울 리전)
- 버킷리스트와 AI 대화: 현재 브라우저 localStorage
- 성경 읽기 위치: 현재 브라우저 localStorage

## 주의
개인용 MVP이며 접근 코드를 공유하지 마세요. 현재 공용 접근 코드 기반이므로 추후 개인 계정 인증과 사용자별 데이터 분리를 추가하는 것이 좋습니다. 사진은 비공개 Blob에 저장하고 서버에서 접근 코드를 확인한 뒤 전달합니다.
