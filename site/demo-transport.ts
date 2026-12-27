import { mergeSyncMarkdownContent } from '../shared/markdown.js';
import {
  PLATFORM_KEYS,
  computeSummaryCounts,
  type ClipEntry,
  type DeskPayload,
  type PlatformKey,
  type PlatformStatusMap,
  type SeriesRegistryEntry,
  type SeriesState,
  type SummaryCounts,
  type SyncLocale,
} from '../shared/types.js';
import type {
  DeskTransport,
  DeskTransportHandlers,
  RevealResult,
  SaveStatusResult,
} from '../web/transport.js';
import {
  EXTRA_DEMO_CLIP_SPEC,
  createInitialDemoBundles,
  renderCoverSvgDataUri,
  type DemoSeriesBundle,
} from './demo-data.js';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface DemoTransportOptions {
  storage?: StorageLike | null;
  storageKey?: string;
  locale?: SyncLocale;
}

interface PersistedDemo {
  activeSeriesDir: string;
  states: SeriesState[];
}

const DEFAULT_STORAGE_KEY = 'publish-desk-demo-v1';

function cloneState(s: SeriesState): SeriesState {
  return JSON.parse(JSON.stringify(s)) as SeriesState;
}

function makeRegistry(bundles: DemoSeriesBundle[]): SeriesRegistryEntry[] {
  return bundles.map((b) => ({
    seriesId: b.state.seriesId,
    title: b.state.title,
    seriesDir: b.state.seriesDir,
    clipCount: b.state.clips.length,
    updatedAt: b.state.updatedAt,
  }));
}

export class DemoTransport implements DeskTransport {
  readonly mode = 'demo' as const;
  private readonly storage: StorageLike | null;
  private readonly storageKey: string;
  private locale: SyncLocale;
  private bundles: DemoSeriesBundle[];
  private activeSeriesDir: string;
  private handlers: DeskTransportHandlers | null = null;
  private mtimeMs = Date.now();

  constructor(options: DemoTransportOptions = {}) {
    this.storage =
      options.storage !== undefined
        ? options.storage
        : typeof window !== 'undefined' && window.localStorage
          ? window.localStorage
          : null;
    this.storageKey = options.storageKey ?? DEFAULT_STORAGE_KEY;
    this.locale = options.locale ?? 'en';
    this.bundles = createInitialDemoBundles();
    this.activeSeriesDir = this.bundles[0].state.seriesDir;
    this.restoreFromStorage();
  }

  setLocale(locale: SyncLocale): void {
    this.locale = locale;
  }

