(() => {
  if (window.__uitNoClassConfettiInitialized) return;
  window.__uitNoClassConfettiInitialized = true;

  const STORAGE_KEY = 'uit_cfg_fun_no_class_confetti';
  const TITLEBAR_HEIGHT = 36;
  const SIDEBAR_WIDTH = 268;
  const SIDEBAR_WIDTH_ICON = 60;
  const MAX_PARTICLES = 260;
  const CLICK_COOLDOWN_MS = 240;

  const CONFETTI_COLORS = [
    '#4D8DFF',
    '#2DC38E',
    '#FFC93C',
    '#EC6AA8',
    '#B06BFF',
    '#26C6DA',
    '#F58A4B',
    '#FF7EB6'
  ];

  let canvasEl = null;
  let ctx = null;
  let viewWidth = 0;
  let viewHeight = 0;
  let dpr = 1;
  let particles = [];
  let rafId = null;
  let lastFrameTime = 0;
  let lastClickBurstAt = 0;

  let lastCelebratedTrangChuKey = '';
  let lastCelebratedTkbWeekKey = '';
  let activeBurstContext = 'page'; // 'page' | 'preview'
  let curtainWaitTimer = null;
  let modalCloseBurstTimer = null;
  let pendingBurstAfterModal = false;

  const isEnabled = () => {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === '1') return true;
    if (stored === '0') return false;
    return Boolean(window.__UIT_DEFAULT_SETTINGS__?.experimental?.funNoClassConfetti);
  };

  const getNormalizedPath = () => {
    const cleaned = (window.location.pathname || '/').replace(/\/+$/, '') || '/';
    return cleaned === '/' ? '/trang-chu' : cleaned;
  };

  const isTrangChuActive = () =>
    getNormalizedPath() === '/trang-chu' &&
    Boolean(document.getElementById('cd-trang-chu-view'));

  const isTkbWeekActive = () => {
    if (getNormalizedPath() !== '/sinh-vien/tkb') return false;
    const view = document.getElementById('cd-tkb-view');
    return Boolean(view && !view.classList.contains('is-dkhp-tab'));
  };

  const getEmptyDayElement = () =>
    document.querySelector('#cd-schedule-content .cd-tkb-empty-day');

  const hasTrangChuEmptyFallback = () => {
    const scheduleEl = document.getElementById('cd-schedule-content');
    if (!scheduleEl) return false;
    if (scheduleEl.querySelector('.cd-tkb-empty-day')) return true;
    const norm = String(scheduleEl.textContent || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd');
    return norm.includes('khong co lich hoc');
  };

  const isBootCurtainCovering = () => {
    const curtain = document.getElementById('cd-boot-curtain');
    if (!curtain) return false;
    if (curtain.style.opacity === '0') return false;
    const computedOpacity = Number.parseFloat(getComputedStyle(curtain).opacity);
    return Number.isNaN(computedOpacity) ? true : computedOpacity > 0.15;
  };

  const isModalCovering = () => {
    if (document.documentElement?.classList.contains('uit-config-modal-open')) return true;
    const cfgOverlay = document.getElementById('cd-config-modal-overlay');
    if (cfgOverlay && !cfgOverlay.hidden) return true;
    const lbOverlay = document.getElementById('cd-grade-lootbox-overlay');
    if (lbOverlay && !lbOverlay.hidden) return true;
    return false;
  };

  const randomRange = (min, max) => min + Math.random() * (max - min);

  const syncEmptyDayInteractiveHint = () => {
    const enabled = isEnabled();
    document.body?.classList.toggle('cd-fun-confetti-enabled', enabled);
    const emptyEl = getEmptyDayElement();
    if (!emptyEl) return;
    if (enabled) {
      emptyEl.setAttribute('title', 'Nhấp để tung hoa ăn mừng');
    } else if (emptyEl.getAttribute('title') === 'Nhấp để tung hoa ăn mừng') {
      emptyEl.removeAttribute('title');
    }
  };

  const resizeCanvas = () => {
    if (!canvasEl || !ctx) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    viewWidth = Math.max(1, window.innerWidth);
    viewHeight = Math.max(1, window.innerHeight - TITLEBAR_HEIGHT);
    canvasEl.width = Math.round(viewWidth * dpr);
    canvasEl.height = Math.round(viewHeight * dpr);
    canvasEl.style.setProperty('width', `${viewWidth}px`, 'important');
    canvasEl.style.setProperty('height', `${viewHeight}px`, 'important');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  const ensureCanvas = () => {
    const host = document.documentElement || document.body;
    if (!host) return false;

    if (!canvasEl || !canvasEl.isConnected) {
      canvasEl = document.getElementById('cd-no-class-confetti-canvas');
      if (!canvasEl) {
        canvasEl = document.createElement('canvas');
        canvasEl.id = 'cd-no-class-confetti-canvas';
        canvasEl.setAttribute('aria-hidden', 'true');
        canvasEl.style.cssText = [
          'display:block !important',
          'position:fixed !important',
          `top:${TITLEBAR_HEIGHT}px !important`,
          'left:0 !important',
          'right:0 !important',
          'bottom:0 !important',
          'margin:0 !important',
          'padding:0 !important',
          'background:transparent !important',
          'border:none !important',
          'opacity:1 !important',
          'visibility:visible !important',
          'pointer-events:none !important',
          'z-index:2147483646 !important'
        ].join(';');
        host.appendChild(canvasEl);
      }
      ctx = canvasEl.getContext('2d');
    }

    if (!ctx) return false;
    // Keep canvas near the end of <html> so it renders above content & modals (below titlebar z-index)
    if (canvasEl.parentElement === host && host.lastElementChild !== canvasEl) {
      host.appendChild(canvasEl);
    }
    resizeCanvas();
    return true;
  };

  const destroyCanvas = () => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    particles = [];
    lastFrameTime = 0;
    if (canvasEl) {
      canvasEl.remove();
      canvasEl = null;
    }
    ctx = null;
  };

  const pickShape = () => {
    const roll = Math.random();
    if (roll < 0.44) return 'petal';
    if (roll < 0.66) return 'blossom';
    return 'ribbon';
  };

  const spawnEmitter = ({
    x,
    y,
    count,
    angleDeg,
    spreadDeg,
    minSpeed,
    maxSpeed,
    minDrag = 0.954,
    maxDrag = 0.969
  }) => {
    const availableSlots = MAX_PARTICLES - particles.length;
    const toCreate = Math.min(count, Math.max(0, availableSlots));
    if (toCreate <= 0) return;

    for (let i = 0; i < toCreate; i += 1) {
      const angleRad =
        ((angleDeg + randomRange(-spreadDeg * 0.5, spreadDeg * 0.5)) * Math.PI) / 180;
      const speed = randomRange(minSpeed, maxSpeed);
      const shape = pickShape();
      const size =
        shape === 'blossom'
          ? randomRange(6.8, 9.8)
          : shape === 'petal'
            ? randomRange(8.4, 12.8)
            : randomRange(8.0, 12.4);

      particles.push({
        x: x + randomRange(-12, 12),
        y: y + randomRange(-10, 10),
        vx: Math.cos(angleRad) * speed,
        vy: Math.sin(angleRad) * speed,
        drag: randomRange(minDrag, maxDrag),
        gravity: shape === 'ribbon' ? randomRange(0.115, 0.155) : randomRange(0.085, 0.125),
        wobble: randomRange(0, Math.PI * 2),
        wobbleSpeed: randomRange(0.055, 0.115),
        swayAmp: randomRange(0.55, 1.45),
        tilt: randomRange(0, Math.PI * 2),
        tiltSpeed: randomRange(0.07, 0.16) * (Math.random() < 0.5 ? -1 : 1),
        rotation: randomRange(0, Math.PI * 2),
        rotationSpeed: randomRange(-0.06, 0.06),
        size,
        shape,
        color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
        ticks: 0,
        totalTicks: randomRange(185, 260)
      });
    }
  };

  const drawPetal = (c, size) => {
    const w = size * 0.64;
    const h = size;
    c.beginPath();
    c.moveTo(0, -h * 0.92);
    c.bezierCurveTo(w * 1.18, -h * 0.55, w * 0.96, h * 0.58, 0, h * 0.95);
    c.bezierCurveTo(-w * 0.96, h * 0.58, -w * 1.18, -h * 0.55, 0, -h * 0.92);
    c.closePath();
    c.fill();
  };

  const drawBlossom = (c, size, color) => {
    const petalDist = size * 0.56;
    const petalRadius = size * 0.45;
    c.fillStyle = color;
    for (let i = 0; i < 5; i += 1) {
      const a = (i * Math.PI * 2) / 5;
      c.beginPath();
      c.arc(
        Math.cos(a) * petalDist,
        Math.sin(a) * petalDist,
        petalRadius,
        0,
        Math.PI * 2
      );
      c.fill();
    }
    c.fillStyle = '#FFF3B0';
    c.beginPath();
    c.arc(0, 0, size * 0.28, 0, Math.PI * 2);
    c.fill();
  };

  const drawRibbon = (c, size) => {
    const w = size * 1.18;
    const h = size * 0.56;
    c.fillRect(-w * 0.5, -h * 0.5, w, h);
  };

  const stepFrame = (now) => {
    if (!ctx || !canvasEl || !isEnabled()) {
      destroyCanvas();
      return;
    }

    if (activeBurstContext !== 'preview' && !isTrangChuActive() && !isTkbWeekActive()) {
      destroyCanvas();
      return;
    }

    const elapsed = lastFrameTime > 0 ? now - lastFrameTime : 16.6667;
    lastFrameTime = now;
    const dt = Math.min(2.2, Math.max(0.25, elapsed / 16.6667));

    ctx.clearRect(0, 0, viewWidth, viewHeight);

    let writeIdx = 0;
    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      const decay = Math.pow(p.drag, dt);
      p.vx *= decay;
      p.vy = p.vy * decay + p.gravity * dt;
      p.wobble += p.wobbleSpeed * dt;
      p.tilt += p.tiltSpeed * dt;
      p.rotation += p.rotationSpeed * dt;
      p.x += (p.vx + Math.sin(p.wobble) * p.swayAmp) * dt;
      p.y += p.vy * dt;
      p.ticks += dt;

      if (p.ticks >= p.totalTicks || p.y > viewHeight + 48) {
        continue;
      }

      const fadeStart = p.totalTicks * 0.72;
      const alpha =
        p.ticks > fadeStart
          ? Math.max(0, 1 - (p.ticks - fadeStart) / (p.totalTicks - fadeStart))
          : 1;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);

      const flipScale = Math.max(0.24, Math.abs(Math.cos(p.tilt)));
      if (p.shape === 'blossom') {
        ctx.scale(1, 0.56 + flipScale * 0.44);
        drawBlossom(ctx, p.size, p.color);
      } else if (p.shape === 'petal') {
        ctx.scale(1, flipScale);
        ctx.fillStyle = p.color;
        drawPetal(ctx, p.size);
      } else {
        ctx.scale(1, flipScale);
        ctx.fillStyle = p.color;
        drawRibbon(ctx, p.size);
      }

      ctx.restore();
      particles[writeIdx] = p;
      writeIdx += 1;
    }

    particles.length = writeIdx;

    if (particles.length === 0) {
      destroyCanvas();
      return;
    }

    rafId = requestAnimationFrame(stepFrame);
  };

  const getContentHorizontalBounds = (forPreview = false) => {
    const sidebarVisible =
      !forPreview &&
      document.body?.classList.contains('with-custom-shell') &&
      !document.body?.classList.contains('cd-sidebar-hidden') &&
      window.innerWidth > 900;
    const sidebarOffset = document.body?.classList.contains('cd-sidebar-collapsed')
      ? SIDEBAR_WIDTH_ICON
      : SIDEBAR_WIDTH;
    const left = sidebarVisible ? sidebarOffset : 0;
    const right = Math.max(left + 200, viewWidth);
    return { left, right, center: (left + right) * 0.5 };
  };

  const fireCelebration = (options = {}) => {
    if (!isEnabled()) return;
    const isPreview = Boolean(options.preview);
    if (!isPreview && !isTrangChuActive() && !isTkbWeekActive()) return;
    if (!ensureCanvas()) return;

    activeBurstContext = isPreview ? 'preview' : 'page';

    const reducedMotion = Boolean(
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );

    const bounds = getContentHorizontalBounds(isPreview);
    const hasCustomOrigin =
      typeof options.originX === 'number' && typeof options.originY === 'number';

    if (hasCustomOrigin && !isPreview) {
      const clickX = Math.max(24, Math.min(viewWidth - 24, options.originX));
      const clickY = Math.max(
        28,
        Math.min(viewHeight - 28, options.originY - TITLEBAR_HEIGHT)
      );
      spawnEmitter({
        x: clickX,
        y: clickY,
        count: reducedMotion ? 28 : 68,
        angleDeg: -90,
        spreadDeg: 115,
        minSpeed: 12,
        maxSpeed: 26,
        minDrag: 0.946,
        maxDrag: 0.962
      });
    } else {
      const leftCannonX = bounds.left + 28;
      const rightCannonX = bounds.right - 28;
      const cannonY = Math.round(viewHeight * 0.78);

      spawnEmitter({
        x: leftCannonX,
        y: cannonY,
        count: reducedMotion ? 24 : 56,
        angleDeg: -63,
        spreadDeg: 40,
        minSpeed: 21,
        maxSpeed: 37,
        minDrag: 0.955,
        maxDrag: 0.969
      });

      spawnEmitter({
        x: rightCannonX,
        y: cannonY,
        count: reducedMotion ? 24 : 56,
        angleDeg: -117,
        spreadDeg: 40,
        minSpeed: 21,
        maxSpeed: 37,
        minDrag: 0.955,
        maxDrag: 0.969
      });

      let popX = bounds.center;
      let popY = Math.round(viewHeight * 0.56);

      if (hasCustomOrigin) {
        popX = Math.max(36, Math.min(viewWidth - 36, options.originX));
        popY = Math.max(36, Math.min(viewHeight - 36, options.originY - TITLEBAR_HEIGHT));
      } else {
        const emptyEl = getEmptyDayElement();
        if (emptyEl) {
          const rect = emptyEl.getBoundingClientRect();
          if (rect.width > 0 && rect.height > 0 && rect.top < window.innerHeight) {
            popX = Math.max(80, Math.min(viewWidth - 80, rect.left + rect.width * 0.5));
            popY = Math.max(
              80,
              Math.min(viewHeight - 60, rect.top - TITLEBAR_HEIGHT + rect.height * 0.4)
            );
          }
        }
      }

      spawnEmitter({
        x: popX,
        y: popY,
        count: reducedMotion ? 16 : 38,
        angleDeg: -90,
        spreadDeg: 96,
        minSpeed: 13,
        maxSpeed: 26,
        minDrag: 0.948,
        maxDrag: 0.964
      });
    }

    if (rafId === null && particles.length > 0) {
      lastFrameTime = 0;
      rafId = requestAnimationFrame(stepFrame);
    }
  };

  const clearPendingTimers = () => {
    if (curtainWaitTimer !== null) {
      clearTimeout(curtainWaitTimer);
      curtainWaitTimer = null;
    }
    if (modalCloseBurstTimer !== null) {
      clearTimeout(modalCloseBurstTimer);
      modalCloseBurstTimer = null;
    }
  };

  const schedulePageCelebration = (verifyStillEmptyFn, onFiredFn) => {
    clearPendingTimers();
    const startedAt = Date.now();

    const poll = () => {
      curtainWaitTimer = null;
      if (!isEnabled() || !verifyStillEmptyFn()) return;
      if (Date.now() - startedAt > 9500) return;

      if (isBootCurtainCovering()) {
        curtainWaitTimer = setTimeout(poll, 90);
        return;
      }

      if (isModalCovering()) {
        pendingBurstAfterModal = true;
        return;
      }

      curtainWaitTimer = setTimeout(() => {
        curtainWaitTimer = null;
        if (isEnabled() && verifyStillEmptyFn() && !isModalCovering()) {
          onFiredFn?.();
          fireCelebration();
        }
      }, 100);
    };

    poll();
  };

  window.__notifyTrangChuScheduleState = ({ hasClasses, dayOffset = 0, confirmed = true } = {}) => {
    syncEmptyDayInteractiveHint();
    if (!confirmed) return;

    const renderToken = window.__uitTrangChuRenderToken || 0;
    const key = `${renderToken}:${dayOffset}`;

    if (hasClasses) {
      if (lastCelebratedTrangChuKey === key) {
        lastCelebratedTrangChuKey = '';
      }
      clearPendingTimers();
      return;
    }

    if (!isEnabled()) return;
    if (lastCelebratedTrangChuKey === key) return;

    schedulePageCelebration(
      () => isTrangChuActive() && hasTrangChuEmptyFallback(),
      () => {
        lastCelebratedTrangChuKey = key;
      }
    );
  };

  window.__notifyTkbWeekScheduleState = ({ hasClasses, weekKey = '' } = {}) => {
    if (!weekKey) return;
    if (hasClasses) {
      if (lastCelebratedTkbWeekKey === weekKey) {
        lastCelebratedTkbWeekKey = '';
      }
      return;
    }

    if (!isEnabled() || !isTkbWeekActive()) return;
    if (lastCelebratedTkbWeekKey === weekKey) return;

    schedulePageCelebration(
      () => isTkbWeekActive(),
      () => {
        lastCelebratedTkbWeekKey = weekKey;
      }
    );
  };

  window.__notifyTkbDaySelected = ({ hasClasses, originX, originY } = {}) => {
    if (hasClasses || !isEnabled() || !isTkbWeekActive()) return;
    const now = Date.now();
    if (now - lastClickBurstAt < CLICK_COOLDOWN_MS) return;
    lastClickBurstAt = now;
    fireCelebration({ originX, originY });
  };

  window.__syncNoClassConfettiSetting = (enabled, options = {}) => {
    syncEmptyDayInteractiveHint();
    if (!enabled) {
      pendingBurstAfterModal = false;
      clearPendingTimers();
      destroyCanvas();
      return;
    }

    lastCelebratedTrangChuKey = '';
    lastCelebratedTkbWeekKey = '';

    if (options && options.preview) {
      fireCelebration({
        preview: true,
        originX: options.originX,
        originY: options.originY
      });
      return;
    }

    if (isTrangChuActive() && hasTrangChuEmptyFallback()) {
      if (isModalCovering()) {
        pendingBurstAfterModal = true;
      } else {
        schedulePageCelebration(() => isTrangChuActive() && hasTrangChuEmptyFallback());
      }
    }
  };

  window.__onConfigModalClosed = () => {
    if (!pendingBurstAfterModal) return;
    pendingBurstAfterModal = false;
    if (!isEnabled()) return;
    if (modalCloseBurstTimer !== null) clearTimeout(modalCloseBurstTimer);
    modalCloseBurstTimer = setTimeout(() => {
      modalCloseBurstTimer = null;
      if (
        isEnabled() &&
        !isModalCovering() &&
        ((isTrangChuActive() && hasTrangChuEmptyFallback()) || isTkbWeekActive())
      ) {
        fireCelebration();
      }
    }, 90);
  };

  document.addEventListener('click', (e) => {
    if (!isEnabled() || !isTrangChuActive()) return;
    if (!(e.target instanceof Element)) return;
    const emptyEl = e.target.closest('#cd-schedule-content .cd-tkb-empty-day');
    if (!emptyEl) return;

    const now = Date.now();
    if (now - lastClickBurstAt < CLICK_COOLDOWN_MS) return;
    lastClickBurstAt = now;

    fireCelebration({
      originX: e.clientX,
      originY: e.clientY
    });
  });

  // Reset route celebration guards when navigating between SPA pages
  let wasOnTrangChu = isTrangChuActive();
  let wasOnTkb = isTkbWeekActive();

  const handleRouteSync = () => {
    syncEmptyDayInteractiveHint();
    const nowOnTrangChu = isTrangChuActive();
    const nowOnTkb = isTkbWeekActive();

    if (!wasOnTrangChu && nowOnTrangChu) {
      lastCelebratedTrangChuKey = '';
      if (isEnabled() && hasTrangChuEmptyFallback()) {
        const dayOffset = window.__uitScheduleDayOffset || 0;
        const renderToken = window.__uitTrangChuRenderToken || 0;
        const key = `${renderToken}:${dayOffset}`;
        schedulePageCelebration(
          () => isTrangChuActive() && hasTrangChuEmptyFallback(),
          () => {
            lastCelebratedTrangChuKey = key;
          }
        );
      }
    }

    if (!wasOnTkb && nowOnTkb) {
      lastCelebratedTkbWeekKey = '';
    }

    wasOnTrangChu = nowOnTrangChu;
    wasOnTkb = nowOnTkb;
  };

  const attachBodyRouteObserver = () => {
    if (!document.body) return;
    const obs = new MutationObserver(handleRouteSync);
    obs.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  };

  if (document.body) {
    attachBodyRouteObserver();
  } else {
    document.addEventListener('DOMContentLoaded', attachBodyRouteObserver, { once: true });
  }

  window.addEventListener('popstate', handleRouteSync);

  window.addEventListener('resize', () => {
    if (canvasEl && ctx) resizeCanvas();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && particles.length > 0) {
      destroyCanvas();
    }
  });

  syncEmptyDayInteractiveHint();
  if (isTrangChuActive() && hasTrangChuEmptyFallback()) {
    window.__notifyTrangChuScheduleState({
      hasClasses: false,
      dayOffset: window.__uitScheduleDayOffset || 0,
      confirmed: true
    });
  }
})();
