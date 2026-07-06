# iFax — 인터넷 팩스 보내기

파일(PDF/이미지) 또는 텍스트를 국내 팩스로 전송하는 웹앱. 기본은 실제 전송 없이 동작하는 Mock 모드.

## 실행
```bash
npm install
npm run dev   # http://localhost:3000
```

## 테스트
```bash
npm test
```

## 실제 팩스 업체 연결 (향후)
1. `lib/fax/types.ts`의 `FaxProvider` 인터페이스를 구현한 `lib/fax/<업체>-provider.ts` 추가
2. `lib/fax/index.ts`의 `getFaxProvider()`에 분기 추가
3. `.env`에 `FAX_PROVIDER=<업체>` 및 업체 API 키 설정
