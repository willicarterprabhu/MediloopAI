import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig(({ mode }) => {
  // Load .env from root monorepo directory
  const rootDir = path.resolve(__dirname, '..');
  const env = loadEnv(mode, rootDir, '');

  return {
    plugins: [react()],
    envDir: rootDir,
    server: {
      port: 5174,
      host: '127.0.0.1',
      proxy: {
        '/ocr-api': {
          target: 'http://127.0.0.1:8002',
          changeOrigin: true,
          rewrite: (p) => p.replace(/^\/ocr-api/, ''),
          configure: (proxy) => {
            proxy.on('proxyReq', (proxyReq) => {
              // Inject OCR_API_KEY server-side only — never exposed to the browser
              proxyReq.setHeader(
                'X-OCR-Key',
                env.OCR_API_KEY || 'mediloop-local-test-key-2026'
              );
            });
          },
        },
        '/api': {
          target: 'http://127.0.0.1:8080',
          changeOrigin: true,
        },
      },
    },
    build: { target: 'esnext' },
    optimizeDeps: { esbuildOptions: { target: 'esnext' } },
  };
});
