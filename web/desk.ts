import {
  PLATFORMS,
  type ClipEntry,
  type DeskPayload,
  type PlatformKey,
  type PlatformStatusMap,
  type PublishStatus,
  type SeriesRegistryEntry,
  type SeriesState,
} from '../shared/types.js';
import {
  getStrings,
  pluralClips,
  revealLabel,
  revealSuccessLabel,
  type Locale,
} from './i18n.js';
import type { DeskTransport } from './transport.js';

export interface DeskMountOptions {
  initialLocale?: Locale;
  initialTheme?: 'dark' | 'light';
  showLocaleToggle?: boolean;
  onStateChange?: (state: SeriesState | null, activeClipId: string) => void;
  onFilterChange?: (filter: 'ALL' | PlatformKey, onlyUnposted: boolean) => void;
}

export interface DeskController {
  setLocale(locale: Locale): void;
  setTheme(theme: 'dark' | 'light'): void;
  setFilter(filter: 'ALL' | PlatformKey, onlyUnposted?: boolean): void;
  applyExternalPayload(payload: DeskPayload, isInitial?: boolean): void;
  getState(): SeriesState | null;
  getActiveClipId(): string;
  destroy(): void;
}

const CYCLE: readonly PublishStatus[] = ['none', 'scheduled', 'done'];
const EMPTY_POSTER =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

const SVG_CHECK =
  '<svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M2.2 6.4L4.8 9L9.8 3.2" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const SVG_CLOCK =
  '<svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true"><circle cx="6" cy="6" r="4.5" stroke="currentColor" stroke-width="1.5"/><path d="M6 3.5V6.1L7.8 7.2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const SVG_MINI_CHECK =
  '<svg width="9" height="9" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M2 6.5L4.8 9.2L10 3" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const SVG_MINI_CLOCK =
  '<svg width="9" height="9" viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M6 2.5V6.2L8.5 7.7" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const PLATFORM_SVG: Record<PlatformKey, string> = {
  TT: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M9.6 2.2v7.2a2.6 2.6 0 1 1-1.9-2.5V4.8a4.5 4.5 0 1 0 3.7 4.4V6.2c.8.6 1.8.9 2.8.9V5.3c-1.4-.1-2.5-1.2-2.7-2.6V2.2H9.6Z" fill="currentColor"/></svg>',
  IG: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="2.2" y="2.2" width="11.6" height="11.6" rx="3.4" stroke="currentColor" stroke-width="1.5"/><circle cx="8" cy="8" r="2.7" stroke="currentColor" stroke-width="1.5"/><circle cx="11.4" cy="4.6" r="0.9" fill="currentColor"/></svg>',
  YT: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="1.6" y="3.3" width="12.8" height="9.4" rx="2.6" stroke="currentColor" stroke-width="1.5"/><path d="M6.8 5.9L10.6 8L6.8 10.1V5.9Z" fill="currentColor"/></svg>',
  TG: '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M13.8 2.6L1.9 7.2c-.5.2-.5.9 0 1.1l3.1 1 1.2 3.8c.1.4.7.5 1 .2l1.8-1.6 3.1 2.2c.4.3.9.1 1-.4l1.7-9.9c.1-.6-.4-1.1-1-.9Z" stroke="currentColor" stroke-width="1.35" stroke-linejoin="round"/><path d="M5 9.3L11.7 4.7" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/></svg>',
};

function joinPath(baseDir: string, file: string): string {
  const sep = baseDir.includes('\\') && !baseDir.includes('/') ? '\\' : '/';
  const cleanBase = baseDir.replace(/[\\/]+$/, '');
  const cleanFile = file.replace(/^[\\/]+/, '');
  return `${cleanBase}${sep}${cleanFile}`;
}

function fallbackCopy(text: string, onDone: () => void): void {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
  } catch {
    // ignore
  }
  document.body.removeChild(ta);
  onDone();
}

