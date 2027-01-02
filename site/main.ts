import '../web/styles.css';
import './styles.css';
import { mountPublishDesk } from '../web/desk.js';
import type { Locale } from '../web/i18n.js';
import { DemoTransport } from './demo-transport.js';
import { getSiteStrings } from './site-i18n.js';

const ANTIGRAVITY_SNIPPET = `# Clone into your Antigravity plugins folder and build locally
git clone https://github.com/akronim-studio/publish-desk.git \\
  ~/.gemini/config/plugins/publish-desk
cd ~/.gemini/config/plugins/publish-desk
npm ci && npm run build

# Optional: point auto-discovery to your videos folder
export PUBLISH_DESK_DISCOVER_ROOT="$HOME/videos"`;

const MCP_SNIPPET = `{
  "mcpServers": {
    "publish-desk": {
      "command": "node",
      "args": [
        "/path/to/publish-desk/dist/server.mjs",
        "--data_dir=/path/to/publish-desk/.data",
        "--discover_root=/path/to/your/videos"
      ]
    }
  }
}`;

function resolveInitialLocale(): Locale {
  try {
    const ql = new URLSearchParams(window.location.search).get('lang');
    if (ql === 'ru' || ql === 'en') return ql;
    const hl = window.location.hash.replace(/^#/, '');
    if (hl === 'ru' || hl === 'en') return hl;
  } catch {
    // ignore malformed URLs
  }
  return 'en';
}

let currentLocale: Locale = resolveInitialLocale();
let currentTheme: 'dark' | 'light' = 'dark';
let inspectorOpen = false;
let inspectorTab: 'json' | 'md' = 'json';
let installTab: 'ag' | 'mcp' = 'ag';
let logFlashTimer: number | undefined;

const byId = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as T;
};

const langEnBtn = byId<HTMLButtonElement>('langEnBtn');
const langRuBtn = byId<HTMLButtonElement>('langRuBtn');
const themeToggleBtn = byId<HTMLButtonElement>('themeToggleBtn');
const themeIcon = byId<HTMLSpanElement>('themeIcon');
const simQueryBtn = byId<HTMLButtonElement>('simQueryBtn');
const simMarkBtn = byId<HTMLButtonElement>('simMarkBtn');
const simUpsertBtn = byId<HTMLButtonElement>('simUpsertBtn');
const simResetBtn = byId<HTMLButtonElement>('simResetBtn');
const agentLogBar = byId<HTMLDivElement>('agentLogBar');
const deskMount = byId<HTMLDivElement>('deskMount');
const inspectorToggleBtn = byId<HTMLButtonElement>('inspectorToggleBtn');
const inspectorToggleLabel = byId<HTMLSpanElement>('inspectorToggleLabel');
const inspectorBody = byId<HTMLDivElement>('inspectorBody');
const tabJsonBtn = byId<HTMLButtonElement>('tabJsonBtn');
const tabMdBtn = byId<HTMLButtonElement>('tabMdBtn');
const inspectorCode = byId<HTMLPreElement>('inspectorCode');
const beforeList = byId<HTMLUListElement>('beforeList');
const afterList = byId<HTMLUListElement>('afterList');
const designGrid = byId<HTMLDivElement>('designGrid');
const archGrid = byId<HTMLDivElement>('archGrid');
const installTabAg = byId<HTMLButtonElement>('installTabAg');
const installTabMcp = byId<HTMLButtonElement>('installTabMcp');
const copyInstallBtn = byId<HTMLButtonElement>('copyInstallBtn');
const installCode = byId<HTMLPreElement>('installCode');

const demoTransport = new DemoTransport({ locale: currentLocale });

function setAgentLog(text: string, flash = false): void {
  agentLogBar.textContent = text;
  if (logFlashTimer !== undefined) window.clearTimeout(logFlashTimer);
  if (flash) {
    agentLogBar.classList.add('is-flash');
    logFlashTimer = window.setTimeout(() => {
      agentLogBar.classList.remove('is-flash');
    }, 1800);
  } else {
    agentLogBar.classList.remove('is-flash');
  }
}

