/* Снежный континент — вики сервера */
(function () {
  'use strict';

  var doc = document;
  var root = doc.documentElement;
  var index = Array.isArray(window.WIKI_SEARCH) ? window.WIKI_SEARCH : [];
  var discordUrl = (doc.body && doc.body.getAttribute('data-discord')) || '#';

  var norm = function (value) {
    return String(value || '')
      .toLowerCase()
      .replace(/ё/g, 'е')
      .replace(/\s+/g, ' ')
      .trim();
  };

  var escapeHtml = function (value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  };

  /* ---------- Тема ---------- */

  var themeButton = doc.querySelector('[data-theme-toggle]');
  var themeMeta = doc.querySelector('meta[name="theme-color"]');

  function applyTheme(theme) {
    root.setAttribute('data-theme', theme);
    if (themeMeta) themeMeta.setAttribute('content', theme === 'dark' ? '#0a121c' : '#0c1826');
    if (themeButton) {
      themeButton.setAttribute(
        'aria-label',
        theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему',
      );
    }
  }

  if (themeButton) {
    applyTheme(root.getAttribute('data-theme') || 'light');
    themeButton.addEventListener('click', function () {
      var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      try {
        localStorage.setItem('wiki-theme', next);
      } catch (error) {
        /* приватный режим */
      }
    });
  }

  /* ---------- Тень шапки ---------- */

  var header = doc.querySelector('[data-header]');
  if (header) {
    var onScroll = function () {
      header.classList.toggle('is-scrolled', window.scrollY > 8);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  /* ---------- Мобильное меню ---------- */

  var menuButton = doc.querySelector('[data-menu-toggle]');
  var sidebar = doc.getElementById('sidebar');
  var menuBackdrop = doc.querySelector('[data-menu-close]');

  function setMenu(open) {
    if (!menuButton || !sidebar) return;
    sidebar.classList.toggle('is-open', open);
    menuButton.setAttribute('aria-expanded', open ? 'true' : 'false');
    menuButton.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
    if (menuBackdrop) menuBackdrop.hidden = !open;
    doc.body.style.overflow = open ? 'hidden' : '';
  }

  if (menuButton && sidebar) {
    menuButton.addEventListener('click', function () {
      setMenu(!sidebar.classList.contains('is-open'));
    });
    sidebar.addEventListener('click', function (event) {
      if (event.target.closest('a')) setMenu(false);
    });
    if (menuBackdrop) menuBackdrop.addEventListener('click', function () { setMenu(false); });
    window.addEventListener('resize', function () {
      if (window.innerWidth > 960) setMenu(false);
    });

    var openMechanicsFromHash = function () {
      if (window.location.hash === '#mechanics' && window.innerWidth <= 960) setMenu(true);
    };
    window.addEventListener('hashchange', openMechanicsFromHash);
    openMechanicsFromHash();
  }

  /* ---------- Поиск ---------- */

  var modal = doc.getElementById('search');
  var input = doc.getElementById('search-input');
  var resultsBox = doc.getElementById('search-results');
  var lastTrigger = null;
  var activeIndex = -1;
  var currentResults = [];

  var QUICK_LINKS = [
    ['cold.html', 'Холод и замерзание'],
    ['downed.html', 'Нокаут и травмы'],
    ['races.html', 'Расы'],
    ['tea.html', 'Чай и зельеварка'],
    ['weather.html', 'Погода и метеорология'],
    ['start.html', 'Как попасть на сервер'],
  ];

  function snippet(text, query) {
    var source = String(text || '');
    if (!source) return '';
    var low = source.toLowerCase().replace(/ё/g, 'е');
    var q = query.toLowerCase().replace(/ё/g, 'е');
    var at = low.indexOf(q);
    if (at < 0) {
      var first = q.split(' ')[0];
      at = low.indexOf(first);
    }
    if (at < 0) at = 0;
    var start = Math.max(0, at - 60);
    if (start > 0) {
      var space = source.indexOf(' ', start);
      if (space !== -1 && space < at) start = space + 1;
    }
    var end = Math.min(source.length, at + 150);
    var piece = source.slice(start, end);
    if (start > 0) piece = '…' + piece;
    if (end < source.length) piece += '…';
    return piece;
  }

  function highlight(text, query) {
    var safe = escapeHtml(text);
    var tokens = norm(query)
      .split(' ')
      .filter(function (token) { return token.length > 1; })
      .sort(function (a, b) { return b.length - a.length; });
    tokens.forEach(function (token) {
      var pattern = new RegExp('(' + token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi');
      safe = safe.replace(pattern, '<mark>$1</mark>');
    });
    return safe;
  }

  function search(query) {
    var q = norm(query);
    if (!q) return [];
    var tokens = q.split(' ').filter(Boolean);
    var found = [];

    index.forEach(function (entry) {
      var title = norm(entry.t);
      var heading = norm(entry.h);
      var body = norm(entry.x);
      var haystack = title + ' ' + heading + ' ' + body;
      var matchesAll = tokens.every(function (token) {
        return haystack.indexOf(token) !== -1;
      });
      if (!matchesAll) return;

      var score = 0;
      tokens.forEach(function (token) {
        if (title === token) score += 90;
        else if (title.indexOf(token) !== -1) score += 40;
        if (heading.indexOf(token) !== -1) score += 26;
        if (heading.indexOf(token) === 0) score += 12;
        score += Math.min(12, body.split(token).length - 1);
      });
      if (entry.a === '') score += 4;
      found.push({ entry: entry, score: score });
    });

    return found
      .sort(function (a, b) { return b.score - a.score; })
      .slice(0, 14)
      .map(function (item) { return item.entry; });
  }

  function renderQuick() {
    if (!resultsBox) return;
    activeIndex = -1;
    currentResults = [];
    var links = QUICK_LINKS.map(function (pair) {
      return '<a href="' + pair[0] + '">' + escapeHtml(pair[1]) + '</a>';
    }).join('');
    resultsBox.innerHTML =
      '<div class="search__empty">' +
      '<strong>Что нужно найти?</strong>' +
      '<p>Начни вводить название механики, предмета или команды. Поиск идёт по всему тексту вики.</p>' +
      '<div class="search__empty-links">' + links + '</div>' +
      '</div>';
  }

  function renderResults(query) {
    if (!resultsBox) return;
    var q = norm(query);
    if (!q) {
      renderQuick();
      return;
    }
    if (q.length < 2) {
      resultsBox.innerHTML =
        '<div class="search__empty"><strong>Ещё один символ</strong><p>Введи хотя бы два символа — так поиск будет точнее.</p></div>';
      currentResults = [];
      activeIndex = -1;
      return;
    }

    var items = search(q);
    currentResults = items;
    activeIndex = items.length ? 0 : -1;

    if (!items.length) {
      resultsBox.innerHTML =
        '<div class="search__empty"><strong>Ничего не нашлось</strong><p>Попробуй другое слово или открой Discord — там подскажут быстрее.</p>' +
        '<div class="search__empty-links"><a href="index.html#mechanics">Все механики</a><a href="' + discordUrl + '" target="_blank" rel="noopener">Discord</a></div></div>';
      return;
    }

    var html = '';
    items.forEach(function (entry, i) {
      var href = entry.p + '.html' + (entry.a ? '#' + entry.a : '');
      var title = entry.a === '' ? entry.t : entry.h;
      var page = entry.a === '' ? 'Раздел' : entry.t;
      var preview = snippet(entry.x, q);
      html +=
        '<a class="search-result' + (i === 0 ? ' is-active' : '') + '" role="option" aria-selected="' + (i === 0) + '" href="' + href + '" data-index="' + i + '">' +
        '<span class="search-result__page">' + escapeHtml(page) + '</span>' +
        '<span class="search-result__title">' + highlight(title, q) + '</span>' +
        (preview ? '<span class="search-result__snippet">' + highlight(preview, q) + '</span>' : '') +
        '</a>';
    });
    resultsBox.innerHTML = html;
  }

  function updateActive(next) {
    var nodes = resultsBox ? resultsBox.querySelectorAll('.search-result') : [];
    if (!nodes.length) return;
    if (next < 0) next = nodes.length - 1;
    if (next >= nodes.length) next = 0;
    nodes.forEach(function (node) { node.classList.remove('is-active'); node.setAttribute('aria-selected', 'false'); });
    activeIndex = next;
    nodes[next].classList.add('is-active');
    nodes[next].setAttribute('aria-selected', 'true');
    nodes[next].scrollIntoView({ block: 'nearest' });
  }

  function openSearch(trigger) {
    if (!modal || !input) return;
    if (sidebar && sidebar.classList.contains('is-open')) setMenu(false);
    lastTrigger = trigger || null;
    modal.hidden = false;
    doc.body.style.overflow = 'hidden';
    input.value = '';
    renderQuick();
    window.setTimeout(function () { input.focus(); }, 20);
  }

  function closeSearch() {
    if (!modal) return;
    modal.hidden = true;
    doc.body.style.overflow = '';
    if (lastTrigger && typeof lastTrigger.focus === 'function') lastTrigger.focus();
  }

  doc.querySelectorAll('[data-search-open]').forEach(function (button) {
    button.addEventListener('click', function () { openSearch(button); });
  });

  doc.querySelectorAll('[data-search-close]').forEach(function (button) {
    button.addEventListener('click', closeSearch);
  });

  if (input) {
    var debounce;
    input.addEventListener('input', function () {
      window.clearTimeout(debounce);
      debounce = window.setTimeout(function () { renderResults(input.value); }, 70);
    });
    input.addEventListener('keydown', function (event) {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        updateActive(activeIndex + 1);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        updateActive(activeIndex - 1);
      } else if (event.key === 'Enter') {
        var current = resultsBox.querySelector('.search-result.is-active') || resultsBox.querySelector('.search-result');
        if (current) {
          event.preventDefault();
          window.location.href = current.getAttribute('href');
        }
      }
    });
  }

  if (resultsBox) {
    resultsBox.addEventListener('mousemove', function (event) {
      var item = event.target.closest('.search-result');
      if (!item) return;
      var i = Number(item.getAttribute('data-index'));
      if (i !== activeIndex) updateActive(i);
    });
  }

  doc.addEventListener('keydown', function (event) {
    var key = event.key;
    if ((event.ctrlKey || event.metaKey) && key.toLowerCase() === 'k') {
      event.preventDefault();
      if (modal && modal.hidden) openSearch(doc.activeElement);
      else closeSearch();
      return;
    }
    if (key === 'Escape') {
      if (modal && !modal.hidden) closeSearch();
      else if (sidebar && sidebar.classList.contains('is-open')) setMenu(false);
      return;
    }
    if (key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      var tag = (event.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || event.target.isContentEditable) return;
      event.preventDefault();
      openSearch(doc.activeElement);
    }
  });

  /* ---------- Копирование адреса ---------- */

  doc.querySelectorAll('[data-copy]').forEach(function (chip) {
    chip.addEventListener('click', function () {
      var value = chip.getAttribute('data-copy');
      var done = function () {
        var label = chip.querySelector('.meta-chip__value');
        if (!label) return;
        var previous = label.textContent;
        label.textContent = 'Скопировано';
        chip.classList.add('is-copied');
        window.setTimeout(function () {
          label.textContent = previous;
          chip.classList.remove('is-copied');
        }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(value).then(done).catch(done);
      } else {
        done();
      }
    });
  });

  /* ---------- Содержание страницы ---------- */

  var tocLinks = Array.prototype.slice.call(doc.querySelectorAll('.toc__nav a'));
  if (tocLinks.length) {
    var headings = tocLinks
      .map(function (link) {
        var id = link.getAttribute('href').slice(1);
        return doc.getElementById(id);
      })
      .filter(Boolean);

    var setActive = function (id) {
      tocLinks.forEach(function (link) {
        link.classList.toggle('is-active', link.getAttribute('href') === '#' + id);
      });
    };

    if ('IntersectionObserver' in window) {
      var visible = new Map();
      var observer = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) visible.set(entry.target.id, entry.boundingClientRect.top);
            else visible.delete(entry.target.id);
          });
          if (!visible.size) return;
          var first = null;
          visible.forEach(function (top, id) {
            if (!first || top < first.top) first = { id: id, top: top };
          });
          if (first) setActive(first.id);
        },
        { rootMargin: '-15% 0px -70% 0px', threshold: 0 },
      );
      headings.forEach(function (heading) { observer.observe(heading); });
    }
  }
})();
