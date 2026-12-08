import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE } from './site.config.mjs';

const srcDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(srcDir, '..');
const contentDir = path.join(srcDir, 'content');
const outDir = path.join(rootDir, 'docs');

/* ------------------------------------------------------------------ */
/* Утилиты                                                             */
/* ------------------------------------------------------------------ */

const esc = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const TRANSLIT = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z',
  и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r',
  с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'ch', ш: 'sh',
  щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
};

function slugify(text) {
  return String(text)
    .toLowerCase()
    .replace(/[а-яё]/g, (c) => TRANSLIT[c] ?? '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const ICONS = {
  search:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m16.5 16.5 4.5 4.5"/></svg>',
  menu:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
  close:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>',
  sun:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4"/></svg>',
  moon:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5Z"/></svg>',
  discord:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" stroke="none" d="M20.3 4.4A19.8 19.8 0 0 0 15.9 3l-.2.4a18.4 18.4 0 0 1 4 1.9 17 17 0 0 0-14.4 0 18.4 18.4 0 0 1 4-1.9L9.1 3a19.8 19.8 0 0 0-4.4 1.4C1.8 9.2 1.1 13.9 1.4 18.5A19.9 19.9 0 0 0 7.5 21l1.3-2.1a12.9 12.9 0 0 1-2-1l.5-.4a14 14 0 0 0 12.4 0l.5.4a12.9 12.9 0 0 1-2 1L19.5 21a19.9 19.9 0 0 0 6.1-2.5c.4-5.3-.7-9.9-3.3-14.1ZM8.7 15.6c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Zm6.6 0c-1 0-1.8-.9-1.8-2s.8-2 1.8-2 1.8.9 1.8 2-.8 2-1.8 2Z"/></svg>',
  arrow:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h15M13 6l6 6-6 6"/></svg>',
  image:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-7 7"/></svg>',
  copy:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/></svg>',
  chevron:
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>',
};

/* ------------------------------------------------------------------ */
/* Markdown                                                            */
/* ------------------------------------------------------------------ */

function renderInline(text) {
  const code = [];
  let s = esc(text).replace(/`([^`]+)`/g, (_, c) => {
    code.push(c);
    return `\u0000${code.length - 1}\u0000`;
  });
  s = s.replace(/\{\{key:([^}]+)\}\}/g, '<kbd>$1</kbd>');
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, href) => {
    const external = /^https?:\/\//i.test(href);
    return `<a href="${href}"${external ? ' target="_blank" rel="noopener"' : ''}>${label}</a>`;
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>');
  s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${code[Number(i)]}</code>`);
  return s;
}

const CALLOUTS = {
  note: { title: 'Примечание', label: 'note' },
  important: { title: 'Важно', label: 'important' },
  warning: { title: 'Осторожно', label: 'warning' },
  tip: { title: 'Совет', label: 'tip' },
};

function craftFigure(name, image) {
  const safeName = esc(name);
  if (image) {
    return `<figure class="craft craft--filled"><a class="craft__zoom" href="${esc(image)}"><img src="${esc(image)}" alt="Крафт: ${safeName}" loading="lazy" width="640" height="360"></a><figcaption><strong>${safeName}</strong><span>Скриншот крафта</span></figcaption></figure>`;
  }
  return `<figure class="craft"><div class="craft__frame" role="img" aria-label="Место для скриншота крафта: ${safeName}"><span class="craft__icon">${ICONS.image}</span><span class="craft__placeholder">Скриншот крафта</span><span class="craft__hint">изображение добавим сюда</span></div><figcaption><strong>${safeName}</strong><span>Рецепт не дублируется текстом</span></figcaption></figure>`;
}

