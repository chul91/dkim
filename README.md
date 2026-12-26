# MY PASTOR

모바일 우선 빈티지 픽셀 성경 서재 MVP.

## 기능
- AI 목사님: OpenAI Responses API 서버리스 엔드포인트
- 신앙 버킷리스트: 브라우저 localStorage 저장
- 마음의 고백: 브라우저 localStorage 저장
- 성경 퀴즈: 기본 5문항, 점수 및 해설

## 배포 (Vercel)
1. GitHub의 `chul91/dkim` 저장소를 Vercel에 Import 합니다.
2. Framework Preset은 Other로 선택합니다.
3. Environment Variables에 `OPENAI_API_KEY`와 `MY_PASTOR_ACCESS_CODE`를 추가합니다. 두 값 모두 필수입니다. 접근 코드는 다른 사람과 공유하지 마세요.
4. 선택적으로 `OPENAI_MODEL`을 지정할 수 있습니다. 기본값은 `gpt-6-luna`입니다.
5. Deploy를 누릅니다.

API 키와 접근 코드는 절대 브라우저 코드나 GitHub 저장소에 넣지 마세요. 공개 URL에 로그인 없이 게시하면 누구나 사이트를 볼 수 있으므로, AI API 호출은 개인 접근 코드로 보호합니다.

## 로컬 테스트
정적 파일과 Vercel 함수가 있으므로 Vercel CLI를 사용합니다.
```bash
npm i -g vercel
vercel dev
```

## 저장 및 개인정보
로그인 없는 개인용 MVP입니다. 버킷리스트, 고백, 대화 기록은 현재 브라우저의 localStorage에 저장됩니다. 서버 데이터베이스 동기화/백업은 아직 없습니다. 브라우저 데이터 삭제 시 사라질 수 있으므로 민감한 정보는 기록하지 마세요.

## 다음 단계
- PIN/로그인 또는 기기 잠금
- 데이터 내보내기 및 백업
- 성경 본문 검색 및 출처 연결
- 퀴즈 난이도/주제/문항 확장
- AI 대화 사용량 제한과 접근 제어
