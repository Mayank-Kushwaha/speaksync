import { existsSync, readFileSync } from 'node:fs';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { toWebHeaders } from './lib/node-request.js';

// Mirrors the Vercel function in `npm run dev`, so no extra CLI is needed.
// The handler is loaded through Vite, so edits to lib/ apply without a restart.
function apiDevServer(env) {
  const MAX_BODY = 4 * 1024 * 1024 + 1; // one byte over the limit lets the handler answer 413

  return {
    name: 'speaksync-api-dev',
    configureServer(server) {
      server.middlewares.use('/api/transcribe', async (req, res) => {
        try {
          const chunks = [];
          let size = 0;
          for await (const chunk of req) {
            size += chunk.length;
            if (size > MAX_BODY) break;
            chunks.push(chunk);
          }
          const headers = toWebHeaders(req.headers);
          const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
          const request = new Request(`http://localhost${req.originalUrl}`, {
            method: req.method,
            headers,
            body: hasBody ? Buffer.concat(chunks) : undefined,
          });

          const { handleTranscribe } = await server.ssrLoadModule('/lib/transcribe-handler.js');
          const response = await handleTranscribe(request, { env });

          res.statusCode = response.status;
          response.headers.forEach((value, key) => res.setHeader(key, value));
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch (err) {
          server.config.logger.error(`api/transcribe: ${err.stack || err}`);
          res.statusCode = 500;
          res.setHeader('content-type', 'application/json');
          res.end(JSON.stringify({ error: 'Dev server error.' }));
        }
      });
    },
  };
}

// `npm run dev:phone`: serve on the LAN over HTTPS so a phone can use the mic.
function phoneServer() {
  const key = '.cert/key.pem';
  const cert = '.cert/cert.pem';
  if (!existsSync(key) || !existsSync(cert)) {
    throw new Error('No dev certificate. Run "npm run cert" first.');
  }
  return { ...FIXED_PORT, host: true, https: { key: readFileSync(key), cert: readFileSync(cert) } };
}

// Always 5173, and fail if it's taken instead of moving to 5174. Sign-in
// returns to the exact address it started from, and only addresses on the
// Supabase Redirect URLs list work, so a silently changed port breaks it.
const FIXED_PORT = { port: 5173, strictPort: true };

// `npm run preview` sends the same security headers as Vercel (vercel.json),
// so a Content-Security-Policy problem shows up locally before deploying.
function vercelHeaders() {
  const rule = JSON.parse(readFileSync('vercel.json', 'utf8')).headers.find((h) => h.source === '/(.*)');
  // HSTS and upgrade-insecure-requests would break plain-http localhost.
  return Object.fromEntries(
    rule.headers
      .filter((h) => h.key !== 'Strict-Transport-Security')
      .map((h) => [h.key, h.value.replace(/;\s*upgrade-insecure-requests/, '')])
  );
}

export default defineConfig(({ mode }) => {
  // '' loads every variable from .env, not only VITE_*. They are passed to the
  // dev API only; nothing here reaches the client bundle.
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react(), apiDevServer(env)],
    preview: { port: 4173, strictPort: true, headers: vercelHeaders() },
    server: mode === 'phone' ? phoneServer() : FIXED_PORT,
  };
});
