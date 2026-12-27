import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'));
const version = pkg.version || '1.0.0';

const requiredFiles = [
  'plugin.json',
  'mcp_config.json',
  'LICENSE',
  'README.md',
  'assets/logo.svg',
  'skills/publish-desk/SKILL.md',
  'dist/server.mjs',
  'dist/index.html',
];

for (const rel of requiredFiles) {
  const full = path.join(REPO_ROOT, rel);
  if (!fs.existsSync(full)) {
    console.error(`Missing required release file: ${rel}. Run "npm run build" first.`);
    process.exit(1);
  }
}

const releaseDir = path.join(REPO_ROOT, 'release');
const stageDir = path.join(releaseDir, 'publish-desk');
fs.rmSync(stageDir, { recursive: true, force: true });

for (const rel of requiredFiles) {
  const src = path.join(REPO_ROOT, rel);
  const dst = path.join(stageDir, rel);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
}

const zipPath = path.join(releaseDir, `publish-desk-v${version}.zip`);
fs.rmSync(zipPath, { force: true });

try {
  execFileSync('zip', ['-rq', zipPath, 'publish-desk'], { cwd: releaseDir });
  const sizeKb = (fs.statSync(zipPath).size / 1024).toFixed(1);
  console.log(`Packed plugin release: release/publish-desk-v${version}.zip (${sizeKb} KB)`);
} catch (err) {
  if (process.env.CI) {
    console.error('Failed to create release zip archive in CI:', err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
  console.log(`Staged plugin folder: release/publish-desk (install "zip" CLI to create archive)`);
}
