# MD 변환기 (개선판)

아이폰 Safari에서 홈 화면에 추가해 쓰는 마크다운 변환 PWA입니다.
이 폴더 전체를 그대로 https 서버에 올리면 됩니다. (index.html 하나만 올리면 동작하지 않아요.)

## 폴더 구성
- `index.html` 화면
- `app.js` 앱 동작
- `styles.css` 미리 빌드한 Tailwind CSS (쓰는 클래스만, 약 22KB)
- `sw.js` 오프라인용 서비스 워커
- `manifest.webmanifest`, `icons/` 홈 화면 아이콘
- `vendor/` 라이브러리 로컬 사본 (marked 12.0.2, turndown 7.2.0, turndown-plugin-gfm 1.0.2, mammoth 1.8.0, DOMPurify 3.5.1) — 라이선스는 `vendor/LICENSES.txt`
- `build-src/` styles.css를 다시 만들 때만 필요

## GitHub Pages로 올리기
1. GitHub에서 새 저장소를 만들고 이 폴더 안의 파일을 모두 올립니다.
2. 저장소 Settings → Pages → Branch를 `main` / `(root)`로 저장합니다.
3. 잠시 뒤 나오는 `https://아이디.github.io/저장소이름/` 주소를 아이폰 Safari로 엽니다.
4. 공유 버튼 → 홈 화면에 추가.

한 번 열고 나면 앱 파일이 아이폰에 저장되어, 그다음부터는 인터넷 없이도 바로 열립니다.
서비스 워커는 https(또는 localhost)에서만 동작합니다. 파일을 컴퓨터에서 바로 열면(file://) 앱은 되지만 오프라인 저장은 되지 않아요.

## 파일을 고친 뒤 다시 올릴 때
`sw.js` 맨 위 `CACHE_VERSION` 숫자를 하나 올려야 아이폰이 새 버전을 받아 갑니다.
새 버전은 앱을 한 번 열었다 닫은 뒤 다음 실행부터 적용됩니다.
