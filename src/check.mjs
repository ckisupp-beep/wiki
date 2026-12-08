// Проверка собранной вики: ссылки, якоря, заголовки, остатки разметки, поисковый индекс.
// Запуск: node src/check.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const srcDir = path.dirname(fileURLToPath(import.meta.url));
const docsDir = path.resolve(srcDir, '..', 'docs');

const errors = [];
const warnings = [];
const htmlFiles = fs.readdirSync(docsDir).filter((f) => f.endsWith('.html'));
const pages = new Map();

for (const file of htmlFiles) {
  pages.set(file, fs.readFileSync(path.join(docsDir, file), 'utf8'));
}

const idsOf = (html) =>
  new Set(Array.from(html.matchAll(/\sid="([^"]+)"/g), (match) => match[1]));

const ids = new Map();
for (const [file, html] of pages) ids.set(file, idsOf(html));

let linkCount = 0;
let anchorCount = 0;

for (const [file, html] of pages) {
  const title = html.match(/<title>([^<]+)<\/title>/);
  if (!title || !title[1].trim()) errors.push(`${file}: нет <title>`);

  const h1 = html.match(/<h1[\s>]/g) || [];
  if (h1.length !== 1) errors.push(`${file}: заголовков <h1> — ${h1.length}, нужен ровно один`);

  const lang = html.match(/<html lang="([^"]+)"/);
  if (!lang || lang[1] !== 'ru') errors.push(`${file}: не указан lang="ru"`);

  if (!/<meta name="viewport"/.test(html)) errors.push(`${file}: нет meta viewport`);

  if (/\{\{|:::|&lt;strong&gt;|\*\*[^<]+<\/p>/.test(html)) {
    errors.push(`${file}: осталась необработанная markdown-разметка`);
  }

  for (const match of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const raw = match[1];
    if (/^(https?:|mailto:|tel:|data:|\/\/)/i.test(raw)) continue;
    linkCount += 1;

    if (raw.startsWith('#')) {
      anchorCount += 1;
      if (!ids.get(file).has(raw.slice(1))) errors.push(`${file}: битый якорь ${raw}`);
      continue;
    }

    const [targetPath, targetAnchor] = raw.split('#');
    const targetFile = path.basename(targetPath);
    if (targetPath.includes('/')) {
      if (!fs.existsSync(path.join(docsDir, targetPath))) {
        errors.push(`${file}: нет файла ${raw}`);
      }
      continue;
    }
    if (!pages.has(targetFile)) {
      errors.push(`${file}: ссылка на несуществующую страницу ${raw}`);
      continue;
    }
    if (targetAnchor) {
      anchorCount += 1;
      if (!ids.get(targetFile).has(targetAnchor)) {
        errors.push(`${file}: битый якорь ${raw}`);
      }
    }
  }
}

// Поисковый индекс
const indexFile = path.join(docsDir, 'assets', 'search-index.js');
if (!fs.existsSync(indexFile)) {
  errors.push('assets/search-index.js: файл не найден');
} else {
  const raw = fs.readFileSync(indexFile, 'utf8');
  const json = raw.replace(/^[\s\S]*?=\s*/, '').replace(/;\s*$/, '');
  let entries = [];
  try {
    entries = JSON.parse(json);
  } catch (error) {
    errors.push(`search-index.js: не разбирается как JSON (${error.message})`);
  }
  for (const entry of entries) {
    const target = `${entry.p}.html`;
    if (!pages.has(target)) {
      errors.push(`search-index.js: нет страницы ${target}`);
      continue;
    }
    if (entry.a && !ids.get(target).has(entry.a)) {
      errors.push(`search-index.js: битый якорь ${target}#${entry.a}`);
    }
  }
  console.log(`Поисковых записей: ${entries.length}`);
}

const pageLinks = new Set();
for (const html of pages.values()) {
  for (const match of html.matchAll(/href="([a-z0-9-]+\.html)"/g)) pageLinks.add(match[1]);
}
for (const file of htmlFiles) {
  if (file !== '404.html' && !pageLinks.has(file) && file !== 'index.html') {
    warnings.push(`${file}: на страницу нет ссылок из других страниц`);
  }
}

console.log(`Страниц: ${htmlFiles.length}`);
console.log(`Локальных ссылок: ${linkCount}, из них с якорем: ${anchorCount}`);

if (warnings.length) {
  console.log('\nПредупреждения:');
  warnings.forEach((warning) => console.log(`  - ${warning}`));
}

if (errors.length) {
  console.log('\nОшибки:');
  errors.forEach((error) => console.log(`  - ${error}`));
  process.exitCode = 1;
} else {
  console.log('\nПроверка пройдена: битых ссылок и якорей нет.');
}