function renderMarkdown(md) {
  const lines = md.replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  const toc = [];
  const sections = [];
  const anchors = new Set();
  let section = { anchor: '', heading: '', text: '' };
  let paragraph = [];
  let list = null;
  const stack = [];

  const plain = (html) =>
    html
      .replace(/<\/(p|li|h[1-6]|td|th|tr|div|ul|ol|table|blockquote|aside|figure|figcaption)>/gi, ' ')
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<[^>]+>/g, '')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/\s+/g, ' ')
      .replace(/\s+([.,;:!?»)])/g, '$1')
      .trim();
  const add = (html) => {
    out.push(html);
    const text = plain(html);
    if (text) section.text += (section.text ? ' ' : '') + text;
  };
  const flushParagraph = () => {
    if (!paragraph.length) return;
    const text = paragraph.join(' ');
    add(`<p>${renderInline(text)}</p>`);
    paragraph = [];
  };
  const closeList = () => {
    if (list) {
      out.push(`</${list}>`);
      list = null;
    }
  };
  const uniqueAnchor = (text) => {
    const base = slugify(text) || 'section';
    let anchor = base;
    let n = 2;
    while (anchors.has(anchor)) anchor = `${base}-${n++}`;
    anchors.add(anchor);
    return anchor;
  };
  const rowCells = (line) =>
    line
      .trim()
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((c) => c.trim());

  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i];
    const line = raw.trim();

    if (!line) {
      flushParagraph();
      closeList();
      continue;
    }

    if (line.startsWith(':::')) {
      flushParagraph();
      closeList();
      if (line === ':::') {
        const open = stack.pop();
        if (open === 'crafts') out.push('</div>');
        else if (open === 'callout') out.push('</aside>');
        continue;
      }
      const rest = line.slice(3).trim();
      const variant = rest.split(/\s+/)[0];
      if (variant === 'crafts') {
        out.push('<div class="crafts">');
        stack.push('crafts');
        continue;
      }
      const conf = CALLOUTS[variant] || CALLOUTS.note;
      const customTitle = rest.slice(variant.length).trim();
      out.push(
        `<aside class="callout callout--${conf.label}"><p class="callout__title">${renderInline(customTitle || conf.title)}</p>`,
      );
      stack.push('callout');
      continue;
    }

    if (/^###\s+/.test(line)) {
      flushParagraph();
      closeList();
      const text = line.replace(/^###\s+/, '');
      const anchor = uniqueAnchor(text);
      add(`<h3 id="${anchor}">${renderInline(text)}</h3>`);
      continue;
    }

    if (/^##\s+/.test(line)) {
      flushParagraph();
      closeList();
      const text = line.replace(/^##\s+/, '');
      const anchor = uniqueAnchor(text);
      if (section.heading || section.text) sections.push(section);
      section = { anchor, heading: text, text: '' };
      toc.push({ anchor, title: text });
      out.push(`<h2 id="${anchor}">${renderInline(text)}<a class="heading-anchor" href="#${anchor}" aria-label="Ссылка на раздел">#</a></h2>`);
      continue;
    }

    if (/^#\s+/.test(line)) {
      flushParagraph();
      continue;
    }

    if (/^---+$/.test(line)) {
      flushParagraph();
      closeList();
      out.push('<hr>');
      continue;
    }

    const craft = line.match(/^\{\{craft:([^}|]+?)(?:\|([^}]+))?\}\}$/);
    if (craft) {
      flushParagraph();
      closeList();
      add(craftFigure(craft[1].trim(), craft[2] ? craft[2].trim() : ''));
      continue;
    }

    if (line.startsWith('|') && lines[i + 1] && /^\|?[\s:|-]+\|?$/.test(lines[i + 1].trim())) {
      flushParagraph();
      closeList();
      const head = rowCells(line);
      const rows = [];
      i += 2;
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(rowCells(lines[i]));
        i += 1;
      }
      i -= 1;
      let table = '<div class="table-wrap"><table><thead><tr>';
      head.forEach((cell) => {
        table += `<th>${renderInline(cell)}</th>`;
      });
      table += '</tr></thead><tbody>';
      rows.forEach((row) => {
        table += '<tr>';
        row.forEach((cell) => {
          table += `<td>${renderInline(cell)}</td>`;
        });
        table += '</tr>';
      });
      table += '</tbody></table></div>';
      add(table);
      continue;
    }

    if (/^[-*]\s+/.test(line)) {
      flushParagraph();
      if (list !== 'ul') {
        closeList();
        out.push('<ul>');
        list = 'ul';
      }
      add(`<li>${renderInline(line.replace(/^[-*]\s+/, ''))}</li>`);
      continue;
    }

    if (/^\d+\.\s+/.test(line)) {
      flushParagraph();
      if (list !== 'ol') {
        closeList();
        out.push('<ol>');
        list = 'ol';
      }
      add(`<li>${renderInline(line.replace(/^\d+\.\s+/, ''))}</li>`);
      continue;
    }

    if (line.startsWith('> ')) {
      flushParagraph();
      closeList();
      const quote = [line.slice(2)];
      while (i + 1 < lines.length && lines[i + 1].trim().startsWith('> ')) {
        i += 1;
        quote.push(lines[i].trim().slice(2));
      }
      add(`<blockquote><p>${renderInline(quote.join(' '))}</p></blockquote>`);
      continue;
    }

    paragraph.push(line);
  }

  flushParagraph();
  closeList();
  while (stack.length) {
    const open = stack.pop();
    out.push(open === 'crafts' ? '</div>' : '</aside>');
  }
  if (section.heading || section.text) sections.push(section);

  return { html: out.join('\n'), toc, sections };
}

