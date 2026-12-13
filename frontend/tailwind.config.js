/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          50: '#f4f6fb',
          100: '#e6ebf5',
          200: '#cbd5e8',
          300: '#9fb0d0',
          400: '#6d83ae',
          500: '#4a5f8c',
          600: '#374a70',
          700: '#273954',
          800: '#1b2942',
          900: '#101b2e',
          950: '#0a1220',
        },
        teal: {
          50: '#effcf9',
          100: '#d5f7ee',
          200: '#acefde',
          300: '#75e2ca',
          400: '#3fceb2',
          500: '#1bb39a',
          600: '#11907e',
          700: '#117367',
          800: '#135c54',
          900: '#124c46',
        },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px 0 rgb(16 27 46 / 0.04), 0 1px 3px 0 rgb(16 27 46 / 0.06)',
        raised: '0 8px 24px -12px rgb(16 27 46 / 0.18)',
      },
    },
  },
  plugins: [],
}
