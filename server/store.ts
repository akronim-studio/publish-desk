import { execFile, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import {
  STATE_FILENAME,
  SYNC_END_MARKER,
  SYNC_START_MARKER,
  buildSyncMarkdownBlock,
  mergeSyncMarkdownContent,
} from '../shared/markdown.js';
import {
  PLATFORM_KEYS,
  VALID_STATUSES,
  computeSummaryCounts,
  emptyStatusMap,
  isValidPlatformKey,
  isValidPublishStatus,
  type ClipEntry,
  type PlatformKey,
  type PlatformStatusMap,
  type PublishStatus,
  type RegistryFile,
  type SeriesRegistryEntry,
  type SeriesState,
  type SyncLocale,
  type UpsertSeriesInput,
} from '../shared/types.js';

const execFileAsync = promisify(execFile);

export {
  STATE_FILENAME,
  SYNC_END_MARKER,
  SYNC_START_MARKER,
  buildSyncMarkdownBlock,
  computeSummaryCounts,
  emptyStatusMap,
  isValidPlatformKey,
  isValidPublishStatus,
};

const SIPS_BIN = '/usr/bin/sips';
const DIRECT_COVER_MAX_BYTES = 512 * 1024;
const DIRECT_COVER_MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
};

export function expandTilde(input: string): string {
  const trimmed = input.trim();
  if (trimmed === '~') return os.homedir();
  if (trimmed.startsWith('~/') || trimmed.startsWith('~\\')) {
    return path.join(os.homedir(), trimmed.slice(2));
  }
  return trimmed;
}

export function normalizeSeriesDir(input: string): string {
  return path.resolve(expandTilde(input));
}

export function normalizeStatusMap(
  raw: unknown,
  fallback: PlatformStatusMap = emptyStatusMap()
): PlatformStatusMap {
  const out: PlatformStatusMap = { ...fallback };
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const obj = raw as Record<string, unknown>;
    for (const key of PLATFORM_KEYS) {
      if (obj[key] !== undefined) {
        if (!isValidPublishStatus(obj[key])) {
          throw new Error(`Invalid status "${String(obj[key])}" for platform ${key}`);
        }
        out[key] = obj[key];
      }
    }
  }
  return out;
}