/* ------------------------------------------------------------------ */
/* Контент                                                             */
/* ------------------------------------------------------------------ */

function parseFrontmatter(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) return { data: {}, body: raw };
  const data = {};
  match[1].split(/\r?\n/).forEach((line) => {
    const item = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (!item) return;
    let value = item[2].trim();
    if (/^".*"$/.test(value) || /^'.*'$/.test(value)) value = value.slice(1, -1);
    data[item[1]] = value;
  });
  return { data, body: raw.slice(match[0].length) };
}

const files = fs.readdirSync(contentDir).filter((f) => f.endsWith('.md'));
const pages = files.map((file) => {
  const raw = fs.readFileSync(path.join(contentDir, file), 'utf8');
  const { data, body: rawBody } = parseFrontmatter(raw);
  const body = rawBody
    .replace(/\{\{discord\}\}/g, SITE.discord)
    .replace(/\{\{address\}\}/g, SITE.address || 'уточняется');
  const slug = data.slug || file.replace(/\.md$/, '');
  const rendered = renderMarkdown(body);
  const words = rendered.html.replace(/<[^>]+>/g, ' ').split(/\s+/).filter(Boolean).length;
  return {
    ...data,
    slug,
    title: data.title || slug,
    nav: data.nav || data.title || slug,
    group: data.group || 'mechanics',
    description: data.description || '',
    lead: data.lead || '',
    html: rendered.html,
    toc: rendered.toc,
    sections: rendered.sections,
    hasCrafts: body.includes('{{craft:'),
    reading: Math.max(2, Math.round(words / 170)),
  };
});

const startOrder = ['index', 'start', 'client'];
const startPages = pages
  .filter((p) => p.group === 'start')
  .sort((a, b) => {
    const ai = startOrder.indexOf(a.slug);
    const bi = startOrder.indexOf(b.slug);
    return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
  });
const mechanics = pages
  .filter((p) => p.group === 'mechanics')
  .sort((a, b) => a.title.localeCompare(b.title, 'ru'));

const indexPage = pages.find((p) => p.slug === 'index');
if (!indexPage) throw new Error('Нет content/index.md');

const pageBySlug = new Map(pages.map((p) => [p.slug, p]));
const navStart = [
  { href: 'index.html', label: 'Главная', slug: 'index' },
  ...startPages
    .filter((p) => p.slug !== 'index')
    .map((p) => ({ href: `${p.slug}.html`, label: p.nav, slug: p.slug })),
];
const navMechanics = mechanics.map((p) => ({
  href: `${p.slug}.html`,
  label: p.nav,
  slug: p.slug,
}));