const TEMPLATE_HTML = `
  <div class="pd-shell">
    <div data-pd="loadingView" class="pd-state-card"></div>
    <div data-pd="errorView" class="pd-state-card pd-error pd-hidden"></div>
    <div data-pd="emptyView" class="pd-empty-wrap pd-hidden">
      <div class="pd-empty-card">
        <div class="pd-empty-top">
          <h2 data-pd="emptyTitle" class="pd-empty-title"></h2>
          <div class="pd-empty-top-actions">
            <button data-pd="emptyRefreshBtn" type="button" class="pd-btn pd-btn-secondary pd-btn-sm"></button>
            <div data-pd="emptyLangToggle" class="pd-lang-toggle" role="group" aria-label="Language">
              <button data-pd-lang="en" type="button" class="pd-lang-btn">EN</button>
              <button data-pd-lang="ru" type="button" class="pd-lang-btn">RU</button>
            </div>
          </div>
        </div>
        <p data-pd="emptyBody" class="pd-empty-body"></p>
        <div class="pd-empty-prompt-head">
          <span data-pd="emptyPromptLabel" class="pd-step-label"></span>
          <button data-pd="copyPromptBtn" type="button" class="pd-btn pd-btn-primary"></button>
        </div>
        <div data-pd="emptyPromptBox" class="pd-box pd-empty-code"></div>
        <p data-pd="emptyHint" class="pd-empty-hint"></p>
      </div>
    </div>

    <div data-pd="mainView" class="pd-container pd-hidden">
      <header class="pd-header">
        <div class="pd-header-left">
          <div class="pd-title-row">
            <h1 data-pd="appTitle" class="pd-title"></h1>
            <select data-pd="seriesSelect" class="pd-series-select pd-hidden"></select>
          </div>
          <p data-pd="seriesSubtitle" class="pd-subtitle"></p>
        </div>
        <div class="pd-header-right">
          <div class="pd-progress-wrap">
            <div class="pd-progress-track" aria-hidden="true">
              <div data-pd="progressBar" class="pd-progress-fill"></div>
            </div>
            <span data-pd="progressText" class="pd-progress-text"></span>
          </div>
          <div data-pd="langToggle" class="pd-lang-toggle" role="group" aria-label="Language">
            <button data-pd-lang="en" type="button" class="pd-lang-btn">EN</button>
            <button data-pd-lang="ru" type="button" class="pd-lang-btn">RU</button>
          </div>
        </div>
      </header>

      <div class="pd-filter-row">
        <div data-pd="platformFilters" class="pd-segmented" role="tablist"></div>
        <button data-pd="unpostedToggle" type="button" class="pd-btn pd-btn-secondary"></button>
      </div>

      <div class="pd-mobile-nav">
        <button data-pd="mobileListBtn" type="button" class="pd-btn pd-btn-card"></button>
        <div class="pd-nav-pair">
          <button data-pd="mPrevBtn" type="button" class="pd-btn pd-btn-secondary pd-btn-sm"></button>
          <button data-pd="mNextBtn" type="button" class="pd-btn pd-btn-secondary pd-btn-sm"></button>
        </div>
      </div>

      <main class="pd-grid">
        <aside data-pd="listPane" class="pd-list-pane">
          <div data-pd="videoList" class="pd-list-scroll" role="listbox"></div>
        </aside>

        <section data-pd="detailPane" class="pd-detail-pane">
          <div class="pd-card-head">
            <img data-pd="cardPoster" alt="" class="pd-poster-lg" />
            <div class="pd-card-head-body">
              <div class="pd-card-title-row">
                <div class="pd-min0">
                  <div class="pd-meta-line">
                    <span data-pd="cardNum" class="pd-meta-num"></span>
                    <span data-pd="cardMeta"></span>
                  </div>
                  <h2 data-pd="cardTitle" class="pd-card-title"></h2>
                </div>
                <div class="pd-desktop-nav">
                  <button data-pd="dPrevBtn" type="button" class="pd-btn pd-btn-secondary pd-btn-sm"></button>
                  <button data-pd="dNextBtn" type="button" class="pd-btn pd-btn-secondary pd-btn-sm"></button>
                </div>
              </div>
              <div data-pd="platformChips" class="pd-chips-row" role="group"></div>
            </div>
          </div>

          <div class="pd-step">
            <div class="pd-step-head">
              <span data-pd="step1Label" class="pd-step-label"></span>
              <div class="pd-step-actions">
                <button data-pd="copyPathBtn" type="button" class="pd-btn pd-btn-secondary"></button>
                <button data-pd="revealBtn" type="button" class="pd-btn pd-btn-ghost"></button>
              </div>
            </div>
            <div class="pd-box pd-file-box">
              <div data-pd="cardFilename" class="pd-filename"></div>
              <div data-pd="cardFullPath" class="pd-fullpath"></div>
            </div>
          </div>

          <div class="pd-step">
            <div class="pd-step-head">
              <span data-pd="step2Label" class="pd-step-label"></span>
              <button data-pd="copyDescBtn" type="button" class="pd-btn pd-btn-primary"></button>
            </div>
            <div data-pd="cardDesc" class="pd-box pd-copy-text pd-preline"></div>
          </div>

          <div class="pd-step">
            <div class="pd-step-head">
              <span data-pd="step3Label" class="pd-step-label"></span>
              <button data-pd="copyPinBtn" type="button" class="pd-btn pd-btn-secondary"></button>
            </div>
            <div data-pd="cardPin" class="pd-box pd-copy-text"></div>
          </div>
        </section>
      </main>

      <footer class="pd-footer">
        <span data-pd="saveState" class="pd-save-state"></span>
      </footer>
    </div>
  </div>
`;