function renderInspector(): void {
  const s = getSiteStrings(currentLocale);
  inspectorToggleLabel.textContent = inspectorOpen ? s.inspectorToggleClose : s.inspectorToggleOpen;
  inspectorToggleBtn.setAttribute('aria-expanded', inspectorOpen ? 'true' : 'false');
  inspectorBody.classList.toggle('cs-hidden', !inspectorOpen);

  tabJsonBtn.classList.toggle('is-active', inspectorTab === 'json');
  tabJsonBtn.setAttribute('aria-selected', inspectorTab === 'json' ? 'true' : 'false');
  tabMdBtn.classList.toggle('is-active', inspectorTab === 'md');
  tabMdBtn.setAttribute('aria-selected', inspectorTab === 'md' ? 'true' : 'false');

  if (!inspectorOpen) return;
  if (inspectorTab === 'json') {
    inspectorCode.textContent = JSON.stringify(demoTransport.getActiveState(), null, 2);
  } else {
    inspectorCode.textContent = demoTransport.getSyncMarkdownDocument(currentLocale);
  }
}

function renderInstall(): void {
  const s = getSiteStrings(currentLocale);
  installTabAg.classList.toggle('is-active', installTab === 'ag');
  installTabAg.setAttribute('aria-selected', installTab === 'ag' ? 'true' : 'false');
  installTabMcp.classList.toggle('is-active', installTab === 'mcp');
  installTabMcp.setAttribute('aria-selected', installTab === 'mcp' ? 'true' : 'false');
  installCode.textContent = installTab === 'ag' ? ANTIGRAVITY_SNIPPET : MCP_SNIPPET;
  copyInstallBtn.textContent = s.copySnippet;
}

function renderSiteCopy(): void {
  const s = getSiteStrings(currentLocale);
  document.documentElement.lang = currentLocale;
  document.title = s.pageTitle;

  document.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n as keyof typeof s;
    const val = s[key];
    if (typeof val === 'string') {
      el.textContent = val;
    }
  });

  // Architecture SVG + mobile flow labels
  byId('svgHostTitle').textContent = s.archDiagramHost;
  byId('svgHostSub').textContent = s.archDiagramHostSub;
  byId('svgServerTitle').textContent = s.archDiagramServer;
  byId('svgServerSub').textContent = s.archDiagramServerSub;
  byId('svgDiskTitle').textContent = s.archDiagramDisk;
  byId('svgDiskSub').textContent = s.archDiagramDiskSub;
  byId('svgUiTitle').textContent = s.archDiagramUi;
  byId('svgUiSub').textContent = s.archDiagramUiSub;
  byId('mobHostTitle').textContent = s.archDiagramHost;
  byId('mobHostSub').textContent = s.archDiagramHostSub;
  byId('mobServerTitle').textContent = s.archDiagramServer;
  byId('mobServerSub').textContent = s.archDiagramServerSub;
  byId('mobDiskTitle').textContent = s.archDiagramDisk;
  byId('mobDiskSub').textContent = s.archDiagramDiskSub;
  byId('mobUiTitle').textContent = s.archDiagramUi;
  byId('mobUiSub').textContent = s.archDiagramUiSub;

  // Before / After lists
  beforeList.innerHTML = '';
  for (const item of s.beforePoints) {
    const li = document.createElement('li');
    li.textContent = item;
    beforeList.appendChild(li);
  }
  afterList.innerHTML = '';
  for (const item of s.afterPoints) {
    const li = document.createElement('li');
    li.textContent = item;
    afterList.appendChild(li);
  }

  // Design decision cards
  designGrid.innerHTML = '';
  for (const card of s.designCards) {
    const article = document.createElement('article');
    article.className = 'cs-bento-cell cs-decision-card';
    article.innerHTML = `
      <span class="cs-decision-num">${card.num}</span>
      <h3 class="cs-h3"></h3>
      <p class="cs-decision-body"></p>
    `;
    article.querySelector('h3')!.textContent = card.title;
    article.querySelector('p')!.textContent = card.body;
    designGrid.appendChild(article);
  }

  // Architecture specs
  archGrid.innerHTML = '';
  for (const spec of s.archSpecs) {
    const div = document.createElement('div');
    div.className = 'cs-bento-cell cs-spec-item';
    div.innerHTML = `<div class="cs-spec-label"></div><p class="cs-spec-detail"></p>`;
    div.querySelector('.cs-spec-label')!.textContent = spec.label;
    div.querySelector('.cs-spec-detail')!.textContent = spec.detail;
    archGrid.appendChild(div);
  }

  // Language buttons
  langEnBtn.classList.toggle('is-active', currentLocale === 'en');
  langEnBtn.setAttribute('aria-pressed', currentLocale === 'en' ? 'true' : 'false');
  langRuBtn.classList.toggle('is-active', currentLocale === 'ru');
  langRuBtn.setAttribute('aria-pressed', currentLocale === 'ru' ? 'true' : 'false');

  // Keep footer portfolio return link synced with current locale
  const portfolioLink = document.querySelector<HTMLAnchorElement>('a[data-i18n="footerPortfolio"]');
  if (portfolioLink) {
    portfolioLink.href =
      currentLocale === 'en'
        ? 'https://akronim-studio.pages.dev/?lang=en#works'
        : 'https://akronim-studio.pages.dev/#works';
  }

  // Theme button aria
  themeToggleBtn.setAttribute('aria-label', currentTheme === 'dark' ? s.themeToLight : s.themeToDark);
  themeToggleBtn.title = currentTheme === 'dark' ? s.themeToLight : s.themeToDark;
  themeIcon.textContent = currentTheme === 'dark' ? '☀' : '☾';

  renderInspector();
  renderInstall();
}

