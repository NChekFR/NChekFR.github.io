/*
 * script.js: everything interactive on the site. No framework.
 *   theme · header & nav · reveals & counters · tilt cards · hero figure
 *   notes library & search · copy-to-clipboard · command palette · math
 */
(function () {
  'use strict';

  var root = document.documentElement;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var isHome = !!document.getElementById('work');
  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }
  function normalize(s) {
    return String(s)
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/\\\(|\\\)/g, '')
      .replace(/\\mathbb\{(\w)\}/g, '$1')
      .replace(/\\[a-z]+/gi, ' ')
      .replace(/[{}^_]/g, '')
      .toLowerCase();
  }

  /* ------------------------------------------------------------------
   * Theme: light by default, remembered, with a circular reveal
   * ------------------------------------------------------------------ */
  var themeBtn = document.getElementById('theme-toggle');
  function currentTheme() { return root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'; }
  function syncAppearance() {
    var theme = currentTheme();
    $$('[data-light][data-dark]').forEach(function (icon) {
      icon.setAttribute('href', icon.getAttribute('data-' + theme));
    });
    var meta = $('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#0a190c' : '#d9f2d9');
    if (themeBtn) {
      themeBtn.setAttribute('aria-pressed', String(theme === 'dark'));
      themeBtn.setAttribute('aria-label', theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
    }
  }
  function setTheme(next, origin) {
    function apply() {
      root.setAttribute('data-theme', next);
      try { localStorage.setItem('theme', next); } catch (e) {}
      syncAppearance();
      document.dispatchEvent(new CustomEvent('themechange'));
    }
    if (!document.startViewTransition || reduceMotion || !origin) { apply(); return; }
    var r = origin.getBoundingClientRect();
    var x = r.left + r.width / 2, y = r.top + r.height / 2;
    var radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    var t = document.startViewTransition(apply);
    t.ready.then(function () {
      root.animate(
        { clipPath: ['circle(0px at ' + x + 'px ' + y + 'px)', 'circle(' + radius + 'px at ' + x + 'px ' + y + 'px)'] },
        { duration: 700, easing: 'cubic-bezier(.2,.8,.2,1)', pseudoElement: '::view-transition-new(root)' }
      );
    }).catch(function () {});
  }
  function toggleTheme(origin) { setTheme(currentTheme() === 'dark' ? 'light' : 'dark', origin); }
  syncAppearance();
  if (themeBtn) themeBtn.addEventListener('click', function () { toggleTheme(themeBtn); });

  /* ------------------------------------------------------------------
   * Header: scrolled state, progress bar, mobile menu
   * ------------------------------------------------------------------ */
  var header = $('.site-header');
  var progress = $('.progress');
  var timeline = $('.timeline');
  var ticking = false;
  function onScroll() {
    ticking = false;
    var y = window.scrollY;
    var max = document.documentElement.scrollHeight - innerHeight;
    if (header) header.classList.toggle('is-scrolled', y > 12);
    if (progress) progress.style.setProperty('--p', max > 0 ? Math.min(1, y / max).toFixed(4) : 0);
    if (timeline) {
      var tr = timeline.getBoundingClientRect();
      var p = (innerHeight * 0.65 - tr.top) / tr.height;
      timeline.style.setProperty('--tl', Math.max(0, Math.min(1, p)).toFixed(3));
    }
  }
  window.addEventListener('scroll', function () {
    if (!ticking) { ticking = true; requestAnimationFrame(onScroll); }
  }, { passive: true });
  window.addEventListener('resize', onScroll);
  onScroll();

  var menuBtn = $('.menu-btn');
  function setMenu(open) {
    if (!header || !menuBtn) return;
    header.classList.toggle('menu-open', open);
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  }
  if (menuBtn) {
    menuBtn.addEventListener('click', function () { setMenu(!header.classList.contains('menu-open')); });
    $$('.nav a').forEach(function (a) { a.addEventListener('click', function () { setMenu(false); }); });
    document.addEventListener('click', function (e) {
      if (header.classList.contains('menu-open') && !header.contains(e.target)) setMenu(false);
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setMenu(false); });
  }

  /* ------------------------------------------------------------------
   * Nav: highlight the section in view with a sliding pill
   * ------------------------------------------------------------------ */
  var navLinks = $$('.nav a');
  var indicator = $('.nav-indicator');
  function moveIndicator() {
    if (!indicator) return;
    var active = navLinks.filter(function (a) { return a.hasAttribute('aria-current'); })[0];
    if (!active || getComputedStyle(indicator).display === 'none') { indicator.style.opacity = '0'; return; }
    indicator.style.width = active.offsetWidth + 'px';
    indicator.style.transform = 'translateX(' + active.offsetLeft + 'px)';
    indicator.style.opacity = '1';
  }
  var hashLinks = navLinks.filter(function (a) { return a.getAttribute('href').charAt(0) === '#'; });
  if ('IntersectionObserver' in window && hashLinks.length) {
    var byId = {};
    hashLinks.forEach(function (a) { byId[a.getAttribute('href').slice(1)] = a; });
    var sectionObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        hashLinks.forEach(function (a) { a.removeAttribute('aria-current'); });
        var active = byId[entry.target.id];
        if (active) active.setAttribute('aria-current', 'true');
        moveIndicator();
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    Object.keys(byId).forEach(function (id) {
      var el = document.getElementById(id);
      if (el) sectionObserver.observe(el);
    });
    var hero = document.getElementById('top');
    if (hero) sectionObserver.observe(hero);
  }
  window.addEventListener('resize', moveIndicator);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(moveIndicator);
  moveIndicator();

  /* ------------------------------------------------------------------
   * Reveal on scroll, then count up numbers
   * ------------------------------------------------------------------ */
  function countUp(el) {
    var target = parseFloat(el.getAttribute('data-count'));
    var decimals = parseInt(el.getAttribute('data-decimals') || '0', 10);
    if (isNaN(target)) return;
    if (reduceMotion) { el.textContent = target.toFixed(decimals); return; }
    var start = performance.now(), dur = 1600;
    (function tick(now) {
      var t = Math.min(1, (now - start) / dur);
      var eased = 1 - Math.pow(2, -10 * t);
      el.textContent = (target * (t >= 1 ? 1 : eased)).toFixed(decimals);
      if (t < 1) requestAnimationFrame(tick);
    })(start);
  }
  // Counters that derive from the page itself (projects, lectures)
  $$('[data-count-from]').forEach(function (el) {
    var n = document.querySelectorAll(el.getAttribute('data-count-from')).length;
    if (n) { el.setAttribute('data-count', n); el.textContent = n; }
  });

  var revealables = $$('[data-reveal], [data-reveal-class], [data-count]');
  function reveal(el) {
    el.classList.add('is-visible');
    if (el.hasAttribute('data-count')) countUp(el);
    if (el.hasAttribute('data-reveal')) {
      // Once revealed, hand the element back to its own transitions (e.g. tilt).
      setTimeout(function () { el.removeAttribute('data-reveal'); }, 1300);
    }
  }
  if ('IntersectionObserver' in window && !reduceMotion) {
    var revealObserver = new IntersectionObserver(function (entries, obs) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        reveal(entry.target);
        obs.unobserve(entry.target);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -4% 0px' });
    revealables.forEach(function (el) { revealObserver.observe(el); });
  } else {
    revealables.forEach(reveal);
  }

  /* ------------------------------------------------------------------
   * Tilt cards toward the pointer
   * ------------------------------------------------------------------ */
  if (finePointer && !reduceMotion) {
    $$('.tilt').forEach(function (card) {
      var frame = 0;
      card.addEventListener('pointermove', function (e) {
        if (frame) return;
        frame = requestAnimationFrame(function () {
          frame = 0;
          var r = card.getBoundingClientRect();
          var px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
          var amp = Math.min(7, 2600 / r.width);
          card.style.setProperty('--ry', ((px - 0.5) * amp).toFixed(2) + 'deg');
          card.style.setProperty('--rx', ((0.5 - py) * amp).toFixed(2) + 'deg');
          card.style.setProperty('--gx', (px * 100).toFixed(1) + '%');
          card.style.setProperty('--gy', (py * 100).toFixed(1) + '%');
          card.classList.add('is-tilting');
        });
      });
      card.addEventListener('pointerleave', function () {
        if (frame) { cancelAnimationFrame(frame); frame = 0; }
        card.classList.remove('is-tilting');
        card.style.setProperty('--rx', '0deg');
        card.style.setProperty('--ry', '0deg');
      });
    });
  }

  /* ------------------------------------------------------------------
   * Hero figure: WebGL surfaces with captions
   * ------------------------------------------------------------------ */
  var figure = $('[data-surface]');
  if (figure) {
    var shapes = [];
    try { shapes = JSON.parse(figure.getAttribute('data-surface')); } catch (e) {}
    var canvas = $('canvas', figure);
    var caption = $('.figure-caption', figure);
    var nameEl = $('[data-fig-name]', figure), factsEl = $('[data-fig-facts]', figure), idxEl = $('[data-fig-index]', figure);
    var dotsEl = $('.fig-dots', figure);
    var dots = shapes.map(function () { var s = document.createElement('span'); if (dotsEl) dotsEl.appendChild(s); return s; });
    var swapTimer = 0, first = true;
    var showCaption = function (i) {
      var s = shapes[i]; if (!s) return;
      dots.forEach(function (d, k) { d.classList.toggle('is-active', k === i); });
      function set() {
        if (nameEl) nameEl.textContent = s.name;
        if (factsEl) factsEl.textContent = s.facts;
        if (idxEl) idxEl.textContent = String(i + 1);
        caption.classList.remove('fig-swap');
      }
      if (first || reduceMotion) { first = false; set(); return; }
      caption.classList.add('fig-swap');
      clearTimeout(swapTimer);
      swapTimer = setTimeout(set, 300);
    };
    var field = null;
    try {
      if (!window.SurfaceField || !shapes.length) throw new Error('unavailable');
      field = new window.SurfaceField(canvas, {
        shapes: shapes.map(function (s) { return s.shape; }),
        lift: parseFloat(figure.getAttribute('data-lift') || '0.07'),
        onChange: showCaption
      });
    } catch (e) {
      root.classList.add('no-webgl');
      showCaption(0);
    }
    var prevBtn = $('[data-fig-prev]', figure), nextBtn = $('[data-fig-next]', figure);
    if (field) {
      if (prevBtn) prevBtn.addEventListener('click', function () { field.prev(); });
      if (nextBtn) nextBtn.addEventListener('click', function () { field.next(); });
    } else {
      [prevBtn, nextBtn].forEach(function (b) { if (b) b.hidden = true; });
    }
  }

  /* ------------------------------------------------------------------
   * Notes library: shelf tabs, lecture formatting, and search
   * ------------------------------------------------------------------ */
  var lectureIndex = [];
  var library = $('[data-library]');
  if (library) {
    var tabs = $$('[role="tab"]', library);
    var panels = tabs.map(function (t) { return document.getElementById(t.getAttribute('aria-controls')); });

    panels.forEach(function (panel) {
      var course = panel.getAttribute('data-course');
      var name = panel.getAttribute('data-course-name');
      var color = panel.style.getPropertyValue('--book');
      var items = $$('.lecture-list > li', panel);
      $$('[data-course-count="' + course + '"]').forEach(function (el) { el.textContent = items.length; });

      items.forEach(function (li) {
        var a = $('a', li);
        if (!a) return;
        var raw = a.textContent;
        var firstNode = a.firstChild;
        if (firstNode && firstNode.nodeType === 3) {
          var m = /^\s*(Day\s+\d+)\s*:?\s*/.exec(firstNode.nodeValue);
          if (m) {
            var day = document.createElement('span');
            day.className = 'day';
            day.textContent = m[1];
            firstNode.nodeValue = firstNode.nodeValue.slice(m[0].length);
            a.insertBefore(day, firstNode);
          }
        }
        var last = li.lastChild;
        var pm = last && last.nodeType === 3 && /\(p\.\s*(\d+)\)/.exec(last.nodeValue);
        var page = pm ? pm[1] : '';
        if (pm) {
          var pg = document.createElement('span');
          pg.className = 'page';
          pg.textContent = 'p. ' + page;
          li.replaceChild(pg, last);
        }
        lectureIndex.push({ course: course, name: name, color: color, a: a, page: page, raw: raw, text: normalize(name + ' ' + raw) });
      });

      var expand = $('[data-expand]', panel);
      var SHOWN = 15;
      if (items.length > SHOWN + 3 && expand) {
        panel.classList.add('is-collapsible');
        items.forEach(function (li, k) { if (k >= SHOWN) li.classList.add('is-extra'); });
        var label = 'Show all ' + items.length + ' lectures';
        expand.textContent = label;
        expand.addEventListener('click', function () {
          var open = panel.classList.toggle('is-expanded');
          expand.textContent = open ? 'Show fewer' : label;
          if (!open) panel.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
        });
      }
    });

    var select = function (i, focus) {
      tabs.forEach(function (t, k) {
        var on = k === i;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        panels[k].hidden = !on;
      });
      if (focus) tabs[i].focus();
    };
    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () { select(i); });
      t.addEventListener('keydown', function (e) {
        var n = tabs.length, to = null;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') to = (i + 1) % n;
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') to = (i - 1 + n) % n;
        else if (e.key === 'Home') to = 0;
        else if (e.key === 'End') to = n - 1;
        if (to !== null) { e.preventDefault(); select(to, true); }
      });
    });
    select(0);

    // Search across every course
    var search = document.getElementById('notes-search');
    if (search) search.placeholder = 'Search all ' + lectureIndex.length + ' lectures';
    var results = document.getElementById('notes-results');
    var resultsMeta = $('.results-meta', results);
    var resultsList = $('.results-list', results);
    var runSearch = function () {
      var q = search.value.trim();
      var tokens = normalize(q).split(/\s+/).filter(Boolean);
      if (!tokens.length) { results.hidden = true; library.hidden = false; return; }
      var hits = lectureIndex.filter(function (it) {
        return tokens.every(function (t) { return it.text.indexOf(t) !== -1; });
      });
      library.hidden = true;
      results.hidden = false;
      resultsList.textContent = '';
      resultsMeta.textContent = hits.length
        ? hits.length + (hits.length === 1 ? ' lecture matches ' : ' lectures match ') + '“' + q + '”'
        : '';
      if (!hits.length) {
        var empty = document.createElement('li');
        empty.className = 'results-empty';
        empty.textContent = 'No lectures match “' + q + '”. Try a theorem or topic, such as “compact”, “residue”, or “Sylow”.';
        resultsList.appendChild(empty);
        return;
      }
      hits.forEach(function (it) {
        var li = document.createElement('li');
        var tag = document.createElement('span');
        tag.className = 'course-tag';
        tag.style.setProperty('--book', it.color);
        tag.textContent = it.name;
        var a = it.a.cloneNode(true);
        var pg = document.createElement('span');
        pg.className = 'page';
        pg.textContent = it.page ? 'p. ' + it.page : '';
        li.appendChild(tag); li.appendChild(a); li.appendChild(pg);
        resultsList.appendChild(li);
      });
    };
    if (search) {
      search.addEventListener('input', runSearch);
      search.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { search.value = ''; runSearch(); search.blur(); }
      });
      document.addEventListener('keydown', function (e) {
        var tag = (e.target.tagName || '').toLowerCase();
        if (e.key === '/' && tag !== 'input' && tag !== 'textarea' && !e.target.isContentEditable && !$('dialog[open]')) {
          e.preventDefault();
          search.focus({ preventScroll: true });
          search.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
        }
      });
    }
  }

  /* ------------------------------------------------------------------
   * Copy to clipboard + toast
   * ------------------------------------------------------------------ */
  var toast = $('.toast');
  var toastTimer = 0;
  function showToast(msg) {
    if (!toast) return;
    toast.textContent = msg;
    toast.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.classList.remove('is-on'); }, 2200);
  }
  function copyText(text) {
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) {}
      document.body.removeChild(ta);
      showToast(ok ? 'Copied ' + text : text);
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () { showToast('Copied ' + text); }, fallback);
    } else fallback();
  }
  $$('[data-copy]').forEach(function (b) {
    b.addEventListener('click', function () { copyText(b.getAttribute('data-copy')); });
  });

  /* ------------------------------------------------------------------
   * Command palette (Ctrl/⌘ + K)
   * ------------------------------------------------------------------ */
  var dialog = $('dialog.cmdk');
  var isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  $$('[data-mod-key]').forEach(function (k) { k.textContent = isMac ? '⌘ K' : 'Ctrl K'; });

  if (dialog && typeof dialog.showModal === 'function') {
    var input = $('input', dialog);
    var list = $('.cmdk-list', dialog);
    var active = 0, current = [];
    // The contact address lives in the page's own mailto link.
    var mailLink = $('a[href^="mailto:"]');
    var contactAddress = mailLink ? mailLink.getAttribute('href').replace(/^mailto:/, '') : '';
    var sec = function (label, id, ic, keys) {
      return { group: 'Go to', label: label, ic: ic, keys: keys || '', href: (isHome ? '' : 'index.html') + '#' + id };
    };
    var commands = [
      sec('About', 'about', '01', 'education gpa skills coursework'),
      sec('Projects', 'work', '02', 'work hackathon code'),
      sec('Experience', 'experience', '03', 'jobs tutor math union'),
      sec('Notes library', 'notes', '04', 'lectures pdf'),
      sec('Contact', 'contact', '05', 'email reach'),
      isHome
        ? { group: 'Go to', label: 'Outside the classroom', ic: '✿', href: 'outside.html', keys: 'hobbies crochet guitar music' }
        : { group: 'Go to', label: 'Home', ic: '⌂', href: 'index.html', keys: 'main' },
      { group: 'Links', label: 'Resume (PDF)', ic: 'CV', href: 'files/resume.pdf', keys: 'cv' },
      { group: 'Links', label: 'GitHub', ic: 'GH', href: 'https://github.com/NChekFR', hint: 'github.com/NChekFR', keys: 'code repos' },
      { group: 'Links', label: 'LinkedIn', ic: 'in', href: 'https://www.linkedin.com/in/nikita-chekhovskoy', keys: 'profile' },
      { group: 'Notes', label: 'Group theory notes (PDF)', ic: '§', href: 'files/notes/groups-notes.pdf', keys: 'algebra' },
      { group: 'Notes', label: 'Complex analysis notes (PDF)', ic: '§', href: 'files/notes/complex-analysis-notes.pdf' },
      { group: 'Notes', label: 'Analysis II notes (PDF)', ic: '§', href: 'files/notes/analysis-notes.pdf', keys: 'calculus manifolds stokes' },
      { group: 'Notes', label: 'Topology notes (PDF)', ic: '§', href: 'files/notes/topology-notes.pdf' },
      { group: 'Actions', label: 'Toggle dark / light theme', ic: '◐', run: function () { toggleTheme(themeBtn); }, keys: 'mode night' },
      { group: 'Actions', label: 'Back to top', ic: '↑', run: function () { window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' }); } }
    ];
    if (contactAddress) {
      commands.splice(9, 0, { group: 'Links', label: 'Send an email', ic: '@', href: 'mailto:' + contactAddress, hint: contactAddress, keys: 'mail contact' });
      commands.push({ group: 'Actions', label: 'Copy email address', ic: '⧉', run: function () { copyText(contactAddress); }, keys: 'clipboard mail' });
      // keep groups contiguous
      commands.sort(function (a, b) {
        var order = ['Go to', 'Links', 'Notes', 'Actions'];
        return order.indexOf(a.group) - order.indexOf(b.group);
      });
    }
    commands.forEach(function (c) { c.text = normalize(c.label + ' ' + (c.keys || '') + ' ' + c.group); });

    var filter = function (q) {
      var tokens = normalize(q).split(/\s+/).filter(Boolean);
      var out = commands.filter(function (c) {
        return tokens.every(function (t) { return c.text.indexOf(t) !== -1; });
      });
      if (tokens.length && q.trim().length >= 2) {
        lectureIndex.filter(function (it) {
          return tokens.every(function (t) { return it.text.indexOf(t) !== -1; });
        }).slice(0, 8).forEach(function (it) {
          out.push({ group: 'Lectures', node: it.a, label: it.raw, ic: '¶', href: it.a.getAttribute('href'), hint: it.name + (it.page ? ' · p. ' + it.page : '') });
        });
      }
      return out;
    };
    var paint = function () {
      $$('.cmdk-item', list).forEach(function (el, i) {
        var on = i === active;
        el.setAttribute('aria-selected', String(on));
        if (on) {
          input.setAttribute('aria-activedescendant', el.id);
          el.scrollIntoView({ block: 'nearest' });
        }
      });
    };
    var run = function (c) {
      dialog.close();
      if (c.run) { c.run(); return; }
      if (!c.href) return;
      if (c.href.charAt(0) === '#') {
        var target = document.getElementById(c.href.slice(1));
        if (target) target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
        history.replaceState(null, '', c.href);
      } else if (/^https?:/.test(c.href)) {
        window.open(c.href, '_blank', 'noopener');
      } else {
        window.location.href = c.href;
      }
    };
    var render = function () {
      current = filter(input.value);
      active = Math.min(active, Math.max(0, current.length - 1));
      list.textContent = '';
      if (!current.length) {
        var empty = document.createElement('li');
        empty.className = 'cmdk-empty';
        empty.setAttribute('role', 'presentation');
        empty.textContent = 'Nothing found. Try “resume”, “topology”, or “Stokes”.';
        list.appendChild(empty);
        input.removeAttribute('aria-activedescendant');
        return;
      }
      var lastGroup = '';
      current.forEach(function (c, i) {
        if (c.group !== lastGroup) {
          lastGroup = c.group;
          var g = document.createElement('li');
          g.className = 'cmdk-group';
          g.setAttribute('role', 'presentation');
          g.textContent = c.group;
          list.appendChild(g);
        }
        var li = document.createElement('li');
        li.className = 'cmdk-item';
        li.id = 'cmdk-opt-' + i;
        li.setAttribute('role', 'option');
        li.setAttribute('aria-selected', String(i === active));
        var ic = document.createElement('span');
        ic.className = 'ic'; ic.textContent = c.ic; ic.setAttribute('aria-hidden', 'true');
        var label = document.createElement('span');
        if (c.node) {
          // reuse the rendered (KaTeX) lecture title
          Array.prototype.forEach.call(c.node.childNodes, function (n) { label.appendChild(n.cloneNode(true)); });
          var d = $('.day', label);
          if (d) d.textContent = d.textContent + ': ';
        } else label.textContent = c.label;
        li.appendChild(ic); li.appendChild(label);
        if (c.hint) {
          var hint = document.createElement('span');
          hint.className = 'hint'; hint.textContent = c.hint;
          li.appendChild(hint);
        }
        li.addEventListener('mousemove', function () { if (active !== i) { active = i; paint(); } });
        li.addEventListener('click', function () { run(c); });
        list.appendChild(li);
      });
      paint();
    };
    var open = function () {
      if (dialog.open) return;
      input.value = '';
      active = 0;
      render();
      dialog.showModal();
      input.focus();
    };
    $$('[data-cmdk-open]').forEach(function (b) { b.addEventListener('click', open); });
    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        if (dialog.open) dialog.close(); else open();
      }
    });
    input.addEventListener('input', function () { active = 0; render(); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); active = (active + 1) % Math.max(1, current.length); paint(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); active = (active - 1 + current.length) % Math.max(1, current.length); paint(); }
      else if (e.key === 'Enter') { e.preventDefault(); if (current[active]) run(current[active]); }
    });
    dialog.addEventListener('click', function (e) { if (e.target === dialog) dialog.close(); });
  }

  /* ------------------------------------------------------------------
   * Footer year, then typeset the lecture titles with KaTeX
   * ------------------------------------------------------------------ */
  var year = document.getElementById('year');
  if (year) year.textContent = String(new Date().getFullYear());

  function renderMath() {
    if (typeof window.renderMathInElement !== 'function') return;
    var scope = document.getElementById('notes') || document.body;
    window.renderMathInElement(scope, {
      delimiters: [
        { left: '\\(', right: '\\)', display: false },
        { left: '\\[', right: '\\]', display: true }
      ],
      throwOnError: false
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', renderMath);
  else renderMath();
})();
