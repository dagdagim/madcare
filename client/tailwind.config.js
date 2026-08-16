/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        'deep-navy': '#283B51',
        'soft-aqua': '#A5F0ED',
        'aqua-mist': '#E3EFEF',
        'soft-gray': '#F4F5F5',
        'border-gray': '#D9E8E8',
        'muted-navy': '#50606A',
        'clinical-success': '#2E8B57',
        'clinical-warning': '#E9A23B',
        'clinical-danger': '#D9534F',
        brand: {
          50: '#F2FCFC',
          100: '#E3EFEF',
          200: '#C7EBEA',
          300: '#A5F0ED',
          400: '#64DFDB',
          500: '#2A9D8F',
          600: '#176B87',
          700: '#283B51',
          800: '#1A293B',
          900: '#101B27',
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      boxShadow: {
        'card': '0 2px 8px -2px rgba(40, 59, 81, 0.08), 0 1px 4px -1px rgba(40, 59, 81, 0.04)',
        'modal': '0 20px 25px -5px rgba(40, 59, 81, 0.15), 0 10px 10px -5px rgba(40, 59, 81, 0.04)',
      }
    },
  },
  plugins: [],
}
