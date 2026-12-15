# styles.css 다시 만들기 (index.html 이나 app.js 에서 Tailwind 클래스를 바꿨을 때만)

이 폴더에서:

    npx tailwindcss@3.4.17 -c tailwind.config.js -i input.css -o ../styles.css --minify

그 다음 `sw.js` 맨 위의 `CACHE_VERSION` 숫자를 하나 올리세요.
