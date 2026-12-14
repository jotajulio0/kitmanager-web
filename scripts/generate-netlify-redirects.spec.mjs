import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {
  buildHeadersContent,
  buildRedirectsContent,
  normalizeUpstreamUrl,
  writeNetlifyFiles,
} from './generate-netlify-redirects.mjs';

test('normalizeUpstreamUrl strips trailing slashes from valid HTTPS URLs', () => {
  assert.equal(
    normalizeUpstreamUrl('https://kitmanager-api.vertraweb.app///'),
    'https://kitmanager-api.vertraweb.app'
  );
  assert.equal(
    normalizeUpstreamUrl('  https://api.example.com/prefix/  '),
    'https://api.example.com/prefix'
  );
});

test('normalizeUpstreamUrl rejects missing, non-HTTPS, credentialed, or injected URLs', () => {
  assert.throws(() => normalizeUpstreamUrl(''), /API_UPSTREAM_URL is required/);
  assert.throws(() => normalizeUpstreamUrl(undefined), /API_UPSTREAM_URL is required/);
  assert.throws(() => normalizeUpstreamUrl('http://kitmanager-api.vertraweb.app'), /must use https/);
  assert.throws(
    () => normalizeUpstreamUrl('https://user:pass@kitmanager-api.vertraweb.app'),
    /embedded credentials/
  );
  assert.throws(
    () => normalizeUpstreamUrl('https://kitmanager-api.vertraweb.app?foo=bar'),
    /query parameters or fragments/
  );
  assert.throws(
    () => normalizeUpstreamUrl('https://kitmanager-api.vertraweb.app\n/* https://evil.test 200!'),
    /whitespace or control characters/
  );
});

test('buildRedirectsContent places forced API/healthz proxies ahead of SPA fallback', () => {
  const content = buildRedirectsContent('https://kitmanager-api.vertraweb.app/');
  const lines = content
    .split('\n')
    .filter((line) => line.trim() !== '' && !line.startsWith('#'));

  assert.deepEqual(lines, [
    '/api/*    https://kitmanager-api.vertraweb.app/api/:splat  200!',
    '/healthz  https://kitmanager-api.vertraweb.app/healthz     200!',
    '/*        /index.html               200',
  ]);
});

test('writeNetlifyFiles creates self-contained _redirects and _headers in publishDir', () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'kitmanager-netlify-'));
  try {
    const result = writeNetlifyFiles({
      upstreamUrl: 'https://kitmanager-api.vertraweb.app/',
      publishDir: tempDir,
    });

    assert.equal(result.normalized, 'https://kitmanager-api.vertraweb.app');
    const redirects = readFileSync(result.redirectsPath, 'utf8');
    const headers = readFileSync(result.headersPath, 'utf8');

    assert.match(redirects, /\/api\/\*.*https:\/\/kitmanager-api\.vertraweb\.app\/api\/:splat\s+200!/);
    assert.match(redirects, /\/\*.*\/index\.html\s+200/);
    assert.equal(headers, buildHeadersContent());
    assert.match(headers, /X-Frame-Options: DENY/);
    assert.match(headers, /Cache-Control: no-cache/);
    assert.match(headers, /sdk\.mercadopago\.com/);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});
