import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'

// https://vite.dev/config/
export default defineConfig({
  // GitHub Pages 프로젝트 사이트(inorrni.github.io/resume-drawer/)라 하위 경로가 붙는다.
  // 루트('/')로 두면 배포본에서 asset 경로가 전부 404.
  base: '/resume-drawer/',
  plugins: [react()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
})
