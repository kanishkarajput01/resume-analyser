/// <reference types="vitest/config" />
import path from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': path.resolve(__dirname, './src') } },
  // In dev, /api goes to the API server; in production the API serves this app itself.
  server: { proxy: { '/api': 'http://localhost:8787' } },
  test: { environment: 'jsdom', setupFiles: './src/test/setup.ts', css: false },
})
