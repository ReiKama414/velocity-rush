import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';

/** dev server only: lets the in-page QA helper save canvas screenshots into ./qa */
const qaSaver = (): Plugin => ({
  name: 'qa-saver',
  apply: 'serve',
  configureServer(server) {
    server.middlewares.use('/__save', (req, res) => {
      const name = new URL(req.url ?? '', 'http://x').searchParams.get('name') ?? 'shot';
      if (!/^[\w.-]+$/.test(name)) { res.statusCode = 400; res.end('bad name'); return; }
      const chunks: Buffer[] = [];
      req.on('data', (c: Buffer) => chunks.push(c));
      req.on('end', () => {
        const data = Buffer.concat(chunks).toString().split(',')[1] ?? '';
        fs.mkdirSync('qa', { recursive: true });
        fs.writeFileSync(path.join('qa', `${name}.png`), Buffer.from(data, 'base64'));
        res.end('ok');
      });
    });
  },
});

export default defineConfig({
  // Relative base keeps local preview and GitHub Pages project URLs working
  base: './',
  plugins: [react(), qaSaver()],
  server: { port: 5173, host: true },
  build: { chunkSizeWarningLimit: 1500 },
});
