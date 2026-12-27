export const PLATFORMS = [
  { key: 'TT', name: 'TikTok' },
  { key: 'IG', name: 'Reels' },
  { key: 'YT', name: 'Shorts' },
  { key: 'TG', name: 'Telegram' },
] as const;

export type PlatformKey = (typeof PLATFORMS)[number]['key'];
export type PublishStatus = 'none' | 'scheduled' | 'done';
export type SyncLocale = 'en' | 'ru';

export const VALID_STATUSES: readonly PublishStatus[] = ['none', 'scheduled', 'done'];
export const PLATFORM_KEYS: readonly PlatformKey[] = ['TT', 'IG', 'YT', 'TG'];

export type PlatformStatusMap = Record<PlatformKey, PublishStatus>;

export interface ClipEntry {
  id: string;
  file: string;
  dur: string;
  size: string;
  title: string;
  desc: string;
  pin: string;
  coverFile?: string;
  scheduledAt?: string;
  status: PlatformStatusMap;
  updatedAt?: string;
}

export interface SeriesState {
  version: 1;
  seriesId: string;
  title: string;
  seriesDir: string;
  baseDir: string;
  syncMarkdown?: string;
  syncLocale?: SyncLocale;
  updatedAt: string;
  clips: ClipEntry[];
}

export interface SeriesRegistryEntry {
  seriesId: string;
  title: string;
  seriesDir: string;
  clipCount: number;
  updatedAt: string;
}

export interface RegistryFile {
  activeSeriesDir: string;
  series: SeriesRegistryEntry[];
}

export interface DeskPayload {
  state: SeriesState | null;
  seriesList: SeriesRegistryEntry[];
  mtimeMs: number;
  focusClipId?: string;
  serverVersion: string;
  osPlatform: string;
}

export interface UpsertClipInput {
  id: string;
  file: string;
  dur: string;
  size: string;
  title: string;
  desc: string;
  pin: string;
  coverFile?: string;
  scheduledAt?: string;
  status?: Partial<PlatformStatusMap>;
}

export interface UpsertSeriesInput {
  seriesDir: string;
  title: string;
  seriesId?: string;
  baseDir?: string;
  syncMarkdown?: string;
  syncLocale?: SyncLocale;
  clips: UpsertClipInput[];
}

export interface SummaryCounts {
  total: number;
  allDone: number;
  platforms: Record<PlatformKey, { done: number; scheduled: number; none: number }>;
}

export function emptyStatusMap(): PlatformStatusMap {
  return { TT: 'none', IG: 'none', YT: 'none', TG: 'none' };
}

export function isValidPlatformKey(value: unknown): value is PlatformKey {
  return typeof value === 'string' && (PLATFORM_KEYS as readonly string[]).includes(value);
}

export function isValidPublishStatus(value: unknown): value is PublishStatus {
  return typeof value === 'string' && (VALID_STATUSES as readonly string[]).includes(value);
}

export function computeSummaryCounts(state: SeriesState): SummaryCounts {
  const platforms: SummaryCounts['platforms'] = {
    TT: { done: 0, scheduled: 0, none: 0 },
    IG: { done: 0, scheduled: 0, none: 0 },
    YT: { done: 0, scheduled: 0, none: 0 },
    TG: { done: 0, scheduled: 0, none: 0 },
  };
  let allDone = 0;
  for (const clip of state.clips) {
    if (PLATFORM_KEYS.every((k) => clip.status[k] === 'done')) {
      allDone += 1;
    }
    for (const k of PLATFORM_KEYS) {
      platforms[k][clip.status[k]] += 1;
    }
  }
  return { total: state.clips.length, allDone, platforms };
}
