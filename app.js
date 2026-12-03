/* ─────────────────────────────────────────────
   STELLIVE 테마별 플레이어 — app.js
   YouTube IFrame Player API · 테마/최애 색 · 바로듣기 링크
   ───────────────────────────────────────────── */
(() => {
  'use strict';

  const THEME_META = {
    original: { label: '오리지널곡', icon: '✨', cls: 't-original' },
    cover:    { label: '커버곡',    icon: '🎵', cls: 't-cover' },
    group:    { label: '단체·듀엣', icon: '🎤', cls: 't-group' },
    hype:     { label: '신나는',    icon: '🔥', cls: 't-hype' },
    night:    { label: '새벽',      icon: '🌙', cls: 't-night' }
  };
  const THEME_LABEL_HINT = {
    all: '전체', original: '오리지널곡만', cover: '커버곡만',
    group: '단체·듀엣곡만', hype: '신나는 곡만', night: '새벽 감성만'
  };
  const BASE_TITLE = 'STELLIVE 테마별 플레이어 🎧';
  const VOLUME_KEY = 'stellive-music-volume';
  const DEFAULT_VOLUME = 80;

  const $ = (sel, root) => (root || document).querySelector(sel);

  const el = {
    statLine: $('#statLine'), art: $('#art'), artBadge: $('#artBadge'), artPlay: $('#artPlay'),
    nowTitle: $('#nowTitle'), nowArtist: $('#nowArtist'), nowOrig: $('#nowOrig'),
    progress: $('#progress'), fill: $('#progressFill'), knob: $('#progressKnob'),
    curTime: $('#curTime'), durTime: $('#durTime'),
    playBtn: $('#playBtn'), prevBtn: $('#prevBtn'), nextBtn: $('#nextBtn'),
    shuffleBtn: $('#shuffleBtn'), videoBtn: $('#videoBtn'), videoShell: $('#videoShell'),
    videoClose: $('#videoClose'), playerMount: $('#playerMount'),
    ytLink: $('#ytLink'), muteBtn: $('#muteBtn'), volume: $('#volume'),
    themeChips: $('#themeChips'), memberChips: $('#memberChips'), themeHint: $('#themeHint'),
    memberHint: $('#memberHint'), search: $('#search'), clearSearch: $('#clearSearch'),
    songList: $('#songList'), listCount: $('#listCount'), empty: $('#empty'),
    shufflePlay: $('#shufflePlay'), buildDate: $('#buildDate'),
    playerCard: $('#playerCard'), deeplinkBar: $('#deeplinkBar'), deeplinkText: $('#deeplinkText'),
    deeplinkClear: $('#deeplinkClear'),
    mini: $('#mini'), miniArt: $('#miniArt'), miniTitle: $('#miniTitle'), miniArtist: $('#miniArtist'),
    miniPlay: $('#miniPlay'), miniNext: $('#miniNext'),
    favBtn: $('#favBtn'), favSheet: $('#favSheet'), favBackdrop: $('#favBackdrop'),
    favClose: $('#favClose'), favGrid: $('#favGrid'), themeToggle: $('#themeToggle')
  };

  const state = {
    songs: [],
    members: [],
    theme: 'all',
    member: 'all',
    q: '',
    queue: [],
    currentId: null,
    shuffle: false,
    player: null,
    ready: false,
    playing: false,
    lastVolume: 80,
    muted: false,
    broken: new Set(),
    deepLink: false,
    quietScroll: false
  };

  /* ── helpers ── */
  const fmt = (s) => {
    if (!isFinite(s) || s < 0) s = 0;
    const m = Math.floor(s / 60), sec = Math.floor(s % 60);
    return `${m}:${String(sec).padStart(2, '0')}`;
  };
  const thumb = (id, q) => `https://i.ytimg.com/vi/${id}/${q || 'hqdefault'}.jpg`;
  const byId = (id) => state.songs.find((s) => s.id === id);
  const memberOf = (id) => state.members.find((m) => m.id === id) || null;
  const idxInQueue = (id) => state.queue.findIndex((s) => s.id === id);
  const esc = (str) => String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ── 음량 기억 ── */
  function readVolume() {
    try {
      const raw = localStorage.getItem(VOLUME_KEY);
      if (raw === null || raw === '') return DEFAULT_VOLUME;
      const n = Math.round(Number(raw));
      if (!Number.isFinite(n) || n < 0 || n > 100) return DEFAULT_VOLUME;
      return n;
    } catch (err) {
      return DEFAULT_VOLUME;
    }
  }
  function saveVolume(v) {
    try { localStorage.setItem(VOLUME_KEY, String(v)); } catch (err) { /* 저장할 수 없는 환경이면 이번 세션만 적용 */ }
  }
  function applyVolume() {
    const p = state.player;
    if (!p || !p.setVolume) return;
    p.setVolume(state.lastVolume);
    if (state.muted) p.mute?.(); else p.unMute?.();
  }

  /* ── 테마 · 최애 상징색 (스텔 노트와 같은 키를 쓴다) ── */
  const THEME_KEY = 'stellive-portal-theme';
  const FAV_KEY = 'stellive-portal-fav';
  const root = document.documentElement;
  const BG_DARK = [5 / 255, 6 / 255, 15 / 255];
  const BG_LIGHT = [246 / 255, 247 / 255, 252 / 255];

  function hexToRgb(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
    if (!m) return [1, 1, 1];
    const n = parseInt(m[1], 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }
  function rgbToHsl(r, g, b) {
    const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
    if (max === min) return [0, 0, l];
    const d = max - min;
    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    let h;
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
    return [h, s, l];
  }
  function hslToHex(h, s, l) {
    const f = (p, q, t) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };
    let r, g, b;
    if (s === 0) { r = g = b = l; }
    else {
      const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
      const p = 2 * l - q;
      r = f(p, q, h + 1 / 3); g = f(p, q, h); b = f(p, q, h - 1 / 3);
    }
    return '#' + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('');
  }
  function relLum(rgb) {
    const c = rgb.map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function contrastRatio(a, b) {
    const x = relLum(a), y = relLum(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  }
  function fitContrast(rgb, bg, target) {
    const hsl = rgbToHsl(rgb[0], rgb[1], rgb[2]);
    const dark = bg === BG_DARK;
    const s = Math.max(hsl[1], dark ? 0.55 : 0.52);
    let l = hsl[2];
    for (let i = 0; i < 80; i++) {
      const hex = hslToHex(hsl[0], s, l);
      if (contrastRatio(hexToRgb(hex), bg) >= target) return hex;
      l = Math.max(0, Math.min(1, l + (dark ? 0.01 : -0.01)));
      if (l === 0 || l === 1) break;
    }
    return hslToHex(hsl[0], s, l);
  }
  function paletteOf(hex, mode) {
    const dark = mode !== 'light';
    const bg = dark ? BG_DARK : BG_LIGHT;
    const base = hexToRgb(hex);
    const hsl = rgbToHsl(base[0], base[1], base[2]);
    const p2 = fitContrast(base, bg, dark ? 5 : 4.6);
    const l2 = rgbToHsl.apply(null, hexToRgb(p2))[2];
    const clamp01 = (v) => Math.max(0, Math.min(1, v));
    const p1 = fitContrast(
      hexToRgb(hslToHex(hsl[0], Math.max(hsl[1], 0.6), clamp01(l2 + (dark ? 0.12 : -0.1)))),
      bg, dark ? 5.5 : 5
    );
    const p3 = fitContrast(
      hexToRgb(hslToHex((hsl[0] + (dark ? 20 : -20) / 360 + 1) % 1, Math.max(hsl[1], 0.5), clamp01(l2 + (dark ? 0.03 : -0.03)))),
      bg, dark ? 4.8 : 4.5
    );
    return { p1: p1, p2: p2, p3: p3 };
  }

  function mode() { return root.getAttribute('data-theme') === 'light' ? 'light' : 'dark'; }
  function readFav() {
    try {
      const v = JSON.parse(localStorage.getItem(FAV_KEY) || 'null');
      if (v && v.id && v.dark && v.light) return v;
    } catch (e) {}
    return null;
  }
  function writeFav(v) {
    try { if (v) localStorage.setItem(FAV_KEY, JSON.stringify(v)); else localStorage.removeItem(FAV_KEY); } catch (e) {}
  }
  function applyFavPalette() {
    const v = readFav();
    const keys = ['--p1', '--p2', '--p3', '--accent'];
    if (!v) {
      root.removeAttribute('data-fav');
      keys.forEach((k) => root.style.removeProperty(k));
      paintFavState(null);
      return;
    }
    const p = v[mode()] || v.dark;
    root.style.setProperty('--p1', p.p1);
    root.style.setProperty('--p2', p.p2);
    root.style.setProperty('--p3', p.p3);
    root.style.setProperty('--accent', p.p2);
    root.setAttribute('data-fav', v.id);
    paintFavState(v.id);
  }
  function setFav(id) {
    if (!id || id === 'base') { writeFav(null); applyFavPalette(); return; }
    const m = memberOf(id);
    if (!m) return;
    writeFav({ id: m.id, color: m.color, dark: paletteOf(m.color, 'dark'), light: paletteOf(m.color, 'light') });
    applyFavPalette();
  }
  function paintFavState(id) {
    el.favBtn.classList.toggle('is-on', !!id);
    el.favBtn.title = id ? `최애 상징색 · ${(memberOf(id) || {}).name || id}` : '최애 상징색 테마';
    [...el.favGrid.querySelectorAll('.fav-chip')].forEach((b) => {
      b.setAttribute('aria-pressed', String((b.dataset.fav || 'base') === (id || 'base')));
    });
  }
  function setTheme(next) {
    root.setAttribute('data-theme', next);
    try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
    el.themeToggle.setAttribute('aria-pressed', String(next === 'light'));
    el.themeToggle.title = next === 'light' ? '라이트 테마 켜짐 · 다크로 바꾸기' : '다크 테마 켜짐 · 라이트로 바꾸기';
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) themeMeta.setAttribute('content', next === 'light' ? '#f6f7fc' : '#05060f');
    applyFavPalette();
  }

  function renderFavGrid() {
    if (!el.favGrid || !state.members.length) return;
    el.favGrid.innerHTML = '';
    const base = document.createElement('button');
    base.type = 'button';
    base.className = 'fav-chip base';
    base.dataset.fav = 'base';
    base.innerHTML = '<i class="dot"></i><span>기본</span>';
    el.favGrid.appendChild(base);
    state.members.forEach((m) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'fav-chip';
      b.dataset.fav = m.id;
      b.innerHTML = `<i class="dot" style="background:${esc(m.color)}"></i><span>${esc(m.name)}</span>`;
      b.title = `${m.name} 상징색 ${m.color}`;
      el.favGrid.appendChild(b);
    });
    paintFavState((readFav() || {}).id || null);
  }

  function openFav() {
    el.favBackdrop.hidden = false;
    el.favSheet.hidden = false;
    el.favBtn.setAttribute('aria-expanded', 'true');
    el.favClose.focus({ preventScroll: true });
  }
  function closeFav() {
    el.favBackdrop.hidden = true;
    el.favSheet.hidden = true;
    el.favBtn.setAttribute('aria-expanded', 'false');
  }

  /* ── filtering ── */
  function passes(song) {
    if (state.theme !== 'all' && !song.themes.includes(state.theme)) return false;
    if (state.member !== 'all' && !(song.memberIds || []).includes(state.member)) return false;
    if (state.q) {
      const hay = `${song.title} ${song.artist} ${song.orig} ${(song.members || []).join(' ')}`.toLowerCase();
      if (!hay.includes(state.q)) return false;
    }
    return true;
  }
  function rebuildQueue() {
    const list = state.songs.filter(passes);
    const m = state.member !== 'all' ? memberOf(state.member) : null;
    if (m) {
      const growth = { [m.pick]: 0, [m.cover]: 1 };
      list.sort((a, b) => (growth[a.id] ?? 9) - (growth[b.id] ?? 9));
    }
    state.queue = list;
    return state.queue;
  }
  const isPick = (song) => {
    if (!song || !song.memberIds) return false;
    return state.members.some((m) => m.pick === song.id && song.memberIds.includes(m.id));
  };

  /* ── render ── */
  function renderMemberChips() {
    const counts = new Map();
    state.songs.forEach((s) => (s.memberIds || []).forEach((m) => counts.set(m, (counts.get(m) || 0) + 1)));
    el.memberChips.innerHTML = '';
    const all = document.createElement('button');
    all.type = 'button'; all.className = 'chip'; all.dataset.member = 'all';
    all.textContent = '전체';
    el.memberChips.appendChild(all);
    state.members.forEach((m) => {
      if (!counts.get(m.id)) return;
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'chip'; b.dataset.member = m.id;
      b.textContent = m.name;
      b.setAttribute('aria-label', `${m.name} ${counts.get(m.id)}곡`);
      el.memberChips.appendChild(b);
    });
    syncChips();
  }
  function syncChips() {
    [...el.memberChips.children].forEach((c) => {
      const on = c.dataset.member === state.member;
      c.classList.toggle('active', on);
      c.setAttribute('aria-pressed', String(on));
    });
    [...el.themeChips.children].forEach((c) => {
      const on = c.dataset.theme === state.theme;
      c.classList.toggle('active', on);
      c.setAttribute('aria-pressed', String(on));
    });
    el.themeHint.textContent = THEME_LABEL_HINT[state.theme] || '전체';
    el.memberHint.textContent = state.member === 'all' ? '전체' : ((memberOf(state.member) || {}).name || '전체');
  }

  function renderList() {
    const list = state.queue;
    el.listCount.textContent = `${list.length}곡`;
    el.empty.hidden = list.length > 0;
    el.songList.innerHTML = '';
    const frag = document.createDocumentFragment();
    list.forEach((song, i) => {
      const li = document.createElement('li');
      li.className = 'song' + (song.id === state.currentId ? ' active' : '');
      li.dataset.id = song.id;
      li.tabIndex = 0;
      li.setAttribute('role', 'button');
      li.setAttribute('aria-label', `${song.title} — ${song.artist} 재생`);

      const tags = [];
      if (isPick(song)) tags.push('<span class="tag t-pick">⭐ 대표곡</span>');
      else song.themes.filter((t) => THEME_META[t]).slice(0, 1)
        .forEach((t) => tags.push(`<span class="tag ${THEME_META[t].cls}">${THEME_META[t].icon} ${THEME_META[t].label}</span>`));

      li.innerHTML = `
        <div class="thumb">
          <img src="${thumb(song.id, 'mqdefault')}" alt="" loading="lazy" width="320" height="180" />
          <span class="idx">${i + 1}</span>
          <div class="equalizer" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
        </div>
        <div class="song-meta">
          <div class="song-title">${esc(song.title)}</div>
          <div class="song-artist">${esc(song.artist)}</div>
        </div>
        <div class="song-tags">${tags.join('')}</div>`;
      frag.appendChild(li);
    });
    el.songList.appendChild(frag);
  }

  function markActive(scroll = true) {
    [...el.songList.children].forEach((li) => {
      const on = li.dataset.id === state.currentId;
      li.classList.toggle('active', on);
      if (on && scroll && !state.quietScroll) {
        const r = li.getBoundingClientRect();
        if (r.top < 0 || r.bottom > window.innerHeight) li.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    });
  }

  /* ── now playing ── */
  function showNow(song) {
    if (!song) {
      el.nowTitle.textContent = '곡을 골라 주세요';
      el.nowArtist.textContent = '아래 목록에서 아무 곡이나 눌러 보세요';
      el.nowOrig.textContent = '';
      el.ytLink.setAttribute('aria-disabled', 'true');
      document.title = BASE_TITLE;
      return;
    }
    el.art.src = thumb(song.id, 'hqdefault');
    el.art.alt = `${song.title} 썸네일`;
    el.nowTitle.textContent = song.title;
    el.nowTitle.title = song.title;
    el.nowArtist.textContent = song.artist;
    el.nowOrig.textContent = song.orig || '';
    el.ytLink.href = `https://www.youtube.com/watch?v=${song.id}`;
    el.ytLink.removeAttribute('aria-disabled');
    el.ytLink.textContent = '유튜브 원곡 보러가기 ↗';
    el.miniArt.src = thumb(song.id, 'mqdefault');
    el.miniTitle.textContent = song.title;
    el.miniArtist.textContent = song.artist;
    document.title = `${song.title} · ${song.artist} — ${BASE_TITLE}`;
  }
  function setPlaying(on) {
    state.playing = on;
    document.body.classList.toggle('playing', on);
    document.body.classList.toggle('paused', !on);
    el.playBtn.setAttribute('aria-label', on ? '일시정지' : '재생');
    el.miniPlay.setAttribute('aria-label', on ? '일시정지' : '재생');
    el.artBadge.textContent = on ? '● 재생 중' : (state.currentId ? '일시정지' : '대기 중');
    el.artBadge.classList.toggle('live', on);
    if (on) document.body.classList.remove('needs-tap');
  }
  function nudgeTap() {
    document.body.classList.add('needs-tap');
    el.artBadge.textContent = '▶ 눌러서 재생';
    el.artBadge.classList.remove('live');
  }

  /* ── YouTube player ── */
  function loadApi() {
    return new Promise((resolve, reject) => {
      if (window.YT && window.YT.Player) return resolve(window.YT);
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { if (typeof prev === 'function') prev(); resolve(window.YT); };
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.onerror = () => reject(new Error('api-load-failed'));
      document.head.appendChild(tag);
      setTimeout(() => { if (window.YT && window.YT.Player) resolve(window.YT); }, 9000);
    });
  }

  let apiPromise = null;
  function ensurePlayer() {
    if (state.player) return Promise.resolve(state.player);
    if (!apiPromise) apiPromise = loadApi();
    return apiPromise.then((YT) => new Promise((resolve) => {
      const p = new YT.Player(el.playerMount, {
        width: '100%', height: '100%',
        playerVars: {
          autoplay: 1, controls: 1, rel: 0, modestbranding: 1,
          playsinline: 1, origin: location.origin, iv_load_policy: 3
        },
        events: {
          onReady: () => { state.ready = true; applyVolume(); resolve(p); },
          onStateChange: onStateChange,
          onError: onError
        }
      });
      state.player = p;
    }));
  }

  function onStateChange(e) {
    const YT = window.YT;
    if (!YT) return;
    if (e.data === YT.PlayerState.PLAYING) { setPlaying(true); tick(); }
    else if (e.data === YT.PlayerState.PAUSED) setPlaying(false);
    else if (e.data === YT.PlayerState.ENDED) { next(true); }
    else if (e.data === YT.PlayerState.BUFFERING) { el.artBadge.textContent = '● 불러오는 중'; }
  }
  function onError() {
    if (state.currentId) state.broken.add(state.currentId);
    setPlaying(false);
    el.artBadge.textContent = '이 곡은 재생할 수 없어요 · 다음 곡으로';
    setTimeout(() => next(true), 700);
  }

  async function playSong(id, opts = {}) {
    const song = byId(id);
    if (!song) return;
    state.currentId = id;
    showNow(song);
    if (idxInQueue(id) < 0) rebuildQueue();
    markActive();
    try {
      const p = await ensurePlayer();
      if (opts.fromStart !== false) p.loadVideoById({ videoId: id });
      else p.playVideo();
      applyVolume();
    } catch (err) {
      nudgeTap();
    }
  }

  function togglePlay() {
    document.body.classList.remove('needs-tap');
    if (!state.currentId) {
      if (!state.queue.length) rebuildQueue();
      if (state.queue.length) playSong(state.queue[0].id);
      return;
    }
    if (!state.player) { playSong(state.currentId, { fromStart: false }); return; }
    const YT = window.YT;
    const st = state.player.getPlayerState ? state.player.getPlayerState() : -1;
    if (st === -1 || st === YT.PlayerState.CUED || st === YT.PlayerState.ENDED) { playSong(state.currentId, { fromStart: false }); return; }
    if (st === YT.PlayerState.PLAYING) state.player.pauseVideo();
    else state.player.playVideo();
  }

  function next(auto = false) {
    if (!state.queue.length) rebuildQueue();
    if (!state.queue.length) return;
    const idx = idxInQueue(state.currentId);
    let pool = state.queue.filter((s) => !state.broken.has(s.id));
    if (!pool.length) { state.broken.clear(); pool = state.queue; }
    let target;
    if (state.shuffle && pool.length > 1) {
      const others = pool.filter((s) => s.id !== state.currentId);
      target = others[Math.floor(Math.random() * others.length)];
    } else if (idx < 0) {
      target = pool[0];
    } else {
      for (let i = 1; i <= state.queue.length; i++) {
        const cand = state.queue[(idx + i) % state.queue.length];
        if (!state.broken.has(cand.id)) { target = cand; break; }
      }
      if (!target) target = state.queue[0];
    }
    if (target) playSong(target.id);
  }

  function prev() {
    if (!state.currentId) return;
    if (state.player && state.player.getCurrentTime && state.player.getCurrentTime() > 3) {
      state.player.seekTo(0, true); return;
    }
    if (!state.queue.length) rebuildQueue();
    const idx = idxInQueue(state.currentId);
    const pool = state.queue.filter((s) => !state.broken.has(s.id));
    if (!pool.length) return;
    let target;
    if (state.shuffle && pool.length > 1) {
      const others = pool.filter((s) => s.id !== state.currentId);
      target = others[Math.floor(Math.random() * others.length)];
    } else if (idx <= 0) {
      target = pool[pool.length - 1];
    } else {
      for (let i = 1; i <= state.queue.length; i++) {
        const cand = state.queue[(idx - i + state.queue.length) % state.queue.length];
        if (!state.broken.has(cand.id)) { target = cand; break; }
      }
    }
    if (target) playSong(target.id);
  }

  /* ── progress ── */
  function tick() {
    if (!state.player || !state.player.getDuration) return;
    const dur = state.player.getDuration() || 0;
    const cur = state.player.getCurrentTime() || 0;
    const ratio = dur ? Math.min(1, cur / dur) : 0;
    el.fill.style.width = `${ratio * 100}%`;
    el.knob.style.left = `${ratio * 100}%`;
    el.curTime.textContent = fmt(cur);
    el.durTime.textContent = fmt(dur);
    el.progress.setAttribute('aria-valuenow', String(Math.round(ratio * 100)));
  }
  setInterval(() => { if (state.playing) tick(); }, 500);

  function seekToRatio(clientX) {
    const rect = el.progress.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    el.fill.style.width = `${ratio * 100}%`;
    el.knob.style.left = `${ratio * 100}%`;
    if (state.player && state.player.getDuration) {
      const dur = state.player.getDuration() || 0;
      if (dur) { state.player.seekTo(ratio * dur, true); el.curTime.textContent = fmt(ratio * dur); }
    }
  }
  let dragging = false;
  el.progress.addEventListener('pointerdown', (e) => {
    dragging = true; el.progress.classList.add('dragging');
    el.progress.setPointerCapture?.(e.pointerId);
    seekToRatio(e.clientX);
  });
  el.progress.addEventListener('pointermove', (e) => { if (dragging) seekToRatio(e.clientX); });
  const endDrag = () => { dragging = false; el.progress.classList.remove('dragging'); };
  el.progress.addEventListener('pointerup', endDrag);
  el.progress.addEventListener('pointercancel', endDrag);
  el.progress.addEventListener('keydown', (e) => {
    if (!state.player || !state.player.getDuration) return;
    const dur = state.player.getDuration() || 0;
    if (e.key === 'ArrowRight') { e.preventDefault(); state.player.seekTo(Math.min(dur, state.player.getCurrentTime() + 5), true); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); state.player.seekTo(Math.max(0, state.player.getCurrentTime() - 5), true); }
  });

  /* ── 바로듣기 링크 ── */
  const norm = (v) => String(v || '').toLowerCase().replace(/[\s()（）·\-_]/g, '');
  function findMemberParam(v) {
    const k = norm(v);
    if (!k) return null;
    return state.members.find((m) => norm(m.id) === k || norm(m.name) === k) || null;
  }
  function readDeepLink() {
    const p = new URLSearchParams(location.search);
    const fmtParam = p.get('theme');
    if (fmtParam && THEME_META[fmtParam]) state.theme = fmtParam;
    if (fmtParam === 'light' || fmtParam === 'dark') setTheme(fmtParam);
    const modeParam = p.get('mode');
    if (modeParam === 'light' || modeParam === 'dark') setTheme(modeParam);

    let label = '';
    const mParam = p.get('member') || p.get('m');
    const mem = mParam ? findMemberParam(mParam) : null;
    if (mem) { state.member = mem.id; label = mem.name; }

    const qParam = p.get('q');
    if (qParam) {
      state.q = qParam.trim().toLowerCase();
      el.search.value = qParam.trim();
      el.clearSearch.hidden = !el.search.value;
      label = label || `“${qParam.trim()}” 검색`;
    }

    const sParam = p.get('song');
    let target = null;
    if (sParam) {
      const key = norm(sParam);
      target = byId(sParam) ||
        state.songs.find((s) => norm(s.title) === key) ||
        state.songs.find((s) => norm(`${s.title}${s.artist}`) === key) ||
        state.songs.find((s) => norm(s.title).includes(key)) ||
        null;
      if (target) label = target.title;
    }

    if (label) {
      state.deepLink = true;
      if (!target) rebuildQueue();
      const first = target || state.queue[0];
      if (first) {
        state.currentId = first.id;
        showNow(first);
        markActive(false);
        el.deeplinkText.textContent = target
          ? `${target.title} 바로 듣기`
          : (mem ? `${mem.name} · 대표곡부터 바로 듣기` : `${label} 바로 듣기`);
        el.deeplinkBar.hidden = false;
      }
      return first;
    }
    return null;
  }
  function clearDeepLink() {
    state.member = 'all';
    state.theme = 'all';
    state.q = '';
    el.search.value = '';
    el.clearSearch.hidden = true;
    el.deeplinkBar.hidden = true;
    state.deepLink = false;
    syncChips();
    rebuildQueue();
    renderList();
    markActive(false);
    const url = new URL(location.href);
    ['member', 'm', 'q', 'song'].forEach((k) => url.searchParams.delete(k));
    history.replaceState(null, '', url.pathname + url.search + url.hash);
  }
  function tryAutoplay(first) {
    if (!first) return;
    state.quietScroll = true;
    playSong(first.id).then(() => {
      setTimeout(() => {
        state.quietScroll = false;
        const YT = window.YT;
        if (!YT || !state.player || !state.player.getPlayerState) { nudgeTap(); return; }
        const st = state.player.getPlayerState();
        if (st !== YT.PlayerState.PLAYING && st !== YT.PlayerState.BUFFERING) nudgeTap();
      }, 1600);
    });
    setTimeout(() => { state.quietScroll = false; }, 2600);
  }

  /* ── events ── */
  el.playBtn.addEventListener('click', togglePlay);
  el.artPlay.addEventListener('click', () => { document.body.classList.remove('needs-tap'); togglePlay(); });
  el.nextBtn.addEventListener('click', () => next(false));
  el.prevBtn.addEventListener('click', prev);
  el.miniPlay.addEventListener('click', togglePlay);
  el.miniNext.addEventListener('click', () => next(false));
  el.deeplinkClear.addEventListener('click', clearDeepLink);

  el.shuffleBtn.addEventListener('click', () => {
    state.shuffle = !state.shuffle;
    el.shuffleBtn.setAttribute('aria-pressed', String(state.shuffle));
    el.shuffleBtn.title = state.shuffle ? '셔플 켜짐' : '셔플 꺼짐';
  });

  el.videoBtn.addEventListener('click', () => {
    const show = !el.videoShell.classList.contains('show');
    el.videoShell.classList.toggle('show', show);
    el.videoBtn.setAttribute('aria-pressed', String(show));
    if (show && !state.currentId && state.queue.length) playSong(state.queue[0].id);
  });
  el.videoClose.addEventListener('click', () => {
    el.videoShell.classList.remove('show');
    el.videoBtn.setAttribute('aria-pressed', 'false');
  });

  el.volume.addEventListener('input', () => {
    const v = Number(el.volume.value);
    storeVolume(v);
    const p = state.player;
    if (!p || !p.setVolume) return;
    p.setVolume(v);
    if (v > 0) p.unMute?.();
    else p.mute?.();
  });
  function syncVolumeUI(v) {
    state.lastVolume = v; state.muted = v === 0;
    el.muteBtn.textContent = state.muted ? '🔇' : (v < 45 ? '🔉' : '🔊');
  }
  function storeVolume(v) {
    syncVolumeUI(v);
    saveVolume(v);
  }
  el.muteBtn.addEventListener('click', () => {
    if (state.muted) {
      const v = state.lastVolume || DEFAULT_VOLUME;
      el.volume.value = v;
      storeVolume(v);
      state.player?.unMute?.();
      state.player?.setVolume?.(v);
    } else {
      state.muted = true;
      el.muteBtn.textContent = '🔇';
      state.player?.mute?.();
    }
  });

  el.themeChips.addEventListener('click', (e) => {
    const btn = e.target.closest('.chip'); if (!btn) return;
    state.theme = btn.dataset.theme;
    syncChips(); rebuildQueue(); renderList(); markActive(false);
  });

  el.memberChips.addEventListener('click', (e) => {
    const btn = e.target.closest('.chip'); if (!btn) return;
    state.member = btn.dataset.member;
    syncChips(); rebuildQueue(); renderList(); markActive(false);
  });

  let searchTimer = null;
  el.search.addEventListener('input', () => {
    el.clearSearch.hidden = !el.search.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.q = el.search.value.trim().toLowerCase();
      rebuildQueue(); renderList(); markActive(false);
    }, 120);
  });
  el.clearSearch.addEventListener('click', () => {
    el.search.value = ''; state.q = ''; el.clearSearch.hidden = true;
    rebuildQueue(); renderList(); markActive(false); el.search.focus();
  });

  el.songList.addEventListener('click', (e) => {
    const li = e.target.closest('.song'); if (!li) return;
    playSong(li.dataset.id);
  });
  el.songList.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const li = e.target.closest('.song'); if (!li) return;
    e.preventDefault(); playSong(li.dataset.id);
  });

  el.shufflePlay.addEventListener('click', () => {
    if (!state.queue.length) rebuildQueue();
    if (!state.queue.length) return;
    state.shuffle = true;
    el.shuffleBtn.setAttribute('aria-pressed', 'true');
    const pool = state.queue.filter((s) => !state.broken.has(s.id));
    const pick = pool[Math.floor(Math.random() * pool.length)] || state.queue[0];
    playSong(pick.id);
  });

  document.addEventListener('keydown', (e) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '');
    if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'Escape') {
      if (!el.favSheet.hidden) closeFav();
      return;
    }
    if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); next(false); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); }
    else if (e.key.toLowerCase() === 's') { el.shuffleBtn.click(); }
  });

  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });

  el.themeToggle.addEventListener('click', () => setTheme(mode() === 'light' ? 'dark' : 'light'));
  el.favBtn.addEventListener('click', openFav);
  el.favClose.addEventListener('click', closeFav);
  el.favBackdrop.addEventListener('click', closeFav);
  el.favGrid.addEventListener('click', (e) => {
    const b = e.target.closest('.fav-chip'); if (!b) return;
    setFav(b.dataset.fav);
  });

  /* ── 미니 플레이어 (모바일에서 플레이어가 화면 밖으로 나가면) ── */
  let miniOn = false;
  function setMini(on) {
    if (on === miniOn) return;
    miniOn = on;
    el.mini.hidden = !on;
    document.body.classList.toggle('has-mini', on);
  }
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      const e = entries[0];
      const mobile = window.matchMedia('(max-width: 959px)').matches;
      setMini(mobile && !e.isIntersecting && !!state.currentId);
    }, { threshold: 0 });
    io.observe(el.playerCard);
    window.addEventListener('scroll', () => {
      if (window.matchMedia('(max-width: 959px)').matches && state.currentId) {
        setMini(el.playerCard.getBoundingClientRect().bottom < 0);
      } else setMini(false);
    }, { passive: true });
  }

  /* ── boot ── */
  document.body.classList.add('paused');
  syncVolumeUI(readVolume());
  el.volume.value = String(state.lastVolume);
  el.themeToggle.setAttribute('aria-pressed', String(mode() === 'light'));
  el.themeToggle.title = mode() === 'light' ? '라이트 테마 켜짐 · 다크로 바꾸기' : '다크 테마 켜짐 · 라이트로 바꾸기';

  fetch('songs.json', { cache: 'no-cache' })
    .then((r) => { if (!r.ok) throw new Error('songs.json ' + r.status); return r.json(); })
    .then((data) => {
      state.members = Array.isArray(data.members) ? data.members : [];
      state.songs = (data.songs || []).filter((s) => s && s.id);
      state.songs.forEach((s) => { if (!Array.isArray(s.memberIds)) s.memberIds = []; });
      renderMemberChips();
      renderFavGrid();

      const favParam = new URLSearchParams(location.search).get('fav');
      if (favParam) {
        const m = findMemberParam(favParam);
        setFav(m ? m.id : 'base');
      } else {
        applyFavPalette();
      }

      const first = readDeepLink();
      if (!first) {
        rebuildQueue();
        renderList();
        const members = new Set();
        state.songs.forEach((s) => (s.memberIds || []).forEach((m) => members.add(m)));
        el.statLine.textContent = `${state.songs.length}곡 · ${members.size}명 · 테마 ${Object.keys(THEME_META).length}가지`;
        if (data.updated) el.buildDate.textContent = data.updated;
        showNow(null);
        if (state.songs[0]) {
          state.currentId = state.songs[0].id;
          showNow(state.songs[0]);
          el.artBadge.textContent = '대기 중';
          markActive(false);
        }
      } else {
        rebuildQueue();
        renderList();
        const members = new Set();
        state.songs.forEach((s) => (s.memberIds || []).forEach((m) => members.add(m)));
        el.statLine.textContent = `${state.songs.length}곡 · ${members.size}명 · 테마 ${Object.keys(THEME_META).length}가지`;
        if (data.updated) el.buildDate.textContent = data.updated;
        markActive(false);
        el.artBadge.textContent = '▶ 바로 재생';
        tryAutoplay(first);
      }
      syncChips();

      ensurePlayer().then(() => { applyVolume(); }).catch(() => { if (!state.deepLink) el.artBadge.textContent = '플레이어 준비 실패 · 새로고침 해 주세요'; });
    })
    .catch((err) => {
      el.statLine.textContent = '곡 목록을 불러오지 못했어요';
      el.empty.hidden = false;
      el.empty.textContent = '곡 목록(songs.json)을 불러오지 못했어요. 새로고침해 주세요 🐣';
      console.error(err);
    });
})();
