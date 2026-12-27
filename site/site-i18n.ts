import type { Locale } from '../web/i18n.js';

export interface SiteStrings {
  pageTitle: string;
  navDemo: string;
  navDesign: string;
  navArchitecture: string;
  navInstall: string;
  navGitHub: string;
  themeToLight: string;
  themeToDark: string;
  heroBadge: string;
  heroTitle: string;
  heroDesc: string;
  heroPrimaryCta: string;
  heroSecondaryCta: string;
  stat1Label: string;
  stat1Value: string;
  stat2Label: string;
  stat2Value: string;
  stat3Label: string;
  stat3Value: string;
  demoEyebrow: string;
  demoTitle: string;
  demoLead: string;
  simLabel: string;
  simBtnQuery: string;
  simBtnMark: string;
  simBtnUpsert: string;
  simBtnReset: string;
  simReadyLog: string;
  inspectorToggleOpen: string;
  inspectorToggleClose: string;
  inspectorLiveBadge: string;
  problemEyebrow: string;
  problemTitle: string;
  beforeTitle: string;
  beforePoints: string[];
  afterTitle: string;
  afterPoints: string[];
  designEyebrow: string;
  designTitle: string;
  designLead: string;
  designCards: Array<{ num: string; title: string; body: string }>;
  archEyebrow: string;
  archTitle: string;
  archLead: string;
  archDiagramHost: string;
  archDiagramHostSub: string;
  archDiagramServer: string;
  archDiagramServerSub: string;
  archDiagramDisk: string;
  archDiagramDiskSub: string;
  archDiagramUi: string;
  archDiagramUiSub: string;
  archSpecs: Array<{ label: string; detail: string }>;
  installEyebrow: string;
  installTitle: string;
  installLead: string;
  installTabAntigravity: string;
  installTabMcp: string;
  copySnippet: string;
  copiedSnippet: string;
  footerBuiltBy: string;
  footerPortfolio: string;
  footerLicense: string;
}