/* ------------------------------------------------------------------ */
/* Шаблоны                                                             */
/* ------------------------------------------------------------------ */

const brandMark = `<span class="brand__mark" aria-hidden="true"><svg viewBox="0 0 32 32"><g fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M16 3v26"/><path d="M16 3v26" transform="rotate(60 16 16)"/><path d="M16 3v26" transform="rotate(120 16 16)"/><path d="M16 8l-3-3M16 8l3-3M16 24l-3 3M16 24l3 3"/><path d="M10.7 12.5l-4-1M10.7 12.5l-1-4M21.3 19.5l4 1M21.3 19.5l1 4"/><path d="M21.3 12.5l4-1M21.3 12.5l1-4M10.7 19.5l-4 1M10.7 19.5l-1 4"/></g><circle cx="16" cy="16" r="1.6" fill="currentColor"/></svg></span>`;

function header(activeSlug) {
  const is = (slug) => (activeSlug === slug ? ' is-active' : '');
  return `<header class="site-header" data-header>
  <div class="header__inner">
    <a class="brand" href="index.html" aria-label="${esc(SITE.name)} — на главную">
      ${brandMark}
      <span class="brand__text"><span class="brand__name">${esc(SITE.name)}</span><span class="brand__sub">${esc(SITE.tagline)}</span></span>
    </a>
    <nav class="header__nav" aria-label="Основная навигация">
      <a class="header__link${is('start')}" href="start.html">Как попасть</a>
      <a class="header__link${is('client')}" href="client.html">Клиент</a>
    </nav>
    <div class="header__actions">
      <button class="search-trigger" type="button" data-search-open aria-label="Поиск по вики">
        <span class="search-trigger__icon">${ICONS.search}</span>
        <span class="search-trigger__text">Поиск</span>
        <kbd class="search-trigger__kbd">Ctrl K</kbd>
      </button>
      <a class="icon-button icon-button--discord" href="${SITE.discord}" target="_blank" rel="noopener" aria-label="Discord сервера" title="Discord">${ICONS.discord}</a>
      <button class="icon-button theme-toggle" type="button" data-theme-toggle aria-label="Сменить тему">
        <span class="theme-toggle__sun">${ICONS.sun}</span><span class="theme-toggle__moon">${ICONS.moon}</span>
      </button>
      <button class="icon-button menu-toggle" type="button" data-menu-toggle aria-label="Открыть меню" aria-expanded="false" aria-controls="sidebar">${ICONS.menu}</button>
    </div>
  </div>
</header>`;
}

function sidebar(activeSlug) {
  const link = (item) =>
    `<a class="side-link${activeSlug === item.slug ? ' is-active' : ''}" href="${item.href}"${activeSlug === item.slug ? ' aria-current="page"' : ''}>${esc(item.label)}</a>`;
  return `<aside class="sidebar" id="sidebar" aria-label="Разделы вики">
  <div class="sidebar__inner">
    <nav class="side-nav">
      <p class="side-nav__title">Начало</p>
      ${navStart.map(link).join('\n      ')}
    </nav>
    <nav class="side-nav" id="mechanics" aria-label="Механики">
      <p class="side-nav__title">Механики <span class="side-nav__count">${mechanics.length}</span></p>
      ${navMechanics.map(link).join('\n      ')}
    </nav>
    <div class="sidebar__note">
      <p>Не нашёл ответ?</p>
      <a href="${SITE.discord}" target="_blank" rel="noopener">Спроси в Discord ${ICONS.arrow}</a>
    </div>
  </div>
</aside>`;
}

