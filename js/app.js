(function () {
  'use strict';

  var DATA_URL = 'data/terms.json';
  var DEBOUNCE_MS = 150;

  var NATO = {
    A: 'Alfa', B: 'Bravo', C: 'Charlie', D: 'Delta', E: 'Echo',
    F: 'Foxtrot', G: 'Golf', H: 'Hotel', I: 'India', J: 'Juliett',
    K: 'Kilo', L: 'Lima', M: 'Mike', N: 'November', O: 'Oscar',
    P: 'Papa', Q: 'Quebec', R: 'Romeo', S: 'Sierra', T: 'Tango',
    U: 'Uniform', V: 'Victor', W: 'Whiskey', X: 'X-ray', Y: 'Yankee', Z: 'Zulu'
  };

  var allTerms = [];
  var termsById = new Map();
  var selectedCategories = new Set();

  var els = {};

  function normalize(str) {
    if (!str) return '';
    return String(str)
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[ァ-ヶ]/g, function (ch) {
        return String.fromCharCode(ch.charCodeAt(0) - 0x60);
      });
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function highlightHTML(text, normQuery) {
    if (!text) return '';
    if (!normQuery) return escapeHtml(text);
    var normText = normalize(text);
    var idx = normText.indexOf(normQuery);
    if (idx === -1) return escapeHtml(text);
    var before = text.slice(0, idx);
    var match = text.slice(idx, idx + normQuery.length);
    var after = text.slice(idx + normQuery.length);
    return escapeHtml(before) + '<mark>' + escapeHtml(match) + '</mark>' + escapeHtml(after);
  }

  function prefersReducedMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function debounce(fn, delay) {
    var timer;
    return function () {
      var args = arguments;
      clearTimeout(timer);
      timer = setTimeout(function () {
        fn.apply(null, args);
      }, delay);
    };
  }

  function haystackOf(term) {
    return [term.term, term.reading, term.english]
      .concat(term.abbr || [])
      .concat(term.tags || [])
      .concat([term.definition])
      .filter(Boolean)
      .join(' ');
  }

  function matchesQuery(term, normQuery) {
    if (!normQuery) return true;
    return normalize(haystackOf(term)).indexOf(normQuery) !== -1;
  }

  function matchesCategory(term) {
    return selectedCategories.size === 0 || selectedCategories.has(term.category);
  }

  function initialLetterAndNato(term) {
    var source = term.english || term.term;
    var match = source.match(/[A-Za-z]/);
    var letter = (match ? match[0] : source.charAt(0)).toUpperCase();
    return { letter: letter, nato: NATO[letter] || '' };
  }

  function renderRelated(term) {
    if (!term.related || !term.related.length) return '';
    var links = term.related
      .map(function (id) {
        var relatedTerm = termsById.get(id);
        if (!relatedTerm) return '';
        return '<a class="related-link" href="#' + escapeHtml(id) + '">' + escapeHtml(relatedTerm.term) + '</a>';
      })
      .join('');
    if (!links) return '';
    return '<div class="term-card__related"><span class="term-card__related-label">関連語:</span>' + links + '</div>';
  }

  function toggleCard(li, options) {
    options = options || {};
    var header = li.querySelector('.term-card__header');
    var detail = li.querySelector('.term-card__detail');
    var shouldExpand = typeof options.forceExpand === 'boolean'
      ? options.forceExpand
      : header.getAttribute('aria-expanded') !== 'true';

    header.setAttribute('aria-expanded', String(shouldExpand));
    detail.hidden = !shouldExpand;

    if (shouldExpand && options.updateHash !== false) {
      history.replaceState(null, '', '#' + li.id);
    }
  }

  function copyLink(id, btnEl) {
    var url = location.origin + location.pathname + '#' + id;
    var feedback = btnEl.nextElementSibling;

    function showFeedback(msg) {
      feedback.textContent = msg;
      feedback.classList.add('is-visible');
      setTimeout(function () {
        feedback.classList.remove('is-visible');
      }, 1600);
    }

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(
        function () { showFeedback('コピーしました'); },
        function () { showFeedback('コピーできませんでした'); }
      );
      return;
    }

    var textarea = document.createElement('textarea');
    textarea.value = url;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    try {
      document.execCommand('copy');
      showFeedback('コピーしました');
    } catch (err) {
      showFeedback('コピーできませんでした');
    }
    document.body.removeChild(textarea);
  }

  function createCardElement(term, normQuery) {
    var li = document.createElement('li');
    li.className = 'term-card';
    li.id = term.id;

    var flag = initialLetterAndNato(term);
    var abbrText = term.abbr && term.abbr.length ? term.abbr.join(' / ') : '';
    var subParts = [term.english, abbrText].filter(Boolean).join(' ・ ');
    var detailId = 'detail-' + term.id;

    li.innerHTML =
      '<div class="term-card__header" role="button" tabindex="0" aria-expanded="false" aria-controls="' + detailId + '">' +
        '<span class="flag-chip" aria-hidden="true">' +
          '<span class="flag-chip__letter">' + escapeHtml(flag.letter) + '</span>' +
          '<span class="flag-chip__nato">' + escapeHtml(flag.nato) + '</span>' +
        '</span>' +
        '<span class="term-card__main">' +
          '<span class="term-card__title-row">' +
            '<span class="term-card__term">' + highlightHTML(term.term, normQuery) + '</span>' +
            (subParts ? '<span class="term-card__sub">' + highlightHTML(subParts, normQuery) + '</span>' : '') +
          '</span>' +
          '<span class="term-card__category">' + escapeHtml(term.category) + '</span>' +
          '<p class="term-card__definition-preview">' + highlightHTML(term.definition, normQuery) + '</p>' +
        '</span>' +
        '<svg class="term-card__chevron" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">' +
          '<path d="M2 4l5 6 5-6" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>' +
        '</svg>' +
      '</div>' +
      '<div class="term-card__detail" id="' + detailId + '" hidden>' +
        '<p class="term-card__definition-full">' + escapeHtml(term.definition) + '</p>' +
        (term.example ? '<p class="term-card__example">' + escapeHtml(term.example) + '</p>' : '') +
        renderRelated(term) +
        '<div class="term-detail-actions">' +
          '<button type="button" class="copy-link-btn">リンクをコピー</button>' +
          '<span class="copy-feedback" aria-live="polite"></span>' +
        '</div>' +
      '</div>';

    var header = li.querySelector('.term-card__header');
    header.addEventListener('click', function () {
      toggleCard(li);
    });
    header.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
        e.preventDefault();
        toggleCard(li);
      }
    });

    var copyBtn = li.querySelector('.copy-link-btn');
    copyBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      copyLink(term.id, copyBtn);
    });

    return li;
  }

  function renderList(filtered, normQuery) {
    els.termList.innerHTML = '';
    var frag = document.createDocumentFragment();
    filtered.forEach(function (term) {
      frag.appendChild(createCardElement(term, normQuery));
    });
    els.termList.appendChild(frag);
  }

  function updateResultStatus(count) {
    if (count === 0) {
      els.resultStatus.textContent = '';
      els.emptyState.hidden = false;
      els.termList.hidden = true;
    } else {
      els.emptyState.hidden = true;
      els.termList.hidden = false;
      els.resultStatus.textContent = count + '件を表示中(全' + allTerms.length + '件)';
    }
  }

  function applyFiltersAndRender() {
    var query = els.searchInput.value.trim();
    var normQuery = normalize(query);
    var filtered = allTerms
      .filter(matchesCategory)
      .filter(function (term) { return matchesQuery(term, normQuery); })
      .sort(function (a, b) { return a.reading.localeCompare(b.reading, 'ja'); });

    renderList(filtered, normQuery);
    updateResultStatus(filtered.length);
  }

  function updateChipStates() {
    var chips = els.categoryChips.querySelectorAll('.chip');
    chips.forEach(function (chip) {
      var cat = chip.dataset.category;
      var active = cat === '' ? selectedCategories.size === 0 : selectedCategories.has(cat);
      chip.classList.toggle('is-active', active);
      chip.setAttribute('aria-pressed', String(active));
    });
  }

  function renderCategoryChips(categories) {
    categories.forEach(function (cat) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip';
      btn.dataset.category = cat;
      btn.setAttribute('aria-pressed', 'false');
      btn.textContent = cat;
      els.categoryChips.appendChild(btn);
    });

    els.categoryChips.addEventListener('click', function (e) {
      var btn = e.target.closest('.chip');
      if (!btn) return;
      var cat = btn.dataset.category;
      if (cat === '') {
        selectedCategories.clear();
      } else if (selectedCategories.has(cat)) {
        selectedCategories.delete(cat);
      } else {
        selectedCategories.add(cat);
      }
      updateChipStates();
      applyFiltersAndRender();
    });
  }

  function syncFromHash() {
    var id = decodeURIComponent(location.hash.replace(/^#/, ''));
    if (!id) return;
    var li = document.getElementById(id);
    if (!li || !li.classList.contains('term-card')) return;
    toggleCard(li, { forceExpand: true, updateHash: false });
    requestAnimationFrame(function () {
      li.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    });
  }

  function showLoadError() {
    els.loadError.hidden = false;
    els.termList.hidden = true;
    els.searchPanel.hidden = true;
    els.emptyState.hidden = true;
  }

  function wireGlobalKeyboardShortcut() {
    document.addEventListener('keydown', function (e) {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      var tag = document.activeElement && document.activeElement.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      e.preventDefault();
      els.searchInput.focus();
    });
  }

  function init() {
    els.searchInput = document.getElementById('search-input');
    els.categoryChips = document.getElementById('category-chips');
    els.resultStatus = document.getElementById('result-status');
    els.termList = document.getElementById('term-list');
    els.emptyState = document.getElementById('empty-state');
    els.loadError = document.getElementById('load-error');
    els.termCount = document.getElementById('term-count');
    els.searchPanel = document.querySelector('.search-panel');

    els.searchInput.addEventListener('input', debounce(applyFiltersAndRender, DEBOUNCE_MS));
    wireGlobalKeyboardShortcut();
    window.addEventListener('hashchange', syncFromHash);

    fetch(DATA_URL, { cache: 'no-cache' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        allTerms = Array.isArray(data.terms) ? data.terms : [];
        termsById = new Map(allTerms.map(function (t) { return [t.id, t]; }));
        els.termCount.textContent = allTerms.length;

        renderCategoryChips(Array.isArray(data.categories) ? data.categories : []);
        applyFiltersAndRender();
        syncFromHash();
      })
      .catch(function (err) {
        console.error('terms.json の読み込みに失敗しました', err);
        showLoadError();
      });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
