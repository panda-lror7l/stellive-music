/* ─────────────────────────────────────────────
   STELLIVE 테마별 플레이어 — app.js
   YouTube IFrame Player API 기반, 서버 없이 동작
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
  const MEMBER_ORDER = [
    '아라하시 타비', '아오쿠모 린', '시라유키 히나', '아카네 리제', '네네코 마시로',
    '하나코 나나', '텐코 시부키', '사키하네 후야', '유즈하 리코', '아야츠노 유니',
    '시즈키 토아', '하나요 히요리', '코가네 랑', '토키노 메리', '스텔라이브'
  ];
  const MEMBER_LABEL = { '스텔라이브': '⭐ STELLIVE 전체' };
  const THEME_LABEL_HINT = {
    all: '전체', original: '오리지널곡만', cover: '커버곡만',
    group: '단체·듀엣곡만', hype: '신나는 곡만', night: '새벽 감성만'
  };

  const $ = (sel) => document.querySelector(sel);
  const el = {
    statLine: $('#statLine'), art: $('#art'), artBadge: $('#artBadge'),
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
    shufflePlay: $('#shufflePlay'), buildDate: $('#buildDate')
  };

  const state = {
    songs: [],
    theme: 'all',
    member: 'all',
    q: '',
    queue: [],
    currentId: null,
    shuffle: false,
    player: null,
    ready: false,
    started: false,
    playing: false,
    lastVolume: 80,
    muted: false,
    broken: new Set()
  };

  /* ── helpers ── */
  const fmt = (s) => {
    if (!isFinite(s) || s < 0) s = 0;
    const m = Math.floor(s / 60), sec = Math.floor(s % 60);
    return `${m}:${String(sec).padStart(2, '0')}`;
  };
  const thumb = (id, q) => `https://i.ytimg.com/vi/${id}/${q || 'hqdefault'}.jpg`;
  const byId = (id) => state.songs.find((s) => s.id === id);
  const idxInQueue = (id) => state.queue.findIndex((s) => s.id === id);

  /* ── filtering ── */
  function passes(song) {
    if (state.theme !== 'all' && !song.themes.includes(state.theme)) return false;
    if (state.member !== 'all' && !song.members.includes(state.member)) return false;
    if (state.q) {
      const hay = `${song.title} ${song.artist} ${song.orig} ${(song.members || []).join(' ')}`.toLowerCase();
      if (!hay.includes(state.q)) return false;
    }
    return true;
  }
  function rebuildQueue() {
    state.queue = state.songs.filter(passes);
    return state.queue;
  }

  /* ── render ── */
  function renderMemberChips() {
    const counts = new Map();
    state.songs.forEach((s) => s.members.forEach((m) => counts.set(m, (counts.get(m) || 0) + 1)));
    const names = [...counts.keys()].sort((a, b) => {
      const ia = MEMBER_ORDER.indexOf(a), ib = MEMBER_ORDER.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
    el.memberChips.innerHTML = '';
    const all = document.createElement('button');
    all.type = 'button'; all.className = 'chip active'; all.dataset.member = 'all';
    all.textContent = '전체';
    el.memberChips.appendChild(all);
    names.forEach((m) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'chip'; b.dataset.member = m;
      b.textContent = MEMBER_LABEL[m] || `${m} ${counts.get(m)}`;
      el.memberChips.appendChild(b);
    });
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

      const tags = song.themes
        .filter((t) => THEME_META[t])
        .slice(0, 2)
        .map((t) => `<span class="tag ${THEME_META[t].cls}">${THEME_META[t].icon} ${THEME_META[t].label}</span>`)
        .join('');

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
        <div class="song-tags">${tags}</div>`;
      frag.appendChild(li);
    });
    el.songList.appendChild(frag);
  }
  const esc = (str) => String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function markActive(scroll = true) {
    [...el.songList.children].forEach((li) => {
      const on = li.dataset.id === state.currentId;
      li.classList.toggle('active', on);
      if (on && scroll && !li.contains(document.activeElement)) {
        // keep scroll sane without yanking focus
        const r = li.getBoundingClientRect();
        if (r.top < 0 || r.bottom > window.innerHeight) li.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    });
  }

  /* ── now playing UI ── */
  function showNow(song) {
    if (!song) {
      el.nowTitle.textContent = '곡을 골라 주세요';
      el.nowArtist.textContent = '아래 목록에서 아무 곡이나 눌러 보세요';
      el.nowOrig.textContent = '';
      el.ytLink.setAttribute('aria-disabled', 'true');
      return;
    }
    el.art.src = thumb(song.id, 'hqdefault');
    el.art.alt = `${song.title} 썸네일`;
    el.art.classList.remove('dim');
    el.nowTitle.textContent = song.title;
    el.nowArtist.textContent = song.artist;
    el.nowOrig.textContent = song.orig || '';
    el.ytLink.href = `https://www.youtube.com/watch?v=${song.id}`;
    el.ytLink.removeAttribute('aria-disabled');
    el.ytLink.textContent = '유튜브 원곡 보러가기 ↗';
    document.title = `${song.title} · ${song.artist} — STELLIVE 테마별 플레이어`;
  }
  function setPlaying(on) {
    state.playing = on;
    document.body.classList.toggle('playing', on);
    document.body.classList.toggle('paused', !on);
    el.playBtn.setAttribute('aria-label', on ? '일시정지' : '재생');
    el.artBadge.textContent = on ? '● 재생 중' : (state.currentId ? '일시정지' : '대기 중');
    el.artBadge.classList.toggle('live', on);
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
          onReady: () => { state.ready = true; resolve(p); },
          onStateChange: onStateChange,
          onError: onError
        }
      });
      state.player = p;
    }));
  }

  function onStateChange(e) {
    const YT = window.YT;
    if (e.data === YT.PlayerState.PLAYING) { setPlaying(true); tick(); }
    else if (e.data === YT.PlayerState.PAUSED) setPlaying(false);
    else if (e.data === YT.PlayerState.ENDED) { next(true); }
    else if (e.data === YT.PlayerState.BUFFERING) { el.artBadge.textContent = '● 불러오는 중'; }
  }
  function onError(e) {
    // 2,5,100,101,150 → 재생 불가: 다음 곡으로
    if (state.currentId) state.broken.add(state.currentId);
    setPlaying(false);
    el.artBadge.textContent = '이 곡은 재생할 수 없어요 · 다음 곡으로';
    setTimeout(() => next(true), 600);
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
    } catch (err) {
      el.artBadge.textContent = '플레이어를 불러오지 못했어요';
      el.ytLink.setAttribute('aria-disabled', 'false');
    }
  }

  function togglePlay() {
    if (!state.currentId) {
      if (!state.queue.length) rebuildQueue();
      if (state.queue.length) playSong(state.queue[0].id);
      return;
    }
    if (!state.player) { playSong(state.currentId); return; }
    const YT = window.YT;
    const st = state.player.getPlayerState ? state.player.getPlayerState() : -1;
    // 아직 아무 영상도 올리지 않은 상태(UNSTARTED/CUED)면 지금 곡을 새로 재생
    if (st === -1 || st === YT.PlayerState.CUED || st === YT.PlayerState.ENDED) { playSong(state.currentId); return; }
    if (st === YT.PlayerState.PLAYING) state.player.pauseVideo();
    else state.player.playVideo();
  }

  function next(auto = false) {
    if (!state.queue.length) rebuildQueue();
    if (!state.queue.length) return;
    let idx = idxInQueue(state.currentId);
    let pool = state.queue.filter((s) => !state.broken.has(s.id));
    if (!pool.length) { state.broken.clear(); pool = state.queue; }
    let target;
    if (state.shuffle && pool.length > 1) {
      const others = pool.filter((s) => s.id !== state.currentId);
      target = others[Math.floor(Math.random() * others.length)];
    } else if (idx < 0) {
      target = pool[0];
    } else {
      // 필터된 목록 기준 다음 곡 (끝이면 처음으로)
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
  el.progress.addEventListener('pointerup', () => { dragging = false; el.progress.classList.remove('dragging'); });
  el.progress.addEventListener('pointercancel', () => { dragging = false; el.progress.classList.remove('dragging'); });
  el.progress.addEventListener('keydown', (e) => {
    if (!state.player || !state.player.getDuration) return;
    const dur = state.player.getDuration() || 0;
    if (e.key === 'ArrowRight') { e.preventDefault(); state.player.seekTo(Math.min(dur, state.player.getCurrentTime() + 5), true); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); state.player.seekTo(Math.max(0, state.player.getCurrentTime() - 5), true); }
  });

  /* ── events ── */
  el.playBtn.addEventListener('click', togglePlay);
  el.nextBtn.addEventListener('click', () => next(false));
  el.prevBtn.addEventListener('click', prev);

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
    if (state.player && state.player.setVolume) state.player.setVolume(v);
    state.muted = v === 0;
    el.muteBtn.textContent = state.muted ? '🔇' : (v < 45 ? '🔉' : '🔊');
  });
  function storeVolume(v) {
    state.lastVolume = v; state.muted = v === 0;
    el.muteBtn.textContent = state.muted ? '🔇' : (v < 45 ? '🔉' : '🔊');
  }
  el.muteBtn.addEventListener('click', () => {
    if (!state.player) return;
    if (state.muted) {
      const v = state.lastVolume || 80;
      el.volume.value = v; storeVolume(v);
      state.player.unMute?.(); state.player.setVolume?.(v);
    } else {
      state.lastVolume = Number(el.volume.value) || 80;
      state.player.mute?.(); state.muted = true; el.muteBtn.textContent = '🔇';
    }
  });

  el.themeChips.addEventListener('click', (e) => {
    const btn = e.target.closest('.chip'); if (!btn) return;
    state.theme = btn.dataset.theme;
    [...el.themeChips.children].forEach((c) => c.classList.toggle('active', c === btn));
    el.themeHint.textContent = THEME_LABEL_HINT[state.theme] || '전체';
    rebuildQueue(); renderList(); markActive();
  });

  el.memberChips.addEventListener('click', (e) => {
    const btn = e.target.closest('.chip'); if (!btn) return;
    state.member = btn.dataset.member;
    [...el.memberChips.children].forEach((c) => c.classList.toggle('active', c === btn));
    el.memberHint.textContent = state.member === 'all' ? '전체' : (MEMBER_LABEL[state.member] || state.member);
    rebuildQueue(); renderList(); markActive();
  });

  let searchTimer = null;
  el.search.addEventListener('input', () => {
    el.clearSearch.hidden = !el.search.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.q = el.search.value.trim().toLowerCase();
      rebuildQueue(); renderList(); markActive();
    }, 120);
  });
  el.clearSearch.addEventListener('click', () => {
    el.search.value = ''; state.q = ''; el.clearSearch.hidden = true;
    rebuildQueue(); renderList(); markActive(); el.search.focus();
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
    if (e.code === 'Space') { e.preventDefault(); togglePlay(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); next(false); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); }
    else if (e.key.toLowerCase() === 's') { el.shuffleBtn.click(); }
  });

  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });

  /* ── boot ── */
  fetch('songs.json', { cache: 'no-cache' })
    .then((r) => { if (!r.ok) throw new Error('songs.json ' + r.status); return r.json(); })
    .then((data) => {
      state.songs = (data.songs || []).filter((s) => s && s.id);
      rebuildQueue();
      renderMemberChips();
      renderList();
      const members = new Set(); state.songs.forEach((s) => s.members.forEach((m) => members.add(m)));
      el.statLine.textContent = `${state.songs.length}곡 · ${members.size}명 · 테마 ${Object.keys(THEME_META).length}가지`;
      if (data.updated) el.buildDate.textContent = data.updated;
      showNow(null);
      // 첫 곡을 미리 선택해 두고, 재생은 사용자가 누를 때 시작
      if (state.songs[0]) {
        state.currentId = state.songs[0].id;
        showNow(state.songs[0]);
        el.artBadge.textContent = '대기 중';
        markActive(false);
      }
      // 플레이어 API는 미리 준비해 두되 영상은 로드하지 않음
      ensurePlayer().then((p) => {
        if (p && p.setVolume) p.setVolume(Number(el.volume.value) || 80);
      }).catch(() => { el.artBadge.textContent = '플레이어 준비 실패 · 새로고침 해 주세요'; });
    })
    .catch((err) => {
      el.statLine.textContent = '곡 목록을 불러오지 못했어요';
      el.empty.hidden = false;
      el.empty.textContent = '곡 목록(songs.json)을 불러오지 못했어요. 새로고침해 주세요 🐣';
      console.error(err);
    });
})();