export function writeFileAtomic(filePath: string, content: string): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const nonce = crypto.randomBytes(4).toString('hex');
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.${nonce}.tmp`;
  let fd: number | undefined;
  try {
    fd = fs.openSync(tmpPath, 'w');
    fs.writeFileSync(fd, content, 'utf8');
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = undefined;
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd);
      } catch {
        // ignore close error
      }
    }
    try {
      fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup error
    }
    throw err;
  }
}

function registryPath(dataDir: string): string {
  return path.join(dataDir, 'registry.json');
}

function stateFilePath(seriesDir: string): string {
  return path.join(normalizeSeriesDir(seriesDir), STATE_FILENAME);
}

function isPathInsideDir(targetPath: string, rootDir: string): boolean {
  const resolvedRoot = path.resolve(rootDir);
  const resolvedTarget = path.resolve(targetPath);
  return resolvedTarget.startsWith(resolvedRoot + path.sep);
}

function isRealPathInsideDir(targetPath: string, rootDir: string): boolean {
  try {
    const realRoot = fs.realpathSync(rootDir);
    const realTarget = fs.realpathSync(targetPath);
    return realTarget.startsWith(realRoot + path.sep);
  } catch {
    return false;
  }
}

function parseSyncLocale(value: unknown): SyncLocale | undefined {
  return value === 'en' || value === 'ru' ? value : undefined;
}

function validateSeriesState(
  parsed: unknown,
  expectedFile: string,
  actualSeriesDir: string
): SeriesState {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`Corrupt publish-state.json at ${expectedFile}: root must be an object`);
  }
  const obj = parsed as Record<string, unknown>;
  if (obj.version !== 1) {
    throw new Error(`Unsupported publish-state.json version at ${expectedFile}: ${String(obj.version)}`);
  }
  if (typeof obj.seriesId !== 'string' || !obj.seriesId.trim()) {
    throw new Error(`Corrupt publish-state.json at ${expectedFile}: missing seriesId`);
  }
  if (typeof obj.title !== 'string' || !obj.title.trim()) {
    throw new Error(`Corrupt publish-state.json at ${expectedFile}: missing title`);
  }
  if (typeof obj.seriesDir !== 'string' || !obj.seriesDir.trim()) {
    throw new Error(`Corrupt publish-state.json at ${expectedFile}: missing seriesDir`);
  }
  if (typeof obj.baseDir !== 'string' || !obj.baseDir.trim()) {
    throw new Error(`Corrupt publish-state.json at ${expectedFile}: missing baseDir`);
  }
  if (!Array.isArray(obj.clips)) {
    throw new Error(`Corrupt publish-state.json at ${expectedFile}: clips must be an array`);
  }
  const clips: ClipEntry[] = obj.clips.map((item, idx) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      throw new Error(`Corrupt clip at index ${idx} in ${expectedFile}`);
    }
    const c = item as Record<string, unknown>;
    if (typeof c.id !== 'string' || !c.id.trim() || typeof c.file !== 'string' || !c.file.trim()) {
      throw new Error(`Corrupt clip at index ${idx} in ${expectedFile}: id and file are required`);
    }
    return {
      id: c.id,
      file: c.file,
      dur: typeof c.dur === 'string' ? c.dur : '',
      size: typeof c.size === 'string' ? c.size : '',
      title: typeof c.title === 'string' ? c.title : c.id,
      desc: typeof c.desc === 'string' ? c.desc : '',
      pin: typeof c.pin === 'string' ? c.pin : '',
      ...(typeof c.coverFile === 'string' && c.coverFile.trim() ? { coverFile: c.coverFile } : {}),
      ...(typeof c.scheduledAt === 'string' && c.scheduledAt.trim() ? { scheduledAt: c.scheduledAt } : {}),
      status: normalizeStatusMap(c.status),
      ...(typeof c.updatedAt === 'string' && c.updatedAt.trim() ? { updatedAt: c.updatedAt } : {}),
    };
  });

  const syncLocale = parseSyncLocale(obj.syncLocale);
  const expandedBaseDir = expandTilde(obj.baseDir);
  const resolvedBaseDir = path.isAbsolute(expandedBaseDir)
    ? path.resolve(expandedBaseDir)
    : path.resolve(actualSeriesDir, expandedBaseDir);

  return {
    version: 1,
    seriesId: obj.seriesId,
    title: obj.title,
    seriesDir: actualSeriesDir,
    baseDir: resolvedBaseDir,
    ...(typeof obj.syncMarkdown === 'string' && obj.syncMarkdown.trim()
      ? { syncMarkdown: obj.syncMarkdown }
      : {}),
    ...(syncLocale ? { syncLocale } : {}),
    updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : new Date().toISOString(),
    clips,
  };
}

function readStateFromDisk(seriesDir: string): { state: SeriesState; mtimeMs: number; filePath: string } {
  const actualSeriesDir = normalizeSeriesDir(seriesDir);
  const filePath = stateFilePath(actualSeriesDir);
  if (!fs.existsSync(filePath)) {
    throw new Error(`Series state not found: ${filePath}`);
  }
  if (!isRealPathInsideDir(filePath, actualSeriesDir)) {
    throw new Error(`Access denied: publish-state.json symlink escapes seriesDir (${filePath})`);
  }
  let raw: string;
  let stat: fs.Stats;
  try {
    stat = fs.statSync(filePath);
    raw = fs.readFileSync(filePath, 'utf8');
  } catch (err) {
    throw new Error(`Failed to read ${filePath}: ${err instanceof Error ? err.message : String(err)}`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    throw new Error(`Invalid JSON in ${filePath}: ${err instanceof Error ? err.message : String(err)}`);
  }
  const state = validateSeriesState(parsed, filePath, actualSeriesDir);
  return { state, mtimeMs: stat.mtimeMs, filePath };
}

function makeRegistryEntry(state: SeriesState): SeriesRegistryEntry {
  return {
    seriesId: state.seriesId,
    title: state.title,
    seriesDir: state.seriesDir,
    clipCount: state.clips.length,
    updatedAt: state.updatedAt,
  };
}

export function readRegistry(dataDir: string): RegistryFile {
  const file = registryPath(dataDir);
  if (!fs.existsSync(file)) {
    return { activeSeriesDir: '', series: [] };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<RegistryFile>;
    const series = Array.isArray(parsed.series)
      ? parsed.series.filter(
          (entry): entry is SeriesRegistryEntry =>
            Boolean(entry) && typeof entry.seriesDir === 'string' && entry.seriesDir.trim().length > 0
        )
      : [];
    return {
      activeSeriesDir: typeof parsed.activeSeriesDir === 'string' ? parsed.activeSeriesDir : '',
      series,
    };
  } catch {
    return { activeSeriesDir: '', series: [] };
  }
}

export function writeRegistry(dataDir: string, registry: RegistryFile): void {
  writeFileAtomic(registryPath(dataDir), JSON.stringify(registry, null, 2) + '\n');
}

function upsertRegistryEntry(dataDir: string, state: SeriesState, setActive: boolean): SeriesRegistryEntry[] {
  const reg = readRegistry(dataDir);
  const entry = makeRegistryEntry(state);
  const idx = reg.series.findIndex((s) => path.resolve(s.seriesDir) === path.resolve(entry.seriesDir));
  if (idx >= 0) {
    reg.series[idx] = entry;
  } else {
    reg.series.push(entry);
  }
  if (setActive || !reg.activeSeriesDir) {
    reg.activeSeriesDir = entry.seriesDir;
  }
  writeRegistry(dataDir, reg);
  return reg.series;
}

function discoverConfiguredSeries(dataDir: string, discoverRootOverride?: string): SeriesRegistryEntry[] {
  const rawRoot = discoverRootOverride !== undefined ? discoverRootOverride : process.env.PUBLISH_DESK_DISCOVER_ROOT;
  if (!rawRoot || !rawRoot.trim()) {
    return [];
  }
  const discoverRoot = normalizeSeriesDir(rawRoot);
  if (!fs.existsSync(discoverRoot)) {
    return [];
  }

  const found: SeriesRegistryEntry[] = [];
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(discoverRoot, { withFileTypes: true });
  } catch {
    return [];
  }

  for (const dirent of entries) {
    if (!dirent.isDirectory()) continue;
    const candidateDir = path.join(discoverRoot, dirent.name);
    const candidateFile = path.join(candidateDir, STATE_FILENAME);
    if (!fs.existsSync(candidateFile)) continue;
    try {
      const { state } = readStateFromDisk(candidateDir);
      found.push(makeRegistryEntry(state));
    } catch {
      // skip invalid candidate during auto-discovery
    }
  }

  found.sort((a, b) => b.seriesId.localeCompare(a.seriesId));
  if (found.length > 0) {
    const reg = readRegistry(dataDir);
    if (reg.series.length === 0) {
      reg.series = found;
      reg.activeSeriesDir = found[0].seriesDir;
      writeRegistry(dataDir, reg);
    }
  }
  return found;
}

function pruneExistingSeries(series: SeriesRegistryEntry[]): SeriesRegistryEntry[] {
  return series.filter((entry) => fs.existsSync(stateFilePath(entry.seriesDir)));
}

export function tryLoadSeriesState(
  dataDir: string,
  requestedSeriesDir?: string,
  discoverRootOverride?: string
): { state: SeriesState | null; seriesList: SeriesRegistryEntry[]; mtimeMs: number } {
  let reg = readRegistry(dataDir);

  if (requestedSeriesDir && requestedSeriesDir.trim()) {
    const targetDir = normalizeSeriesDir(requestedSeriesDir);
    const { state, mtimeMs } = readStateFromDisk(targetDir);
    const updatedList = pruneExistingSeries(upsertRegistryEntry(dataDir, state, true));
    return { state, seriesList: updatedList, mtimeMs };
  }

  let validList = pruneExistingSeries(reg.series);
  if (validList.length === 0) {
    validList = discoverConfiguredSeries(dataDir, discoverRootOverride);
    reg = readRegistry(dataDir);
  }

  const candidateDirs: string[] = [];
  if (reg.activeSeriesDir) candidateDirs.push(normalizeSeriesDir(reg.activeSeriesDir));
  for (const entry of validList) {
    const norm = normalizeSeriesDir(entry.seriesDir);
    if (!candidateDirs.includes(norm)) candidateDirs.push(norm);
  }

  for (const dir of candidateDirs) {
    if (!fs.existsSync(stateFilePath(dir))) continue;
    const { state, mtimeMs } = readStateFromDisk(dir);
    const updatedList = pruneExistingSeries(upsertRegistryEntry(dataDir, state, true));
    return { state, seriesList: updatedList, mtimeMs };
  }

  return { state: null, seriesList: [], mtimeMs: 0 };
}

export function loadSeriesState(
  dataDir: string,
  requestedSeriesDir?: string,
  discoverRootOverride?: string
): { state: SeriesState; seriesList: SeriesRegistryEntry[]; mtimeMs: number } {
  const loaded = tryLoadSeriesState(dataDir, requestedSeriesDir, discoverRootOverride);
  if (!loaded.state) {
    throw new Error(
      'No series found with publish-state.json. Pass seriesDir, set PUBLISH_DESK_DISCOVER_ROOT, or register a series with upsert_series.'
    );
  }
  return { state: loaded.state, seriesList: loaded.seriesList, mtimeMs: loaded.mtimeMs };
}

export function syncMarkdownSnapshot(mdPath: string, state: SeriesState): boolean {
  const resolvedMd = path.resolve(mdPath);
  if (!isPathInsideDir(resolvedMd, state.seriesDir) || !fs.existsSync(resolvedMd)) {
    return false;
  }
  if (!isRealPathInsideDir(resolvedMd, state.seriesDir)) {
    return false;
  }
  const raw = fs.readFileSync(resolvedMd, 'utf8');
  const next = mergeSyncMarkdownContent(raw, state);
  if (next === raw) return true;
  writeFileAtomic(resolvedMd, next);
  return true;
}

function maybeSyncMarkdown(state: SeriesState): boolean {
  if (!state.syncMarkdown) return false;
  const mdPath = path.resolve(state.seriesDir, state.syncMarkdown);
  if (!isPathInsideDir(mdPath, state.seriesDir)) return false;
  return syncMarkdownSnapshot(mdPath, state);
}

export function saveClipStatus(
  dataDir: string,
  seriesDir: string | undefined,
  clipId: string,
  patch: Partial<PlatformStatusMap>,
  discoverRootOverride?: string
): { state: SeriesState; clip: ClipEntry; mtimeMs: number; syncedMarkdown: boolean } {
  const loaded = loadSeriesState(dataDir, seriesDir, discoverRootOverride);
  const { state, filePath } = readStateFromDisk(loaded.state.seriesDir);

  const clip = state.clips.find((c) => c.id === clipId);
  if (!clip) {
    throw new Error(`Clip "${clipId}" not found in ${state.seriesId}`);
  }

  let hasChange = false;
  for (const [key, val] of Object.entries(patch)) {
    if (val === undefined) continue;
    if (!isValidPlatformKey(key)) {
      throw new Error(`Unknown platform "${key}". Expected one of: ${PLATFORM_KEYS.join(', ')}`);
    }
    if (!isValidPublishStatus(val)) {
      throw new Error(`Invalid status "${String(val)}". Expected one of: ${VALID_STATUSES.join(', ')}`);
    }
    clip.status[key] = val;
    hasChange = true;
  }

  if (!hasChange) {
    throw new Error('No platform statuses provided to update.');
  }

  const now = new Date().toISOString();
  clip.updatedAt = now;
  state.updatedAt = now;

  writeFileAtomic(filePath, JSON.stringify(state, null, 2) + '\n');
  const mtimeMs = fs.statSync(filePath).mtimeMs;
  upsertRegistryEntry(dataDir, state, true);
  const syncedMarkdown = maybeSyncMarkdown(state);

  return { state, clip, mtimeMs, syncedMarkdown };
}

export function upsertSeries(
  dataDir: string,
  input: UpsertSeriesInput
): { state: SeriesState; seriesList: SeriesRegistryEntry[]; mtimeMs: number; syncedMarkdown: boolean } {
  const seriesDir = normalizeSeriesDir(input.seriesDir);
  if (!fs.existsSync(seriesDir)) {
    throw new Error(`seriesDir does not exist: ${seriesDir}`);
  }
  const expandedInputBase = input.baseDir ? expandTilde(input.baseDir) : '';
  const baseDir = expandedInputBase
    ? path.isAbsolute(expandedInputBase)
      ? path.resolve(expandedInputBase)
      : path.resolve(seriesDir, expandedInputBase)
    : path.join(seriesDir, 'out');
  const filePath = stateFilePath(seriesDir);

  let existing: SeriesState | null = null;
  if (fs.existsSync(filePath)) {
    existing = readStateFromDisk(seriesDir).state;
  }
  const existingById = new Map<string, ClipEntry>();
  if (existing) {
    for (const c of existing.clips) {
      existingById.set(c.id, c);
    }
  }

  const now = new Date().toISOString();
  const seriesId =
    (input.seriesId && input.seriesId.trim()) ||
    existing?.seriesId ||
    path.basename(seriesDir);

  const clips: ClipEntry[] = input.clips.map((rawItem, idx) => {
    if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) {
      throw new Error(`Clip at index ${idx} must be an object`);
    }
    const item = rawItem as unknown as Record<string, unknown>;
    if (typeof item.id !== 'string' || !item.id.trim()) {
      throw new Error(`Clip at index ${idx} must have a non-empty string id`);
    }
    if (typeof item.file !== 'string' || !item.file.trim()) {
      throw new Error(`Clip "${item.id}" must have a non-empty string file`);
    }
    for (const field of ['dur', 'size', 'title', 'desc', 'pin'] as const) {
      if (typeof item[field] !== 'string') {
        throw new Error(`Clip "${item.id}" field "${field}" must be a string`);
      }
    }
    const clipId = item.id;
    const prev = existingById.get(clipId);
    const mergedStatus = item.status
      ? normalizeStatusMap(item.status, prev?.status ?? emptyStatusMap())
      : prev
        ? { ...prev.status }
        : emptyStatusMap();

    const coverFile =
      typeof item.coverFile === 'string' && item.coverFile.trim()
        ? item.coverFile
        : prev?.coverFile;
    const scheduledAt =
      typeof item.scheduledAt === 'string' && item.scheduledAt.trim()
        ? item.scheduledAt
        : prev?.scheduledAt;
    const updatedAt = prev?.updatedAt;

    return {
      id: clipId,
      file: item.file,
      dur: item.dur as string,
      size: item.size as string,
      title: item.title as string,
      desc: item.desc as string,
      pin: item.pin as string,
      ...(coverFile ? { coverFile } : {}),
      ...(scheduledAt ? { scheduledAt } : {}),
      status: mergedStatus,
      ...(updatedAt ? { updatedAt } : {}),
    };
  });

  const syncMarkdown = input.syncMarkdown ?? existing?.syncMarkdown;
  const syncLocale = input.syncLocale ?? existing?.syncLocale;
  const state: SeriesState = {
    version: 1,
    seriesId,
    title: input.title.trim(),
    seriesDir,
    baseDir,
    ...(syncMarkdown ? { syncMarkdown } : {}),
    ...(syncLocale ? { syncLocale } : {}),
    updatedAt: now,
    clips,
  };

  writeFileAtomic(filePath, JSON.stringify(state, null, 2) + '\n');
  const mtimeMs = fs.statSync(filePath).mtimeMs;
  const seriesList = pruneExistingSeries(upsertRegistryEntry(dataDir, state, true));
  const syncedMarkdown = maybeSyncMarkdown(state);

  return { state, seriesList, mtimeMs, syncedMarkdown };
}

export function validateClipFilePath(state: SeriesState, clipId: string): { clip: ClipEntry; absPath: string } {
  const clip = state.clips.find((c) => c.id === clipId);
  if (!clip) {
    throw new Error(`Clip "${clipId}" not found in ${state.seriesId}`);
  }
  const absPath = path.resolve(state.baseDir, clip.file);
  if (!isPathInsideDir(absPath, state.seriesDir)) {
    throw new Error(`Access denied: clip path escapes seriesDir (${clip.file})`);
  }
  if (!fs.existsSync(absPath)) {
    throw new Error(`File not found on disk: ${absPath}`);
  }
  if (!isRealPathInsideDir(absPath, state.seriesDir)) {
    throw new Error(`Access denied: symlink target escapes seriesDir (${clip.file})`);
  }
  return { clip, absPath };
}

export function revealCommandForPlatform(
  platform: string,
  absPath: string
): { bin: string; args: string[] } {
  if (platform === 'darwin') {
    return { bin: '/usr/bin/open', args: ['-R', absPath] };
  }
  if (platform === 'win32') {
    return { bin: 'explorer.exe', args: [`/select,${absPath}`] };
  }
  const parentDir = absPath.startsWith('/') ? path.posix.dirname(absPath) : path.dirname(absPath);
  return { bin: 'xdg-open', args: [parentDir] };
}

export async function revealPathInFileManager(absPath: string): Promise<void> {
  const cmd = revealCommandForPlatform(process.platform, absPath);
  if (process.platform === 'darwin') {
    await execFileAsync(cmd.bin, cmd.args);
    return;
  }
  // On Windows (explorer.exe often returns exit code 1 even on success) and Linux
  // (xdg-open can keep stdio pipes open), launch detached and resolve once spawned.
  await new Promise<void>((resolve, reject) => {
    const child = spawn(cmd.bin, cmd.args, { detached: true, stdio: 'ignore' });
    child.once('error', reject);
    child.once('spawn', () => {
      child.unref();
      resolve();
    });
  });
}

let cachedFfmpegKey: string | null = null;
let cachedFfmpegBin: string | null = null;

function isRegularFile(filePath: string): boolean {
  try {
    return fs.statSync(filePath).isFile();
  } catch {
    return false;
  }
}

function resolveFfmpegBin(): string | null {
  const envBin = process.env.PUBLISH_DESK_FFMPEG;
  const pathEnv = process.env.PATH || '';
  const cacheKey = `${envBin ?? ''}\0${pathEnv}`;
  if (cachedFfmpegKey === cacheKey) {
    return cachedFfmpegBin;
  }

  let resolved: string | null = null;
  if (envBin !== undefined) {
    const trimmed = envBin.trim();
    resolved = trimmed && isRegularFile(trimmed) ? trimmed : null;
  } else {
    const exeName = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
    const searchDirs = pathEnv.split(path.delimiter).filter(Boolean);
    if (process.platform === 'darwin') {
      for (const extra of ['/opt/homebrew/bin', '/usr/local/bin']) {
        if (!searchDirs.includes(extra)) searchDirs.push(extra);
      }
    }

    for (const dir of searchDirs) {
      const candidate = path.join(dir, exeName);
      if (isRegularFile(candidate)) {
        resolved = candidate;
        break;
      }
    }
  }

  cachedFfmpegKey = cacheKey;
  cachedFfmpegBin = resolved;
  return resolved;
}

function findCoverCandidate(state: SeriesState, clip: ClipEntry): string | null {
  const candidates: string[] = [];
  if (clip.coverFile) {
    candidates.push(path.resolve(state.seriesDir, clip.coverFile));
    candidates.push(path.resolve(state.baseDir, clip.coverFile));
  }
  if (clip.file.endsWith('_upload.mp4')) {
    const coverName = clip.file.replace(/_upload\.mp4$/, '_cover.png');
    candidates.push(path.resolve(state.seriesDir, 'work', 'covers', coverName));
  }
  for (const candidate of candidates) {
    if (
      isPathInsideDir(candidate, state.seriesDir) &&
      fs.existsSync(candidate) &&
      isRealPathInsideDir(candidate, state.seriesDir)
    ) {
      return candidate;
    }
  }
  return null;
}

function safeThumbFilename(clipId: string): string {
  const cleaned = clipId.replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${cleaned || 'clip'}.jpg`;
}

