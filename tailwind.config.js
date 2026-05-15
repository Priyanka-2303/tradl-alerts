/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#0b0d12',
        panel: '#11151c',
        panel2: '#161b25',
        border: '#1f2633',
        ink: '#e6e9ef',
        ink2: '#9aa3b2',
        ink3: '#5b6473',
        accent: '#6ea8ff',
        accentDim: '#26344d',
        good: '#3ddc84',
        bad: '#ff5d6c',
        warn: '#ffb454',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'monospace'],
      },
      keyframes: {
        pulseRing: {
          '0%': { transform: 'scale(0.6)', opacity: '0.9' },
          '100%': { transform: 'scale(2.4)', opacity: '0' },
        },
        edgeGlow: {
          '0%': { opacity: '0' },
          '20%': { opacity: '1' },
          '100%': { opacity: '0' },
        },
      },
      animation: {
        pulseRing: 'pulseRing 1.4s ease-out infinite',
        edgeGlow: 'edgeGlow 1.6s ease-out forwards',
      },
    },
  },
  plugins: [],
};
