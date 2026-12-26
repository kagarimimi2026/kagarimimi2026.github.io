(function () {
  if ('scrollRestoration' in history) {
    history.scrollRestoration = 'manual';
  }
  window.scrollTo(0, 0);
  window.addEventListener('load', () => window.scrollTo(0, 0));
  window.addEventListener('pageshow', () => window.scrollTo(0, 0));

  const root = document.documentElement;
  const themeToggle = document.getElementById('theme-toggle');
  const themeLabel = document.getElementById('theme-label');
  const menuToggle = document.getElementById('menu-toggle');
  const siteNav = document.getElementById('site-nav');
  const navLinks = Array.from(document.querySelectorAll('.nav-link'));
  const sections = Array.from(document.querySelectorAll('main section[id]'));

  const STORAGE_KEY = 'mimi-laputa-theme';

  function getInitialTheme() {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'day' || saved === 'night') return saved;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'night' : 'day';
  }

  function applyTheme(theme) {
    root.setAttribute('data-theme', theme);
    const isNight = theme === 'night';
    if (themeToggle) {
      themeToggle.setAttribute('aria-pressed', String(isNight));
      themeToggle.setAttribute('aria-label', isNight ? 'Switch to day mode' : 'Switch to night mode');
    }
    if (themeLabel) {
      themeLabel.textContent = isNight ? 'Night' : 'Day';
    }
  }

  applyTheme(getInitialTheme());

  if (themeToggle) {
    themeToggle.addEventListener('click', () => {
      const next = root.getAttribute('data-theme') === 'night' ? 'day' : 'night';
      localStorage.setItem(STORAGE_KEY, next);
      applyTheme(next);
    });
  }

  if (menuToggle && siteNav) {
    menuToggle.addEventListener('click', () => {
      const isOpen = siteNav.classList.toggle('open');
      menuToggle.setAttribute('aria-expanded', String(isOpen));
    });

    navLinks.forEach((link) => {
      link.addEventListener('click', () => {
        siteNav.classList.remove('open');
        menuToggle.setAttribute('aria-expanded', 'false');
      });
    });
  }

  if ('IntersectionObserver' in window && sections.length) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const id = entry.target.getAttribute('id');
            navLinks.forEach((link) => {
              link.classList.toggle('active', link.getAttribute('data-section') === id);
            });
          }
        });
      },
      { rootMargin: '-30% 0px -60% 0px' }
    );

    sections.forEach((section) => observer.observe(section));
  }

  /* ---------- Discord Listening Status via Lanyard (Real-Time WebSocket) ---------- */
  const DISCORD_USER_ID = '1555324700664528937';
  const listeningEl = document.getElementById('listening-status');

  function renderDefaultListening() {
    if (!listeningEl) return;
    listeningEl.textContent = '';
    listeningEl.append('Azumi Inoue\u2019s ');
    const em = document.createElement('em');
    em.textContent = 'Carrying You';
    listeningEl.append(em);
  }

  function renderTrack(title, artist, url) {
    if (!listeningEl) return;
    listeningEl.textContent = '';

    const titleNode = document.createElement('em');
    titleNode.textContent = title;

    if (url) {
      const link = document.createElement('a');
      link.href = url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.append(titleNode);
      listeningEl.append(link);
    } else {
      listeningEl.append(titleNode);
    }

    if (artist) {
      listeningEl.append(` \u2014 ${artist}`);
    }
  }

  function applyPresence(data) {
    if (!data) {
      renderDefaultListening();
      return;
    }

    if (data.listening_to_spotify && data.spotify && data.spotify.song) {
      const artist = data.spotify.artist
        ? data.spotify.artist.replace(/;\s*/g, ', ')
        : '';
      const url = data.spotify.track_id
        ? `https://open.spotify.com/track/${data.spotify.track_id}`
        : null;
      renderTrack(data.spotify.song, artist, url);
      return;
    }

    const listeningActivity = Array.isArray(data.activities)
      ? data.activities.find((a) => a.type === 2)
      : null;

    if (listeningActivity) {
      const title = listeningActivity.details || listeningActivity.name;
      const artist = listeningActivity.state
        ? listeningActivity.state.replace(/;\s*/g, ', ')
        : '';
      if (title) {
        renderTrack(title, artist, null);
        return;
      }
    }

    renderDefaultListening();
  }

  function connectLanyardSocket() {
    if (!listeningEl || !DISCORD_USER_ID) return;

    let socket = null;
    let heartbeatTimer = null;
    let reconnectTimer = null;

    function clearTimers() {
      if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    }

    function connect() {
      clearTimers();
      try {
        socket = new WebSocket('wss://api.lanyard.rest/socket');
      } catch {
        return;
      }

      socket.addEventListener('message', (event) => {
        let msg;
        try {
          msg = JSON.parse(event.data);
        } catch {
          return;
        }

        if (msg.op === 1 && msg.d && msg.d.heartbeat_interval) {
          socket.send(
            JSON.stringify({
              op: 2,
              d: { subscribe_to_id: DISCORD_USER_ID },
            })
          );
          heartbeatTimer = setInterval(() => {
            if (socket && socket.readyState === WebSocket.OPEN) {
              socket.send(JSON.stringify({ op: 3 }));
            }
          }, msg.d.heartbeat_interval);
        } else if (msg.op === 0 && (msg.t === 'INIT_STATE' || msg.t === 'PRESENCE_UPDATE')) {
          applyPresence(msg.d);
        }
      });

      socket.addEventListener('close', () => {
        clearTimers();
        reconnectTimer = setTimeout(connect, 5000);
      });

      socket.addEventListener('error', () => {
        if (socket) socket.close();
      });
    }

    connect();
  }

  connectLanyardSocket();

  /* ---------- Entry Gate & Background Soundtrack via Web Audio API ---------- */
  const entryGate = document.getElementById('entry-gate');
  const musicToggle = document.getElementById('music-toggle');
  const musicLabel = document.getElementById('music-label');

  if (musicToggle && musicLabel) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const audioDataPromise = fetch('assets/carrying-you.mp3')
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .catch(() => null);

    let audioCtx = null;
    let gainNode = null;
    let audioBuffer = null;
    let sourceNode = null;
    let isPlaying = false;
    let isStarting = false;
    let hasFinished = false;
    let userPaused = false;
    let pausedByBlur = false;
    let hasEntered = !entryGate;

    function syncMusicUI() {
      musicLabel.textContent = isPlaying ? 'Pause' : 'Play';
      musicToggle.setAttribute('aria-pressed', String(isPlaying));
      musicToggle.setAttribute(
        'aria-label',
        isPlaying ? 'Pause background music' : 'Play background music'
      );
    }

    function ensureContext() {
      if (!audioCtx && AudioCtx) {
        audioCtx = new AudioCtx();
        gainNode = audioCtx.createGain();
        gainNode.gain.value = 0.35;
        gainNode.connect(audioCtx.destination);
      }
      return audioCtx;
    }

    async function startMusic() {
      if (isPlaying || isStarting) return;
      const ctx = ensureContext();
      if (!ctx) return;

      if (sourceNode && !hasFinished) {
        await ctx.resume();
        isPlaying = true;
        syncMusicUI();
        return;
      }

      isStarting = true;
      try {
        if (!audioBuffer) {
          const raw = await audioDataPromise;
          if (!raw) return;
          audioBuffer = await ctx.decodeAudioData(raw.slice(0));
        }

        if (userPaused) return;
        if (document.hidden || !document.hasFocus()) {
          pausedByBlur = true;
          return;
        }

        const src = ctx.createBufferSource();
        src.buffer = audioBuffer;
        src.loop = false;
        src.connect(gainNode);
        src.onended = () => {
          if (sourceNode === src) {
            sourceNode = null;
            isPlaying = false;
            hasFinished = true;
            pausedByBlur = false;
            syncMusicUI();
          }
        };

        if (ctx.state === 'suspended') {
          await ctx.resume();
        }

        sourceNode = src;
        hasFinished = false;
        src.start(0);
        isPlaying = true;
      } catch {
        isPlaying = false;
      } finally {
        isStarting = false;
        syncMusicUI();
      }
    }

    function pauseMusic() {
      if (audioCtx && audioCtx.state === 'running') {
        audioCtx.suspend().catch(() => {});
      }
      isPlaying = false;
      syncMusicUI();
    }

    function enterSite() {
      if (hasEntered) return;
      hasEntered = true;
      userPaused = false;
      pausedByBlur = false;

      ensureContext();
      startMusic();

      if (entryGate) {
        window.scrollTo(0, 0);
        entryGate.classList.add('is-hidden');
        document.body.classList.remove('is-locked');
        window.setTimeout(() => {
          entryGate.remove();
        }, 600);
      }
    }

    if (entryGate) {
      entryGate.addEventListener('click', enterSite);
      entryGate.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          enterSite();
        }
      });
    }

    musicToggle.addEventListener('click', (event) => {
      event.stopPropagation();
      pausedByBlur = false;
      if (isPlaying) {
        userPaused = true;
        pauseMusic();
      } else {
        userPaused = false;
        ensureContext();
        startMusic();
      }
    });

    function handleFocusLoss() {
      if (isPlaying) {
        pausedByBlur = true;
        pauseMusic();
      }
    }

    function handleFocusGain() {
      if (hasEntered && pausedByBlur && !userPaused && !document.hidden && document.hasFocus()) {
        pausedByBlur = false;
        startMusic();
      }
    }

    window.addEventListener('blur', handleFocusLoss);
    window.addEventListener('focus', handleFocusGain);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        handleFocusLoss();
      } else {
        handleFocusGain();
      }
    });

    syncMusicUI();
  }
})();
