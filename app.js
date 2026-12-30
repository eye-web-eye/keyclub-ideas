'use strict';

(() => {
  const SECTIONS = {
    diamkey: {
      label: 'Комьюнити Диамкея',
      nominations: [
        'Модератор года',
        'Актив года',
        'Шутник года',
        'Нарезчик года',
        'Открытие года',
        'Ветеран чата',
        'KeyKing',
        'KeyQueen',
        'Мем года',
        'Событие года (для Урюпинска)',
        'Художник года',
        'Донатер года',
        'Постройка года в Урюпинске',
        'Игрок года в Урюпинске',
        'Король стриков'
      ]
    },
    keyclub: {
      label: 'Keyclub',
      nominations: [
        'Открытие года',
        'Активный игрок года',
        'Контент-мейкер года',
        'Видео года',
        'Событие года',
        'Лорное событие года',
        'Мем года',
        'Ивент года',
        'KeyKing (Keyclub)',
        'KeyQueen (KeyClub)',
        'Администратор года',
        'Хелпер года',
        'Держатель войса года',
        'Строитель года',
        'Шизик года',
        'Недострой года',
        'Самая бесполезная постройка года',
        'База года',
        'Абсурд года',
        'Лучшая организация БТА2',
        'Лучшая организация КК4'
      ]
    }
  };

  const COOLDOWN_MS = 15000;
  const MIN_DWELL_MS = 1200;
  const PAGE_LOAD_TS = Date.now();
  const KEYCLUB_CLOSE_TS = Date.parse('2026-12-30T20:00:00+03:00');
  const RECENT_KEY = 'kc_ideas_recent';
  const LAST_SEND_KEY = 'kc_ideas_last_send';
  const SCRIPT_URL = String(window.KEYCLUB_IDEAS_CONFIG?.scriptUrl || '').trim();

  const state = {
    mode: 'nominee',
    section: 'diamkey',
    busy: false,
    items: [],
    itemsLoaded: false,
    itemsNeedsUpdate: false,
    typeFilter: 'all',
    sectionFilter: 'all',
    search: ''
  };

  const els = {
    configWarning: document.getElementById('config-warning'),
    form: document.getElementById('idea-form'),
    nomineeFields: document.getElementById('nominee-fields'),
    nominationFields: document.getElementById('nomination-fields'),
    nominationSelect: document.getElementById('nomination-select'),
    nomineeName: document.getElementById('nominee-name'),
    nomineeComment: document.getElementById('nominee-comment'),
    nomineeCommentCount: document.getElementById('nominee-comment-count'),
    ideaTitle: document.getElementById('idea-title'),
    ideaComment: document.getElementById('idea-comment'),
    ideaCommentCount: document.getElementById('idea-comment-count'),
    authorName: document.getElementById('author-name'),
    honeypot: document.getElementById('website_url'),
    formError: document.getElementById('form-error'),
    submitBtn: document.getElementById('submit-btn'),
    submitLabel: document.getElementById('submit-label'),
    successPanel: document.getElementById('success-panel'),
    successDesc: document.getElementById('success-desc'),
    sendAnotherBtn: document.getElementById('send-another-btn'),
    communityCount: document.getElementById('community-count'),
    communityList: document.getElementById('community-list'),
    communitySectionFilter: document.getElementById('community-section-filter'),
    communitySearch: document.getElementById('community-search'),
    refreshListBtn: document.getElementById('refresh-list-btn'),
    recentSection: document.getElementById('recent-section'),
    kcDeadlineNote: document.getElementById('kc-deadline-note'),
    recentCount: document.getElementById('recent-count'),
    recentList: document.getElementById('recent-list'),
    toastStack: document.getElementById('toast-stack')
  };

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function showToast(message, type = 'info') {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    els.toastStack.appendChild(el);
    setTimeout(() => {
      el.style.transition = 'opacity 180ms cubic-bezier(0.22, 1, 0.36, 1), transform 180ms cubic-bezier(0.22, 1, 0.36, 1)';
      el.style.opacity = '0';
      el.style.transform = 'translateY(6px)';
      setTimeout(() => el.remove(), 200);
    }, 3400);
  }

  function showError(msg) {
    els.formError.textContent = msg;
    els.formError.classList.remove('hidden');
  }

  function clearError() {
    els.formError.textContent = '';
    els.formError.classList.add('hidden');
  }

  function renderNominationsSelect() {
    const list = SECTIONS[state.section]?.nominations || [];
    els.nominationSelect.innerHTML = list
      .map((title) => `<option value="${escapeHtml(title)}">${escapeHtml(title)}</option>`)
      .join('');
  }

  function setMode() {
    state.mode = 'nominee';
    els.nomineeFields.classList.remove('hidden');
    els.nominationFields.classList.add('hidden');
    clearError();
  }

  function isKeyclubClosed() {
    return Date.now() >= KEYCLUB_CLOSE_TS;
  }

  function formatCountdown(ms) {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const h = String(Math.floor(totalSec / 3600)).padStart(2, '0');
    const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
    const s = String(totalSec % 60).padStart(2, '0');
    return `${h}:${m}:${s}`;
  }

  function syncKeyclubDeadline() {
    const closed = isKeyclubClosed();
    const kcBtn = document.querySelector('.section-pill[data-section="keyclub"]');
    if (kcBtn) {
      kcBtn.disabled = closed;
      kcBtn.textContent = closed ? 'Keyclub (закрыто)' : 'Keyclub';
    }
    if (closed && state.section === 'keyclub') {
      setSection('diamkey');
    }
    if (els.kcDeadlineNote) {
      if (closed) {
        els.kcDeadlineNote.textContent = 'Приём заявок в раздел Keyclub закрыт. Предложения для Комьюнити Диамкея пока открыты.';
      } else {
        const left = KEYCLUB_CLOSE_TS - Date.now();
        els.kcDeadlineNote.textContent = `Приём заявок в Keyclub закроется сегодня в 20:00 МСК (осталось ${formatCountdown(left)}).`;
      }
    }
  }

  function setSection(section) {
    if (!SECTIONS[section]) return;
    if (section === 'keyclub' && isKeyclubClosed()) {
      showError('Приём заявок в раздел Keyclub уже закрыт (сегодня в 20:00 МСК).');
      return;
    }
    state.section = section;
    document.querySelectorAll('.section-pill').forEach((btn) => {
      const active = btn.dataset.section === state.section;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
    renderNominationsSelect();
    clearError();
  }

  function renderCommunityList() {
    if (!els.communityList) return;
    if (!SCRIPT_URL) {
      els.communityCount.textContent = '0';
      els.communityList.innerHTML = '<div class="community-state">Подключите Google Таблицу в config.js, чтобы видеть список.</div>';
      return;
    }
    if (state.itemsNeedsUpdate) {
      els.communityCount.textContent = '—';
      els.communityList.innerHTML = '<div class="community-state">Чтобы показать уже предложенные заявки, обновите код в Google Apps Script (новая версия развёртывания).</div>';
      return;
    }
    if (!state.itemsLoaded) {
      els.communityList.innerHTML = '<div class="community-state">Загрузка списка...</div>';
      return;
    }

    const q = state.search.trim().toLowerCase();
    const filtered = state.items.filter((item) => {
      if (state.typeFilter !== 'all' && item.type !== state.typeFilter) return false;
      if (state.sectionFilter !== 'all' && item.section !== state.sectionFilter) return false;
      if (q) {
        const hay = `${item.value} ${item.nomination} ${item.section} ${item.comment}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    els.communityCount.textContent = filtered.length === state.items.length
      ? String(state.items.length)
      : `${filtered.length} / ${state.items.length}`;

    if (filtered.length === 0) {
      els.communityList.innerHTML = state.items.length === 0
        ? '<div class="community-state">Пока никто ничего не предложил. Будьте первым!</div>'
        : '<div class="community-state">По выбранным фильтрам ничего не найдено.</div>';
      return;
    }

    els.communityList.innerHTML = filtered
      .map((item) => {
        const isNomination = item.type === 'nomination';
        const metaParts = [item.section, item.nomination, item.date].filter(Boolean).map(escapeHtml).join(' · ');
        return `<article class="community-item">
          <div class="community-item-top">
            <div class="community-item-title">${escapeHtml(item.value)}</div>
            <span class="community-tag ${isNomination ? 'is-nomination' : ''}">${isNomination ? 'Номинация' : 'Номинант'}</span>
          </div>
          <div class="community-item-meta">${metaParts}</div>
          ${item.comment ? `<p class="community-item-comment">${escapeHtml(item.comment)}</p>` : ''}
        </article>`;
      })
      .join('');
  }

  async function fetchCommunityItems(showFeedback = false) {
    if (!SCRIPT_URL) {
      renderCommunityList();
      return;
    }
    if (els.refreshListBtn) els.refreshListBtn.disabled = true;
    try {
      const res = await fetch(`${SCRIPT_URL}${SCRIPT_URL.includes('?') ? '&' : '?'}_t=${Date.now()}`, {
        method: 'GET',
        cache: 'no-store'
      });
      const json = await res.json();
      if (!json || json.ok === false) {
        throw new Error(json?.error || 'Не удалось загрузить список.');
      }
      if (!Array.isArray(json.items)) {
        state.itemsNeedsUpdate = true;
        renderCommunityList();
        return;
      }
      state.itemsNeedsUpdate = false;
      state.items = json.items;
      state.itemsLoaded = true;
      renderCommunityList();
      if (showFeedback) showToast('Список обновлён', 'info');
    } catch {
      if (!state.itemsLoaded) {
        els.communityCount.textContent = '—';
        els.communityList.innerHTML = '<div class="community-state">Не удалось загрузить список. Попробуйте нажать «Обновить».</div>';
      }
      if (showFeedback) showToast('Не удалось обновить список', 'error');
    } finally {
      if (els.refreshListBtn) els.refreshListBtn.disabled = false;
    }
  }

  function loadRecent() {
    try {
      const list = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  }

  function saveRecent(item) {
    const list = [item, ...loadRecent()].slice(0, 8);
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(list));
    } catch {
      // ignore storage errors
    }
    renderRecent();
  }

  function renderRecent() {
    const list = loadRecent();
    els.recentSection.classList.toggle('hidden', list.length === 0);
    els.recentCount.textContent = String(list.length);
    els.recentList.innerHTML = list
      .map(
        (item) => `<div class="recent-item">
          <div class="recent-item-main">
            <div class="recent-item-title">${escapeHtml(item.mainValue)}</div>
            <div class="recent-item-meta">${escapeHtml(item.sectionLabel)}${item.nominationTitle ? ` · ${escapeHtml(item.nominationTitle)}` : ''} · ${escapeHtml(item.time)}</div>
          </div>
          <span class="recent-tag">${item.type === 'nomination' ? 'Номинация' : 'Номинант'}</span>
        </div>`
      )
      .join('');
  }

  function updateCounter(input, counterEl) {
    counterEl.textContent = `${input.value.length} / ${input.maxLength}`;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (state.busy) return;
    clearError();

    if (!SCRIPT_URL) {
      showError('Google Таблица ещё не подключена. Укажите scriptUrl в config.js.');
      return;
    }

    if (Date.now() - PAGE_LOAD_TS < MIN_DWELL_MS) {
      showError('Секундочку, попробуйте нажать ещё раз.');
      return;
    }

    const lastSend = Number(localStorage.getItem(LAST_SEND_KEY) || 0);
    const waitMs = COOLDOWN_MS - (Date.now() - lastSend);
    if (waitMs > 0) {
      showError(`Подождите ${Math.ceil(waitMs / 1000)} сек. перед следующей отправкой.`);
      return;
    }

    const isNominee = true;
    state.mode = 'nominee';
    if (state.section === 'keyclub' && isKeyclubClosed()) {
      syncKeyclubDeadline();
      showError('Приём заявок в раздел Keyclub уже закрыт (сегодня в 20:00 МСК).');
      return;
    }
    const sectionLabel = SECTIONS[state.section].label;
    const nominationTitle = isNominee ? els.nominationSelect.value : '';
    const mainValue = (isNominee ? els.nomineeName.value : els.ideaTitle.value).trim();
    const comment = (isNominee ? els.nomineeComment.value : els.ideaComment.value).trim();
    const author = els.authorName.value.trim();

    if (mainValue.length < 2) {
      showError(isNominee ? 'Введите имя или ник номинанта (минимум 2 символа).' : 'Введите название новой номинации (минимум 2 символа).');
      (isNominee ? els.nomineeName : els.ideaTitle).focus();
      return;
    }

    if (!isNominee && comment.length < 4) {
      showError('Коротко опишите идею номинации.');
      els.ideaComment.focus();
      return;
    }

    state.busy = true;
    els.submitBtn.disabled = true;
    els.submitLabel.textContent = 'Отправляем...';

    const payload = {
      type: state.mode,
      section: state.section,
      sectionLabel,
      nominationTitle,
      mainValue,
      comment,
      author,
      websiteUrl: els.honeypot.value
    };

    try {
      const res = await fetch(SCRIPT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      });

      const json = await res.json().catch(() => ({ ok: res.ok }));
      if (!res.ok || json.ok === false) {
        throw new Error(json.error || 'Не удалось сохранить заявку.');
      }

      try {
        localStorage.setItem(LAST_SEND_KEY, String(Date.now()));
      } catch {
        // ignore
      }

      const nowTime = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
      saveRecent({ type: state.mode, sectionLabel, nominationTitle, mainValue, time: nowTime });
      fetchCommunityItems(false);

      els.successDesc.textContent = isNominee
        ? `Кандидат «${mainValue}» для номинации «${nominationTitle}» записан в таблицу.`
        : `Идея номинации «${mainValue}» записана в таблицу.`;
      els.form.classList.add('hidden');
      els.successPanel.classList.remove('hidden');
      showToast('Заявка отправлена', 'success');

      if (isNominee) {
        els.nomineeName.value = '';
        els.nomineeComment.value = '';
        updateCounter(els.nomineeComment, els.nomineeCommentCount);
      } else {
        els.ideaTitle.value = '';
        els.ideaComment.value = '';
        updateCounter(els.ideaComment, els.ideaCommentCount);
      }
    } catch (err) {
      showError(err.message || 'Ошибка соединения. Попробуйте ещё раз.');
      showToast('Не удалось отправить заявку', 'error');
    } finally {
      state.busy = false;
      els.submitBtn.disabled = false;
      els.submitLabel.textContent = 'Отправить заявку';
    }
  }

  function setupSnowfall() {
    const canvas = document.getElementById('snow-canvas');
    const toggleBtn = document.getElementById('toggle-snow-btn');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let enabled = localStorage.getItem('kc_snow') !== 'off';
    let flakes = [];

    function resize() {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    }

    function createFlakes() {
      const count = Math.min(70, Math.max(30, Math.floor(window.innerWidth / 20)));
      flakes = Array.from({ length: count }, () => ({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        r: 1 + Math.random() * 2.1,
        speedY: 0.4 + Math.random() * 0.9,
        drift: 0.2 + Math.random() * 0.4,
        phase: Math.random() * Math.PI * 2,
        opacity: 0.2 + Math.random() * 0.45
      }));
    }

    function updateUi() {
      if (!toggleBtn) return;
      toggleBtn.setAttribute('aria-pressed', String(enabled));
      toggleBtn.title = enabled ? 'Выключить снег' : 'Включить снег';
    }

    function tick() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (enabled) {
        for (const f of flakes) {
          f.phase += 0.011;
          f.y += f.speedY;
          f.x += Math.sin(f.phase) * f.drift;
          if (f.y > canvas.height + 6) {
            f.y = -6;
            f.x = Math.random() * canvas.width;
          }
          if (f.x > canvas.width + 6) f.x = -6;
          if (f.x < -6) f.x = canvas.width + 6;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(238, 240, 245, ${f.opacity})`;
          ctx.fill();
        }
      }
      requestAnimationFrame(tick);
    }

    if (toggleBtn) {
      toggleBtn.addEventListener('click', () => {
        enabled = !enabled;
        localStorage.setItem('kc_snow', enabled ? 'on' : 'off');
        updateUi();
      });
    }

    resize();
    createFlakes();
    updateUi();
    window.addEventListener('resize', () => {
      resize();
      createFlakes();
    });
    tick();
  }

  function setupGarland() {
    const garland = document.getElementById('garland');
    if (!garland) return;
    const colors = ['warm', 'ice', 'ivory', 'berry'];
    function render() {
      const count = Math.max(12, Math.floor(window.innerWidth / 52));
      garland.innerHTML = Array.from({ length: count }, (_, i) => {
        const cls = colors[i % colors.length];
        const delay = ((i * 0.37) % 2.4).toFixed(2);
        return `<span class="garland-bulb ${cls}" style="--delay: ${delay}s"></span>`;
      }).join('');
    }
    render();
    window.addEventListener('resize', render);
  }

  function init() {
    setupSnowfall();
    setupGarland();
    renderNominationsSelect();
    renderRecent();
    syncKeyclubDeadline();
    setInterval(syncKeyclubDeadline, 1000);

    if (!SCRIPT_URL) {
      els.configWarning.classList.remove('hidden');
    }

    document.querySelectorAll('.mode-tab').forEach((btn) => {
      btn.addEventListener('click', () => setMode(btn.dataset.mode));
    });
    document.querySelectorAll('.section-pill').forEach((btn) => {
      btn.addEventListener('click', () => setSection(btn.dataset.section));
    });

    els.nomineeComment.addEventListener('input', () => updateCounter(els.nomineeComment, els.nomineeCommentCount));
    els.ideaComment.addEventListener('input', () => updateCounter(els.ideaComment, els.ideaCommentCount));

    els.form.addEventListener('submit', handleSubmit);
    els.sendAnotherBtn.addEventListener('click', () => {
      els.successPanel.classList.add('hidden');
      els.form.classList.remove('hidden');
      clearError();
    });

    document.querySelectorAll('[data-type-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.typeFilter = btn.dataset.typeFilter;
        document.querySelectorAll('[data-type-filter]').forEach((b) => b.classList.toggle('active', b === btn));
        renderCommunityList();
      });
    });
    els.communitySectionFilter?.addEventListener('change', () => {
      state.sectionFilter = els.communitySectionFilter.value;
      renderCommunityList();
    });
    els.communitySearch?.addEventListener('input', () => {
      state.search = els.communitySearch.value;
      renderCommunityList();
    });
    els.refreshListBtn?.addEventListener('click', () => fetchCommunityItems(true));

    fetchCommunityItems(false);
  }

  init();
})();
