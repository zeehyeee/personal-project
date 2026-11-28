import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

// index.html 의 미리 불러오기 목록이 실제 모듈과 맞는지 (빠뜨리면 첫 화면이 느려진다)
test('modulepreload 목록 = src 의 모든 모듈', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const listed = [...html.matchAll(/rel="modulepreload" href="([^"]+)"/g)].map((m) => m[1]).sort();
  const files = ['src', 'src/views'].flatMap((d) => readdirSync(new URL(`../${d}`, import.meta.url)).filter((f) => f.endsWith('.js')).map((f) => `${d}/${f}`)).sort();
  assert.deepEqual(listed, files);
});
