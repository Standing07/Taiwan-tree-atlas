/** @type {import('tailwindcss').Config} */
const EARTH = {
  50: '#f4ead6', 100: '#ebdfc6', 200: '#dccbab', 300: '#c6b18c', 400: '#806c50',
  500: '#6d5b43', 600: '#594934', 700: '#463828', 800: '#382c1f', 900: '#2b2118',
};

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Iansui', '"Noto Sans TC"', 'system-ui', 'sans-serif'],
      },
      borderRadius: { xl: '0.6rem', '2xl': '0.75rem' },
      colors: {
        // 大地色系（2026-12-28）：gray／stone 都換成紙色到樹皮色，元件的 class 不用改。
        white: '#fdf7e9',
        gray: EARTH,
        stone: EARTH,
        bark: '#7a4e2d',
        leaf: '#5f7434',
        canopy: '#3f5021',
      },
    },
  },
  plugins: [],
};
