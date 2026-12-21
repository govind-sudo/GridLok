/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#07070b',
        surface: '#0f1018',
        panel: '#161722',
        border: '#26283a',
        neon: {
          green: '#00ff88',
          purple: '#a855f7',
          violet: '#7c3aed',
          cyan: '#22d3ee',
        },
      },
      fontFamily: {
        display: ['"Orbitron"', '"Chakra Petch"', 'sans-serif'],
        hud: ['"Chakra Petch"', '"Space Grotesk"', 'sans-serif'],
        sans: ['"Space Grotesk"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      boxShadow: {
        'neon-green': '0 0 24px rgba(0, 255, 136, 0.28)',
        'neon-purple': '0 0 24px rgba(168, 85, 247, 0.3)',
        'neon-cyan': '0 0 24px rgba(34, 211, 238, 0.3)',
      },
      keyframes: {
        sheen: {
          '0%': { transform: 'translateX(-140%) skewX(-20deg)' },
          '100%': { transform: 'translateX(240%) skewX(-20deg)' },
        },
        radarSpin: {
          '0%': { transform: 'rotate(0deg)' },
          '100%': { transform: 'rotate(360deg)' },
        },
        pulseGlow: {
          '0%, 100%': { opacity: '0.55' },
          '50%': { opacity: '1' },
        },
      },
      animation: {
        sheen: 'sheen 3s ease-in-out infinite',
        radar: 'radarSpin 3.5s linear infinite',
        'pulse-glow': 'pulseGlow 2.4s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