function readSmallCoverDirect(coverPath: string): string | null {
  const ext = path.extname(coverPath).toLowerCase();
  const mime = DIRECT_COVER_MIME[ext];
  if (!mime) return null;
  const stat = fs.statSync(coverPath);
  if (stat.size <= 0 || stat.size > DIRECT_COVER_MAX_BYTES) return null;
  const buf = fs.readFileSync(coverPath);
  return `data:${mime};base64,${buf.toString('base64')}`;
}

async function generateClipThumb(cacheFile: string, state: SeriesState, clip: ClipEntry): Promise<string | null> {
  const coverPath = findCoverCandidate(state, clip);
  const videoPath = path.resolve(state.baseDir, clip.file);
  const validVideo =
    isPathInsideDir(videoPath, state.seriesDir) &&
    fs.existsSync(videoPath) &&
    isRealPathInsideDir(videoPath, state.seriesDir)
      ? videoPath
      : null;
  const sourcePath = coverPath || validVideo;
  if (!sourcePath) return null;

  try {
    const srcStat = fs.statSync(sourcePath);
    if (fs.existsSync(cacheFile)) {
      const cacheStat = fs.statSync(cacheFile);
      if (cacheStat.size > 0 && cacheStat.mtimeMs >= srcStat.mtimeMs) {
        const buf = fs.readFileSync(cacheFile);
        return `data:image/jpeg;base64,${buf.toString('base64')}`;
      }
    }

    const canUseSips =
      process.platform === 'darwin' &&
      process.env.PUBLISH_DESK_DISABLE_SIPS !== '1' &&
      fs.existsSync(SIPS_BIN);
    const ffmpegBin = resolveFfmpegBin();

    fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
    if (coverPath && canUseSips) {
      await execFileAsync(SIPS_BIN, [
        '-s',
        'format',
        'jpeg',
        '-s',
        'formatOptions',
        '72',
        '-z',
        '192',
        '108',
        coverPath,
        '--out',
        cacheFile,
      ]);
    } else if (coverPath && ffmpegBin) {
      await execFileAsync(ffmpegBin, [
        '-v',
        'error',
        '-y',
        '-i',
        coverPath,
        '-frames:v',
        '1',
        '-vf',
        'scale=108:192:force_original_aspect_ratio=increase,crop=108:192',
        '-q:v',
        '6',
        cacheFile,
      ]);
    } else if (coverPath) {
      return readSmallCoverDirect(coverPath);
    } else if (validVideo && ffmpegBin) {
      await execFileAsync(ffmpegBin, [
        '-v',
        'error',
        '-y',
        '-i',
        validVideo,
        '-frames:v',
        '1',
        '-vf',
        'scale=108:192:force_original_aspect_ratio=increase,crop=108:192',
        '-q:v',
        '6',
        cacheFile,
      ]);
    } else {
      return null;
    }

    if (!fs.existsSync(cacheFile)) return null;
    const buf = fs.readFileSync(cacheFile);
    if (buf.length === 0) return null;
    return `data:image/jpeg;base64,${buf.toString('base64')}`;
  } catch {
    if (coverPath) {
      try {
        return readSmallCoverDirect(coverPath);
      } catch {
        return null;
      }
    }
    return null;
  }
}

export async function getThumbDataUris(
  dataDir: string,
  state: SeriesState
): Promise<Record<string, string>> {
  const hash = crypto.createHash('sha1').update(path.resolve(state.seriesDir)).digest('hex').slice(0, 12);
  const cacheDir = path.join(dataDir, 'thumbs', hash);
  fs.mkdirSync(cacheDir, { recursive: true });

  const thumbs: Record<string, string> = {};
  const queue = [...state.clips];
  const concurrency = 4;

  const workers = Array.from({ length: Math.min(concurrency, queue.length) }, async () => {
    while (queue.length > 0) {
      const clip = queue.shift();
      if (!clip) break;
      const cacheFile = path.join(cacheDir, safeThumbFilename(clip.id));
      const dataUri = await generateClipThumb(cacheFile, state, clip);
      if (dataUri) thumbs[clip.id] = dataUri;
    }
  });

  await Promise.all(workers);
  return thumbs;
}
