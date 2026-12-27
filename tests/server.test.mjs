import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build as esbuild } from 'esbuild';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

// Minimal valid 1x1 transparent PNG (67 bytes)
const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

async function loadModule(tmpDir, relEntry, outName) {
  const outFile = path.join(tmpDir, outName);
  await esbuild({
    entryPoints: [path.join(REPO_ROOT, relEntry)],
    bundle: true,
    platform: 'node',
    format: 'esm',
    target: 'node20',
    outfile: outFile,
  });
  return import(pathToFileURL(outFile).href);
}

test('shared/markdown: builds bounded EN and RU snapshot blocks with escaped pipes', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'publish-desk-md-'));
  try {
    const md = await loadModule(tmpDir, 'shared/markdown.ts', 'markdown.mjs');
    const state = {
      version: 1,
      seriesId: 'demo',
      title: 'Demo Series',
      seriesDir: '/tmp/demo',
      baseDir: '/tmp/demo/out',
      updatedAt: '2026-12-28T10:15:00.000Z',
      clips: [
        {
          id: '01',
          file: '01_upload.mp4',
          dur: '48s',
          size: '14 MB',
          title: 'Intro | Setup',
          desc: 'Desc',
          pin: 'Pin',
          status: { TT: 'done', IG: 'scheduled', YT: 'none', TG: 'done' },
        },
      ],
    };

    const enBlock = md.buildSyncMarkdownBlock(state, 'en');
    assert.ok(enBlock.startsWith(md.SYNC_START_MARKER));
    assert.ok(enBlock.endsWith(md.SYNC_END_MARKER));
    assert.ok(enBlock.includes('## Publish Desk Status Snapshot (auto-sync)'));
    assert.ok(enBlock.includes('| `01` | Intro \\| Setup | ✓ | sched | — | ✓ |'));

    const ruBlock = md.buildSyncMarkdownBlock(state, 'ru');
    assert.ok(ruBlock.includes('## Снимок статусов Publish Desk (автосинк)'));
    assert.ok(ruBlock.includes('| `01` | Intro \\| Setup | ✓ | отл | — | ✓ |'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('store: atomic writes, preserved statuses, bounded sync, empty discovery, symlink guard, cover fallback, and cross-platform reveal', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'publish-desk-unit-'));
  const dataDir = path.join(tmpDir, 'data');
  const seriesDir = path.join(tmpDir, 'series-001');
  const outDir = path.join(seriesDir, 'out');
  const coversDir = path.join(seriesDir, 'work', 'covers');
  const outsideFile = path.join(tmpDir, 'outside-secret.txt');

  fs.mkdirSync(outDir, { recursive: true });
  fs.mkdirSync(coversDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, '001_upload.mp4'), 'video');
  fs.writeFileSync(path.join(outDir, '002_upload.mp4'), 'video');
  fs.writeFileSync(path.join(coversDir, '001_cover.png'), Buffer.from(TINY_PNG_BASE64, 'base64'));
  fs.writeFileSync(outsideFile, 'secret');
  fs.symlinkSync(outsideFile, path.join(outDir, 'escape_link.mp4'));

  const mdPath = path.join(seriesDir, 'posting-plan.md');
  const originalMd = '# Release Plan\n\nKeep these notes untouched.\n\n| A | B |\n| - | - |\n| 1 | 2 |\n';
  fs.writeFileSync(mdPath, originalMd, 'utf8');

  const prevDiscover = process.env.PUBLISH_DESK_DISCOVER_ROOT;
  const prevFfmpeg = process.env.PUBLISH_DESK_FFMPEG;
  const prevDisableSips = process.env.PUBLISH_DESK_DISABLE_SIPS;
  delete process.env.PUBLISH_DESK_DISCOVER_ROOT;

  try {
    const store = await loadModule(tmpDir, 'server/store.ts', 'store.mjs');

    // Empty discovery with unset env must NEVER discover a hardcoded personal machine folder
    const emptyLoad = store.tryLoadSeriesState(dataDir);
    assert.equal(emptyLoad.state, null);
    assert.deepEqual(emptyLoad.seriesList, []);
    assert.equal(emptyLoad.mtimeMs, 0);

    // Cross-platform reveal commands
    assert.deepEqual(store.revealCommandForPlatform('darwin', '/tmp/clip.mp4'), {
      bin: '/usr/bin/open',
      args: ['-R', '/tmp/clip.mp4'],
    });
    assert.deepEqual(store.revealCommandForPlatform('win32', 'C:\\videos\\clip.mp4'), {
      bin: 'explorer.exe',
      args: ['/select,C:\\videos\\clip.mp4'],
    });
    assert.deepEqual(store.revealCommandForPlatform('linux', '/var/media/videos/clip.mp4'), {
      bin: 'xdg-open',
      args: ['/var/media/videos'],
    });

    // Upsert + bounded markdown sync
    const first = store.upsertSeries(dataDir, {
      seriesDir,
      title: 'Sample Series',
      syncMarkdown: 'posting-plan.md',
      clips: [
        { id: '01', file: '001_upload.mp4', dur: '60s', size: '20 MB', title: 'Clip | One', desc: 'desc1', pin: 'pin1' },
        { id: '02', file: '002_upload.mp4', dur: '55s', size: '18 MB', title: 'Clip Two', desc: 'desc2', pin: 'pin2' },
      ],
    });
    assert.equal(first.state.clips.length, 2);
    assert.equal(first.syncedMarkdown, true);

    const mdAfterFirst = fs.readFileSync(mdPath, 'utf8');
    assert.ok(mdAfterFirst.startsWith(originalMd));
    assert.equal((mdAfterFirst.match(/<!-- publish-desk-sync:start -->/g) || []).length, 1);
    assert.ok(mdAfterFirst.includes('Clip \\| One'));

    // Atomic status update
    const saved = store.saveClipStatus(dataDir, seriesDir, '01', { TT: 'done', IG: 'scheduled' });
    assert.equal(saved.clip.status.TT, 'done');
    assert.equal(saved.clip.status.IG, 'scheduled');
    assert.equal(saved.clip.status.YT, 'none');

    const mdAfterUpdate = fs.readFileSync(mdPath, 'utf8');
    assert.ok(mdAfterUpdate.startsWith(originalMd));
    assert.ok(mdAfterUpdate.includes('| `01` | Clip \\| One | ✓ | sched | — | — |'));

    // Re-upsert preserves existing statuses
    const second = store.upsertSeries(dataDir, {
      seriesDir,
      title: 'Sample Series (v2)',
      syncMarkdown: 'posting-plan.md',
      clips: [
        { id: '01', file: '001_upload.mp4', dur: '60s', size: '20 MB', title: 'Clip | Updated', desc: 'new desc', pin: 'new pin' },
        { id: '02', file: '002_upload.mp4', dur: '55s', size: '18 MB', title: 'Clip Two', desc: 'desc2', pin: 'pin2' },
      ],
    });
    assert.equal(second.state.clips[0].status.TT, 'done');
    assert.equal(second.state.clips[0].status.IG, 'scheduled');
    assert.equal(second.state.clips[0].desc, 'new desc');

    // No leftover .tmp files
    assert.equal(fs.readdirSync(seriesDir).some((name) => name.endsWith('.tmp')), false);

    // Path traversal AND symlink escape must both be rejected
    const evilState = {
      ...second.state,
      clips: [
        ...second.state.clips,
        { id: '98', file: '../../etc/passwd', dur: '1s', size: '1 MB', title: 'evil-rel', desc: '', pin: '', status: store.emptyStatusMap() },
        { id: '99', file: 'escape_link.mp4', dur: '1s', size: '1 MB', title: 'evil-symlink', desc: '', pin: '', status: store.emptyStatusMap() },
      ],
    };
    assert.throws(() => store.validateClipFilePath(evilState, '98'), /escapes seriesDir/);
    assert.throws(() => store.validateClipFilePath(evilState, '99'), /escapes seriesDir/);
    assert.equal(store.validateClipFilePath(second.state, '01').absPath, path.join(outDir, '001_upload.mp4'));

    // Thumbnail direct-read fallback when neither sips nor ffmpeg is available
    process.env.PUBLISH_DESK_FFMPEG = '/nonexistent/ffmpeg';
    process.env.PUBLISH_DESK_DISABLE_SIPS = '1';
    const thumbs = await store.getThumbDataUris(dataDir, second.state);
    assert.ok(thumbs['01']?.startsWith('data:image/png;base64,'), 'Small PNG cover should fall back to direct data URI');

    // Discovery works when PUBLISH_DESK_DISCOVER_ROOT is explicitly configured
    const freshDataDir = path.join(tmpDir, 'fresh-data');
    process.env.PUBLISH_DESK_DISCOVER_ROOT = tmpDir;
    const discovered = store.tryLoadSeriesState(freshDataDir);
    assert.ok(discovered.state);
    assert.equal(discovered.state.seriesId, 'series-001');

    // Forged seriesDir inside publish-state.json must NOT override actual seriesDir trust root
    const forgedDir = path.join(tmpDir, 'forged-series');
    fs.mkdirSync(path.join(forgedDir, 'out'), { recursive: true });
    fs.writeFileSync(path.join(forgedDir, 'out', 'clip.mp4'), 'video');
    fs.writeFileSync(
      path.join(forgedDir, 'publish-state.json'),
      JSON.stringify({
        version: 1,
        seriesId: 'forged',
        title: 'Forged',
        seriesDir: tmpDir,
        baseDir: tmpDir,
        syncMarkdown: '../outside-secret.txt',
        clips: [
          {
            id: '01',
            file: 'outside-secret.txt',
            coverFile: '../outside-cover.png',
            dur: '10s',
            size: '1 MB',
            title: 'Forged clip',
            desc: '',
            pin: '',
            status: store.emptyStatusMap(),
          },
        ],
      })
    );
    fs.writeFileSync(path.join(tmpDir, 'outside-cover.png'), Buffer.from(TINY_PNG_BASE64, 'base64'));
    const forgedLoaded = store.loadSeriesState(dataDir, forgedDir);
    assert.equal(forgedLoaded.state.seriesDir, path.resolve(forgedDir), 'seriesDir must stay anchored to opened directory');
    assert.throws(() => store.validateClipFilePath(forgedLoaded.state, '01'), /escapes seriesDir|not found/);
    const forgedThumbs = await store.getThumbDataUris(dataDir, forgedLoaded.state);
    assert.equal(forgedThumbs['01'], undefined, 'Cover outside actual seriesDir must not be read');

    // Symlinked cover and symlinked syncMarkdown escaping seriesDir must be rejected
    const symDir = path.join(tmpDir, 'symlink-series');
    fs.mkdirSync(path.join(symDir, 'out'), { recursive: true });
    fs.mkdirSync(path.join(symDir, 'work', 'covers'), { recursive: true });
    fs.writeFileSync(path.join(symDir, 'out', 's01_upload.mp4'), 'video');
    fs.symlinkSync(path.join(tmpDir, 'outside-cover.png'), path.join(symDir, 'work', 'covers', 's01_cover.png'));
    const outsideMd = path.join(tmpDir, 'outside-plan.md');
    fs.writeFileSync(outsideMd, '# Outside\n', 'utf8');
    fs.symlinkSync(outsideMd, path.join(symDir, 'posting-plan.md'));
    const symUpserted = store.upsertSeries(dataDir, {
      seriesDir: symDir,
      title: 'Symlink Test',
      syncMarkdown: 'posting-plan.md',
      clips: [{ id: '01', file: 's01_upload.mp4', dur: '10s', size: '1 MB', title: 'S1', desc: '', pin: '' }],
    });
    assert.equal(symUpserted.syncedMarkdown, false, 'Symlinked markdown outside seriesDir must not be modified');
    assert.equal(fs.readFileSync(outsideMd, 'utf8'), '# Outside\n');
    const symThumbs = await store.getThumbDataUris(dataDir, symUpserted.state);
    assert.equal(symThumbs['01'], undefined, 'Symlinked cover outside seriesDir must not be read');

    // Opening examples/demo-series from another cwd must anchor seriesDir & baseDir to the folder itself
    const prevCwd = process.cwd();
    process.chdir(tmpDir);
    try {
      const exampleDir = path.join(REPO_ROOT, 'examples', 'demo-series');
      const exampleLoaded = store.loadSeriesState(path.join(tmpDir, 'example-data'), exampleDir);
      assert.equal(exampleLoaded.state.seriesDir, path.resolve(exampleDir));
      assert.equal(exampleLoaded.state.baseDir, path.join(path.resolve(exampleDir), 'out'));
    } finally {
      process.chdir(prevCwd);
    }

    // upsertSeries must reject malformed clip entries BEFORE writing to disk
    const badDir = path.join(tmpDir, 'bad-upsert');
    fs.mkdirSync(badDir, { recursive: true });
    assert.throws(
      () =>
        store.upsertSeries(dataDir, {
          seriesDir: badDir,
          title: 'Bad',
          clips: [{ id: '01', file: 'a.mp4', dur: '10s', size: '1 MB', title: null, desc: '', pin: '' }],
        }),
      /title/i
    );
    assert.equal(fs.existsSync(path.join(badDir, 'publish-state.json')), false, 'Malformed upsert must not leave partial JSON on disk');
  } finally {
    if (prevDiscover === undefined) delete process.env.PUBLISH_DESK_DISCOVER_ROOT;
    else process.env.PUBLISH_DESK_DISCOVER_ROOT = prevDiscover;
    if (prevFfmpeg === undefined) delete process.env.PUBLISH_DESK_FFMPEG;
    else process.env.PUBLISH_DESK_FFMPEG = prevFfmpeg;
    if (prevDisableSips === undefined) delete process.env.PUBLISH_DESK_DISABLE_SIPS;
    else process.env.PUBLISH_DESK_DISABLE_SIPS = prevDisableSips;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('mcp stdio: empty-state onboarding, visibility metadata, entrypoints, and full tool roundtrip', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'publish-desk-mcp-'));
  const dataDir = path.join(tmpDir, 'data');
  const seriesDir = path.join(tmpDir, 'series-002');
  fs.mkdirSync(path.join(seriesDir, 'out'), { recursive: true });
  fs.writeFileSync(path.join(seriesDir, 'out', 'clip01_upload.mp4'), 'video');
  fs.writeFileSync(path.join(seriesDir, 'posting-plan.md'), '# Plan\n\nKeep me.\n', 'utf8');

  const serverBundle = path.join(REPO_ROOT, 'dist', 'server.mjs');
  assert.ok(fs.existsSync(serverBundle), 'dist/server.mjs must be built before MCP stdio test');

  const transport = new StdioClientTransport({
    command: 'node',
    args: [serverBundle, `--data_dir=${dataDir}`, '--version=1.0.0'],
    env: {
      ...process.env,
      PUBLISH_DESK_DISCOVER_ROOT: '',
    },
  });

  const client = new Client({ name: 'publish-desk-test', version: '1.0.0' });
  try {
    await client.connect(transport);

    const resources = await client.listResources();
    assert.equal(resources.resources.length, 1);
    assert.equal(resources.resources[0].uri, 'ui://publish-desk/app.html');
    assert.equal(resources.resources[0].mimeType, 'text/html;profile=mcp-app');

    const resRead = await client.readResource({ uri: 'ui://publish-desk/app.html' });
    const htmlText = resRead.contents[0].text;
    assert.equal(resRead.contents[0].mimeType, 'text/html;profile=mcp-app');
    assert.ok(htmlText.includes('Publish Desk'));
    assert.ok(Buffer.byteLength(htmlText, 'utf8') < 650 * 1024, 'Single-file bundle must stay under 650 KB uncompressed');
    assert.equal(htmlText.includes('gstatic.com'), false, 'Bundle must not load external fonts');
    assert.equal(htmlText.includes('fonts.googleapis.com'), false, 'Bundle must not load external stylesheets');
    assert.equal(/<script[^>]+src=["']https?:/i.test(htmlText), false, 'Bundle must not load external scripts');

    const toolsRes = await client.listTools();
    const byName = new Map(toolsRes.tools.map((t) => [t.name, t]));
    const openTool = byName.get('open_publish_desk');
    assert.ok(openTool);
    assert.equal(openTool._meta?.ui?.resourceUri, 'ui://publish-desk/app.html');
    const eps = openTool._meta?.['com.google.antigravity/ui']?.entrypoints || [];
    assert.deepEqual(
      eps.map((e) => e.type).sort(),
      ['aux_pane', 'global']
    );

    for (const appOnly of ['app_get_state', 'app_get_thumbs', 'app_set_status', 'app_reveal_file']) {
      const t = byName.get(appOnly);
      assert.ok(t, `Missing ${appOnly}`);
      assert.deepEqual(t._meta?.ui?.visibility, ['app']);
    }

    // First-run empty state must succeed with state: null (never error)
    const emptyOpen = await client.callTool({ name: 'open_publish_desk', arguments: {} });
    assert.equal(emptyOpen.isError, undefined);
    assert.equal(emptyOpen.structuredContent.state, null);
    assert.deepEqual(emptyOpen.structuredContent.seriesList, []);
    assert.equal(emptyOpen.structuredContent.osPlatform, process.platform);

    const emptyAppState = await client.callTool({ name: 'app_get_state', arguments: {} });
    assert.equal(emptyAppState.isError, undefined);
    assert.equal(emptyAppState.structuredContent.state, null);

    // Explicit missing seriesDir must still return an error
    const missingExplicit = await client.callTool({
      name: 'open_publish_desk',
      arguments: { seriesDir: path.join(tmpDir, 'does-not-exist') },
    });
    assert.equal(missingExplicit.isError, true);

    // Full roundtrip
    const upsertRes = await client.callTool({
      name: 'upsert_series',
      arguments: {
        seriesDir,
        title: 'Demo Series',
        syncMarkdown: 'posting-plan.md',
        clips: [
          { id: '01', file: 'clip01_upload.mp4', dur: '60s', size: '25 MB', title: 'Clip 1', desc: 'Caption', pin: 'Pinned' },
        ],
      },
    });
    assert.equal(upsertRes.isError, undefined);

    const openRes = await client.callTool({ name: 'open_publish_desk', arguments: {} });
    assert.equal(openRes.isError, undefined);
    assert.equal(openRes.structuredContent.state.clips.length, 1);

    const setRes = await client.callTool({
      name: 'set_publish_status',
      arguments: { clipId: '01', platform: 'TT', status: 'done' },
    });
    assert.equal(setRes.isError, undefined);
    assert.equal(setRes.structuredContent.status.TT, 'done');

    const getRes = await client.callTool({
      name: 'get_publish_state',
      arguments: { platform: 'TT', onlyUnposted: true },
    });
    assert.equal(getRes.isError, undefined);
    assert.equal(getRes.structuredContent.clips.length, 0);
    assert.equal(getRes.structuredContent.platforms.TT.done, 1);

    const appState = await client.callTool({ name: 'app_get_state', arguments: {} });
    assert.equal(appState.isError, undefined);
    assert.equal(appState.structuredContent.state.clips[0].status.TT, 'done');

    const md = fs.readFileSync(path.join(seriesDir, 'posting-plan.md'), 'utf8');
    assert.ok(md.startsWith('# Plan\n\nKeep me.\n'));
    assert.ok(md.includes('| `01` | Clip 1 | ✓ | — | — | — |'));
  } finally {
    await client.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
