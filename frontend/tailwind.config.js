/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: 'rgb(var(--c-canvas) / <alpha-value>)',
        surface: 'rgb(var(--c-surface) / <alpha-value>)',
        subtle: 'rgb(var(--c-subtle) / <alpha-value>)',
        line: {
          DEFAULT: 'rgb(var(--c-line) / <alpha-value>)',
          subtle: 'rgb(var(--c-line-subtle) / <alpha-value>)',
          strong: 'rgb(var(--c-line-strong) / <alpha-value>)',
        },
        ink: {
          DEFAULT: 'rgb(var(--c-ink) / <alpha-value>)',
          secondary: 'rgb(var(--c-ink-secondary) / <alpha-value>)',
          muted: 'rgb(var(--c-ink-muted) / <alpha-value>)',
          faint: 'rgb(var(--c-ink-faint) / <alpha-value>)',
        },
        accent: {
          DEFAULT: 'rgb(var(--c-accent) / <alpha-value>)',
          hover: 'rgb(var(--c-accent-hover) / <alpha-value>)',
          mid: 'rgb(var(--c-accent-mid) / <alpha-value>)',
          soft: 'rgb(var(--c-accent-soft) / <alpha-value>)',
          border: 'rgb(var(--c-accent-border) / <alpha-value>)',
        },
        status: {
          pos: 'rgb(var(--c-pos) / <alpha-value>)',
          'pos-ink': 'rgb(var(--c-pos-ink) / <alpha-value>)',
          'pos-soft': 'rgb(var(--c-pos-soft) / <alpha-value>)',
          'pos-border': 'rgb(var(--c-pos-border) / <alpha-value>)',
          warn: 'rgb(var(--c-warn) / <alpha-value>)',
          'warn-ink': 'rgb(var(--c-warn-ink) / <alpha-value>)',
          'warn-soft': 'rgb(var(--c-warn-soft) / <alpha-value>)',
          'warn-border': 'rgb(var(--c-warn-border) / <alpha-value>)',
          neg: 'rgb(var(--c-neg) / <alpha-value>)',
          'neg-ink': 'rgb(var(--c-neg-ink) / <alpha-value>)',
          'neg-soft': 'rgb(var(--c-neg-soft) / <alpha-value>)',
          'neg-border': 'rgb(var(--c-neg-border) / <alpha-value>)',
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
