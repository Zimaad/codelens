import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { handle } from './server/chat.js';

/** Serves /api/chat locally, the same way Vercel serves it in production. */
function chatApi(env) {
  const use = (server) => {
    server.middlewares.use('/api/chat', (request, response) => handle(request, response, env));
  };
  return { name: 'chat-api', configureServer: use, configurePreviewServer: use };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), chatApi(loadEnv(mode, process.cwd(), ''))],
  // Vite copies variables with this prefix into the page. The default, VITE_, would publish the old key names.
  envPrefix: 'PUBLIC_',
}));
