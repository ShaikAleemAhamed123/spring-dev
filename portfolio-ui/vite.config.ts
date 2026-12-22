import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { portfolioSeoPlugin } from './scripts/seoPlugin.ts'

export default defineConfig({
  plugins: [react(), tailwindcss(), portfolioSeoPlugin()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
      '@content': path.resolve(import.meta.dirname, './content'),
    },
  },
  server: {
    port: 5175,
  },
  preview: {
    port: 4175,
  },
})