export function mountPublishDesk(
  rootEl: HTMLElement,
  transport: DeskTransport,
  options: DeskMountOptions = {}
): DeskController {
  rootEl.classList.add('pd-root');
  if (options.initialTheme) {
    rootEl.dataset.theme = options.initialTheme;
  }
  rootEl.innerHTML = TEMPLATE_HTML;

  const q = <T extends HTMLElement>(name: string): T => {
    const el = rootEl.querySelector<T>(`[data-pd="${name}"]`);
    if (!el) throw new Error(`Missing Publish Desk element [data-pd="${name}"]`);
    return el;
  };

  const loadingView = q<HTMLDivElement>('loadingView');
  const errorView = q<HTMLDivElement>('errorView');
  const emptyView = q<HTMLDivElement>('emptyView');
  const emptyTitle = q<HTMLHeadingElement>('emptyTitle');
  const emptyRefreshBtn = q<HTMLButtonElement>('emptyRefreshBtn');
  const emptyLangToggle = q<HTMLDivElement>('emptyLangToggle');
  const emptyBody = q<HTMLParagraphElement>('emptyBody');
  const emptyPromptLabel = q<HTMLSpanElement>('emptyPromptLabel');
  const copyPromptBtn = q<HTMLButtonElement>('copyPromptBtn');
  const emptyPromptBox = q<HTMLDivElement>('emptyPromptBox');
  const emptyHint = q<HTMLParagraphElement>('emptyHint');
  const mainView = q<HTMLDivElement>('mainView');
  const appTitleEl = q<HTMLHeadingElement>('appTitle');
  const seriesSelect = q<HTMLSelectElement>('seriesSelect');
  const seriesSubtitle = q<HTMLParagraphElement>('seriesSubtitle');
  const progressBar = q<HTMLDivElement>('progressBar');
  const progressText = q<HTMLSpanElement>('progressText');
  const langToggle = q<HTMLDivElement>('langToggle');
  const filterEl = q<HTMLDivElement>('platformFilters');
  const unpostedBtn = q<HTMLButtonElement>('unpostedToggle');
  const mobileListBtn = q<HTMLButtonElement>('mobileListBtn');
  const listPane = q<HTMLElement>('listPane');
  const detailPane = q<HTMLElement>('detailPane');
  const videoList = q<HTMLDivElement>('videoList');
  const cardPoster = q<HTMLImageElement>('cardPoster');
  const cardNum = q<HTMLSpanElement>('cardNum');
  const cardMeta = q<HTMLSpanElement>('cardMeta');
  const cardTitle = q<HTMLHeadingElement>('cardTitle');
  const chipsEl = q<HTMLDivElement>('platformChips');
  const step1Label = q<HTMLSpanElement>('step1Label');
  const step2Label = q<HTMLSpanElement>('step2Label');
  const step3Label = q<HTMLSpanElement>('step3Label');
  const cardFilename = q<HTMLDivElement>('cardFilename');
  const cardFullPath = q<HTMLDivElement>('cardFullPath');
  const cardDesc = q<HTMLDivElement>('cardDesc');
  const cardPin = q<HTMLDivElement>('cardPin');
  const saveStateEl = q<HTMLSpanElement>('saveState');
  const dPrevBtn = q<HTMLButtonElement>('dPrevBtn');
  const dNextBtn = q<HTMLButtonElement>('dNextBtn');
  const mPrevBtn = q<HTMLButtonElement>('mPrevBtn');
  const mNextBtn = q<HTMLButtonElement>('mNextBtn');
  const copyPathBtn = q<HTMLButtonElement>('copyPathBtn');
  const revealBtn = q<HTMLButtonElement>('revealBtn');
  const copyDescBtn = q<HTMLButtonElement>('copyDescBtn');
  const copyPinBtn = q<HTMLButtonElement>('copyPinBtn');

  const showLocaleToggle = options.showLocaleToggle ?? transport.mode === 'mcp';
  if (!showLocaleToggle) {
    langToggle.classList.add('pd-hidden');
    emptyLangToggle.classList.add('pd-hidden');
  }

  let locale: Locale = options.initialLocale ?? 'en';
  let userPickedLocale = Boolean(options.initialLocale);
  let state: SeriesState | null = null;
  let hasReceivedPayload = false;
  let seriesList: SeriesRegistryEntry[] = [];
  let osPlatform = 'darwin';
  let lastMtimeMs = 0;
  let thumbs: Record<string, string> = {};
  let thumbsLoadedForDir = '';
  let platformFilter: 'ALL' | PlatformKey = 'ALL';
  let onlyUnposted = false;
  let mobileShowList = false;
  let activeId = '';
  let refreshInFlight = false;
  let refreshDebounce: number | undefined;
  let saveTimer: number | undefined;
  let destroyed = false;
  const clipWriteSeq = new Map<string, number>();
  const btnTimers = new WeakMap<HTMLButtonElement, number>();

  function idleNoticeText(): string {
    const s = getStrings(locale);
    return transport.mode === 'demo' ? s.savedIdleDemo : s.savedIdle;
  }

  function flashButton(btn: HTMLButtonElement, label: string, durationMs = 1600): void {
    const orig = btn.dataset.label || btn.textContent || '';
    btn.textContent = label;
    const prev = btnTimers.get(btn);
    if (prev !== undefined) window.clearTimeout(prev);
    const t = window.setTimeout(() => {
      if (!destroyed) {
        btn.textContent = btn.dataset.label || orig;
      }
    }, durationMs);
    btnTimers.set(btn, t);
  }

  function setSaveNotice(text: string, kind: 'idle' | 'ok' | 'err' = 'idle'): void {
    saveStateEl.textContent = text;
    saveStateEl.className = 'pd-save-state' + (kind === 'ok' ? ' is-ok' : kind === 'err' ? ' is-err' : '');
    if (saveTimer !== undefined) window.clearTimeout(saveTimer);
    if (kind === 'ok') {
      saveTimer = window.setTimeout(() => {
        if (!destroyed) {
          saveStateEl.textContent = idleNoticeText();
          saveStateEl.className = 'pd-save-state';
        }
      }, 1800);
    }
  }

  function copyText(text: string, btn: HTMLButtonElement, okLabel?: string): void {
    const s = getStrings(locale);
    const done = () => flashButton(btn, okLabel ?? s.copied);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(() => fallbackCopy(text, done));
    } else {
      fallbackCopy(text, done);
    }
  }

  function showError(message: string): void {
    loadingView.classList.add('pd-hidden');
    emptyView.classList.add('pd-hidden');
    mainView.classList.add('pd-hidden');
    errorView.classList.remove('pd-hidden');
    errorView.textContent = message;
  }

  function renderEmptyState(): void {
    const s = getStrings(locale);
    loadingView.classList.add('pd-hidden');
    errorView.classList.add('pd-hidden');
    mainView.classList.add('pd-hidden');
    emptyView.classList.remove('pd-hidden');

    emptyTitle.textContent = s.emptyTitle;
    emptyRefreshBtn.textContent = s.refreshBtn;
    emptyBody.textContent = s.emptyBody;
    emptyPromptLabel.textContent = s.emptyPromptLabel;
    copyPromptBtn.dataset.label = s.copyStarterPrompt;
    copyPromptBtn.textContent = s.copyStarterPrompt;
    emptyPromptBox.textContent = s.emptyPromptText;
    emptyHint.textContent = s.emptyHint;
    copyPromptBtn.onclick = () => copyText(s.emptyPromptText, copyPromptBtn);
  }

  function isDoneForFilter(clip: ClipEntry, filter: 'ALL' | PlatformKey): boolean {
    if (filter === 'ALL') return PLATFORMS.every((p) => clip.status[p.key] === 'done');
    return clip.status[filter] === 'done';
  }

  function visibleClips(): ClipEntry[] {
    if (!state) return [];
    if (!onlyUnposted) return state.clips;
    const filtered = state.clips.filter((c) => !isDoneForFilter(c, platformFilter));
    return filtered.length ? filtered : state.clips;
  }

  function ensureValidActive(): void {
    const vis = visibleClips();
    if (!vis.length) {
      activeId = '';
      return;
    }
    if (!vis.some((c) => c.id === activeId)) {
      const firstPending = vis.find((c) => !isDoneForFilter(c, 'ALL'));
      activeId = (firstPending || vis[0]).id;
    }
  }

  function statusTitle(name: string, st: PublishStatus): string {
    const s = getStrings(locale);
    if (st === 'done') return s.statusDone(name);
    if (st === 'scheduled') return s.statusScheduled(name);
    return s.statusNone(name);
  }

  function renderStaticCopy(): void {
    const s = getStrings(locale);
    loadingView.textContent = s.loading;
    appTitleEl.textContent = s.appTitle;
    seriesSelect.setAttribute('aria-label', s.selectSeriesAria);
    filterEl.setAttribute('aria-label', s.filterPlatformAria);
    videoList.setAttribute('aria-label', s.clipListAria);
    chipsEl.setAttribute('aria-label', s.platformChipsAria);
    dPrevBtn.textContent = s.prev;
    dNextBtn.textContent = s.next;
    mPrevBtn.textContent = s.prev;
    mNextBtn.textContent = s.next;
    step1Label.textContent = s.step1Label;
    step2Label.textContent = s.step2Label;
    step3Label.textContent = s.step3Label;

    copyPathBtn.dataset.label = s.copyPath;
    copyPathBtn.textContent = s.copyPath;
    copyDescBtn.dataset.label = s.copyDesc;
    copyDescBtn.textContent = s.copyDesc;
    copyPinBtn.dataset.label = s.copyPin;
    copyPinBtn.textContent = s.copyPin;

    const revLabel = revealLabel(locale, osPlatform);
    revealBtn.dataset.label = revLabel;
    revealBtn.textContent = revLabel;

    rootEl.querySelectorAll<HTMLButtonElement>('[data-pd-lang]').forEach((btn) => {
      const isCurrent = btn.dataset.pdLang === locale;
      btn.classList.toggle('is-active', isCurrent);
      btn.setAttribute('aria-pressed', isCurrent ? 'true' : 'false');
    });

    if (!saveStateEl.classList.contains('is-ok') && !saveStateEl.classList.contains('is-err')) {
      saveStateEl.textContent = idleNoticeText();
    }
  }

  function renderSeriesHeader(): void {
    if (!state) return;
    const count = state.clips.length;
    seriesSubtitle.textContent = `${state.title} · ${count}\u00a0${pluralClips(locale, count)}`;

    if (seriesList.length > 1) {
      seriesSelect.classList.remove('pd-hidden');
      seriesSelect.innerHTML = '';
      for (const s of seriesList) {
        const opt = document.createElement('option');
        opt.value = s.seriesDir;
        opt.textContent = `${s.title} (${s.clipCount})`;
        opt.selected = s.seriesDir === state.seriesDir;
        seriesSelect.appendChild(opt);
      }
    } else {
      seriesSelect.classList.add('pd-hidden');
    }
  }

  function renderProgress(): void {
    if (!state) return;
    const s = getStrings(locale);
    const total = state.clips.length;
    const done = state.clips.filter((c) => isDoneForFilter(c, platformFilter)).length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    progressBar.style.width = `${pct}%`;
    progressText.textContent =
      platformFilter === 'ALL'
        ? s.progressClosed(done, total)
        : s.progressPlatform(done, total, platformFilter);

    unpostedBtn.textContent = onlyUnposted ? s.unpostedOnlyActive : s.unpostedOnly;
    unpostedBtn.className = 'pd-btn ' + (onlyUnposted ? 'pd-btn-primary' : 'pd-btn-secondary');
  }

  function renderFilters(): void {
    const s = getStrings(locale);
    filterEl.innerHTML = '';
    const opts: Array<{ key: 'ALL' | PlatformKey; label: string }> = [
      { key: 'ALL', label: s.filterAll },
      ...PLATFORMS.map((p) => ({ key: p.key, label: p.key })),
    ];
    for (const o of opts) {
      const active = platformFilter === o.key;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
      btn.className = 'pd-seg-btn' + (active ? ' is-active' : '');
      btn.textContent = o.label;
      btn.addEventListener('click', () => {
        platformFilter = o.key;
        options.onFilterChange?.(platformFilter, onlyUnposted);
        render();
      });
      filterEl.appendChild(btn);
    }
  }

  function renderList(): void {
    if (!state) return;
    videoList.innerHTML = '';
    for (const clip of visibleClips()) {
      const isActive = clip.id === activeId;
      const allDone = isDoneForFilter(clip, platformFilter);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('role', 'option');
      btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
      btn.className = 'pd-list-item' + (isActive ? ' is-active' : '');

      const img = document.createElement('img');
      img.src = thumbs[clip.id] || EMPTY_POSTER;
      img.dataset.thumbId = clip.id;
      img.alt = '';
      img.className = 'pd-poster-sm';

      const num = document.createElement('span');
      num.className = 'pd-item-num';
      num.textContent = clip.id;

      const title = document.createElement('span');
      title.className = 'pd-item-title' + (allDone ? ' is-done' : '');
      title.textContent = clip.title;

      const icons = document.createElement('div');
      icons.className = 'pd-icons';
      for (const p of PLATFORMS) {
        const st = clip.status[p.key];
        const tile = document.createElement('span');
        const dim = platformFilter !== 'ALL' && platformFilter !== p.key;
        const tip = statusTitle(p.name, st);
        tile.className = `pd-tile pd-tile-${st}` + (dim ? ' pd-dim' : '');
        tile.title = tip;
        tile.setAttribute('aria-label', tip);

        let badge = '';
        if (st === 'done') {
          badge = `<span class="pd-badge-corner pd-badge-done">${SVG_MINI_CHECK}</span>`;
        } else if (st === 'scheduled') {
          badge = `<span class="pd-badge-corner pd-badge-scheduled">${SVG_MINI_CLOCK}</span>`;
        }
        tile.innerHTML = PLATFORM_SVG[p.key] + badge;
        icons.appendChild(tile);
      }

      btn.append(img, num, title, icons);
      btn.addEventListener('click', () => {
        activeId = clip.id;
        mobileShowList = false;
        render();
        options.onStateChange?.(state, activeId);
      });
      videoList.appendChild(btn);
    }
  }

  function renderChips(clip: ClipEntry): void {
    const s = getStrings(locale);
    chipsEl.innerHTML = '';
    for (const p of PLATFORMS) {
      const st = clip.status[p.key];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `pd-chip pd-chip-${st}`;
      btn.title = `${statusTitle(p.name, st)} — ${s.chipClickHint}`;
      const label = st === 'scheduled' ? `${p.name}${s.chipScheduledSuffix}` : p.name;
      const stIcon =
        st === 'done'
          ? `<span class="pd-st-done">${SVG_CHECK}</span>`
          : st === 'scheduled'
            ? `<span class="pd-st-scheduled">${SVG_CLOCK}</span>`
            : '';
      btn.innerHTML = `<span class="pd-chip-icon">${PLATFORM_SVG[p.key]}</span><span>${label}</span>${stIcon}`;
      btn.addEventListener('click', () => {
        const idx = CYCLE.indexOf(clip.status[p.key]);
        const nextVal = CYCLE[(idx + 1) % CYCLE.length];
        void commitClipStatus(clip.id, { [p.key]: nextVal });
      });
      chipsEl.appendChild(btn);
    }

    const allDone = PLATFORMS.every((p) => clip.status[p.key] === 'done');
    const allBtn = document.createElement('button');
    allBtn.type = 'button';
    allBtn.className = 'pd-btn pd-btn-quiet';
    allBtn.textContent = allDone ? s.resetAll : s.markAllDone;
    allBtn.addEventListener('click', () => {
      const target: PublishStatus = allDone ? 'none' : 'done';
      const nextStatus: PlatformStatusMap = { TT: target, IG: target, YT: target, TG: target };
      void commitClipStatus(clip.id, nextStatus);
    });
    chipsEl.appendChild(allBtn);
  }

  function renderCard(): void {
    if (!state) return;
    const s = getStrings(locale);
    const vis = visibleClips();
    const idx = Math.max(0, vis.findIndex((c) => c.id === activeId));
    const clip = vis[idx];
    if (!clip) {
      detailPane.classList.add('pd-hidden');
      return;
    }
    detailPane.classList.remove('pd-hidden');

    cardPoster.src = thumbs[clip.id] || EMPTY_POSTER;
    cardPoster.dataset.thumbId = clip.id;
    cardPoster.alt = s.clipCoverAlt(clip.id);
    cardNum.textContent = `${s.clipNumPrefix}${clip.id}`;
    cardMeta.textContent = `${clip.dur} · ${clip.size}`;
    cardTitle.textContent = clip.title;

    renderChips(clip);

    const fullPath = joinPath(state.baseDir, clip.file);
    cardFilename.textContent = clip.file;
    cardFullPath.textContent = fullPath;
    cardFullPath.title = fullPath;
    cardDesc.textContent = clip.desc;
    cardPin.textContent = clip.pin;

    dPrevBtn.disabled = idx <= 0;
    mPrevBtn.disabled = idx <= 0;
    dNextBtn.disabled = idx >= vis.length - 1;
    mNextBtn.disabled = idx >= vis.length - 1;

    copyPathBtn.onclick = () => copyText(fullPath, copyPathBtn);
    copyDescBtn.onclick = () => copyText(clip.desc, copyDescBtn);
    copyPinBtn.onclick = () => copyText(clip.pin, copyPinBtn);
    revealBtn.onclick = () => void handleRevealFile(clip.id, fullPath);
  }

  function renderMobileMode(): void {
    if (!state) return;
    const s = getStrings(locale);
    if (mobileShowList) {
      listPane.classList.add('is-mobile-open');
      detailPane.classList.add('is-mobile-hidden');
      mobileListBtn.textContent = s.backToClipBtn(activeId);
    } else {
      listPane.classList.remove('is-mobile-open');
      detailPane.classList.remove('is-mobile-hidden');
      mobileListBtn.textContent = s.allClipsBtn(state.clips.length);
    }
  }

  function render(): void {
    renderStaticCopy();
    if (!hasReceivedPayload) return;
    if (!state) {
      renderEmptyState();
      return;
    }
    loadingView.classList.add('pd-hidden');
    errorView.classList.add('pd-hidden');
    emptyView.classList.add('pd-hidden');
    mainView.classList.remove('pd-hidden');

    ensureValidActive();
    renderSeriesHeader();
    renderProgress();
    renderFilters();
    renderList();
    renderCard();
    renderMobileMode();
  }

  function patchLoadedThumbs(): void {
    const imgs = rootEl.querySelectorAll<HTMLImageElement>('img[data-thumb-id]');
    imgs.forEach((img) => {
      const id = img.dataset.thumbId;
      if (id && thumbs[id]) {
        img.src = thumbs[id];
      }
    });
  }

  async function loadThumbs(seriesDir: string): Promise<void> {
    try {
      const loadedThumbs = await transport.getThumbs(seriesDir);
      if (!destroyed && state && state.seriesDir === seriesDir) {
        thumbs = loadedThumbs;
        patchLoadedThumbs();
      }
    } catch {
      // Progressive thumbnails: keep placeholders on failure.
    }
  }

  function applyPayload(payload: DeskPayload, isInitial = false): void {
    const prevDir = state?.seriesDir;
    hasReceivedPayload = true;
    state = payload.state;
    seriesList = payload.seriesList || [];
    lastMtimeMs = payload.mtimeMs || 0;
    if (payload.osPlatform) {
      osPlatform = payload.osPlatform;
    }

    if (!state) {
      activeId = '';
      render();
      options.onStateChange?.(null, '');
      return;
    }

    if (payload.focusClipId) {
      activeId = payload.focusClipId;
      mobileShowList = false;
    } else if (isInitial || prevDir !== state.seriesDir) {
      const firstPending = state.clips.find((c) => !isDoneForFilter(c, 'ALL'));
      activeId = (firstPending || state.clips[0])?.id || '';
      mobileShowList = false;
    }

    render();
    options.onStateChange?.(state, activeId);

    if (thumbsLoadedForDir !== state.seriesDir) {
      thumbsLoadedForDir = state.seriesDir;
      thumbs = {};
      void loadThumbs(state.seriesDir);
    } else if (Object.keys(thumbs).length < state.clips.length) {
      void loadThumbs(state.seriesDir);
    }
  }

  async function fetchLatestState(seriesDir?: string, force = false): Promise<void> {
    if (refreshInFlight || destroyed) return;
    refreshInFlight = true;
    try {
      const payload = await transport.getState(seriesDir);
      if (destroyed) return;
      if (
        force ||
        !hasReceivedPayload ||
        payload.state?.seriesDir !== state?.seriesDir ||
        payload.mtimeMs !== lastMtimeMs
      ) {
        applyPayload(payload, !state);
      }
    } catch (err) {
      if (!hasReceivedPayload && !destroyed) {
        const s = getStrings(locale);
        showError(err instanceof Error ? err.message : s.connectionErrorFallback);
      }
    } finally {
      refreshInFlight = false;
    }
  }

  async function commitClipStatus(clipId: string, patch: Partial<PlatformStatusMap>): Promise<void> {
    if (!state) return;
    const s = getStrings(locale);
    const clip = state.clips.find((c) => c.id === clipId);
    if (!clip) return;

    const seriesDir = state.seriesDir;
    const prevStatus: PlatformStatusMap = { ...clip.status };
    const seq = (clipWriteSeq.get(clipId) ?? 0) + 1;
    clipWriteSeq.set(clipId, seq);

    clip.status = { ...clip.status, ...patch };
    render();
    options.onStateChange?.(state, activeId);
    setSaveNotice(s.saving, 'idle');

    try {
      const saved = await transport.setStatus(seriesDir, clipId, patch);
      if (destroyed || clipWriteSeq.get(clipId) !== seq) return;
      if (state && state.seriesDir === seriesDir) {
        const current = state.clips.find((c) => c.id === clipId);
        if (current) current.status = { ...saved.clip.status };
        lastMtimeMs = saved.mtimeMs;
        state.updatedAt = saved.updatedAt;
        render();
        options.onStateChange?.(state, activeId);
      }
      setSaveNotice(s.savedOk, 'ok');
    } catch (err) {
      if (destroyed || clipWriteSeq.get(clipId) !== seq) return;
      clip.status = prevStatus;
      render();
      options.onStateChange?.(state, activeId);
      const msg = err instanceof Error ? err.message : s.connectionErrorFallback;
      setSaveNotice(`${s.saveErrorPrefix}${msg}`, 'err');
    }
  }

  async function handleRevealFile(clipId: string, fullPath: string): Promise<void> {
    if (!state) return;
    const s = getStrings(locale);
    const res = await transport.revealFile(state.seriesDir, clipId, fullPath, osPlatform);
    if (res.ok) {
      flashButton(revealBtn, res.flashLabel ?? revealSuccessLabel(locale, osPlatform));
    } else if (res.copyCommand) {
      copyText(res.copyCommand, revealBtn, s.commandCopied);
    } else {
      copyText(fullPath, revealBtn, s.copied);
    }
  }

  function stepClip(delta: number): void {
    const vis = visibleClips();
    const idx = vis.findIndex((c) => c.id === activeId);
    const next = idx + delta;
    if (next >= 0 && next < vis.length) {
      activeId = vis[next].id;
      mobileShowList = false;
      render();
      options.onStateChange?.(state, activeId);
    }
  }

  const onUnpostedClick = () => {
    onlyUnposted = !onlyUnposted;
    options.onFilterChange?.(platformFilter, onlyUnposted);
    render();
  };

  const onMobileListClick = () => {
    mobileShowList = !mobileShowList;
    renderMobileMode();
  };

  const onPrevClick = () => stepClip(-1);
  const onNextClick = () => stepClip(1);

  const onSeriesChange = () => {
    const dir = seriesSelect.value;
    if (dir) void fetchLatestState(dir, true);
  };

  const onLangClick = (ev: Event) => {
    const target = (ev.target as HTMLElement | null)?.closest<HTMLButtonElement>('[data-pd-lang]');
    if (!target) return;
    const next = target.dataset.pdLang === 'ru' ? 'ru' : 'en';
    if (next !== locale) {
      userPickedLocale = true;
      locale = next;
      render();
    }
  };

  const onEmptyRefreshClick = () => {
    void fetchLatestState(undefined, true);
  };

  const scheduleRefresh = () => {
    if (!hasReceivedPayload || transport.mode !== 'mcp' || destroyed) return;
    if (refreshDebounce !== undefined) window.clearTimeout(refreshDebounce);
    refreshDebounce = window.setTimeout(() => {
      void fetchLatestState(state?.seriesDir, false);
    }, 180);
  };

  const onVisibilityChange = () => {
    if (document.visibilityState === 'visible') scheduleRefresh();
  };

  unpostedBtn.addEventListener('click', onUnpostedClick);
  mobileListBtn.addEventListener('click', onMobileListClick);
  dPrevBtn.addEventListener('click', onPrevClick);
  dNextBtn.addEventListener('click', onNextClick);
  mPrevBtn.addEventListener('click', onPrevClick);
  mNextBtn.addEventListener('click', onNextClick);
  seriesSelect.addEventListener('change', onSeriesChange);
  langToggle.addEventListener('click', onLangClick);
  emptyLangToggle.addEventListener('click', onLangClick);
  emptyRefreshBtn.addEventListener('click', onEmptyRefreshClick);

  if (transport.mode === 'mcp') {
    window.addEventListener('focus', scheduleRefresh);
    document.addEventListener('visibilitychange', onVisibilityChange);
  }

  renderStaticCopy();

  void (async () => {
    try {
      await transport.connect({
        onPayload: (payload) => {
          if (!destroyed) applyPayload(payload, !hasReceivedPayload);
        },
        onThemeChange: (theme) => {
          if (!destroyed) rootEl.dataset.theme = theme;
        },
        onLocaleDetected: (detected) => {
          if (!destroyed && !userPickedLocale && detected !== locale) {
            locale = detected;
            render();
          }
        },
      });
      if (!destroyed && !hasReceivedPayload) {
        await fetchLatestState(undefined, true);
      }
    } catch (err) {
      if (!destroyed) {
        const s = getStrings(locale);
        showError(err instanceof Error ? err.message : s.connectionErrorFallback);
      }
    }
  })();

  return {
    setLocale(nextLocale: Locale) {
      userPickedLocale = true;
      locale = nextLocale;
      render();
    },
    setTheme(theme: 'dark' | 'light') {
      rootEl.dataset.theme = theme;
    },
    setFilter(filter: 'ALL' | PlatformKey, nextOnlyUnposted?: boolean) {
      platformFilter = filter;
      if (nextOnlyUnposted !== undefined) {
        onlyUnposted = nextOnlyUnposted;
      }
      render();
    },
    applyExternalPayload(payload: DeskPayload, isInitial = false) {
      applyPayload(payload, isInitial);
    },
    getState() {
      return state;
    },
    getActiveClipId() {
      return activeId;
    },
    destroy() {
      destroyed = true;
      if (refreshDebounce !== undefined) window.clearTimeout(refreshDebounce);
      if (saveTimer !== undefined) window.clearTimeout(saveTimer);
      unpostedBtn.removeEventListener('click', onUnpostedClick);
      mobileListBtn.removeEventListener('click', onMobileListClick);
      dPrevBtn.removeEventListener('click', onPrevClick);
      dNextBtn.removeEventListener('click', onNextClick);
      mPrevBtn.removeEventListener('click', onPrevClick);
      mNextBtn.removeEventListener('click', onNextClick);
      seriesSelect.removeEventListener('change', onSeriesChange);
      langToggle.removeEventListener('click', onLangClick);
      emptyLangToggle.removeEventListener('click', onLangClick);
      emptyRefreshBtn.removeEventListener('click', onEmptyRefreshClick);
      if (transport.mode === 'mcp') {
        window.removeEventListener('focus', scheduleRefresh);
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
    },
  };
}
