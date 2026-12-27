import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

test('pii-check: passes clean repo and blocks machine paths, private package.json, CSP leaks, and PII_EXTRA_TERMS', async () => {
  const mod = await import(pathToFileURL(path.join(REPO_ROOT, 'scripts', 'pii-check.mjs')).href);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'publish-desk-pii-'));

  try {
    fs.mkdirSync(path.join(tmpDir, 'server'), { recursive: true });
    fs.mkdirSync(path.join(tmpDir, 'dist'), { recursive: true });
    fs.writeFileSync(path.join(tmpDir, 'package.json'), JSON.stringify({ name: 'demo', license: 'MIT' }), 'utf8');
    fs.writeFileSync(path.join(tmpDir, 'server', 'clean.ts'), 'export const x = "~/videos";\n', 'utf8');
    fs.writeFileSync(path.join(tmpDir, 'dist', 'index.html'), '<html><body>Publish Desk</body></html>', 'utf8');

    const cleanRes = mod.runAudit(tmpDir, { extraTerms: ['secret-codename'] });
    assert.equal(cleanRes.ok, true, `Expected clean audit, got: ${JSON.stringify(cleanRes.findings)}`);

    // Machine home path leak (constructed dynamically so this test file stays clean)
    const sampleHomePath = ['/', 'Users', '/', 'example', '/Projects'].join('');
    fs.writeFileSync(path.join(tmpDir, 'server', 'leak.ts'), `const p = "${sampleHomePath}";\n`, 'utf8');
    const pathRes = mod.runAudit(tmpDir);
    assert.equal(pathRes.ok, false);
    assert.ok(pathRes.findings.some((f) => f.rule === 'machine-home-path'));
    fs.unlinkSync(path.join(tmpDir, 'server', 'leak.ts'));

    // private: true in package.json
    fs.writeFileSync(path.join(tmpDir, 'package.json'), JSON.stringify({ name: 'demo', private: true }), 'utf8');
    const privRes = mod.runAudit(tmpDir);
    assert.equal(privRes.ok, false);
    assert.ok(privRes.findings.some((f) => f.rule === 'package-private'));
    fs.writeFileSync(path.join(tmpDir, 'package.json'), JSON.stringify({ name: 'demo', license: 'MIT' }), 'utf8');

    // External font/script/CSS url inside dist/index.html violates strict MCP App CSP
    fs.writeFileSync(
      path.join(tmpDir, 'dist', 'index.html'),
      '<html><style>body{background:url(https://cdn.jsdelivr.net/bg.png)}</style></html>',
      'utf8'
    );
    const cspRes = mod.runAudit(tmpDir);
    assert.equal(cspRes.ok, false);
    assert.ok(cspRes.findings.some((f) => f.rule === 'mcp-app-external-url'));
    fs.writeFileSync(path.join(tmpDir, 'dist', 'index.html'), '<html><body>Publish Desk</body></html>', 'utf8');

    // Extra personal term passed via env / options must ALSO scan scripts/pii-check.mjs itself
    fs.mkdirSync(path.join(tmpDir, 'scripts'), { recursive: true });
    fs.writeFileSync(path.join(tmpDir, 'scripts', 'pii-check.mjs'), '// Secret-Codename leak\n', 'utf8');
    const extraRes = mod.runAudit(tmpDir, { extraTerms: ['secret-codename'] });
    assert.equal(extraRes.ok, false);
    assert.ok(extraRes.findings.some((f) => f.rule === 'extra-blocklist-term' && f.file === 'scripts/pii-check.mjs'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