function searchModal() {
  return `<div class="search" id="search" hidden>
  <div class="search__backdrop" data-search-close></div>
  <div class="search__dialog" role="dialog" aria-modal="true" aria-labelledby="search-title">
    <h2 class="visually-hidden" id="search-title">Поиск по вики</h2>
    <div class="search__bar">
      <span class="search__icon">${ICONS.search}</span>
      <input class="search__input" id="search-input" type="search" placeholder="Механика, предмет или команда" autocomplete="off" spellcheck="false" aria-label="Поисковый запрос">
      <button class="search__close" type="button" data-search-close aria-label="Закрыть поиск">${ICONS.close}</button>
    </div>
    <div class="search__results" id="search-results" role="listbox" aria-label="Результаты поиска"></div>
    <div class="search__footer">
      <span><kbd>↑</kbd><kbd>↓</kbd> выбор</span>
      <span><kbd>Enter</kbd> открыть</span>
      <span><kbd>Esc</kbd> закрыть</span>
    </div>
  </div>
</div>`;
}

function footer() {
  return `<footer class="site-footer">
  <div class="footer__inner">
    <div class="footer__brand">
      <a class="brand brand--footer" href="index.html">${brandMark}<span class="brand__text"><span class="brand__name">${esc(SITE.name)}</span><span class="brand__sub">${esc(SITE.tagline)}</span></span></a>
      <p>Вики для игроков сервера. Механики описаны так, как они работают на сервере.</p>
    </div>
    <div class="footer__col">
      <p class="footer__title">Разделы</p>
      <a href="start.html">Как попасть на сервер</a>
      <a href="client.html">Клиент и ресурспак</a>
      <a href="index.html#mechanics">Все механики</a>
    </div>
    <div class="footer__col">
      <p class="footer__title">Сервер</p>
      <a href="${SITE.discord}" target="_blank" rel="noopener">Discord ${ICONS.arrow}</a>
      ${SITE.address ? `<span>Адрес: ${esc(SITE.address)}</span>` : ''}
      <span>${esc(SITE.version)} · ${esc(SITE.edition)}</span>
      <span>Обновлено ${esc(SITE.updated)}</span>
    </div>
  </div>
  <div class="footer__bottom">
    <span>© ${esc(SITE.year)} ${esc(SITE.name)}</span>
    <span>Сделано для игроков, без лишнего.</span>
  </div>
</footer>`;
}

function pageShell({ title, description, activeSlug, body, bodyClass = '', noIndex = false }) {
  const fullTitle = activeSlug === 'index' ? `${SITE.name} — ${SITE.tagline}` : `${title} — ${SITE.name}`;
  return `<!doctype html>
<html lang="ru" data-theme="light">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(fullTitle)}</title>
  <meta name="description" content="${esc(description || SITE.description)}">
  <meta name="theme-color" content="#0c1826">
  <meta property="og:title" content="${esc(fullTitle)}">
  <meta property="og:description" content="${esc(description || SITE.description)}">
  <meta property="og:type" content="website">
  ${noIndex ? '<meta name="robots" content="noindex">' : ''}
  <link rel="icon" href="assets/favicon.svg" type="image/svg+xml">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Golos+Text:wght@400;500;600&family=Unbounded:wght@500;600&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="assets/style.css">
  <script>(function(){try{var t=localStorage.getItem('wiki-theme');if(!t){t=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';}document.documentElement.setAttribute('data-theme',t);}catch(e){}})();</script>
</head>
<body class="${bodyClass}" data-discord="${SITE.discord}">
  <a class="skip-link" href="#main">Перейти к содержанию</a>
  ${header(activeSlug)}
  <div class="mobile-backdrop" data-menu-close hidden></div>
  ${body}
  ${footer()}
  ${searchModal()}
  <script src="assets/search-index.js"></script>
  <script src="assets/app.js"></script>
</body>
</html>
`;
}

/* ------------------------------------------------------------------ */
/* Страница статьи                                                     */
/* ------------------------------------------------------------------ */

