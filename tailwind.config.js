/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Noto Sans TC"', 'system-ui', 'sans-serif'],
      },
      colors: {
        bark: '#5b4636',
        leaf: '#4a7c3f',
        canopy: '#2f5233',
      },
    },
  },
  plugins: [],
};
