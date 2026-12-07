# NEON ROOM 소스

압축을 풀고 neon-room 폴더에서 실행하세요. Node.js·npm과 Python 3가 필요합니다. Python은 소스 ZIP 패키징과 로컬 서버에 사용합니다.

```bash
npm ci
npm run build
python3 -m http.server 4173 --directory dist
```

브라우저에서 http://localhost:4173/ 를 엽니다.

- src/: 이미지 처리와 화면 동작
- public/: 화면과 스타일, 샘플
- tests/: 핵심 테스트
- docs/recreation-prompt.md: 재구성한 개발 프롬프트
- docs/react-nextjs-roadmap.md: React·Next.js 이식 과제 로드맵

누끼 모델은 첫 사용 시 네트워크로 내려받습니다. node_modules와 모델 데이터는 포함하지 않았습니다.
