// Tailwind CSS 3.4.17 설정 — 원본의 tailwind.config 와 동일
/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['../index.html', '../app.js'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', '"Apple SD Gothic Neo"', '"Malgun Gothic"', 'sans-serif'],
        mono: ['"SF Mono"', 'Menlo', 'Monaco', 'Consolas', 'monospace']
      }
    }
  }
};