function renderArticle(page) {
  const groupLabel = page.group === 'start' ? 'Начало' : 'Механики';
  const mechIndex = mechanics.findIndex((p) => p.slug === page.slug);
  const prev = mechIndex > 0 ? mechanics[mechIndex - 1] : null;
  const next = mechIndex >= 0 && mechIndex < mechanics.length - 1 ? mechanics[mechIndex + 1] : null;
  const pager = mechIndex >= 0
    ? `<nav class="pager" aria-label="Другие механики">
        ${prev ? `<a class="pager__link pager__link--prev" href="${prev.slug}.html"><span class="pager__label">Предыдущая</span><span class="pager__title">${esc(prev.title)}</span></a>` : '<span class="pager__spacer"></span>'}
        ${next ? `<a class="pager__link pager__link--next" href="${next.slug}.html"><span class="pager__label">Следующая</span><span class="pager__title">${esc(next.title)}</span></a>` : '<span class="pager__spacer"></span>'}
      </nav>`
    : '';
  const tocNote = page.hasCrafts
    ? `      <div class="toc__note">
        <span class="toc__note-label">Крафты</span>
        <p>Рецепты не дублируются — только скриншоты.</p>
      </div>
`
    : '';
  const toc = page.toc.length
    ? `<aside class="toc" aria-label="Содержание страницы">
    <div class="toc__inner">
      <p class="toc__title">На этой странице</p>
      <nav class="toc__nav">
        ${page.toc.map((item) => `<a href="#${item.anchor}">${esc(item.title)}</a>`).join('\n        ')}
      </nav>
${tocNote}    </div>
  </aside>`
    : '';

  const body = `<div class="layout${page.toc.length ? '' : ' layout--notoc'}">
  ${sidebar(page.slug)}
  <main class="main" id="main">
    <article class="article">
      <nav class="breadcrumb" aria-label="Хлебные крошки"><a href="index.html">Главная</a><span class="breadcrumb__sep">/</span><a href="${page.group === 'mechanics' ? 'index.html#mechanics' : 'index.html'}">${groupLabel}</a><span class="breadcrumb__sep">/</span><span aria-current="page">${esc(page.title)}</span></nav>
      <header class="article__head">
        <p class="eyebrow">${groupLabel}</p>
        <h1>${esc(page.title)}</h1>
        ${page.lead ? `<p class="lead">${renderInline(page.lead)}</p>` : ''}
        <div class="article__meta">
          <span>${page.reading} мин чтения</span>
          <span>Обновлено ${esc(SITE.updated)}</span>
        </div>
      </header>
      <div class="article__body">
${page.html}
      </div>
      <aside class="inline-note">
        <p class="inline-note__title">Нашёл неточность?</p>
        <p>Напиши в Discord — поправим. Механики меняются, а вики должна оставаться точной.</p>
        <a class="inline-note__link" href="${SITE.discord}" target="_blank" rel="noopener">Перейти в Discord ${ICONS.arrow}</a>
      </aside>
      ${pager}
    </article>
  </main>
  ${toc}
</div>`;

  return pageShell({
    title: page.title,
    description: page.description || page.lead,
    activeSlug: page.slug,
    body,
    bodyClass: 'page-article',
  });
}

/* ------------------------------------------------------------------ */
/* Главная                                                             */
/* ------------------------------------------------------------------ */

