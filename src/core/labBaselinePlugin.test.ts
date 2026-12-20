// The development server's side of "Set as baseline": who may ask, what it writes. A copy of the data folder stands in for data/.
import { EventEmitter } from 'node:events';
import { cpSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { kBaselineUrl, labBaselinePlugin } from '../../scripts/labBaselinePlugin';

type Handler = (req: unknown, res: unknown) => void;
function ask(dir: string, over: { method?: string; address?: string; type?: string; body?: string; host?: string; origin?: string }): Promise<{ status: number; body: Record<string, unknown> }> {
  let handler: Handler | undefined;
  const plugin = labBaselinePlugin(dir, false) as unknown as { configureServer: (s: unknown) => void };
  plugin.configureServer({ middlewares: { use: (url: string, h: Handler) => { expect(url).toBe(kBaselineUrl); handler = h; } } });
  const req = Object.assign(new EventEmitter(), { method: over.method ?? 'POST', socket: { remoteAddress: over.address ?? '127.0.0.1' }, headers: { 'content-type': over.type ?? 'application/json', host: over.host ?? 'localhost:5173', ...(over.origin ? { origin: over.origin } : {}) }, destroy: () => undefined });
  return new Promise((resolve) => {
    const res = { statusCode: 0, setHeader: () => undefined, end: (text: string) => resolve({ status: res.statusCode, body: JSON.parse(text) as Record<string, unknown> }) };
    handler!(req, res);
    if (over.body !== undefined) req.emit('data', Buffer.from(over.body));
    req.emit('end');
  });
}
const copy = (): string => { const dir = mkdtempSync(join(tmpdir(), 'bc-data-')); cpSync('data', dir, { recursive: true }); return dir; };

describe('the development server\'s baseline endpoint', () => {
  it('writes the changed numbers into the data files and reports them', async () => {
    const dir = copy();
    const want = Number(readFileSync(join(dir, 'EnemyData.csv'), 'utf8').split('\n').find((l) => l.startsWith('Grunt,'))!.split(',')[2]);
    const r = await ask(dir, { body: JSON.stringify({ numbers: { 'health:Grunt': 2 }, castTimes: {} }) });
    expect(r.status).toBe(200);
    expect(r.body.done).toEqual(['health:Grunt']);
    expect((await ask(copy(), { body: JSON.stringify({ numbers: { 'health:Grunt': 2 } }), origin: 'http://localhost:5173' })).status).toBe(200);   // the page's own origin
    const now = Number(readFileSync(join(dir, 'EnemyData.csv'), 'utf8').split('\n').find((l) => l.startsWith('Grunt,'))!.split(',')[2]);
    expect(now).toBeCloseTo(want * 2, 4);
  });

  it('refuses another machine, another method and a form post', async () => {
    const dir = copy();
    const body = JSON.stringify({ numbers: { 'health:Grunt': 2 } });
    expect((await ask(dir, { body, address: '192.168.1.20' })).status).toBe(403);
    expect((await ask(dir, { body, method: 'GET' })).status).toBe(405);
    expect((await ask(dir, { body, type: 'text/plain' })).status).toBe(415);
    expect((await ask(dir, { body, host: 'evil.example:5173' })).status).toBe(403);   // another site pointed at this machine
    expect((await ask(dir, { body, origin: 'http://evil.example' })).status).toBe(403);
    expect(readFileSync(join(dir, 'EnemyData.csv'), 'utf8')).toBe(readFileSync('data/EnemyData.csv', 'utf8'));
  });

  it('answers a bad body with an error and writes nothing', async () => {
    const dir = copy();
    const r = await ask(dir, { body: '{not json' });
    expect(r.status).toBe(500);
    expect(readFileSync(join(dir, 'ClassData.csv'), 'utf8')).toBe(readFileSync('data/ClassData.csv', 'utf8'));
  });
});
