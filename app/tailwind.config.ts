import type { Config } from 'tailwindcss'

// 원본 목업(Resume Drawer.dc.html)의 inline 팔레트를 토큰화.
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // 브랜드 (올리브 그린)
        brand: {
          DEFAULT: '#3a5a40',
          dark: '#2c4531',
          soft: '#7d9b76',
          pale: '#a9c19f',
        },
        // 캔버스 / 표면
        canvas: '#f4f2ec',
        paper: '#FDFCFB',
        // 잉크 / 텍스트
        ink: '#2b2b28',
        heading: '#26261f',
        muted: '#7c7a70',
        faint: '#9a978d',
        // 카드 보더
        card: '#ece8dc',
        'card-alt': '#e8e4d8',
        // 캘린더 이벤트 팔레트
        ev: {
          green: '#6f8f66',
          dgreen: '#4f6f48',
          beige: '#cdae7d',
          blue: '#8b9bd4',
          yellow: '#e2c94e',
        },
      },
      fontFamily: {
        sans: ['Pretendard', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 3px rgba(0,0,0,.04)',
      },
      borderRadius: {
        card: '14px',
      },
      keyframes: {
        msgIn: {
          from: { opacity: '0', transform: 'translateY(6px)' },
          to: { opacity: '1', transform: 'none' },
        },
      },
      animation: {
        msgIn: 'msgIn .25s ease',
      },
    },
  },
  plugins: [],
} satisfies Config
