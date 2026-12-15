import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const apiProxy = {
  '/expense-api': {
    target: 'http://127.0.0.1:8081',
    changeOrigin: true,
    rewrite: (reqPath: string) => reqPath.replace(/^\/expense-api/, ''),
  },
  '/wallet-api': {
    target: 'http://127.0.0.1:8082',
    changeOrigin: true,
    rewrite: (reqPath: string) => reqPath.replace(/^\/wallet-api/, ''),
  },
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  server: {
    port: 5173,
    proxy: apiProxy,
  },
  preview: {
    port: 4173,
    proxy: apiProxy,
  },
})