function renderHome() {
  const addressChip = SITE.address
    ? `<button class="meta-chip meta-chip--copy" type="button" data-copy="${esc(SITE.address)}" title="Скопировать адрес"><span class="meta-chip__label">Адрес</span><span class="meta-chip__value">${esc(SITE.address)}</span><span class="meta-chip__icon">${ICONS.copy}</span></button>`
    : `<span class="meta-chip"><span class="meta-chip__label">Адрес</span><span class="meta-chip__value meta-chip__value--muted">уточняется</span></span>`;

  const body = `<div class="layout layout--notoc home-layout">
  ${sidebar('index')}
  <main id="main" class="main main--home">
  <section class="hero hero--home">
    <div class="hero__inner">
      <div class="hero__content">
        <p class="eyebrow">${esc(SITE.tagline)} · Java Edition</p>
        <h1 class="hero__title">${esc(SITE.name)}</h1>
        <p class="hero__lead">Вечная зима, ночные морозы и слишком редкое тепло. Здесь собрано всё, что нужно знать, чтобы не замёрзнуть в первую же ночь — и чтобы понимать, почему она вообще наступила.</p>
        <div class="hero__meta">
          <span class="meta-chip"><span class="meta-chip__label">Версия</span><span class="meta-chip__value">${esc(SITE.version)}</span></span>
          ${addressChip}
          <span class="meta-chip"><span class="meta-chip__label">Доступ</span><span class="meta-chip__value">по заявке</span></span>
        </div>
        <div class="hero__actions">
          <a class="button button--primary" href="${SITE.discord}" target="_blank" rel="noopener">${ICONS.discord}<span>Подать заявку в Discord</span></a>
          <a class="button button--ghost" href="start.html">Как попасть на сервер ${ICONS.arrow}</a>
        </div>
        <button class="hero__search" type="button" data-search-open>
          <span class="hero__search-icon">${ICONS.search}</span>
          <span>Найти механику, предмет или команду</span>
          <kbd>Ctrl K</kbd>
        </button>
      </div>
    </div>
  </section>

  <section class="section onboarding" aria-labelledby="onboarding-title">
    <div class="section__head">
      <p class="eyebrow">Первый вход</p>
      <h2 id="onboarding-title">Четыре шага до игры</h2>
      <p class="section__lead">Доступ выдаётся вручную по заявке. Пока код не подтверждён, сервер не пустит дальше окна подтверждения.</p>
    </div>
    <ol class="steps">
      <li class="step">
        <span class="step__num">01</span>
        <div class="step__body">
          <h3>Заявка в Discord</h3>
          <p>Заполни бланк: ник, цель, опыт, активность. Ник должен совпадать с игровым, один Discord — один аккаунт.</p>
        </div>
      </li>
      <li class="step">
        <span class="step__num">02</span>
        <div class="step__body">
          <h3>Код в личные сообщения</h3>
          <p>После принятия бот пришлёт пятизначный код. Если личные сообщения закрыты, письмо не дойдёт.</p>
        </div>
      </li>
      <li class="step">
        <span class="step__num">03</span>
        <div class="step__body">
          <h3>Подтверждение в игре</h3>
          <p>Зайди на сервер и введи код. До подтверждения доступны только камера и одна команда.</p>
          <p class="step__cmd"><code>/confirm 12345</code></p>
        </div>
      </li>
      <li class="step">
        <span class="step__num">04</span>
        <div class="step__body">
          <h3>Вход и пароль</h3>
          <p>С лицензией вход автоматический. С пиратским клиентом — регистрация один раз, дальше вход по паролю.</p>
          <p class="step__cmd"><code>/register &lt;пароль&gt; &lt;пароль&gt;</code></p>
        </div>
      </li>
    </ol>
    <div class="section__action">
      <a class="text-link" href="start.html">Подробная инструкция по входу ${ICONS.arrow}</a>
      <a class="text-link" href="client.html">Что поставить в клиент ${ICONS.arrow}</a>
    </div>
  </section>

  <section class="section start-here" aria-labelledby="start-here-title">
    <div class="section__head">
      <p class="eyebrow">Перед первым выходом</p>
      <h2 id="start-here-title">Три вещи, которые лучше знать заранее</h2>
    </div>
    <div class="feature-grid">
      <a class="feature" href="cold.html">
        <span class="feature__tag">Тепло</span>
        <h3>Холод убивает быстрее мобов</h3>
        <p>Мокрая одежда, ветер и ночь отнимают тепло. Разберись, что греет, до того как уйдёшь от костра.</p>
        <span class="feature__link">Холод и замерзание ${ICONS.arrow}</span>
      </a>
      <a class="feature" href="downed.html">
        <span class="feature__tag">Смерть</span>
        <h3>Смерть — это не всегда смерть</h3>
        <p>Смертельный удар отправляет в нокаут. Лежачего можно поднять, обыскать или добить. Выход из игры не спасёт.</p>
        <span class="feature__link">Нокаут и травмы ${ICONS.arrow}</span>
      </a>
      <a class="feature" href="races.html">
        <span class="feature__tag">Персонаж</span>
        <h3>Раса выпадает случайно</h3>
        <p>Человек, дикарь или гуль — с разными правилами выживания. Узнай ограничения своей расы заранее.</p>
        <span class="feature__link">Расы ${ICONS.arrow}</span>
      </a>
    </div>
  </section>

  <section class="discord-band">
    <div class="discord-band__inner">
      <div class="discord-band__text">
        <p class="eyebrow eyebrow--light">Сообщество</p>
        <h2>Заявки, объявления и поиск напарников</h2>
        <p>Все организационные вещи живут в Discord: принятие заявок, коды подтверждения, новости сезона и голосовые каналы.</p>
      </div>
      <a class="button button--light" href="${SITE.discord}" target="_blank" rel="noopener">${ICONS.discord}<span>Открыть Discord</span></a>
    </div>
  </section>
  </main>
</div>`;

  return pageShell({
    title: 'Главная',
    description: SITE.description,
    activeSlug: 'index',
    body,
    bodyClass: 'page-home',
  });
}