const desk = mountPublishDesk(deskMount, demoTransport, {
  initialLocale: currentLocale,
  initialTheme: currentTheme,
  showLocaleToggle: false,
  onStateChange: (state, activeClipId) => {
    renderInspector();
    if (state && activeClipId) {
      const clip = state.clips.find((c) => c.id === activeClipId);
      if (clip) {
        const st = clip.status;
        setAgentLog(
          `SSOT · #${clip.id} (${state.seriesId}) → TT:${st.TT} · IG:${st.IG} · YT:${st.YT} · TG:${st.TG}`
        );
      }
    }
  },
});

function setTheme(next: 'dark' | 'light'): void {
  currentTheme = next;
  document.documentElement.dataset.theme = next;
  desk.setTheme(next);
  renderSiteCopy();
}

function setLocale(next: Locale): void {
  currentLocale = next;
  demoTransport.setLocale(next);
  desk.setLocale(next);
  renderSiteCopy();
  setAgentLog(getSiteStrings(currentLocale).simReadyLog);
}

langEnBtn.addEventListener('click', () => setLocale('en'));
langRuBtn.addEventListener('click', () => setLocale('ru'));
themeToggleBtn.addEventListener('click', () => setTheme(currentTheme === 'dark' ? 'light' : 'dark'));

simQueryBtn.addEventListener('click', () => {
  const res = demoTransport.simQueryUnposted('YT');
  desk.setFilter('YT', true);
  const ids = res.clips.map((c) => `#${c.id}`).join(', ') || 'none';
  setAgentLog(
    `MCP → get_publish_state({ platform: "YT", onlyUnposted: true })  ✓ ${res.clips.length} unposted Shorts: ${ids}`,
    true
  );
});

simMarkBtn.addEventListener('click', () => {
  const res = demoTransport.simSetClipStatus('02', { TT: 'done', IG: 'scheduled' });
  desk.setFilter('ALL', false);
  renderInspector();
  setAgentLog(
    `MCP → set_publish_status({ clipId: "${res.clip.id}", platforms: { TT: "done", IG: "scheduled" } })  ✓ Synced posting-plan.md`,
    true
  );
});

simUpsertBtn.addEventListener('click', () => {
  const res = demoTransport.simUpsertDemoClip();
  desk.setFilter('ALL', false);
  renderInspector();
  const verb = res.added ? 'Added #07 (existing statuses preserved)' : 'Updated #07 metadata (statuses preserved)';
  setAgentLog(`MCP → upsert_series({ clips: [...7] })  ✓ ${verb}`, true);
});

