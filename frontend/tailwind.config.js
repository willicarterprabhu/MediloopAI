/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: '#3f7d58',
        'primary-light': '#e6f1ea',
        cream: '#faf7f0',
        card: '#ffffff',
        border: '#e8e1d1',
        text: '#22302a',
        muted: '#5e6a60',
        warn: { bg: '#fde8d8', text: '#9a3412' },
        danger: { bg: '#fee2e2', text: '#991b1b' },
        success: { bg: '#dcfce7', text: '#166534' },
        gray: { badge: '#eceff1', 'badge-text': '#455a64' },
        simulated: { bg: '#eef2ff', text: '#3730a3' },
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
