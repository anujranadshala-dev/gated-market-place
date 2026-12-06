import tailwindcss from '@tailwindcss/vite';
import angular from '@analogjs/vite-plugin-angular';
import { defineConfig, loadEnv } from 'vite';

/**
 * Windows terminals (VS Code's in particular) often start in `c:\...` with a
 * lowercase drive letter. Vite then serves files from `c:/...` while the Angular
 * compiler tracks them as `C:/...`, the paths never match, and components reach
 * the browser uncompiled ("Invalid or unexpected token" at the @Component line).
 * Normalising the working directory keeps both sides on the same path.
 */
function normalizedRoot(): string {
  const cwd = process.cwd();
  if (process.platform === 'win32' && /^[a-z]:/.test(cwd)) {
    const fixed = cwd[0].toUpperCase() + cwd.slice(1);
    process.chdir(fixed);
    return fixed;
  }
  return cwd;
}

export default defineConfig(({ mode }) => {
  const root = normalizedRoot();
  const env = loadEnv(mode, root, '');
  return {
    root,
    plugins: [angular(), tailwindcss()],
    build: {
      target: 'es2022',
      chunkSizeWarningLimit: 900,
    },
    server: {
      port: 3000,
      // Same-origin API in development: cookies behave exactly like production.
      proxy: {
        '/api': { target: env.VITE_DEV_API_TARGET || 'http://localhost:5000', changeOrigin: true },
      },
    },
    preview: {
      port: 3000,
      proxy: {
        '/api': { target: env.VITE_DEV_API_TARGET || 'http://localhost:5000', changeOrigin: true },
      },
    },
  };
});