const EN: SiteStrings = {
  pageTitle: 'Publish Desk — Local-first MCP App for Vertical Video Releases',
  navDemo: 'Live Demo',
  navDesign: 'Design Decisions',
  navArchitecture: 'Architecture',
  navInstall: 'Install',
  navGitHub: 'GitHub',
  themeToLight: 'Switch to light theme',
  themeToDark: 'Switch to dark theme',
  heroBadge: 'Open Source · MCP App (SEP‑1865) · MIT',
  heroTitle: 'A local‑first publishing desk shared between you and your AI agent',
  heroDesc:
    'Built to ship 28 vertical clips across TikTok, Reels, Shorts, and Telegram without cloud lock‑in, stale spreadsheets, or monthly SaaS schedulers.',
  heroPrimaryCta: 'Try Interactive Demo',
  heroSecondaryCta: 'View on GitHub',
  stat1Value: '4 platforms',
  stat1Label: 'TT · IG · YT · TG tracked in one JSON file',
  stat2Value: '1 single‑file UI',
  stat2Label: 'Zero‑CDN MCP App iframe under strict CSP',
  stat3Value: 'Atomic sync',
  stat3Label: 'Crash‑safe writes + bounded Markdown table',
  demoEyebrow: 'Interactive Demo',
  demoTitle: 'Real plugin UI running live in your browser',
  demoLead:
    'This is not a mockup — it mounts the exact production Publish Desk component over an in‑memory transport. Click status chips directly or trigger simulated AI agent tool calls below.',
  simLabel: 'Simulate AI Agent',
  simBtnQuery: 'Query unposted Shorts',
  simBtnMark: 'Mark #02: TT ✓ · IG ◷',
  simBtnUpsert: 'Add clip #07 (upsert)',
  simBtnReset: 'Reset demo',
  simReadyLog: 'Ready · click any platform chip or trigger an MCP tool call above',
  inspectorToggleOpen: 'Inspect live publish-state.json & posting-plan.md',
  inspectorToggleClose: 'Hide live file inspector',
  inspectorLiveBadge: 'Synced live',
  problemEyebrow: 'Why I Built It',
  problemTitle: 'From scattered release spreadsheets to one shared control desk',
  beforeTitle: 'Before Publish Desk',
  beforePoints: [
    '28 vertical clips × 4 platforms meant 112 status cells drifting across chat threads and manual Markdown tables.',
    'Opening a new AI conversation lost track of which clips were already posted or scheduled.',
    'Cloud schedulers charge $20–50/mo and require OAuth access just to organize local MP4 files and captions.',
  ],
  afterTitle: 'With Publish Desk',
  afterPoints: [
    'One local publish-state.json file acts as the single source of truth shared between every AI chat and the side‑pane UI.',
    'The agent reads unposted queues and updates statuses atomically while keeping your Markdown plan synced between markers.',
    'Zero cloud accounts, zero telemetry, and zero auto‑publishing risk — you stay in control of every final click.',
  ],
  designEyebrow: 'Product & UX Craft',
  designTitle: 'Four design decisions behind the interface',
  designLead:
    'Every pixel is tuned for the real workflow of uploading short‑form video batches inside a narrow side pane or full browser tab.',
  designCards: [
    {
      num: '01',
      title: '3‑step publishing cadence',
      body: 'Each clip card follows the exact upload sequence — File path → Caption → Pinned comment — with one‑click copy feedback instead of form clutter.',
    },
    {
      num: '02',
      title: 'Tri‑state visual grammar',
      body: 'Dashed neutral (none), amber clock (scheduled), and emerald check (done) stay readable both as 26px list badges and interactive detail chips.',
    },
    {
      num: '03',
      title: 'Human‑in‑the‑loop boundary',
      body: 'AI agents prepare metadata, query gaps, and record statuses through MCP tools, while final publishing stays strictly a human action.',
    },
    {
      num: '04',
      title: 'Host‑native theming & strict CSP',
      body: 'The UI inherits host light/dark CSS tokens automatically and ships as one self‑contained HTML bundle with zero external network requests.',
    },
  ],
  archEyebrow: 'Systems Architecture',
  archTitle: 'Standard MCP Apps protocol, engineered for local reliability',
  archLead:
    'Built on @modelcontextprotocol/sdk and @modelcontextprotocol/ext-apps (SEP‑1865) with strict separation between model‑facing tools and private UI tools.',
  archDiagramHost: 'AI Agent & MCP Host',
  archDiagramHostSub: 'Antigravity · Any SEP‑1865 host',
  archDiagramServer: 'MCP Stdio Server',
  archDiagramServerSub: '4 model tools · 4 app‑only tools',
  archDiagramDisk: 'Local Storage (SSOT)',
  archDiagramDiskSub: 'publish-state.json + bounded MD sync',
  archDiagramUi: 'Sandboxed MCP App UI',
  archDiagramUiSub: 'Single‑file Vite bundle · DeskTransport',
  archSpecs: [
    {
      label: 'Atomic persistence',
      detail: 'Writes to temp file, fsyncs to disk, then renames atomically — zero half‑written JSON on crash.',
    },
    {
      label: 'Symlink‑safe path guard',
      detail: 'Validates both lexical path containment and realpath resolution before revealing files or reading covers.',
    },
    {
      label: 'Bounded Markdown sync',
      detail: 'Updates only the snapshot table between HTML comment markers, keeping human notes byte‑for‑byte intact.',
    },
    {
      label: 'Cross‑platform runtime',
      detail: 'Works on macOS, Windows, and Linux with dynamic ffmpeg resolution, direct small‑cover fallback, and OS file reveal.',
    },
    {
      label: 'Shared DeskTransport',
      detail: 'One TypeScript UI engine powers both the production MCP App iframe and this browser demo.',
    },
    {
      label: 'Automated test coverage',
      detail: 'Unit tests for storage invariants plus real MCP stdio client‑server integration roundtrips.',
    },
  ],
  installEyebrow: 'Get Started',
  installTitle: 'Install locally in under a minute',
  installLead: 'Requires Node.js 20+. Runs 100% locally with zero API keys or cloud accounts.',
  installTabAntigravity: 'Antigravity Plugin',
  installTabMcp: 'Any MCP Apps Client',
  copySnippet: 'Copy',
  copiedSnippet: 'Copied ✓',
  footerBuiltBy: 'Designed and built by David Akronim · Akronim Studio',
  footerPortfolio: 'Portfolio',
  footerLicense: 'MIT License',
};

