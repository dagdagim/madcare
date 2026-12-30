/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        'deep-navy': '#17324D',
        'soft-aqua': '#A5F0ED',
        'aqua-mist': '#F0F5F5',
        'soft-gray': '#F5F8F8',
        'border-gray': '#D7E2E4',
        'muted-navy': '#4E626E',
        'clinical-success': '#1F7A4D',
        'clinical-warning': '#B7791F',
        'clinical-danger': '#C0392B',
        brand: {
          50: '#EDF7F6', 100: '#D6EDEB', 200: '#B0DBD8', 300: '#7DC3BF', 400: '#46A5A1',
          500: '#1F8985', 600: '#11706C', 700: '#0E5B58', 800: '#0F4947', 900: '#103C3B', 950: '#062423'
        }
      },
      fontFamily: {
        sans: ['"Atkinson Hyperlegible Next"', '"Noto Sans Ethiopic"', 'system-ui', 'Segoe UI', 'sans-serif']
      },
      fontSize: {
        '2xs': ['12px', '16px'],
        xs: ['13px', '18px'],
        sm: ['14.5px', '21px']
      },
      borderRadius: { lg: '6px', xl: '8px', '2xl': '10px', '3xl': '14px' },
      boxShadow: {
        sm: '0 1px 2px rgba(23, 50, 77, 0.05)',
        modal: '0 24px 48px -12px rgba(23, 50, 77, 0.28)'
      }
    }
  },
  plugins: []
};
