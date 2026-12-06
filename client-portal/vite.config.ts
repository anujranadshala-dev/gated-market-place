import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  // Same-origin "/api" in development and preview, exactly like the Vercel rewrite in production.
  const proxy = { '/api': { target: env.VITE_DEV_API_TARGET || 'http://localhost:5000', changeOrigin: true } };
  return {
    plugins: [react(), tailwindcss()],
    build: {
      target: 'es2022',
      rollupOptions: {
        output: {
          manualChunks: {
            react: ['react', 'react-dom', 'react-router-dom'],
            redux: ['@reduxjs/toolkit', 'react-redux'],
            ui: ['lucide-react', 'motion'],
          },
        },
      },
    },
    server: { port: 3001, proxy },
    preview: { port: 3001, proxy },
  };
});