const RU: SiteStrings = {
  pageTitle: 'Publish Desk — локальный MCP App пульт для вертикальных роликов',
  navDemo: 'Живое демо',
  navDesign: 'Дизайн‑решения',
  navArchitecture: 'Архитектура',
  navInstall: 'Установка',
  navGitHub: 'GitHub',
  themeToLight: 'Включить светлую тему',
  themeToDark: 'Включить тёмную тему',
  heroBadge: 'Open Source · MCP App (SEP‑1865) · MIT',
  heroTitle: 'Локальный пульт публикации, общий для\u00a0вас и\u00a0AI‑агента',
  heroDesc:
    'Создан для выпуска серий из\u00a028 вертикальных роликов в\u00a0TikTok, Reels, Shorts и\u00a0Telegram без облачной привязки, устаревших таблиц и\u00a0платных планировщиков.',
  heroPrimaryCta: 'Попробовать живое демо',
  heroSecondaryCta: 'Открыть на\u00a0GitHub',
  stat1Value: '4 площадки',
  stat1Label: 'TT · IG · YT · TG в\u00a0одном JSON‑файле',
  stat2Value: '1 single‑file UI',
  stat2Label: 'Автономный MCP App без внешних CDN',
  stat3Value: 'Атомарный синк',
  stat3Label: 'Безопасная запись и\u00a0автообновление Markdown',
  demoEyebrow: 'Интерактивное демо',
  demoTitle: 'Настоящий интерфейс плагина прямо в\u00a0браузере',
  demoLead:
    'Это не\u00a0макет — здесь работает тот же production‑код Publish Desk поверх in‑memory транспорта. Кликайте по\u00a0статусам или запускайте команды AI‑агента ниже.',
  simLabel: 'Симуляция AI‑агента',
  simBtnQuery: 'Невыложенные в\u00a0Shorts',
  simBtnMark: 'Ролик #02: TT ✓ · IG ◷',
  simBtnUpsert: 'Добавить #07 (upsert)',
  simBtnReset: 'Сбросить демо',
  simReadyLog: 'Готово · кликните любой чип площадки или запустите MCP‑команду выше',
  inspectorToggleOpen: 'Открыть живой publish-state.json и\u00a0posting-plan.md',
  inspectorToggleClose: 'Скрыть инспектор файлов',
  inspectorLiveBadge: 'Живой синк',
  problemEyebrow: 'Зачем я\u00a0это сделал',
  problemTitle: 'От\u00a0разрозненных таблиц к\u00a0единому пульту выкладки',
  beforeTitle: 'До Publish Desk',
  beforePoints: [
    '28 роликов × 4 площадки — это 112 статусов, которые разъезжались между чатами и\u00a0ручными таблицами.',
    'В\u00a0каждом новом чате AI‑агент не\u00a0знал, что уже опубликовано, а\u00a0что стоит в\u00a0отложке.',
    'Облачные планировщики стоят $20–50/мес и\u00a0требуют OAuth‑доступ ради простой организации локальных MP4 и\u00a0описаний.',
  ],
  afterTitle: 'С Publish Desk',
  afterPoints: [
    'Один локальный publish-state.json служит единым источником правды для всех чатов и\u00a0боковой панели.',
    'Агент мгновенно видит очередь и\u00a0обновляет статусы, а\u00a0блок в\u00a0posting-plan.md синхронизируется сам.',
    'Никаких облаков, телеметрии и\u00a0случайного автопостинга — финальную кнопку всегда нажимает человек.',
  ],
  designEyebrow: 'Продукт и\u00a0UX',
  designTitle: 'Четыре дизайн‑решения внутри интерфейса',
  designLead:
    'Каждый блок выстроен под реальный ритм публикации коротких роликов как в\u00a0узкой боковой панели, так и\u00a0на\u00a0широком экране.',
  designCards: [
    {
      num: '01',
      title: 'Ритм в\u00a03 шага',
      body: 'Карточка ролика повторяет порядок выкладки — Файл → Описание → Закреп — с\u00a0копированием в\u00a01 клик вместо перегруженных форм.',
    },
    {
      num: '02',
      title: 'Три состояния статуса',
      body: 'Пунктир (не\u00a0запланировано), янтарные часы (в\u00a0отложке) и\u00a0изумрудная галочка (готово) считываются мгновенно и\u00a0в\u00a0списке, и\u00a0в\u00a0карточке.',
    },
    {
      num: '03',
      title: 'Граница контроля человека',
      body: 'AI‑агент готовит тексты, находит пробелы и\u00a0фиксирует статусы через MCP, но\u00a0никогда не\u00a0публикует без подтверждения.',
    },
    {
      num: '04',
      title: 'Адаптация под тему хоста',
      body: 'Интерфейс автоматически подхватывает светлую/тёмную палитру хоста и\u00a0собирается в\u00a0один HTML‑файл под строгим CSP.',
    },
  ],
  archEyebrow: 'Инженерная архитектура',
  archTitle: 'Открытый стандарт MCP Apps и\u00a0надёжное локальное хранение',
  archLead:
    'Построен на\u00a0@modelcontextprotocol/sdk и\u00a0@modelcontextprotocol/ext-apps (SEP‑1865) с\u00a0разделением инструментов для модели и\u00a0приватных app‑only вызовов.',
  archDiagramHost: 'AI‑агент и\u00a0MCP‑хост',
  archDiagramHostSub: 'Antigravity · любой хост SEP‑1865',
  archDiagramServer: 'MCP Stdio‑сервер',
  archDiagramServerSub: '4 model‑тула · 4 app‑only тула',
  archDiagramDisk: 'Локальный SSOT',
  archDiagramDiskSub: 'publish-state.json + Markdown‑синк',
  archDiagramUi: 'Изолированный UI',
  archDiagramUiSub: 'Single‑file Vite · DeskTransport',
  archSpecs: [
    {
      label: 'Атомарная запись',
      detail: 'Запись во\u00a0временный файл, fsync на\u00a0диск и\u00a0атомарный rename — никаких битых JSON при сбое.',
    },
    {
      label: 'Защита от\u00a0path traversal и\u00a0симлинков',
      detail: 'Проверка лексического пути и\u00a0realpath перед открытием файлов и\u00a0чтением обложек.',
    },
    {
      label: 'Ограниченный Markdown‑синк',
      detail: 'Обновляется только таблица между HTML‑маркерами — ваши заметки выше не\u00a0меняются ни\u00a0на\u00a0байт.',
    },
    {
      label: 'Кросс‑платформенность',
      detail: 'Работает на\u00a0macOS, Windows и\u00a0Linux: поиск ffmpeg в\u00a0PATH, прямой fallback обложек и\u00a0нативное открытие папок.',
    },
    {
      label: 'Общий DeskTransport',
      detail: 'Один TypeScript‑движок UI обслуживает и\u00a0реальный MCP App плагин, и\u00a0это интерактивное демо.',
    },
    {
      label: 'Автотесты и\u00a0stdio‑интеграция',
      detail: 'Юнит‑тесты хранилища и\u00a0полноценный прогон MCP‑клиента против собранного сервера.',
    },
  ],
  installEyebrow: 'Быстрый старт',
  installTitle: 'Установка локально меньше чем за\u00a0минуту',
  installLead: 'Нужен Node.js 20+. Работает на\u00a0100% локально без API‑ключей и\u00a0регистрации.',
  installTabAntigravity: 'Плагин Antigravity',
  installTabMcp: 'Любой MCP Apps хост',
  copySnippet: 'Копировать',
  copiedSnippet: 'Скопировано ✓',
  footerBuiltBy: 'Дизайн и\u00a0разработка: David Akronim · Akronim Studio',
  footerPortfolio: 'Портфолио',
  footerLicense: 'Лицензия MIT',
};

export function getSiteStrings(locale: Locale): SiteStrings {
  return locale === 'ru' ? RU : EN;
}
