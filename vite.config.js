import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    open: false,
    proxy: {
      '/api': {
        target: 'http://localhost:5001',
        changeOrigin: true,
        secure: false,
        configure(proxy) {
          proxy.on('proxyReq', (proxyRequest, request) => {
            if (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(request.headers.origin || '')) {
              proxyRequest.setHeader('origin', 'http://localhost:5173')
            }
          })
        }
      }
    }
  }
})