  private restoreFromStorage(): void {
    if (!this.storage) return;
    try {
      const raw = this.storage.getItem(this.storageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<PersistedDemo>;
      if (!Array.isArray(parsed.states) || parsed.states.length === 0) return;

      for (const saved of parsed.states) {
        const bundle = this.bundles.find((b) => b.state.seriesDir === saved.seriesDir);
        if (!bundle || !Array.isArray(saved.clips)) continue;
        bundle.state = cloneState(saved);
        if (saved.clips.some((c) => c.id === EXTRA_DEMO_CLIP_SPEC.clip.id)) {
          bundle.thumbs[EXTRA_DEMO_CLIP_SPEC.clip.id] = renderCoverSvgDataUri(
            EXTRA_DEMO_CLIP_SPEC.cover
          );
        }
      }
      if (
        typeof parsed.activeSeriesDir === 'string' &&
        this.bundles.some((b) => b.state.seriesDir === parsed.activeSeriesDir)
      ) {
        this.activeSeriesDir = parsed.activeSeriesDir;
      }
    } catch {
      // Ignore corrupt demo storage and fall back to fresh defaults.
    }
  }

  private persist(): void {
    if (!this.storage) return;
    try {
      const payload: PersistedDemo = {
        activeSeriesDir: this.activeSeriesDir,
        states: this.bundles.map((b) => b.state),
      };
      this.storage.setItem(this.storageKey, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors in private browsing.
    }
  }

  private getBundle(seriesDir?: string): DemoSeriesBundle {
    const targetDir = seriesDir || this.activeSeriesDir;
    const found = this.bundles.find((b) => b.state.seriesDir === targetDir);
    if (!found) {
      throw new Error(`Demo series not found: ${targetDir}`);
    }
    return found;
  }

  private buildPayload(seriesDir?: string, focusClipId?: string): DeskPayload {
    const bundle = this.getBundle(seriesDir);
    this.activeSeriesDir = bundle.state.seriesDir;
    return {
      state: cloneState(bundle.state),
      seriesList: makeRegistry(this.bundles),
      mtimeMs: this.mtimeMs,
      ...(focusClipId ? { focusClipId } : {}),
      serverVersion: '1.0.0-demo',
      osPlatform: 'darwin',
    };
  }

  async connect(handlers: DeskTransportHandlers): Promise<void> {
    this.handlers = handlers;
  }

  async getState(seriesDir?: string): Promise<DeskPayload> {
    const payload = this.buildPayload(seriesDir);
    this.persist();
    return payload;
  }

  async getThumbs(seriesDir: string): Promise<Record<string, string>> {
    const bundle = this.getBundle(seriesDir);
    return { ...bundle.thumbs };
  }

  async setStatus(
    seriesDir: string,
    clipId: string,
    status: Partial<PlatformStatusMap>
  ): Promise<SaveStatusResult> {
    const bundle = this.getBundle(seriesDir);
    const clip = bundle.state.clips.find((c) => c.id === clipId);
    if (!clip) {
      throw new Error(`Clip "${clipId}" not found`);
    }
    const now = new Date().toISOString();
    clip.status = { ...clip.status, ...status };
    clip.updatedAt = now;
    bundle.state.updatedAt = now;
    this.mtimeMs = Date.now();
    this.persist();

    return {
      clip: JSON.parse(JSON.stringify(clip)) as ClipEntry,
      mtimeMs: this.mtimeMs,
      updatedAt: now,
      syncedMarkdown: true,
    };
  }

  async revealFile(_seriesDir: string, _clipId: string, _fullPath: string): Promise<RevealResult> {
    return {
      ok: true,
      flashLabel: this.locale === 'ru' ? 'Демо · open -R ✓' : 'Demo · open -R ✓',
    };
  }

  getActiveState(): SeriesState {
    return cloneState(this.getBundle().state);
  }

  getSyncMarkdownDocument(localeOverride?: SyncLocale): string {
    const bundle = this.getBundle();
    return mergeSyncMarkdownContent(bundle.markdownHeader, bundle.state, localeOverride ?? this.locale);
  }

  // Simulated MCP tool calls driven by the case-study site's AI Agent bar
  simQueryUnposted(platform: PlatformKey): {
    platform: PlatformKey;
    clips: Array<{ id: string; title: string; status: PlatformStatusMap }>;
    summary: SummaryCounts;
  } {
    const bundle = this.getBundle();
    const clips = bundle.state.clips
      .filter((c) => c.status[platform] !== 'done')
      .map((c) => ({ id: c.id, title: c.title, status: { ...c.status } }));
    return {
      platform,
      clips,
      summary: computeSummaryCounts(bundle.state),
    };
  }

  simSetClipStatus(
    clipId: string,
    patch: Partial<PlatformStatusMap>
  ): { clip: ClipEntry; summary: SummaryCounts; payload: DeskPayload } {
    const bundle = this.getBundle();
    const clip = bundle.state.clips.find((c) => c.id === clipId) ?? bundle.state.clips[0];
    const now = new Date().toISOString();
    for (const key of PLATFORM_KEYS) {
      if (patch[key] !== undefined) {
        clip.status[key] = patch[key]!;
      }
    }
    clip.updatedAt = now;
    bundle.state.updatedAt = now;
    this.mtimeMs = Date.now();
    this.persist();

    const payload = this.buildPayload(bundle.state.seriesDir, clip.id);
    this.handlers?.onPayload(payload);
    return {
      clip: JSON.parse(JSON.stringify(clip)) as ClipEntry,
      summary: computeSummaryCounts(bundle.state),
      payload,
    };
  }

  simUpsertDemoClip(): { added: boolean; state: SeriesState; payload: DeskPayload } {
    // Always target primary series so clip #07 matches the Design Systems series context
    const primary = this.bundles[0];
    const existing = primary.state.clips.find((c) => c.id === EXTRA_DEMO_CLIP_SPEC.clip.id);
    const now = new Date().toISOString();
    let added = false;

    if (!existing) {
      primary.state.clips.push({
        ...EXTRA_DEMO_CLIP_SPEC.clip,
        status: { ...EXTRA_DEMO_CLIP_SPEC.clip.status },
        updatedAt: now,
      });
      primary.thumbs[EXTRA_DEMO_CLIP_SPEC.clip.id] = renderCoverSvgDataUri(
        EXTRA_DEMO_CLIP_SPEC.cover
      );
      added = true;
    } else {
      // Non-destructive metadata update preserving existing statuses
      existing.title = EXTRA_DEMO_CLIP_SPEC.clip.title;
      existing.desc = EXTRA_DEMO_CLIP_SPEC.clip.desc;
      existing.pin = EXTRA_DEMO_CLIP_SPEC.clip.pin;
      existing.updatedAt = now;
    }

    primary.state.updatedAt = now;
    this.activeSeriesDir = primary.state.seriesDir;
    this.mtimeMs = Date.now();
    this.persist();

    const payload = this.buildPayload(primary.state.seriesDir, EXTRA_DEMO_CLIP_SPEC.clip.id);
    this.handlers?.onPayload(payload);
    return {
      added,
      state: cloneState(primary.state),
      payload,
    };
  }

  resetDemo(): DeskPayload {
    if (this.storage) {
      try {
        this.storage.removeItem(this.storageKey);
      } catch {
        // ignore
      }
    }
    this.bundles = createInitialDemoBundles();
    this.activeSeriesDir = this.bundles[0].state.seriesDir;
    this.mtimeMs = Date.now();
    const payload = this.buildPayload(this.activeSeriesDir);
    this.handlers?.onPayload(payload);
    return payload;
  }
}