/* ------------------------------------------------------------------ */
/* Сборка                                                              */
/* ------------------------------------------------------------------ */

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });
fs.mkdirSync(path.join(outDir, 'assets'), { recursive: true });
fs.cpSync(path.join(srcDir, 'assets'), path.join(outDir, 'assets'), { recursive: true });

// Главная
fs.writeFileSync(path.join(outDir, 'index.html'), renderHome(), 'utf8');

// Статьи
pages
  .filter((p) => p.slug !== 'index')
  .forEach((page) => {
    fs.writeFileSync(path.join(outDir, `${page.slug}.html`), renderArticle(page), 'utf8');
  });

// Поисковый индекс
const searchIndex = [];
pages.forEach((page) => {
  page.sections.forEach((section, i) => {
    const text = section.text.trim();
    if (!text && i > 0) return;
    searchIndex.push({
      p: page.slug,
      t: page.title,
      g: page.group,
      h: i === 0 ? page.title : section.heading,
      a: section.anchor,
      x: text.slice(0, 1600),
    });
  });
});
fs.writeFileSync(
  path.join(outDir, 'assets', 'search-index.js'),
  `/* Сгенерировано build.mjs. Не редактировать вручную. */\nwindow.WIKI_SEARCH = ${JSON.stringify(searchIndex)};\n`,
  'utf8',
);

// 404
const notFound = pageShell({
  title: 'Страница не найдена',
  description: 'Такой страницы на вики нет.',
  activeSlug: '',
  noIndex: true,
  body: `<main id="main" class="not-found">
  <div class="not-found__inner">
    <p class="eyebrow">Ошибка 404</p>
    <h1>Страница не найдена</h1>
    <p>Возможно, ссылка устарела или в адресе опечатка. Начни с главной или найди нужное через поиск.</p>
    <div class="not-found__actions">
      <a class="button button--primary" href="index.html">На главную</a>
      <button class="button button--ghost" type="button" data-search-open>Открыть поиск</button>
    </div>
  </div>
</main>`,
  bodyClass: 'page-404',
});
fs.writeFileSync(path.join(outDir, '404.html'), notFound, 'utf8');

// .nojekyll — чтобы GitHub Pages не трогал файлы через Jekyll
fs.writeFileSync(path.join(outDir, '.nojekyll'), '', 'utf8');

console.log(`Собрано HTML-страниц: ${pages.length + 1}`);
console.log(`Механик: ${mechanics.length}`);
console.log(`Записей в поиске: ${searchIndex.length}`);
console.log(`Каталог: ${outDir}`);
