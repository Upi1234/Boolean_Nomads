import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Dev: the backend runs on :8000 (uvicorn app.main:app --port 8000). In production FastAPI
  // serves the built app itself, so /api is the same origin there.
  server: { proxy: { '/api': 'http://127.0.0.1:8000' } },
})
