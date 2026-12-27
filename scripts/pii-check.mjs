import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SKIP_DIRS = new Set(['node_modules', '.git', 'release', '.data', '.board']);
const SKIP_FILES = new Set(['package-lock.json']);
const TEXT_EXTENSIONS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.mjs',
  '.cjs',
  '.json',
  '.md',
  '.html',
  '.css',
  '.yml',
  '.yaml',
  '.svg',
  '.txt',
]);

const GENERIC_RULES = [
  {
    rule: 'machine-home-path',
    pattern: /(?:\/Users\/[A-Za-z0-9._-]+|C:\\\\?Users\\\\?[A-Za-z0-9._-]+|\/home\/[A-Za-z0-9._-]+)/g,
    message: 'Absolute user home directory path detected',
  },
  {
    rule: 'secret-token',
    pattern: /(?:ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}|AIza[0-9A-Za-z_-]{30,}|sk-[A-Za-z0-9]{24,})/g,
    message: 'Potential API key or personal access token detected',
  },
];

const MCP_CSP_RULES = [
  {
    rule: 'mcp-app-external-url',
    pattern:
      /(?:fonts\.googleapis\.com|gstatic\.com|cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com|<script[^>]+src=["']https?:|<link[^>]+href=["']https?:|<(?:img|iframe)[^>]+src=["']https?:|@import\s+(?:url\()?["']?https?:|url\(["']?https?:)/gi,
    message: 'External network URL detected inside self-contained dist/index.html (violates strict MCP App CSP)',
  },
];

function collectFiles(rootDir, currentDir = rootDir, out = []) {
  let entries;
  try {
    entries = fs.readdirSync(currentDir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      collectFiles(rootDir, fullPath, out);
    } else if (entry.isFile()) {
      if (SKIP_FILES.has(entry.name)) continue;
      const ext = path.extname(entry.name).toLowerCase();
      if (TEXT_EXTENSIONS.has(ext) || entry.name === 'LICENSE') {
        out.push(fullPath);
      }
    }
  }
  return out;
}

function loadLocalExtraTerms(rootDir) {
  const terms = [];
  const envRaw = process.env.PII_EXTRA_TERMS || '';
  if (envRaw.trim()) {
    for (const part of envRaw.split(',')) {
      const cleaned = part.trim();
      if (cleaned) terms.push(cleaned);
    }
  }
  const localFile = path.join(rootDir, '.pii-blocklist.local');
  if (fs.existsSync(localFile)) {
    const lines = fs.readFileSync(localFile, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const cleaned = line.trim();
      if (cleaned && !cleaned.startsWith('#')) terms.push(cleaned);
    }
  }
  return terms;
}

export function runAudit(rootDir, options = {}) {
  const findings = [];
  const extraTerms = (options.extraTerms ?? loadLocalExtraTerms(rootDir))
    .map((t) => t.trim())
    .filter(Boolean);

  const pkgPath = path.join(rootDir, 'package.json');
  if (fs.existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
      if (pkg.private === true) {
        findings.push({
          rule: 'package-private',
          file: 'package.json',
          message: 'package.json has "private": true',
        });
      }
    } catch (err) {
      findings.push({
        rule: 'invalid-package-json',
        file: 'package.json',
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }

  const files = collectFiles(rootDir);
  for (const absFile of files) {
    const relFile = path.relative(rootDir, absFile).split(path.sep).join('/');
    // Skip checking this script's own regex definitions against generic patterns
    const isSelf = relFile === 'scripts/pii-check.mjs';
    const content = fs.readFileSync(absFile, 'utf8');

    if (!isSelf) {
      for (const { rule, pattern, message } of GENERIC_RULES) {
        pattern.lastIndex = 0;
        const match = pattern.exec(content);
        if (match) {
          findings.push({ rule, file: relFile, match: match[0], message });
        }
      }
    }

    if (relFile === 'dist/index.html') {
      for (const { rule, pattern, message } of MCP_CSP_RULES) {
        pattern.lastIndex = 0;
        const match = pattern.exec(content);
        if (match) {
          findings.push({ rule, file: relFile, match: match[0], message });
        }
      }
    }

    if (extraTerms.length > 0) {
      const lower = content.toLowerCase();
      for (const term of extraTerms) {
        if (lower.includes(term.toLowerCase())) {
          findings.push({
            rule: 'extra-blocklist-term',
            file: relFile,
            match: `[redacted:${term.length} chars]`,
            message: 'Matched local pre-release blocklist term',
          });
        }
      }
    }
  }

  return { ok: findings.length === 0, scannedFiles: files.length, findings };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const result = runAudit(rootDir);
  if (!result.ok) {
    console.error(`PII / hygiene audit FAILED (${result.findings.length} finding(s) across ${result.scannedFiles} files):`);
    for (const f of result.findings) {
      console.error(`  - [${f.rule}] ${f.file}: ${f.message}${f.match ? ` (${f.match})` : ''}`);
    }
    process.exit(1);
  }
  console.log(`PII / hygiene audit PASSED (${result.scannedFiles} files scanned, 0 findings).`);
}
