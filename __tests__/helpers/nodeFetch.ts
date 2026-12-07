import * as http from 'http';
import * as https from 'https';

/**
 * Minimal real-network fetch for tests. jest-expo replaces global fetch with a stub,
 * so the strictness test uses this to reach Azure for real.
 */
export function nodeFetch(
  url: string, init: { method?: string; headers?: Record<string, string>; body?: Uint8Array } = {},
): Promise<{ ok: boolean; status: number; json: () => Promise<any> }> {
  const u = new URL(url);
  const lib = u.protocol === 'https:' ? https : http;
  return new Promise((resolve, reject) => {
    const req = lib.request(u, { method: init.method ?? 'GET', headers: init.headers }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        const status = res.statusCode ?? 0;
        resolve({ ok: status >= 200 && status < 300, status, json: async () => JSON.parse(text) });
      });
    });
    req.on('error', reject);
    if (init.body) req.write(Buffer.from(init.body));
    req.end();
  });
}
