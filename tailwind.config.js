/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './*.tsx', './components/**/*.tsx', './hooks/**/*.tsx'],
  theme: {
    extend: {
      colors: {
        'gray': {
          950: '#0C0C0F',
          900: '#111217',
          800: '#1A1B23',
          700: '#282A36',
          600: '#44475A',
          200: '#E1E1E6',
          100: '#F7F7F8',
        },
        'primary': {
          500: '#8A42E5',
          600: '#7638C2',
        }
      },
      keyframes: {
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'fade-in-up': {
          '0%': { opacity: '0', transform: 'translateY(20px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        }
      },
      animation: {
        'fade-in': 'fade-in 0.3s ease-out',
        'fade-in-up': 'fade-in-up 0.5s ease-out'
      }
    }
  },
};
