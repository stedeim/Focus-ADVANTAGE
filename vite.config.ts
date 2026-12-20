import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, loadEnv, type Plugin} from 'vite';

function serveBookPage(): Plugin {
  const rewriteBook = (req: {url?: string}, _res: unknown, next: () => void) => {
    const url = req.url || '';
    if (url === '/book' || url === '/book/' || url.startsWith('/book?') || url.startsWith('/book/?')) {
      const queryIndex = url.indexOf('?');
      req.url = queryIndex === -1 ? '/book/index.html' : `/book/index.html${url.slice(queryIndex)}`;
    }
    next();
  };

  return {
    name: 'serve-book-page',
    configureServer(server) {
      server.middlewares.use(rewriteBook);
    },
    configurePreviewServer(server) {
      server.middlewares.use(rewriteBook);
    },
  };
}

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, '.', '');
  return {
    plugins: [react(), tailwindcss(), serveBookPage()],
    define: {
      'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR can be disabled with DISABLE_HMR=true (used in some hosted edit sessions).
      hmr: process.env.DISABLE_HMR !== 'true',
    },
  };
});
