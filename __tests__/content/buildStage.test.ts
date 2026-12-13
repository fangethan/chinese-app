import { execFileSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

const run = (source: string) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stage-'));
  const src = path.join(dir, 'x.txt');
  fs.writeFileSync(src, source);
  try {
    execFileSync('node', ['scripts/build-stage.mjs', src, path.join(dir, 'x.json')], { stdio: 'pipe' });
    return { ok: true, json: JSON.parse(fs.readFileSync(path.join(dir, 'x.json'), 'utf8')), error: '' };
  } catch (e) {
    return { ok: false, json: null, error: String((e as { stderr?: Buffer }).stderr ?? e) };
  }
};

test('builds a stage from its text source', () => {
  const r = run('H|9|Test|z9|1\nU|A|goal\nI|你好|ni3 hao3|hello\nT|你好|ni3 hao3|Hi\nY|你好|ni3 hao3|Hi back\n');
  expect(r.ok).toBe(true);
  expect(r.json.units[0].items[0]).toEqual({ id: 'z9-u1-1', text: '你好', roman: 'ni3 hao3', english: 'hello' });
  expect(r.json.test).toEqual(['z9-u1-d2']);
});

test('R lists the lessons a scenario needs', () => {
  const r = run('H|99|Scenarios|zs|0\nU|Restaurant|goal\nR|z1-u15,z2-u3\nT|你好|ni3 hao3|Hi\n');
  expect(r.json.units[0].requires).toEqual(['z1-u15', 'z2-u3']);
});

test.each([
  ['requirements before any unit', 'H|99|S|zs|0\nR|z1-u1\n', /line 2: no U line yet/],
  ['a unit before the header', 'U|A|goal\n', /line 1: missing H header/],
  ['a line missing its English', 'H|9|Test|z9|0\nU|A|goal\nI|你好|ni3 hao3\n', /line 3: I needs 3 fields/],
  ['an answer before any question', 'H|9|Test|z9|0\nST|S|story\nSA|好|hao3\n', /line 3: SA must follow an SQ/],
  ['a test unit that does not exist', 'H|9|Test|z9|5\nU|A|goal\nI|你|ni3|you\n', /test unit 5 does not exist/],
  ['a second header', 'H|9|Test|z9|0\nH|9|Test|z9|0\n', /line 2: a second H/],
])('refuses %s with the file and line', (_, src, msg) => {
  const r = run(src);
  expect(r.ok).toBe(false);
  expect(r.error).toMatch(msg);
});
