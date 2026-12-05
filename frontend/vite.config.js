import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Vite configuration:
// During local development, any request starting with "/api"
// is forwarded to our Node.js backend running on port 5000.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      },
    },
  },
});
