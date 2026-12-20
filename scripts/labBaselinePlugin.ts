// Development server only: the laboratory's "Set as baseline" button posts its changed numbers here and they are written into data/*.csv
// (src/core/labSetBaseline.ts decides what goes where). Nothing is served in a build, and only this machine may ask.
import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';
import { applyLabBaseline, kBaselineFiles } from '../src/core/labSetBaseline';

export const kBaselineUrl = '/__lab/baseline';
const kLoopback = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
/** A page on this machine's own address: not another site that has been pointed at it. */
const kLocalHost = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

/** `regenerate` false: do not rebuild src/data/generated afterwards (the tests). */
export function labBaselinePlugin(dataDir = 'data', regenerate = true): Plugin {
  return {
    name: 'lab-baseline',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(kBaselineUrl, (req, res) => {
        const reply = (status: number, body: unknown): void => { res.statusCode = status; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(body)); };
        if (req.method !== 'POST') return reply(405, { error: 'POST only' });
        if (!kLoopback.has(req.socket.remoteAddress ?? '')) return reply(403, { error: 'this machine only' });
        const origin = req.headers.origin;
        if (!kLocalHost.test(String(req.headers.host ?? '')) || (origin !== undefined && !kLocalHost.test(String(origin).replace(/^https?:\/\//, '')))) return reply(403, { error: 'this machine only' });
        // JSON only: a page on another site cannot send that without a permission this server never gives.
        if (!String(req.headers['content-type'] ?? '').startsWith('application/json')) return reply(415, { error: 'JSON only' });
        let body = '';
        let tooBig = false;
        req.on('data', (c: Buffer) => { body += c.toString('utf8'); if (body.length > 1e6) tooBig = true; });
        req.on('end', () => {
          if (tooBig) return reply(413, { error: 'too much data' });
          let written: string[] = [];
          const originals = new Map<string, string>();
          try {
            const o = JSON.parse(body) as { numbers?: Record<string, number>; castTimes?: Record<string, number> };
            const files = Object.fromEntries(kBaselineFiles.map((f) => [f, readFileSync(join(dataDir, f), 'utf8')]));
            const r = applyLabBaseline(files, o.numbers ?? {}, o.castTimes ?? {});
            for (const f of Object.keys(r.files)) originals.set(f, files[f]);
            // All or none: a file that cannot be written puts the others back, so a retry does not apply a number twice.
            for (const [f, text] of Object.entries(r.files)) { writeFileSync(join(dataDir, f), text); written.push(f); }
            reply(200, { saved: r.saved, done: r.done, skipped: r.skipped });
            // After the answer, so the page has forgotten what was saved before the data reloads under it.
            if (regenerate && Object.keys(r.files).length) setTimeout(() => {
              const p = spawn(process.execPath, [join('node_modules', 'tsx', 'dist', 'cli.mjs'), join('scripts', 'csv-to-ts.ts')], { stdio: 'inherit' });
              p.on('exit', (code) => { if (code !== 0) console.error(`lab baseline: the data files changed but rebuilding src/data/generated failed (exit ${code}); run npm run data`); });
              p.on('error', (e) => console.error(`lab baseline: the data files changed but rebuilding src/data/generated failed (${e.message}); run npm run data`));
            }, 1500);
          } catch (e) {
            for (const f of written) writeFileSync(join(dataDir, f), originals.get(f) ?? '');
            written = [];
            reply(500, { error: e instanceof Error ? e.message : String(e) });
          }
        });
      });
    },
  };
}
