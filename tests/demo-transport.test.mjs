import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build as esbuild } from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => {
      map.set(k, String(v));
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

async function loadDemoModules(tmpDir) {
  const outFile = path.join(tmpDir, 'demo-transport.mjs');
  await esbuild({
    entryPoints: [path.join(REPO_ROOT, 'site', 'demo-transport.ts')],
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node20',
    outfile: outFile,
  });
  return import(pathToFileURL(outFile).href);
}

test('DemoTransport: loads 2 series, generates SVG thumbs, persists status edits, syncs markdown, and runs simulated agent tools', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'publish-desk-demo-'));
  try {
    const { DemoTransport } = await loadDemoModules(tmpDir);
    const storage = makeMemoryStorage();
    const transport = new DemoTransport({ storage, locale: 'en' });

    const pushedPayloads = [];
    await transport.connect({
      onPayload: (payload) => pushedPayloads.push(payload),
    });

    const initial = await transport.getState();
    assert.ok(initial.state);
    assert.equal(initial.seriesList.length, 2);
    assert.equal(initial.state.clips.length, 6);

    const thumbs = await transport.getThumbs(initial.state.seriesDir);
    assert.equal(Object.keys(thumbs).length, 6);
    assert.ok(thumbs['01'].startsWith('data:image/svg+xml;'));

    // Switching to second series works
    const secondDir = initial.seriesList[1].seriesDir;
    const secondPayload = await transport.getState(secondDir);
    assert.equal(secondPayload.state.clips.length, 4);

    // Switch back to primary series
    await transport.getState(initial.state.seriesDir);

    // Manual UI status edit persists to storage and updates bounded posting-plan.md
    const beforeMd = transport.getSyncMarkdownDocument('en');
    assert.ok(beforeMd.includes('# Release Plan'));
    assert.ok(beforeMd.includes('<!-- publish-desk-sync:start -->'));

    // Partial setStatus must preserve concurrent updates on other platforms
    await transport.setStatus(initial.state.seriesDir, '04', {
      TT: 'done',
      IG: 'done',
      YT: 'scheduled',
      TG: 'none',
    });
    const partialRes = await transport.setStatus(initial.state.seriesDir, '04', { TG: 'done' });
    assert.equal(partialRes.clip.status.TT, 'done');
    assert.equal(partialRes.clip.status.YT, 'scheduled');
    assert.equal(partialRes.clip.status.TG, 'done');

    const afterMd = transport.getSyncMarkdownDocument('en');
    assert.ok(afterMd.includes('| `04` |'));
    assert.ok(afterMd.includes('| ✓ | ✓ | sched | ✓ |'));

    // Fresh instance with same storage restores persisted status
    const restored = new DemoTransport({ storage, locale: 'en' });
    const restoredState = await restored.getState();
    assert.equal(restoredState.state.clips.find((c) => c.id === '04').status.YT, 'scheduled');

    // Simulated agent: query unposted Shorts
    const queryRes = transport.simQueryUnposted('YT');
    assert.ok(queryRes.clips.length >= 1);
    assert.equal(queryRes.platform, 'YT');

    // Simulated agent: batch set_publish_status focuses clip and emits payload
    const countBefore = pushedPayloads.length;
    const batchRes = transport.simSetClipStatus('02', { TT: 'done', IG: 'scheduled' });
    assert.equal(batchRes.clip.status.TT, 'done');
    assert.equal(batchRes.clip.status.IG, 'scheduled');
    assert.equal(pushedPayloads.length, countBefore + 1);
    assert.equal(pushedPayloads[pushedPayloads.length - 1].focusClipId, '02');

    // Simulated agent: upsert new clip #07 preserves existing statuses and is idempotent
    const upsert1 = transport.simUpsertDemoClip();
    assert.equal(upsert1.state.clips.length, 7);
    assert.equal(upsert1.state.clips.find((c) => c.id === '04').status.YT, 'scheduled');
    const upsert2 = transport.simUpsertDemoClip();
    assert.equal(upsert2.state.clips.length, 7);

    // Reset restores clean 6-clip initial state
    const resetPayload = transport.resetDemo();
    assert.equal(resetPayload.state.clips.length, 6);
    assert.equal(resetPayload.state.clips.find((c) => c.id === '04').status.YT, 'none');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