simResetBtn.addEventListener('click', () => {
  demoTransport.resetDemo();
  desk.setFilter('ALL', false);
  renderInspector();
  setAgentLog(getSiteStrings(currentLocale).simReadyLog, true);
});

inspectorToggleBtn.addEventListener('click', () => {
  inspectorOpen = !inspectorOpen;
  renderInspector();
});

tabJsonBtn.addEventListener('click', () => {
  inspectorTab = 'json';
  renderInspector();
});

tabMdBtn.addEventListener('click', () => {
  inspectorTab = 'md';
  renderInspector();
});

installTabAg.addEventListener('click', () => {
  installTab = 'ag';
  renderInstall();
});

installTabMcp.addEventListener('click', () => {
  installTab = 'mcp';
  renderInstall();
});

function copyToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    return navigator.clipboard
      .writeText(text)
      .then(() => true)
      .catch(() => fallbackCopyText(text));
  }
  return Promise.resolve(fallbackCopyText(text));
}

function fallbackCopyText(text: string): boolean {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  document.body.removeChild(ta);
  return ok;
}

copyInstallBtn.addEventListener('click', () => {
  const s = getSiteStrings(currentLocale);
  const text = installTab === 'ag' ? ANTIGRAVITY_SNIPPET : MCP_SNIPPET;
  void copyToClipboard(text).then((ok) => {
    if (!ok) return;
    copyInstallBtn.textContent = s.copiedSnippet;
    window.setTimeout(() => {
      copyInstallBtn.textContent = getSiteStrings(currentLocale).copySnippet;
    }, 1500);
  });
});

function setupNavScrollspy(): void {
  const nav = document.querySelector<HTMLElement>('.cs-nav');
  const brandLink = document.querySelector<HTMLAnchorElement>('.cs-brand');
  const links = Array.from(document.querySelectorAll<HTMLAnchorElement>('.cs-nav-links a[href^="#"]'));
  const sections = links
    .map((link) => {
      const id = link.getAttribute('href')?.slice(1) || '';
      const el = id ? document.getElementById(id) : null;
      return el ? { id, el, link } : null;
    })
    .filter((entry): entry is { id: string; el: HTMLElement; link: HTMLAnchorElement } => entry !== null);

  if (sections.length === 0) return;

  let activeId: string | null = null;
  let lockUntil = 0;
  let rafId = 0;

  function applyActive(nextId: string | null): void {
    if (nextId === activeId) return;
    activeId = nextId;
    for (const s of sections) {
      const isCurrent = s.id === nextId;
      s.link.classList.toggle('is-active', isCurrent);
      if (isCurrent) {
        s.link.setAttribute('aria-current', 'location');
      } else {
        s.link.removeAttribute('aria-current');
      }
    }
  }

  function computeActive(): void {
    rafId = 0;
    if (Date.now() < lockUntil) return;

    const navHeight = nav ? nav.getBoundingClientRect().height : 64;
    const threshold = navHeight + 80;
    const atBottom =
      window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 40;

    if (atBottom) {
      applyActive(sections[sections.length - 1].id);
      return;
    }

    if (sections[0].el.getBoundingClientRect().top > threshold) {
      applyActive(null);
      return;
    }

    let current: string | null = null;
    for (const s of sections) {
      if (s.el.getBoundingClientRect().top <= threshold) {
        current = s.id;
      }
    }
    applyActive(current);
  }

  function scheduleCompute(): void {
    if (rafId) return;
    rafId = window.requestAnimationFrame(computeActive);
  }

  for (const s of sections) {
    s.link.addEventListener('click', () => {
      applyActive(s.id);
      lockUntil = Date.now() + 650;
    });
  }

  brandLink?.addEventListener('click', () => {
    applyActive(null);
    lockUntil = Date.now() + 650;
  });

  window.addEventListener('scroll', scheduleCompute, { passive: true });
  window.addEventListener('resize', scheduleCompute, { passive: true });
  computeActive();
}

renderSiteCopy();
setAgentLog(getSiteStrings(currentLocale).simReadyLog);
setupNavScrollspy();
