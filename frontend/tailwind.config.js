/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#F5F6F7',
        surface: '#FFFFFF',
        subtle: '#EEF0F2',
        line: {
          DEFAULT: '#DFE3E8',
          subtle: '#ECEFF2',
          strong: '#C7CDD6',
        },
        ink: {
          DEFAULT: '#14171D',
          secondary: '#47505C',
          muted: '#636C79',
          faint: '#858E9B',
        },
        accent: {
          DEFAULT: '#0B6B6B',
          hover: '#085454',
          mid: '#148080',
          soft: '#EAF3F3',
          border: '#B7D7D7',
        },
        status: {
          pos: '#1F7A4C',
          'pos-ink': '#166534',
          'pos-soft': '#EDF7F0',
          'pos-border': '#BBE0C6',
          warn: '#B86D0B',
          'warn-ink': '#8A4E04',
          'warn-soft': '#FDF6E9',
          'warn-border': '#ECCE9E',
          neg: '#B33242',
          'neg-ink': '#9B2535',
          'neg-soft': '#FCEEEF',
          'neg-border': '#EABCC2',
        },
      },
      fontFamily: {
        sans: ['Figtree', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        display: ['Figtree', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
      boxShadow: {
        sheet: '0 1px 2px rgb(20 23 29 / 0.04)',
        raised: '0 10px 28px -12px rgb(20 23 29 / 0.14), 0 1px 2px rgb(20 23 29 / 0.06)',
        modal: '0 28px 64px -20px rgb(20 23 29 / 0.24), 0 2px 6px rgb(20 23 29 / 0.06)',
      },
      keyframes: {
        'fade-in': {
          from: { opacity: '0', transform: 'translateY(4px)' },
          to: { opacity: '1', transform: 'none' },
        },
        shimmer: {
          '100%': { transform: 'translateX(100%)' },
        },
      },
      animation: {
        in: 'fade-in 0.24s cubic-bezier(0.22, 1, 0.36, 1) both',
        shimmer: 'shimmer 1.6s infinite',
      },
      maxWidth: {
        site: '1200px',
        app: '1320px',
      },
    },
  },
  plugins: [require('tailwindcss-typography')],
}
