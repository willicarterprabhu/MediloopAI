/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: '#F5C542',
        'primary-light': '#1A1508',
        cream: '#000000',
        card: '#0A0905',
        border: '#5A4719',
        text: '#EADFBE',
        muted: '#B5A77E',
        warn: { bg: '#2A1B08', text: '#FBBF24' },
        danger: { bg: '#2D0D12', text: '#FCA5A5' },
        success: { bg: '#092616', text: '#6EE7B7' },
        gray: { badge: '#1F1D17', 'badge-text': '#D6CCB2' },
        simulated: { bg: '#161B33', text: '#A5B4FC' },
      },
      fontFamily: {
        sans: ['DM Sans', 'Inter', 'system-ui', 'sans-serif'],
      },
      borderRadius: {
        card: '14px',
      },
    },
  },
  plugins: [],
};
