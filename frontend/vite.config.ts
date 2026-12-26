import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // three.js is large, but it loads after the front page's first words and never inside the app.
  build: { chunkSizeWarningLimit: 900 },
  // In development, send API calls to a locally running Core
  server: { proxy: { '/api': process.env.API_URL ?? 'http://localhost:8081' } },
})
