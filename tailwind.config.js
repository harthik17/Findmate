/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#000000',
        zinc: {
          350: '#b4b4b8',
          405: '#a1a1a6',
          450: '#909094',
          505: '#78787c',
          550: '#646468',
          650: '#4e4e52',
          705: '#3f3f42',
          850: '#18181b',
        },
        slate: {
          850: '#09090b',
          900: '#18181b',
          950: '#020202',
        },
        cyan: {
          neon: '#ffffff',
        },
        pink: {
          hot: '#27272a',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'monospace'],
      },
      backgroundImage: {
        'cyber-gradient': 'linear-gradient(135deg, #000000 0%, #09090b 50%, #000000 100%)',
        'neon-gradient': 'linear-gradient(90deg, #ffffff, #d4d4d8)',
        'hot-gradient': 'linear-gradient(90deg, #27272a, #18181b)',
      },
      boxShadow: {
        'neon-cyan': '0 1px 8px rgba(255,255,255,0.1)',
        'neon-pink': '0 1px 8px rgba(255,255,255,0.05)',
        'card': '0 4px 20px rgba(0,0,0,0.8)',
        'card-hover': '0 6px 24px rgba(255,255,255,0.03)',
      },
      animation: {
        'pulse-cyan': 'pulse-cyan 2s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'slide-up': 'slide-up 0.3s ease-out',
        'fade-in': 'fade-in 0.4s ease-out',
        'glow': 'glow 2s ease-in-out infinite alternate',
        'shimmer': 'shimmer 1.5s infinite',
        'float': 'float 3s ease-in-out infinite',
        'scan': 'scan 3s linear infinite',
      },
      keyframes: {
        'pulse-cyan': {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.5' },
        },
        'slide-up': {
          '0%': { transform: 'translateY(20px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'glow': {
          '0%': { boxShadow: '0 0 5px rgba(0,230,255,0.2)' },
          '100%': { boxShadow: '0 0 20px rgba(0,230,255,0.5), 0 0 40px rgba(0,230,255,0.2)' },
        },
        'shimmer': {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
        'float': {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-6px)' },
        },
        'scan': {
          '0%': { transform: 'translateY(-100%)' },
          '100%': { transform: 'translateY(100vh)' },
        },
      },
    },
  },
  plugins: [],
};
