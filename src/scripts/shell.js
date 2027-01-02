(() => {
  const isPortalHost = window.location.hostname === 'portal.uit.edu.vn';

  const normalizePath = (pathname) => {
    const cleaned = (pathname || '/').replace(/\/+$/, '') || '/';
    return cleaned === '/' ? '/trang-chu' : cleaned;
  };

  const isSupportedShellPage = (pathname) => {
    if (!isPortalHost) return false;
    const p = pathname || '';
    return p.startsWith('/trang-chu') || p.startsWith('/sinh-vien');
  };

  const isExcludedPage = (pathname) => !isSupportedShellPage(pathname);

  let isSidebarHidden = localStorage.getItem('uit_sidebar_hidden') === '1';
  const getSavedSidebarCollapseMode = () => {
    const stored = localStorage.getItem('uit_sidebar_collapse_mode');
    if (stored === 'subnav' || stored === 'full') return stored;
    const defMode = window.__UIT_DEFAULT_SETTINGS__?.appearance?.sidebarCollapseMode;
    return defMode === 'full' ? 'full' : 'subnav';
  };
  let sidebarCollapseMode = getSavedSidebarCollapseMode();
  let isSidebarPeeking = false;
  let sidebarPeekLeaveTimer = null;
  let sidebarPeekCleanupTimer = null;
  let isUserCardOpen = false;
  let currentThemeState = window.__UIT_THEME_STATE__ || {
    hasTheme: false,
    enabled: false,
    themeDir: '',
    folderName: '',
    metadata: null,
    compatibility: null,
    compiledCss: '',
    rawHasColorSchemes: false
  };
  let hasCustomTheme = Boolean(
    currentThemeState.hasTheme && currentThemeState.enabled && currentThemeState.compiledCss
  );
  let cachedPortalVersion = sessionStorage.getItem('uit_portal_version') || '';

  let cachedProfile = null;
  let profileFetchSettled = isExcludedPage(window.location.pathname);

  // 1. Single-pass boot curtain controller
  const curtainState = {
    shownAt: 0,
    finished: false,
    settleTimer: null,
    fallbackTimer: null
  };

  const scheduleHoSoBackgroundPreload = () => {
    if (!isPortalHost || isExcludedPage(window.location.pathname)) return;
    if (normalizePath(window.location.pathname) === '/sinh-vien/ho-so') return;
    if (typeof window.__preloadHoSoRsc !== 'function') return;

    const trigger = () => {
      if (normalizePath(window.location.pathname) === '/sinh-vien/ho-so') return;
      window.__preloadHoSoRsc(null, window.location.pathname || '/trang-chu');
    };

    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(trigger, { timeout: 1200 });
    } else {
      setTimeout(trigger, 250);
    }
  };

  const dismissBootCurtainNow = () => {
    curtainState.finished = true;
    clearTimeout(curtainState.settleTimer);
    clearTimeout(curtainState.fallbackTimer);
    curtainState.settleTimer = null;
    curtainState.fallbackTimer = null;

    scheduleHoSoBackgroundPreload();

    const curtain = document.getElementById('cd-boot-curtain');
    if (!curtain || curtain.dataset.dismissed === '1') return;

    curtain.dataset.dismissed = '1';
    const waitMs = Math.max(0, 450 - (Date.now() - (curtainState.shownAt || Date.now())));
    setTimeout(() => {
      curtain.style.opacity = '0';
      setTimeout(() => curtain.remove(), 650);
    }, waitMs);
  };

  const isPageReadyForReveal = () => {
    const pathname = window.location.pathname || '';
    if (isExcludedPage(pathname)) return true;
    if (document.readyState !== 'complete') return false;
    if ((window.__uitActiveNetworkCount || 0) > 0) return false;
    if (!profileFetchSettled && !cachedProfile) return false;

    const sidebar = document.getElementById('cd-sidebar');
    if (!document.body || !sidebar) return false;
    if (!document.body.classList.contains('with-custom-shell')) return false;

    // Wait until Next.js hydrates the native nav and shell.css hides the native sidebar
    const nativeNav = document.querySelector('nav[aria-label="Điều hướng chính"]');
    if (!nativeNav) return false;
    const nativeSidebarWrapper = nativeNav.closest('div.shrink-0') || nativeNav.parentElement?.parentElement;
    if (nativeSidebarWrapper && getComputedStyle(nativeSidebarWrapper).display !== 'none') {
      return false;
    }

    if (normalizePath(pathname) === '/trang-chu') {
      const userStatsEl = document.getElementById('cd-user-stats');
      if (!window.__trangChuPopulated || !userStatsEl) return false;
    } else if (normalizePath(pathname) === '/sinh-vien/tkb') {
      const tkbViewEl = document.getElementById('cd-tkb-view');
      if (!window.__tkbPopulated || !tkbViewEl) return false;
    } else if (normalizePath(pathname) === '/sinh-vien/diem-ren-luyen') {
      const drlViewEl = document.getElementById('cd-drl-view');
      if (!window.__drlPopulated || !drlViewEl) return false;
    } else {
      const mainContent = document.querySelector('main#main-content') || document.querySelector('main');
      if (!mainContent || mainContent.textContent.trim().length === 0) return false;
    }

    return true;
  };

  window.__scheduleBootCurtainCheck = () => {
    if (isExcludedPage(window.location.pathname)) {
      dismissBootCurtainNow();
      return;
    }
    if (curtainState.finished) return;

    const curtain = document.getElementById('cd-boot-curtain');
    if (!curtain || curtain.dataset.dismissed === '1') return;

    if (!isPageReadyForReveal()) {
      clearTimeout(curtainState.settleTimer);
      curtainState.settleTimer = null;
      return;
    }

    if (curtainState.settleTimer) return;

    curtainState.settleTimer = setTimeout(() => {
      curtainState.settleTimer = null;
      if (!curtainState.finished && isPageReadyForReveal()) {
        dismissBootCurtainNow();
      }
    }, 500);
  };

  const showBootCurtain = (force = false) => {
    if (!isPortalHost || !document.documentElement) return;
    if (isExcludedPage(window.location.pathname)) {
      dismissBootCurtainNow();
      return;
    }
    if (curtainState.finished && !force) return;

    if (force) {
      curtainState.finished = false;
    }

    let curtain = document.getElementById('cd-boot-curtain');
    if (curtain && !force) {
      if (!curtainState.shownAt) curtainState.shownAt = Date.now();
      if (!curtainState.fallbackTimer) {
        curtainState.fallbackTimer = setTimeout(dismissBootCurtainNow, 8000);
      }
      window.__scheduleBootCurtainCheck();
      return;
    }

    curtain?.remove();
    if (window.__UIT_BOOT_CURTAIN_HTML__) {
      document.documentElement.insertAdjacentHTML('beforeend', window.__UIT_BOOT_CURTAIN_HTML__);
      curtain = document.getElementById('cd-boot-curtain');
      if (curtain) {
        curtain.style.cssText =
          'position:fixed;inset:0;z-index:2147483646;background-color:var(--fill-1);' +
          'opacity:1;display:flex;align-items:center;justify-content:center;pointer-events:none;';
      }
      const logo = document.getElementById('cd-boot-curtain-logo');
      if (logo) {
        if (window.__UIT_BRAND__) logo.src = window.__UIT_BRAND__;
        else logo.remove();
      }
    }

    curtainState.shownAt = Date.now();
    clearTimeout(curtainState.fallbackTimer);
    curtainState.fallbackTimer = setTimeout(dismissBootCurtainNow, 8000);
    window.__scheduleBootCurtainCheck();
  };

  showBootCurtain(false);
  window.addEventListener('load', () => window.__scheduleBootCurtainCheck(), { once: true });

  // 2. Titlebar overlay, color scheme, and layout toggles
  const rgbToHex = (colorStr) => {
    if (!colorStr) return '';
    const trimmed = colorStr.trim();
    if (/^#[0-9a-f]{6}$/i.test(trimmed)) return trimmed;
    if (/^#[0-9a-f]{3}$/i.test(trimmed)) {
      return '#' + trimmed.slice(1).split('').map((c) => c + c).join('');
    }
    const match = trimmed.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
    if (!match) return '';
    const toHex = (n) => Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, '0');
    return `#${toHex(match[1])}${toHex(match[2])}${toHex(match[3])}`;
  };

  const syncTitlebarOverlayColor = () => {
    const titlebar = document.getElementById('cd-titlebar');
    if (!titlebar) return;

    let probe = document.getElementById('cd-overlay-color-probe');
    if (!probe) {
      probe = document.createElement('span');
      probe.id = 'cd-overlay-color-probe';
      probe.setAttribute('aria-hidden', 'true');
      probe.style.cssText =
        'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none;color:var(--col-titlebar-overlay-symbol) !important;';
      titlebar.appendChild(probe);
    }

    const hex = rgbToHex(getComputedStyle(probe).color);
    if (hex && hex !== window.__lastOverlaySymbolColor) {
      window.__lastOverlaySymbolColor = hex;
      console.debug('__UIT_TITLEBAR_OVERLAY__' + JSON.stringify({ symbolColor: hex }));
    }
  };

  const THEME_MODES = ['light', 'dark', 'system'];
  const THEME_MODE_LABELS = {
    light: 'Bảng màu: Sáng',
    dark: 'Bảng màu: Tối',
    system: 'Bảng màu: Thiết bị'
  };

  const getSavedThemeMode = () => {
    const stored = localStorage.getItem('uit_theme_mode');
    return THEME_MODES.includes(stored) ? stored : 'system';
  };

  const resolveEffectiveTheme = (mode) => {
    if (mode === 'light' || mode === 'dark') return mode;
    const prefersDark = Boolean(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    return prefersDark ? 'dark' : 'light';
  };

  const applyColorScheme = (mode = getSavedThemeMode()) => {
    const excluded = isExcludedPage(window.location.pathname);
    if (excluded) {
      document.documentElement?.removeAttribute('data-theme');
    } else {
      const effective = resolveEffectiveTheme(mode);
      document.documentElement?.setAttribute('data-theme', effective);
    }

    const schemeBtn = document.getElementById('cd-theme-scheme-btn');
    if (schemeBtn) {
      schemeBtn.textContent = THEME_MODE_LABELS[mode] || THEME_MODE_LABELS.system;
    }

    const cfgSchemeSelect = document.getElementById('cd-cfg-color-scheme');
    if (cfgSchemeSelect && cfgSchemeSelect.value !== mode) {
      cfgSchemeSelect.value = mode;
    }

    syncTitlebarOverlayColor();
  };

  if (!window.__uitSystemThemeListenerBound && window.matchMedia) {
    window.__uitSystemThemeListenerBound = true;
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const onSystemThemeChange = () => {
      if (getSavedThemeMode() === 'system') {
        applyColorScheme('system');
      }
    };
    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', onSystemThemeChange);
    } else if (typeof mediaQuery.addListener === 'function') {
      mediaQuery.addListener(onSystemThemeChange);
    }
  }

  const syncStatusBannerOffset = () => {
    if (!document.body) return;
    if (isExcludedPage(window.location.pathname) || !document.body.classList.contains('with-custom-shell')) {
      document.body.style.removeProperty('--cd-status-banner-height');
      return;
    }

    // Fixed status toasts (e.g. pwd_status) are not the top status banner; they
    // position themselves and must not affect the shell's banner offset.
    const banner = Array.from(document.body.children).find(
      (el) => el instanceof HTMLElement
        && el.getAttribute('role') === 'status'
        && !el.classList.contains('fixed')
    );

    if (!banner || banner.hidden || banner.getAttribute('aria-hidden') === 'true') {
      document.body.style.setProperty('--cd-status-banner-height', '0px');
      return;
    }

    const style = getComputedStyle(banner);
    if (style.display === 'none' || style.visibility === 'hidden') {
      document.body.style.setProperty('--cd-status-banner-height', '0px');
      return;
    }

    if (!banner.__uitResizeObserved && typeof ResizeObserver === 'function') {
      banner.__uitResizeObserved = true;
      const ro = new ResizeObserver(() => syncStatusBannerOffset());
      ro.observe(banner);
    }

    const height = Math.ceil(banner.getBoundingClientRect().height);
    document.body.style.setProperty('--cd-status-banner-height', `${height > 0 ? height : 0}px`);
  };

  if (!window.__uitStatusBannerResizeBound) {
    window.__uitStatusBannerResizeBound = true;
    window.addEventListener('resize', syncStatusBannerOffset);
  }

  const hasCollapsibleSubnavContext = () => {
    if (openSubnavSection && Array.isArray(SIDEBAR_SECTION_TABS[openSubnavSection])) {
      return true;
    }
    const curSection = resolveSidebarSectionForHref(pendingRouteHref || normalizePath(window.location.pathname));
    return Boolean(curSection && Array.isArray(SIDEBAR_SECTION_TABS[curSection]));
  };

  const ensureSidebarHoverZone = () => {
    if (!document.body) return null;
    let zone = document.getElementById('cd-sidebar-hover-zone');
    if (!zone) {
      zone = document.createElement('div');
      zone.id = 'cd-sidebar-hover-zone';
      zone.setAttribute('aria-hidden', 'true');
      zone.addEventListener('mouseenter', () => {
        if (isSidebarHidden && sidebarCollapseMode === 'full') {
          setSidebarPeek(true);
        }
      });
      zone.addEventListener('mouseleave', () => {
        scheduleSidebarPeekClose();
      });
      document.body.appendChild(zone);
    }

    if (!window.__uitLeftEdgePeekBound) {
      window.__uitLeftEdgePeekBound = true;
      window.addEventListener('mousemove', (e) => {
        if (!isSidebarHidden || sidebarCollapseMode !== 'full' || isSidebarPeeking) return;
        if (!document.body?.classList.contains('with-custom-shell')) return;
        if (document.body.classList.contains('cd-portal-modal-open')) return;
        if (document.documentElement?.classList.contains('uit-config-modal-open')) return;
        if (document.documentElement?.classList.contains('uit-webview-active')) return;
        if (e.clientY > 36 && e.clientX <= 13) {
          setSidebarPeek(true);
        }
      }, { passive: true });
    }

    return zone;
  };

  const setSidebarPeek = (peek) => {
    clearTimeout(sidebarPeekLeaveTimer);
    sidebarPeekLeaveTimer = null;
    const nextPeek = Boolean(peek && isSidebarHidden);
    if (nextPeek) {
      clearTimeout(sidebarPeekCleanupTimer);
      sidebarPeekCleanupTimer = null;
    }
    if (isSidebarPeeking === nextPeek) {
      document.body?.classList.toggle('cd-sidebar-peek', isSidebarPeeking);
      return;
    }
    isSidebarPeeking = nextPeek;
    document.body?.classList.toggle('cd-sidebar-peek', isSidebarPeeking);

    if (!isSidebarPeeking) {
      hideRailFloatingTooltip();
      clearTimeout(sidebarPeekCleanupTimer);
      sidebarPeekCleanupTimer = setTimeout(() => {
        sidebarPeekCleanupTimer = null;
        if (isSidebarPeeking) return;
        const curSection = resolveSidebarSectionForHref(pendingRouteHref || normalizePath(window.location.pathname));
        const targetSection = curSection && Array.isArray(SIDEBAR_SECTION_TABS[curSection]) ? curSection : '';
        if (openSubnavSection !== targetSection) {
          openSubnavSection = targetSection;
          syncSidebarActiveLinks(pendingRouteHref || normalizePath(window.location.pathname));
        }
      }, 420);
    }
  };

  const scheduleSidebarPeekClose = (delayMs = 200) => {
    clearTimeout(sidebarPeekLeaveTimer);
    sidebarPeekLeaveTimer = setTimeout(() => {
      sidebarPeekLeaveTimer = null;
      if (!isSidebarHidden) {
        setSidebarPeek(false);
        return;
      }
      if (isUserCardOpen) return;
      const sidebar = document.getElementById('cd-sidebar');
      const zone = document.getElementById('cd-sidebar-hover-zone');
      const userCard = document.getElementById('cd-user-tooltip-card');
      let pointerInside = false;
      try {
        pointerInside =
          Boolean(sidebar?.matches(':hover')) ||
          Boolean(sidebarCollapseMode === 'full' && zone?.matches(':hover')) ||
          Boolean(userCard && !userCard.hidden && userCard.matches(':hover'));
      } catch {}
      if (!pointerInside) {
        setSidebarPeek(false);
      }
    }, delayMs);
  };

  const syncShellToggles = () => {
    if (!document.body) return;
    sidebarCollapseMode = getSavedSidebarCollapseMode();
    ensureSidebarHoverZone();

    const hasSubnavContext = hasCollapsibleSubnavContext();
    const isToggleDisabled = sidebarCollapseMode === 'subnav' && !hasSubnavContext;

    const fullHidden = isSidebarHidden && sidebarCollapseMode === 'full';
    const subnavCollapsed = isSidebarHidden && sidebarCollapseMode === 'subnav';

    document.body.classList.toggle('cd-collapse-mode-full', sidebarCollapseMode === 'full');
    document.body.classList.toggle('cd-collapse-mode-subnav', sidebarCollapseMode === 'subnav');
    document.body.classList.toggle('cd-sidebar-hidden', fullHidden);
    document.body.classList.toggle('cd-subnav-collapsed', subnavCollapsed);

    if (!isSidebarHidden && isSidebarPeeking) {
      isSidebarPeeking = false;
    }
    document.body.classList.toggle('cd-sidebar-peek', Boolean(isSidebarPeeking && isSidebarHidden));

    const toggleBtn = document.getElementById('cd-toggle-sidebar-btn');
    if (toggleBtn) {
      toggleBtn.disabled = false;
      toggleBtn.classList.toggle('is-disabled', isToggleDisabled);
      toggleBtn.setAttribute('aria-disabled', isToggleDisabled ? 'true' : 'false');
      const showToggled = !isToggleDisabled && isSidebarHidden;
      toggleBtn.classList.toggle('is-toggled', showToggled);
      toggleBtn.setAttribute('aria-pressed', showToggled ? 'true' : 'false');
      const nextTooltip = isToggleDisabled
        ? 'Trang hiện tại không có tab phụ để thu gọn'
        : (sidebarCollapseMode === 'subnav' ? 'Thu gọn/mở rộng cột tab phụ' : 'Ẩn/hiện thanh bên');
      toggleBtn.setAttribute('data-tooltip', nextTooltip);
      toggleBtn.removeAttribute('title');
      const activeTip = document.getElementById('cd-titlebar-floating-tooltip');
      if (activeTip?.classList.contains('is-visible') && activeTip.dataset.activeBtnId === 'cd-toggle-sidebar-btn') {
        window.__showTitlebarTooltip?.(toggleBtn);
      }
    }

    const cfgCollapseRailInput = document.getElementById('cd-cfg-collapse-rail');
    if (cfgCollapseRailInput && cfgCollapseRailInput.checked !== (sidebarCollapseMode === 'full')) {
      cfgCollapseRailInput.checked = sidebarCollapseMode === 'full';
    }

    syncStatusBannerOffset();
  };

  window.__setSidebarCollapsed = (collapsed) => {
    isSidebarHidden = Boolean(collapsed);
    localStorage.setItem('uit_sidebar_hidden', isSidebarHidden ? '1' : '0');
    if (!isSidebarHidden) {
      setSidebarPeek(false);
    }
    hideRailFloatingTooltip();
    closeUserTooltipCard();
    syncShellToggles();
  };

  window.__setSidebarCollapseMode = (mode) => {
    const nextMode = mode === 'full' ? 'full' : 'subnav';
    sidebarCollapseMode = nextMode;
    localStorage.setItem('uit_sidebar_collapse_mode', nextMode);
    setSidebarPeek(false);
    hideRailFloatingTooltip();
    closeUserTooltipCard();
    syncShellToggles();
  };

  // 3. Route transition loader for uncached /sinh-vien/ho-so SPA navigation
  let pendingRouteHref = '';
  let routeLoaderSafetyTimer = null;
  let routeLoaderHideTimer = null;

  const SIDEBAR_GROUP_PAGES = {
    'thi-cu': {
      key: 'thi-cu',
      sectionKey: 'hoc-vu',
      sectionTitle: 'Học vụ',
      title: 'Thi cử',
      subtitle: 'Tra cứu lịch thi, đăng ký hoãn thi, phúc khảo điểm và lịch coi thi.',
      tabs: [
        { key: 'lich-thi', label: 'Lịch thi', icon: 'calendar-check', href: '/sinh-vien/lich-thi' },
        { key: 'hoan-thi', label: 'Hoãn thi & Thi lại', icon: 'calendar-clock', href: '/sinh-vien/hoan-thi' },
        { key: 'phuc-khao', label: 'Phúc khảo điểm', icon: 'file-search', href: '/sinh-vien/phuc-khao' },
        { key: 'lich-coi-thi', label: 'Lịch coi thi', icon: 'eye', href: '/sinh-vien/lich-coi-thi' }
      ]
    },
    'tot-nghiep': {
      key: 'tot-nghiep',
      sectionKey: 'hoc-vu',
      sectionTitle: 'Học vụ',
      title: 'Tốt nghiệp',
      subtitle: 'Theo dõi khóa luận tốt nghiệp và đăng ký xét tốt nghiệp.',
      firstYearDisabled: true,
      tabs: [
        { key: 'tot-nghiep', label: 'Đăng ký xét tốt nghiệp', icon: 'graduation-cap', href: '/sinh-vien/tot-nghiep' },
        { key: 'khoa-luan', label: 'Khóa luận tốt nghiệp', icon: 'book-open', href: '/sinh-vien/khoa-luan' }
      ]
    },
    'nckh': {
      key: 'nckh',
      sectionKey: 'hoc-vu',
      sectionTitle: 'Học vụ',
      title: 'Nghiên cứu khoa học',
      subtitle: 'Quản lý đề tài nghiên cứu khoa học sinh viên và bài báo khoa học.',
      tabs: [
        { key: 'de-tai-sinh-vien', label: 'Đề tài sinh viên', icon: 'flask-conical', href: '/sinh-vien/de-tai-sinh-vien' },
        { key: 'bai-bao-khoa-hoc', label: 'Bài báo khoa học', icon: 'newspaper', href: '/sinh-vien/bai-bao-khoa-hoc' }
      ]
    },
    'giay-to-thu-tuc': {
      key: 'giay-to-thu-tuc',
      sectionKey: 'hanh-chinh',
      sectionTitle: 'Hành chính',
      title: 'Giấy tờ và thủ tục',
      subtitle: 'Đăng ký giấy xác nhận, chứng chỉ, bảng điểm và các thủ tục hành chính sinh viên.',
      tabs: [
        { key: 'giay-xac-nhan', label: 'Giấy xác nhận', icon: 'file-text', href: '/sinh-vien/giay-xac-nhan' },
        { key: 'xac-nhan-chung-chi', label: 'Chứng chỉ', icon: 'badge-check', href: '/sinh-vien/xac-nhan-chung-chi' },
        { key: 'xin-bang-diem', label: 'Bảng điểm', icon: 'file-spreadsheet', href: '/sinh-vien/xin-bang-diem' },
        { key: 'gui-xe', label: 'Gửi xe', icon: 'car', href: '/sinh-vien/gui-xe' },
        { key: 'ngoai-tru', label: 'Ngoại trú & tạm trú', icon: 'map-pin', href: '/sinh-vien/ngoai-tru' },
        { key: 'thoi-hoc-bao-luu', label: 'Thôi học / Bảo lưu', icon: 'circle-pause', href: '/sinh-vien/thoi-hoc-bao-luu' },
        { key: 'dang-vien', label: 'Đảng viên', icon: 'flag', href: '/sinh-vien/dang-vien' }
      ]
    },
    'tai-chinh': {
      key: 'tai-chinh',
      sectionKey: 'hanh-chinh',
      sectionTitle: 'Hành chính',
      title: 'Tài chính',
      subtitle: 'Tra cứu học phí, đăng ký gia hạn học phí và thông tin học bổng.',
      tabs: [
        { key: 'hoc-phi', label: 'Học phí', icon: 'wallet', href: '/sinh-vien/hoc-phi' },
        { key: 'gia-han-hoc-phi', label: 'Gia hạn học phí', icon: 'clock', href: '/sinh-vien/gia-han-hoc-phi' },
        { key: 'hoc-bong', label: 'Học bổng', icon: 'gift', href: '/sinh-vien/hoc-bong' }
      ]
    },
    'y-te-bao-hiem': {
      key: 'y-te-bao-hiem',
      sectionKey: 'hanh-chinh',
      sectionTitle: 'Hành chính',
      title: 'Y tế và bảo hiểm',
      subtitle: 'Quản lý bảo hiểm y tế, bảo hiểm tai nạn và hồ sơ khám sức khỏe.',
      tabs: [
        { key: 'bao-hiem', label: 'Bảo hiểm', icon: 'shield-check', href: '/sinh-vien/bao-hiem' },
        { key: 'kham-suc-khoe', label: 'Khám sức khỏe', icon: 'stethoscope', href: '/sinh-vien/kham-suc-khoe' }
      ]
    }
  };

  const GROUP_BY_HREF = new Map();
  Object.values(SIDEBAR_GROUP_PAGES).forEach((grp) => {
    grp.tabs.forEach((t) => {
      GROUP_BY_HREF.set(normalizePath(t.href), grp);
    });
  });

  const lastActiveGroupHref = {};

  const SIDEBAR_SECTION_TABS = {
    'hoc-vu': [
      {
        key: 'tkb',
        label: 'Thời khóa biểu',
        icon: 'calendar-days',
        href: '/sinh-vien/tkb',
        matches: ['/sinh-vien/tkb']
      },
      {
        key: 'bang-diem',
        label: 'Kết quả học tập',
        icon: 'bar-chart-3',
        href: '/sinh-vien/bang-diem',
        matches: ['/sinh-vien/bang-diem']
      },
      {
        key: 'thi-cu',
        label: 'Thi cử',
        icon: 'calendar-check',
        groupKey: 'thi-cu',
        href: '/sinh-vien/lich-thi',
        matches: SIDEBAR_GROUP_PAGES['thi-cu'].tabs.map((t) => t.href)
      },
      {
        key: 'tot-nghiep',
        label: 'Tốt nghiệp',
        icon: 'graduation-cap',
        groupKey: 'tot-nghiep',
        firstYearDisabled: true,
        href: '/sinh-vien/tot-nghiep',
        matches: SIDEBAR_GROUP_PAGES['tot-nghiep'].tabs.map((t) => t.href)
      },
      {
        key: 'nckh',
        label: 'Nghiên cứu khoa học',
        icon: 'flask-conical',
        groupKey: 'nckh',
        href: '/sinh-vien/de-tai-sinh-vien',
        matches: SIDEBAR_GROUP_PAGES['nckh'].tabs.map((t) => t.href)
      },
      {
        key: 'lop-hoc-phan',
        label: 'Lớp học phần',
        icon: 'layers',
        wip: true
      },
      {
        key: 'chuong-trinh-dao-tao',
        label: 'Chương trình đào tạo',
        icon: 'book-marked',
        wip: true
      }
    ],
    'sinh-hoat': [
      {
        key: 'lop-sinh-hoat',
        label: 'Lớp sinh hoạt',
        icon: 'users',
        wip: true
      },
      {
        key: 'lich-sinh-hoat',
        label: 'Lịch sinh hoạt',
        icon: 'calendar-clock',
        href: '/sinh-vien/lich-sinh-hoat',
        matches: ['/sinh-vien/lich-sinh-hoat']
      },
      {
        key: 'diem-ren-luyen',
        label: 'Điểm rèn luyện',
        icon: 'award',
        href: '/sinh-vien/diem-ren-luyen',
        matches: ['/sinh-vien/diem-ren-luyen']
      },
      {
        key: 'khao-sat-nha-truong',
        label: 'Khảo sát nhà trường',
        icon: 'clipboard-list',
        externalUrl: 'https://portal.uit.edu.vn/khao-sat'
      }
    ],
    'hanh-chinh': [
      {
        key: 'giay-to-thu-tuc',
        label: 'Giấy tờ và thủ tục',
        icon: 'file-text',
        groupKey: 'giay-to-thu-tuc',
        href: '/sinh-vien/giay-xac-nhan',
        matches: SIDEBAR_GROUP_PAGES['giay-to-thu-tuc'].tabs.map((t) => t.href)
      },
      {
        key: 'tai-chinh',
        label: 'Tài chính',
        icon: 'wallet',
        groupKey: 'tai-chinh',
        href: '/sinh-vien/hoc-phi',
        matches: SIDEBAR_GROUP_PAGES['tai-chinh'].tabs.map((t) => t.href)
      },
      {
        key: 'y-te-bao-hiem',
        label: 'Y tế và bảo hiểm',
        icon: 'heart-pulse',
        groupKey: 'y-te-bao-hiem',
        href: '/sinh-vien/bao-hiem',
        matches: SIDEBAR_GROUP_PAGES['y-te-bao-hiem'].tabs.map((t) => t.href)
      }
    ],
    'tien-ich': [
      {
        key: 'dich-vu-sinh-vien',
        label: 'Dịch vụ sinh viên',
        icon: 'hand-helping',
        wip: true
      },
      {
        key: 'khao-sat-sinh-vien',
        label: 'Khảo sát sinh viên',
        icon: 'clipboard-check',
        wip: true
      },
      {
        key: 'do-that-lac',
        label: 'Tìm đồ thất lạc',
        icon: 'package-search',
        href: '/sinh-vien/do-that-lac',
        matches: ['/sinh-vien/do-that-lac']
      },
      {
        key: 'luu-luong-mang',
        label: 'Lưu lượng mạng',
        icon: 'activity',
        externalUrl: 'https://nms.uit.edu.vn'
      },
      {
        key: 'ho-tro',
        label: 'Hỗ trợ',
        icon: 'life-buoy',
        href: '/sinh-vien/ho-tro',
        matches: ['/sinh-vien/ho-tro']
      }
    ]
  };

  let openSubnavSection = '';
  let renderedSubnavSection = '';
  let lastSyncedSubnavPath = '';
  let shellToastTimer = null;
  let shellToastRemoveTimer = null;

  const showShellToast = (message = 'Tính năng đang được phát triển', featureTitle = '') => {
    if (!document.body) return;
    let container = document.getElementById('cd-toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'cd-toast-container';
      container.className = 'cd-toast-container fixed';
      container.setAttribute('aria-live', 'polite');
      document.body.appendChild(container);
    }

    clearTimeout(shellToastTimer);
    clearTimeout(shellToastRemoveTimer);

    let toast = container.querySelector('.cd-shell-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.className = 'cd-shell-toast';
      container.appendChild(toast);
    }

    toast.classList.remove('is-leaving');
    toast.replaceChildren();

    const iconWrap = document.createElement('span');
    iconWrap.className = 'cd-shell-toast-icon';
    const iconSvg =
      window.__createLucideIcon?.('construction', { width: 16, height: 16, 'stroke-width': 2 }) ||
      window.__createLucideIcon?.('circle-alert', { width: 16, height: 16, 'stroke-width': 2 });
    if (iconSvg) iconWrap.appendChild(iconSvg);

    const bodyWrap = document.createElement('div');
    bodyWrap.className = 'cd-shell-toast-body';

    if (featureTitle) {
      const titleEl = document.createElement('span');
      titleEl.className = 'cd-shell-toast-title';
      titleEl.textContent = featureTitle;
      bodyWrap.appendChild(titleEl);
    }

    const msgEl = document.createElement('span');
    msgEl.className = 'cd-shell-toast-msg';
    msgEl.textContent = message;
    bodyWrap.appendChild(msgEl);

    toast.append(iconWrap, bodyWrap);

    requestAnimationFrame(() => {
      toast.classList.add('is-visible');
    });

    shellToastTimer = setTimeout(() => {
      toast.classList.remove('is-visible');
      toast.classList.add('is-leaving');
      shellToastRemoveTimer = setTimeout(() => {
        toast.remove();
      }, 220);
    }, 2600);
  };

  window.__showShellToast = showShellToast;

  const hideRailFloatingTooltip = () => {
    const tip = document.getElementById('cd-rail-floating-tooltip');
    tip?.classList.remove('is-visible');
  };

  const showRailFloatingTooltip = (targetEl) => {
    if (!targetEl || !document.body) return;
    if (document.body.classList.contains('cd-sidebar-hidden') && !document.body.classList.contains('cd-sidebar-peek')) {
      return;
    }
    if (isUserCardOpen && targetEl.getAttribute('data-section') === 'tai-khoan') {
      return;
    }
    const text = (targetEl.getAttribute('data-tooltip') || '').trim();
    if (!text) return;

    let tip = document.getElementById('cd-rail-floating-tooltip');
    if (!tip) {
      tip = document.createElement('div');
      tip.id = 'cd-rail-floating-tooltip';
      tip.setAttribute('role', 'tooltip');
      tip.setAttribute('aria-hidden', 'true');
      document.body.appendChild(tip);
    }

    const rect = targetEl.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return;

    tip.textContent = text;
    tip.style.top = `${Math.round(rect.top + rect.height / 2)}px`;
    tip.style.left = `${Math.round(rect.right + 12)}px`;
    tip.classList.add('is-visible');
  };

  const extractProfileMssvAndMeta = (metaText) => {
    const tokens = String(metaText || '')
      .split('|')
      .map((s) => s.trim())
      .filter(Boolean);
    const mssvToken = tokens.find((t) => /^\d{6,12}$/.test(t)) || tokens[0] || '';
    const extraToken = tokens.find((t) => t !== mssvToken) || '';
    return { mssv: mssvToken, extra: extraToken };
  };

  const positionUserTooltipCard = () => {
    const card = document.getElementById('cd-user-tooltip-card');
    const userBtn = document.getElementById('cd-rail-user-btn') ||
      document.querySelector('#cd-sidebar .cd-rail-btn[data-section="tai-khoan"]');
    if (!card || card.hidden || !userBtn) return;

    const rect = userBtn.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return;

    const bottomOffset = Math.max(14, Math.round(window.innerHeight - rect.bottom));
    card.style.left = `${Math.round(rect.right + 12)}px`;
    card.style.bottom = `${bottomOffset}px`;
  };

  const syncUserTooltipCardContent = () => {
    const card = document.getElementById('cd-user-tooltip-card');
    if (!card) return;

    const baseProfile = cachedProfile || {
      name: 'Sinh viên UIT',
      avatar: '/api/sinh-vien/anh-the',
      meta: ''
    };
    const effective = window.__uitConfig?.getEffectiveProfile
      ? window.__uitConfig.getEffectiveProfile(baseProfile)
      : baseProfile;

    const nameEl = card.querySelector('.cd-user-popover-name');
    const mssvEl = card.querySelector('.cd-user-popover-mssv');
    const avatarImg = card.querySelector('.cd-user-popover-avatar');
    const avatarFallback = card.querySelector('.cd-user-popover-avatar-fallback');
    const profileTab = card.querySelector('.cd-user-popover-profile-tab');

    if (nameEl) {
      nameEl.textContent = effective?.name || 'Sinh viên UIT';
    }

    if (mssvEl) {
      const { mssv } = extractProfileMssvAndMeta(effective?.meta || '');
      mssvEl.textContent = mssv || (profileFetchSettled ? '—' : 'Đang tải thông tin...');
    }

    if (avatarImg) {
      const nextSrc = effective?.avatar || '/api/sinh-vien/anh-the';
      if (avatarImg.dataset.currentSrc !== nextSrc) {
        avatarImg.dataset.currentSrc = nextSrc;
        avatarImg.hidden = false;
        if (avatarFallback) avatarFallback.hidden = true;
        avatarImg.src = nextSrc;
      }
    }

    if (profileTab) {
      const isHoSo = normalizePath(pendingRouteHref || window.location.pathname) === '/sinh-vien/ho-so';
      profileTab.classList.toggle('is-active', isHoSo);
      profileTab.setAttribute('aria-current', isHoSo ? 'page' : 'false');
    }
  };

  window.__syncUserTooltipCardProfile = syncUserTooltipCardContent;

  const ensureUserTooltipCard = () => {
    if (!document.body) return null;
    let card = document.getElementById('cd-user-tooltip-card');
    if (card) return card;

    card = document.createElement('div');
    card.id = 'cd-user-tooltip-card';
    card.className = 'cd-user-popover';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-label', 'Thông tin tài khoản');
    card.hidden = true;

    card.innerHTML = `
      <div class="cd-user-popover-header">
        <div class="cd-user-popover-avatar-wrap">
          <img class="cd-user-popover-avatar" alt="Ảnh đại diện" />
          <span class="cd-user-popover-avatar-fallback" hidden></span>
        </div>
        <div class="cd-user-popover-meta">
          <div class="cd-user-popover-name">Sinh viên UIT</div>
          <div class="cd-user-popover-mssv">Đang tải thông tin...</div>
        </div>
      </div>
      <div class="cd-user-popover-divider" role="separator"></div>
      <div class="cd-user-popover-actions">
        <a href="/sinh-vien/ho-so" class="cd-user-popover-profile-tab">
          <span class="cd-user-popover-action-icon" data-user-icon="user"></span>
          <span class="cd-user-popover-action-label">Xem hồ sơ cá nhân</span>
          <span class="cd-user-popover-action-arrow" data-user-icon="chevron-right"></span>
        </a>
        <button type="button" class="cd-user-popover-password-btn">
          <span class="cd-user-popover-action-icon" data-user-icon="key-round"></span>
          <span class="cd-user-popover-action-label">Đổi mật khẩu</span>
        </button>
        <button type="button" class="cd-user-popover-logout-btn">
          <span class="cd-user-popover-action-icon" data-user-icon="log-out"></span>
          <span class="cd-user-popover-action-label">Đăng xuất</span>
        </button>
      </div>
    `;

    const fallbackSlot = card.querySelector('.cd-user-popover-avatar-fallback');
    const fallbackIcon = window.__createLucideIcon?.('circle-user', { width: 22, height: 22, 'stroke-width': 1.8 });
    if (fallbackSlot && fallbackIcon) fallbackSlot.appendChild(fallbackIcon);

    card.querySelectorAll('[data-user-icon]').forEach((slot) => {
      const iconName = slot.getAttribute('data-user-icon');
      const size = slot.classList.contains('cd-user-popover-action-arrow') ? 14 : 15;
      const svg = window.__createLucideIcon?.(iconName, { width: size, height: size, 'stroke-width': 1.9 });
      if (svg) slot.appendChild(svg);
    });

    const avatarImg = card.querySelector('.cd-user-popover-avatar');
    avatarImg?.addEventListener('error', () => {
      avatarImg.hidden = true;
      if (fallbackSlot) fallbackSlot.hidden = false;
    });

    const profileTab = card.querySelector('.cd-user-popover-profile-tab');
    profileTab?.addEventListener('mouseenter', () => {
      if (normalizePath(window.location.pathname) === '/sinh-vien/ho-so') return;
      window.__preloadHoSoRsc?.(null, window.location.pathname || '/trang-chu');
      const nextLink = document.querySelector('nav[aria-label="Điều hướng chính"] a[href="/sinh-vien/ho-so"]');
      nextLink?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, cancelable: true, view: window }));
    });

    profileTab?.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      closeUserTooltipCard();
      setSidebarPeek(false);
      navigateAndSelectTab('/sinh-vien/ho-so', null);
    });

    card.querySelector('.cd-user-popover-password-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      closeUserTooltipCard();
      setSidebarPeek(false);
      window.location.href = 'https://portal.uit.edu.vn/api/auth/change-password';
    });

    const logoutBtn = card.querySelector('.cd-user-popover-logout-btn');
    logoutBtn?.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      closeUserTooltipCard();
      sessionStorage.removeItem('uit_user_profile');
      window.location.href = '/api/auth/logout';
    });

    card.addEventListener('mouseenter', () => {
      clearTimeout(sidebarPeekLeaveTimer);
    });
    card.addEventListener('mouseleave', () => {
      if (!isUserCardOpen) scheduleSidebarPeekClose();
    });

    document.body.appendChild(card);
    return card;
  };

  function closeUserTooltipCard() {
    isUserCardOpen = false;
    const card = document.getElementById('cd-user-tooltip-card');
    if (card) {
      card.classList.remove('is-open');
      card.hidden = true;
    }
    const userBtn = document.getElementById('cd-rail-user-btn') ||
      document.querySelector('#cd-sidebar .cd-rail-btn[data-section="tai-khoan"]');
    userBtn?.setAttribute('aria-expanded', 'false');
    userBtn?.classList.remove('is-popover-open');
  }

  const toggleUserTooltipCard = () => {
    const card = ensureUserTooltipCard();
    if (!card) return;
    const willOpen = !isUserCardOpen;
    if (!willOpen) {
      closeUserTooltipCard();
      scheduleSidebarPeekClose();
      return;
    }

    hideRailFloatingTooltip();
    isUserCardOpen = true;
    syncUserTooltipCardContent();
    card.hidden = false;
    positionUserTooltipCard();
    requestAnimationFrame(() => {
      card.classList.add('is-open');
    });

    const userBtn = document.getElementById('cd-rail-user-btn') ||
      document.querySelector('#cd-sidebar .cd-rail-btn[data-section="tai-khoan"]');
    userBtn?.setAttribute('aria-expanded', 'true');
    userBtn?.classList.add('is-popover-open');
  };

  const resolveSidebarSectionForHref = (href) => {
    const p = normalizePath(href);
    if (p === '/trang-chu') return 'trang-chu';
    if (p === '/sinh-vien/ho-so') return 'tai-khoan';
    if (
      p === '/sinh-vien/tkb' ||
      p === '/sinh-vien/bang-diem' ||
      p === '/sinh-vien/lich-thi' ||
      p === '/sinh-vien/hoan-thi' ||
      p === '/sinh-vien/phuc-khao' ||
      p === '/sinh-vien/lich-coi-thi' ||
      p === '/sinh-vien/khoa-luan' ||
      p === '/sinh-vien/tot-nghiep' ||
      p === '/sinh-vien/de-tai-sinh-vien' ||
      p === '/sinh-vien/bai-bao-khoa-hoc'
    ) {
      return 'hoc-vu';
    }
    if (
      p === '/sinh-vien/lich-sinh-hoat' ||
      p === '/sinh-vien/diem-ren-luyen' ||
      p === '/khao-sat'
    ) {
      return 'sinh-hoat';
    }
    if (
      p === '/sinh-vien/hoc-phi' ||
      p === '/sinh-vien/gia-han-hoc-phi' ||
      p === '/sinh-vien/hoc-bong' ||
      p === '/sinh-vien/giay-xac-nhan' ||
      p === '/sinh-vien/xac-nhan-chung-chi' ||
      p === '/sinh-vien/xin-bang-diem' ||
      p === '/sinh-vien/gui-xe' ||
      p === '/sinh-vien/ngoai-tru' ||
      p === '/sinh-vien/kham-suc-khoe' ||
      p === '/sinh-vien/thoi-hoc-bao-luu' ||
      p === '/sinh-vien/bao-hiem' ||
      p === '/sinh-vien/dang-vien'
    ) {
      return 'hanh-chinh';
    }
    if (
      p === '/sinh-vien/do-that-lac' ||
      p === '/sinh-vien/ho-tro'
    ) {
      return 'tien-ich';
    }
    return '';
  };

  let renderedGroupFilterKey = '';

  const syncGroupFilterBar = (activeHref) => {
    const normalizedActive = normalizePath(activeHref);
    const group = GROUP_BY_HREF.get(normalizedActive);
    const reactRightColumn = document.querySelector('body > div.flex.min-h-screen > div.flex.min-w-0.flex-1');

    if (!group || !reactRightColumn || isExcludedPage(window.location.pathname)) {
      const existing = document.getElementById('cd-group-filter-bar');
      if (existing) existing.hidden = true;
      document.body?.classList.remove('has-cd-group-tabs');
      return;
    }

    lastActiveGroupHref[group.key] = normalizedActive;
    document.body?.classList.add('has-cd-group-tabs');

    let bar = document.getElementById('cd-group-filter-bar');
    const mainEl = reactRightColumn.querySelector('main#main-content') || reactRightColumn.querySelector('main');

    if (!bar) {
      bar = document.createElement('section');
      bar.id = 'cd-group-filter-bar';
      bar.className = 'cd-group-filter-bar';
      renderedGroupFilterKey = '';
    }

    if (mainEl && bar.nextElementSibling !== mainEl) {
      reactRightColumn.insertBefore(bar, mainEl);
    } else if (!bar.parentElement) {
      reactRightColumn.prepend(bar);
    }

    if (renderedGroupFilterKey !== group.key || bar.children.length === 0) {
      bar.replaceChildren();

      const breadcrumb = document.createElement('nav');
      breadcrumb.className = 'cd-group-breadcrumb';
      breadcrumb.setAttribute('aria-label', 'Breadcrumb');
      breadcrumb.innerHTML = `
        <a href="/trang-chu" class="cd-group-breadcrumb-link">Cổng Sinh viên</a>
        <span class="cd-group-breadcrumb-sep" data-group-icon="chevron-right"></span>
        <span class="cd-group-breadcrumb-sec">${group.sectionTitle}</span>
        <span class="cd-group-breadcrumb-sep" data-group-icon="chevron-right"></span>
        <span class="cd-group-breadcrumb-cur" aria-current="page">${group.title}</span>
      `;

      breadcrumb.querySelector('.cd-group-breadcrumb-link')?.addEventListener('click', (e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        navigateAndSelectTab('/trang-chu', null);
      });

      const header = document.createElement('div');
      header.className = 'cd-group-header';
      const titleEl = document.createElement('h1');
      titleEl.className = 'cd-group-title';
      titleEl.textContent = group.title;
      const subEl = document.createElement('p');
      subEl.className = 'cd-group-subtitle';
      subEl.textContent = group.subtitle || '';
      header.append(titleEl, subEl);

      const tablist = document.createElement('div');
      tablist.className = 'cd-group-tablist';
      tablist.setAttribute('role', 'tablist');
      tablist.setAttribute('aria-label', `Bộ lọc ${group.title}`);

      group.tabs.forEach((fTab) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cd-group-tab';
        btn.setAttribute('role', 'tab');
        btn.dataset.filterHref = normalizePath(fTab.href);

        const labelSpan = document.createElement('span');
        labelSpan.className = 'cd-group-tab-label';
        labelSpan.textContent = fTab.label;

        btn.appendChild(labelSpan);

        btn.addEventListener('mouseenter', () => {
          const targetHref = normalizePath(fTab.href);
          if (targetHref === normalizePath(window.location.pathname)) return;
          const nextLink = document.querySelector(`nav[aria-label="Điều hướng chính"] a[href="${targetHref}"]`);
          nextLink?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, cancelable: true, view: window }));
        });

        btn.addEventListener('click', () => {
          const targetHref = normalizePath(fTab.href);
          lastActiveGroupHref[group.key] = targetHref;
          if (targetHref === normalizePath(window.location.pathname)) return;
          bar.querySelectorAll('.cd-group-tab').forEach((el) => {
            const active = el.dataset.filterHref === targetHref;
            el.classList.toggle('is-active', active);
            el.setAttribute('aria-selected', active ? 'true' : 'false');
          });
          navigateAndSelectTab(targetHref, null);
        });

        tablist.appendChild(btn);
      });

      bar.append(breadcrumb, header, tablist);

      bar.querySelectorAll('[data-group-icon]').forEach((slot) => {
        const iconName = slot.getAttribute('data-group-icon');
        const isSep = slot.classList.contains('cd-group-breadcrumb-sep');
        const size = isSep ? 12 : 14;
        const svg = window.__createLucideIcon?.(iconName, {
          width: size,
          height: size,
          'stroke-width': isSep ? 2 : 1.9
        });
        if (svg) slot.appendChild(svg);
      });

      renderedGroupFilterKey = group.key;
    }

    bar.hidden = false;
    bar.querySelectorAll('.cd-group-tab').forEach((btn) => {
      const isActive = btn.dataset.filterHref === normalizedActive;
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
    });
  };

  const renderSubnavItems = (sectionKey, activeHref) => {
    const subnav = document.getElementById('cd-sidebar-subnav');
    if (!subnav) return;

    const tabs = SIDEBAR_SECTION_TABS[sectionKey];
    if (!Array.isArray(tabs) || tabs.length === 0) {
      subnav.replaceChildren();
      renderedSubnavSection = '';
      document.body?.classList.remove('cd-subnav-open');
      return;
    }

    if (renderedSubnavSection !== sectionKey || subnav.children.length === 0) {
      subnav.replaceChildren();
      tabs.forEach((tab) => {
        const isButton = Boolean(tab.wip);
        const link = document.createElement(isButton ? 'button' : 'a');
        if (isButton) {
          link.type = 'button';
        } else {
          link.href = tab.externalUrl || tab.href || '#';
        }
        link.className = 'cd-subnav-item';
        if (tab.wip) link.classList.add('is-wip');
        if (tab.externalUrl) link.classList.add('is-external');
        link.dataset.subnavKey = tab.key;
        if (tab.firstYearDisabled) {
          link.dataset.firstYearDisabled = '1';
        }
        const matchList = Array.isArray(tab.matches)
          ? tab.matches
          : (tab.href ? [tab.href] : []);
        link.dataset.match = matchList.join(',');

        const iconWrap = document.createElement('span');
        iconWrap.className = 'cd-subnav-icon';
        iconWrap.dataset.icon = tab.icon;

        const labelSpan = document.createElement('span');
        labelSpan.className = 'cd-subnav-label';
        labelSpan.textContent = tab.label;

        link.append(iconWrap, labelSpan);

        if (tab.externalUrl) {
          const extWrap = document.createElement('span');
          extWrap.className = 'cd-subnav-ext-icon';
          extWrap.dataset.icon = 'arrow-up-right';
          link.appendChild(extWrap);
        }

        if (!tab.wip && !tab.externalUrl && tab.href) {
          link.addEventListener('mouseenter', () => {
            if (link.classList.contains('cd-nav-disabled')) return;
            const preferredHref = (tab.groupKey && lastActiveGroupHref[tab.groupKey]) || tab.href;
            const targetHref = normalizePath(preferredHref);
            if (targetHref === normalizePath(window.location.pathname)) return;
            const nextLink = document.querySelector(`nav[aria-label="Điều hướng chính"] a[href="${targetHref}"]`);
            nextLink?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, cancelable: true, view: window }));
          });
        }

        link.addEventListener('click', (e) => {
          if (!isButton && (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0)) return;
          e.preventDefault();
          e.stopPropagation();

          if (link.classList.contains('cd-nav-disabled')) return;

          if (tab.wip) {
            showShellToast('Tính năng đang được phát triển', tab.label);
            return;
          }

          closeUserTooltipCard();

          if (tab.externalUrl) {
            setSidebarPeek(false);
            window.__openInWebview?.(tab.externalUrl, tab.label);
            return;
          }

          const preferredHref = (tab.groupKey && lastActiveGroupHref[tab.groupKey]) || tab.href;
          const targetHref = normalizePath(preferredHref);
          setSidebarPeek(false);
          if (targetHref === normalizePath(window.location.pathname)) return;
          navigateAndSelectTab(targetHref, null);
        });

        subnav.appendChild(link);
      });

      renderedSubnavSection = sectionKey;
      renderSidebarIcons();
      updateFirstYearNavState();
    }

    subnav.querySelectorAll('.cd-subnav-item').forEach((link) => {
      const matches = String(link.dataset.match || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => normalizePath(s));
      const isActive = matches.includes(activeHref);
      link.classList.toggle('active', isActive);
      link.setAttribute('aria-current', isActive ? 'page' : 'false');
    });

    document.body?.classList.add('cd-subnav-open');
  };

  const syncSidebarActiveLinks = (activeHref) => {
    const routeSection = resolveSidebarSectionForHref(activeHref);

    if (activeHref !== lastSyncedSubnavPath) {
      lastSyncedSubnavPath = activeHref;
      if (routeSection && Array.isArray(SIDEBAR_SECTION_TABS[routeSection])) {
        openSubnavSection = routeSection;
      } else {
        openSubnavSection = '';
      }
    }

    if (openSubnavSection && Array.isArray(SIDEBAR_SECTION_TABS[openSubnavSection])) {
      renderSubnavItems(openSubnavSection, activeHref);
    } else {
      document.body?.classList.remove('cd-subnav-open');
    }

    const highlightedSection = openSubnavSection || routeSection;

    document.querySelectorAll('#cd-sidebar .cd-rail-btn').forEach((item) => {
      const isDisabled = item.classList.contains('cd-nav-disabled');
      const section = item.getAttribute('data-section') || '';
      const rawHref = item.getAttribute('href');
      const isExternalBtn = Boolean(item.getAttribute('data-external-url'));
      const href = rawHref && !isExternalBtn ? normalizePath(rawHref) : '';
      const isExact = Boolean(href && href === activeHref);
      const isActive =
        !isDisabled &&
        Boolean(section && (section === highlightedSection || (section === 'tai-khoan' && isUserCardOpen)));
      item.classList.toggle('active', isActive);
      item.setAttribute('aria-current', isExact ? 'page' : 'false');
      if (section && Array.isArray(SIDEBAR_SECTION_TABS[section])) {
        item.setAttribute('aria-expanded', openSubnavSection === section ? 'true' : 'false');
      }
      item.setAttribute('aria-disabled', isDisabled ? 'true' : 'false');
    });

    syncUserTooltipCardContent();
    syncShellToggles();
  };

  window.__showHoSoRouteLoader = (targetHref = '/sinh-vien/ho-so') => {
    if (!isPortalHost || isExcludedPage(window.location.pathname)) return;
    if (normalizePath(window.location.pathname) === normalizePath(targetHref)) return;

    clearTimeout(routeLoaderHideTimer);
    pendingRouteHref = normalizePath(targetHref);
    syncSidebarActiveLinks(pendingRouteHref);
    document.body.classList.add('cd-route-loading');

    const reactRightColumn = document.querySelector('body > div.flex.min-h-screen > div.flex.min-w-0.flex-1');
    if (!reactRightColumn) return;

    let loader = document.getElementById('cd-route-loader');
    if (!loader) {
      loader = document.createElement('div');
      loader.id = 'cd-route-loader';
      loader.setAttribute('role', 'status');
      loader.setAttribute('aria-live', 'polite');
      loader.innerHTML = `
        <div class="cd-route-loader-spinner" aria-hidden="true"></div>
        <div class="cd-route-loader-text">Đang tải hồ sơ cá nhân...</div>
      `;
      reactRightColumn.prepend(loader);
    } else {
      loader.classList.remove('is-hiding');
    }

    clearTimeout(routeLoaderSafetyTimer);
    routeLoaderSafetyTimer = setTimeout(() => window.__hideHoSoRouteLoader(true), 15000);
  };

  let routeLoaderHideAttempt = 0;

  window.__hideHoSoRouteLoader = (restoreCurrentActive = false) => {
    clearTimeout(routeLoaderSafetyTimer);
    clearTimeout(routeLoaderHideTimer);
    routeLoaderHideAttempt += 1;
    const wasPending = Boolean(pendingRouteHref);
    pendingRouteHref = '';
    document.body.classList.remove('cd-route-loading');

    if (
      normalizePath(window.location.pathname) === '/sinh-vien/ho-so' &&
      typeof window.__updateCustomRouteState === 'function'
    ) {
      window.__updateCustomRouteState();
    } else if (restoreCurrentActive && wasPending) {
      syncSidebarActiveLinks(normalizePath(window.location.pathname));
    }

    const loader = document.getElementById('cd-route-loader');
    if (!loader) return;
    loader.classList.add('is-hiding');
    setTimeout(() => {
      if (!pendingRouteHref) loader.remove();
    }, 190);
  };

  window.__scheduleHideHoSoRouteLoader = () => {
    clearTimeout(routeLoaderHideTimer);
    const token = ++routeLoaderHideAttempt;
    const startedAt = Date.now();

    const checkAndHide = () => {
      if (token !== routeLoaderHideAttempt) return;
      const isTargetRoute = normalizePath(window.location.pathname) === '/sinh-vien/ho-so';
      const mainContent = document.querySelector('main#main-content') || document.querySelector('main');
      const hasContent = Boolean(mainContent && mainContent.textContent.trim().length > 0);
      const timedOut = Date.now() - startedAt > 2000;

      if ((isTargetRoute && hasContent) || timedOut) {
        requestAnimationFrame(() => {
          if (token === routeLoaderHideAttempt) {
            window.__hideHoSoRouteLoader(true);
          }
        });
        return;
      }

      routeLoaderHideTimer = setTimeout(checkAndHide, 25);
    };

    checkAndHide();
  };

  // 4. Titlebar Search, Tab Activation, and Student Year Checks
  const RAW_SEARCH_CONFIG = window.__UIT_SEARCH_ITEMS__;
  const DEEP_SEARCH_ITEMS = Array.isArray(RAW_SEARCH_CONFIG)
    ? RAW_SEARCH_CONFIG
    : (Array.isArray(RAW_SEARCH_CONFIG?.items) ? RAW_SEARCH_CONFIG.items : []);
  const EXCLUDED_SEARCH_TITLES = Array.isArray(RAW_SEARCH_CONFIG?.excludeTitles)
    ? RAW_SEARCH_CONFIG.excludeTitles
    : [];

  const normalizeText = (str) =>
    (str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd');

  const FIRST_YEAR_DISABLED_HREFS = new Set([
    '/sinh-vien/khoa-luan',
    '/sinh-vien/tot-nghiep'
  ]);

  const getStudentYearStatus = (metaText) => {
    const raw = metaText || cachedProfile?.meta || '';
    // Course code format: <course-name><enrollment-year><class-number> (e.g. "KHMT2026.2")
    const match = raw.match(/\b([A-Za-zÀ-ỹ]{2,})(20\d{2})(?:\.\d+|\d+)\b/);
    if (!match) {
      return { courseCode: '', enrollmentYear: null, yearDiff: null, isFirstYear: false };
    }
    const enrollmentYear = Number(match[2]);
    const currentYear = new Date().getFullYear();
    const yearDiff = currentYear - enrollmentYear;
    return {
      courseCode: match[0],
      enrollmentYear,
      yearDiff,
      isFirstYear: yearDiff <= 0
    };
  };

  const isFirstYearStudent = () => getStudentYearStatus().isFirstYear;

  const syncActivityFilter = () => {
    if (isPortalHost && normalizePath(location.pathname) === '/sinh-vien/lich-sinh-hoat') {
      const id = cachedProfile?.studentId;
      const cohort = getStudentYearStatus().enrollmentYear ??
        (/^\d{8}$/.test(id) ? 2000 + Number(id.slice(0, 2)) : null);
      window.__syncLichSinhHoatFilter(cohort);
    } else {
      document.getElementById('cd-lsh-filter')?.remove();
    }
  };

  const updateFirstYearNavState = () => {
    const sidebar = document.getElementById('cd-sidebar');
    if (!sidebar) return;

    const disableGraduation = isFirstYearStudent();
    sidebar.querySelectorAll('[data-first-year-disabled="1"]').forEach((link) => {
      link.classList.toggle('cd-nav-disabled', disableGraduation);
      link.hidden = disableGraduation;
      if (disableGraduation) {
        link.setAttribute('aria-disabled', 'true');
        link.setAttribute('aria-current', 'false');
        link.tabIndex = -1;
      } else {
        link.removeAttribute('aria-disabled');
        if (!link.classList.contains('active')) link.tabIndex = 0;
      }
    });

    // Hide a group heading when every link in that group is disabled.
    sidebar.querySelectorAll('.nav-group').forEach((group) => {
      let sibling = group.nextElementSibling;
      let hasVisibleLink = false;
      while (sibling && !sibling.classList.contains('nav-group')) {
        if (
          sibling.tagName === 'A' &&
          !sibling.classList.contains('cd-nav-disabled') &&
          !sibling.hidden
        ) {
          hasVisibleLink = true;
          break;
        }
        sibling = sibling.nextElementSibling;
      }
      group.classList.toggle('cd-nav-disabled', !hasVisibleLink);
    });
  };

  const FALLBACK_RAIL_ICON_NODES = {
    'portal-hub': [
      ['circle', { cx: '12', cy: '12.4', r: '2.4' }],
      ['circle', { cx: '12', cy: '4.6', r: '1.65' }],
      ['circle', { cx: '19.42', cy: '9.99', r: '1.65' }],
      ['circle', { cx: '16.58', cy: '18.71', r: '1.65' }],
      ['circle', { cx: '7.42', cy: '18.71', r: '1.65' }],
      ['circle', { cx: '4.58', cy: '9.99', r: '1.65' }],
      ['path', { d: 'M12 10V6.25' }],
      ['path', { d: 'm14.28 11.66 3.57-1.16' }],
      ['path', { d: 'm13.41 14.34 2.2 3.03' }],
      ['path', { d: 'm10.59 14.34-2.2 3.03' }],
      ['path', { d: 'm9.72 11.66-3.57-1.16' }]
    ],
    'scroll-doc': [
      ['path', { d: 'M8 3h10a1 1 0 0 1 1 1v15a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-1h11v1a2 2 0 0 0 2 2' }],
      ['path', { d: 'M7 18V4a1 1 0 0 1 1-1' }],
      ['path', { d: 'M11 8h4.5' }],
      ['path', { d: 'M11 12h4.5' }]
    ],
    widgets: [
      ['rect', { x: '3', y: '3', width: '7', height: '7', rx: '1' }],
      ['rect', { x: '3', y: '14', width: '7', height: '7', rx: '1' }],
      ['rect', { x: '14', y: '14', width: '7', height: '7', rx: '1' }],
      ['path', { d: 'M16.8 2.3a1 1 0 0 1 1.4 0l3.5 3.5a1 1 0 0 1 0 1.4l-3.5 3.5a1 1 0 0 1-1.4 0l-3.5-3.5a1 1 0 0 1 0-1.4Z' }]
    ],
    'circle-user': [
      ['circle', { cx: '12', cy: '12', r: '10' }],
      ['circle', { cx: '12', cy: '10', r: '3' }],
      ['path', { d: 'M7 20.662V19a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v1.662' }]
    ],
    'calendar-days': [
      ['path', { d: 'M8 2v3' }],
      ['path', { d: 'M16 2v3' }],
      ['rect', { x: '3', y: '3', width: '18', height: '18', rx: '2' }],
      ['path', { d: 'M3 9h18' }],
      ['path', { d: 'M8 13h.01' }],
      ['path', { d: 'M12 13h.01' }],
      ['path', { d: 'M16 13h.01' }],
      ['path', { d: 'M8 17h.01' }],
      ['path', { d: 'M12 17h.01' }],
      ['path', { d: 'M16 17h.01' }]
    ]
  };

  const buildFallbackRailSvg = (nodes, size = 20, strokeWidth = 1.75) => {
    if (!Array.isArray(nodes)) return null;
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('xmlns', svgNS);
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', String(strokeWidth));
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    nodes.forEach(([tag, attrs]) => {
      const child = document.createElementNS(svgNS, tag);
      Object.entries(attrs || {}).forEach(([k, v]) => child.setAttribute(k, String(v)));
      svg.appendChild(child);
    });
    return svg;
  };

  const renderSidebarIcons = () => {
    const icons = window.__UIT_NAV_ICONS__ || {};
    document.querySelectorAll('#cd-sidebar [data-icon]').forEach((slot) => {
      const key = slot.getAttribute('data-icon');
      const isExtIcon = slot.classList.contains('cd-subnav-ext-icon');
      const isSubnav = slot.classList.contains('cd-subnav-icon') || isExtIcon;
      const size = isExtIcon ? 12 : (isSubnav ? 14 : 20);
      const strokeWidth = isSubnav ? 1.85 : 1.75;
      const stamp = `lucide:${key}:${size}`;
      if (slot.dataset.iconRendered === stamp) return;
      const svg = (typeof window.__createLucideIcon === 'function'
        ? window.__createLucideIcon(key, { width: size, height: size, 'stroke-width': strokeWidth })
        : null) || buildFallbackRailSvg(FALLBACK_RAIL_ICON_NODES[key], size, strokeWidth);
      if (svg) {
        slot.replaceChildren(svg);
        slot.dataset.iconRendered = stamp;
        return;
      }
      const markup = icons[key];
      if (markup) {
        slot.innerHTML = markup;
        slot.dataset.iconRendered = stamp;
      }
    });
  };

  const TKB_HEADER_BTN_CLASS =
    'inline-flex items-center justify-center gap-2 whitespace-nowrap text-sm font-medium ring-offset-background transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 border border-input bg-background hover:bg-accent hover:text-accent-foreground shadow-sm h-9 rounded-md px-3 cursor-pointer';

  const customizeHoSoHeader = () => {
    if (normalizePath(window.location.pathname) !== '/sinh-vien/ho-so') return;
    const main = document.querySelector('main#main-content') || document.querySelector('main');
    if (!main) return;

    const pageRoot = main.querySelector(':scope > div') || main;
    const directChildren = Array.from(pageRoot.children).filter(
      (el) => el instanceof HTMLElement
    );

    const headerEl =
      directChildren.find(
        (el) =>
          !el.querySelector('[role="tablist"], form') &&
          Boolean(el.querySelector('img[src*="anh-the"], h2, button'))
      ) ||
      directChildren.find((el) => !el.querySelector('[role="tablist"], form'));

    if (!headerEl) return;

    if (headerEl.className !== 'mb-3 space-y-1') {
      headerEl.className = 'mb-3 space-y-1';
    }

    const exportBtn =
      Array.from(headerEl.querySelectorAll('button, a')).find((btn) =>
        normalizeText(btn.textContent).includes('ly lich sv')
      ) || headerEl.querySelector('button');

    let breadcrumbNav = headerEl.querySelector('#cd-hoso-breadcrumb');
    if (!breadcrumbNav) {
      breadcrumbNav = document.createElement('nav');
      breadcrumbNav.id = 'cd-hoso-breadcrumb';
      breadcrumbNav.setAttribute('aria-label', 'Breadcrumb');
      breadcrumbNav.className = 'flex items-center text-xs text-muted-foreground';
      breadcrumbNav.innerHTML = `
        <span class="flex items-center">
          <a class="hover:text-foreground transition-colors" href="/sinh-vien">Cổng Sinh viên</a>
        </span>
        <span class="flex items-center">
          <i data-lucide="chevron-right" class="mx-1 h-3 w-3"></i>
          <span aria-current="page" class="text-foreground">Hồ sơ cá nhân</span>
        </span>
      `;
      window.__hydrateLucideIcons?.(breadcrumbNav);
    }

    let headerRow = headerEl.querySelector('#cd-hoso-header-row');
    if (!headerRow) {
      headerRow = document.createElement('div');
      headerRow.id = 'cd-hoso-header-row';
      headerRow.className = 'flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4';
      headerRow.innerHTML = `
        <div id="cd-hoso-header-left" class="min-w-0 flex-1 space-y-1">
          <h1 class="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">Hồ sơ cá nhân</h1>
          <p class="text-sm leading-relaxed text-muted-foreground">Thông tin lý lịch cá nhân, gia đình, học vụ và hồ sơ sinh viên.</p>
        </div>
        <div id="cd-hoso-actions" class="flex flex-wrap items-center gap-2 sm:shrink-0"></div>
      `;
    }

    if (headerEl.firstElementChild !== breadcrumbNav) {
      headerEl.prepend(breadcrumbNav);
    }
    if (breadcrumbNav.nextElementSibling !== headerRow) {
      breadcrumbNav.after(headerRow);
    }

    const actionsWrap = headerRow.querySelector('#cd-hoso-actions');
    if (exportBtn && actionsWrap) {
      exportBtn.setAttribute('data-cd-hoso-export-btn', '1');
      if (exportBtn.className !== TKB_HEADER_BTN_CLASS) {
        exportBtn.className = TKB_HEADER_BTN_CLASS;
      }
      const btnSvg = exportBtn.querySelector('svg');
      if (btnSvg && btnSvg.getAttribute('class') !== 'lucide lucide-file-down mr-2 h-4 w-4') {
        btnSvg.setAttribute('class', 'lucide lucide-file-down mr-2 h-4 w-4');
      }
      exportBtn.hidden = false;
      exportBtn.removeAttribute('aria-hidden');
      if (exportBtn.parentElement !== actionsWrap) {
        actionsWrap.appendChild(exportBtn);
      }
    }

    Array.from(headerEl.children).forEach((child) => {
      if (!(child instanceof HTMLElement)) return;
      if (child === breadcrumbNav || child === headerRow) return;
      child.setAttribute('data-cd-hoso-hidden', '1');
      child.hidden = true;
      child.setAttribute('aria-hidden', 'true');
    });

    headerEl.setAttribute('data-cd-hoso-header', '1');
  };

  const hideHoSoBhytTab = () => {
    if (normalizePath(window.location.pathname) !== '/sinh-vien/ho-so') return;
    const tabs = Array.from(document.querySelectorAll('main [role="tab"]'));
    if (tabs.length === 0) return;

    let bhytActive = false;
    tabs.forEach((tab) => {
      const norm = normalizeText(tab.textContent.trim());
      if (norm === 'bhyt' || norm.includes('bhyt') || norm.includes('bao hiem y te')) {
        if (tab.getAttribute('data-state') === 'active' || tab.getAttribute('aria-selected') === 'true') {
          bhytActive = true;
        }
        tab.hidden = true;
        tab.dataset.cdHiddenTab = '1';
        tab.setAttribute('aria-hidden', 'true');
        tab.tabIndex = -1;
        tab.style.setProperty('display', 'none', 'important');

        const panelId = tab.getAttribute('aria-controls');
        if (panelId) {
          const panel = document.getElementById(panelId);
          if (panel) {
            panel.hidden = true;
            panel.style.setProperty('display', 'none', 'important');
          }
        }
      }
    });

    if (bhytActive) {
      const fallbackTab = tabs.find((t) => !t.hidden && t.dataset.cdHiddenTab !== '1');
      if (fallbackTab) {
        fallbackTab.click();
      }
    }
  };

  const activatePortalTab = (tabLabel) => {
    if (!tabLabel) return;
    const targetNorm = normalizeText(tabLabel);

    const tryClickTab = () => {
      if (normalizePath(window.location.pathname) === '/sinh-vien/tkb') {
        const customTabs = Array.from(document.querySelectorAll('#cd-tkb-view [role="tab"]'))
          .filter((t) => !t.hidden);
        const customMatch = customTabs.find((t) => normalizeText(t.textContent).includes(targetNorm));
        if (customMatch) {
          if (typeof window.__setTkbActiveTab === 'function') {
            window.__setTkbActiveTab(tabLabel);
          } else {
            customMatch.click();
          }
          return true;
        }
      }

      const tabs = Array.from(document.querySelectorAll('main [role="tab"]'))
        .filter((t) => !t.hidden && t.dataset.cdHiddenTab !== '1');
      const match = tabs.find((t) => normalizeText(t.textContent).includes(targetNorm));
      if (!match) return false;

      if (match.getAttribute('data-state') !== 'active') {
        match.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, view: window }));
        match.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, view: window }));
        match.click();
      }
      match.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      return true;
    };

    if (tryClickTab()) return;

    const observer = new MutationObserver(() => {
      if (tryClickTab()) observer.disconnect();
    });
    observer.observe(document.body, { childList: true, subtree: true });
    setTimeout(() => observer.disconnect(), 10000);
  };

  const navigateAndSelectTab = (href, tabMatch, label = '') => {
    if (!href) return;

    let resolvedUrl = '';
    try {
      resolvedUrl = new URL(href, window.location.origin).href;
    } catch {}

    if (resolvedUrl && !isNativePortalUrl(resolvedUrl)) {
      closeUserTooltipCard();
      setSidebarPeek(false);
      window.__openInWebview?.(resolvedUrl, label || href);
      return;
    }

    const targetPath = normalizePath(href);
    if (isFirstYearStudent() && FIRST_YEAR_DISABLED_HREFS.has(targetPath)) {
      return;
    }

    closeUserTooltipCard();
    setSidebarPeek(false);

    const currentPath = normalizePath(window.location.pathname);

    if (currentPath === targetPath) {
      activatePortalTab(tabMatch);
      return;
    }

    const sidebarLink = Array.from(document.querySelectorAll('#cd-sidebar .cd-nav a:not([data-external-url])'))
      .find((a) => normalizePath(a.getAttribute('href')) === targetPath);

    if (sidebarLink) {
      sidebarLink.click();
    } else {
      const hasHoSoCache = typeof window.__hasHoSoRscCache === 'function'
        ? window.__hasHoSoRscCache()
        : Boolean(window.__uitHoSoRscCache);
      if (targetPath === '/sinh-vien/ho-so' && !hasHoSoCache) {
        window.__showHoSoRouteLoader?.('/sinh-vien/ho-so');
      } else if (pendingRouteHref) {
        window.__hideHoSoRouteLoader?.(false);
      }
      const nativeLink = document.querySelector(`nav[aria-label="Điều hướng chính"] a[href="${targetPath}"]`);
      if (nativeLink) nativeLink.click();
      else window.location.href = targetPath;
    }

    if (tabMatch) {
      activatePortalTab(tabMatch);
    }
  };

  window.__navigateAndSelectTab = navigateAndSelectTab;

  const formatNavGroupTitle = (rawText) => {
    const cleaned = String(rawText || '').replace(/\s+/g, ' ').trim();
    if (!cleaned) return '';
    return cleaned.charAt(0).toUpperCase() + cleaned.slice(1).toLowerCase();
  };

  const PORTAL_NAV_CATALOG = [
    { href: '/trang-chu', groupTitle: 'Tổng quan', pageTitle: 'Trang chủ' },
    { href: 'https://portal.uit.edu.vn/', groupTitle: 'Tổng quan', pageTitle: 'Cổng thông tin chung' },
    { href: '/sinh-vien/ho-so', groupTitle: 'Tài khoản', pageTitle: 'Hồ sơ cá nhân' },
    { href: '/sinh-vien/tkb', groupTitle: 'Học vụ', pageTitle: 'Thời khóa biểu' },
    { href: '/sinh-vien/bang-diem', groupTitle: 'Học vụ', pageTitle: 'Kết quả học tập' },
    { href: '/sinh-vien/lich-thi', groupTitle: 'Học vụ > Thi cử', pageTitle: 'Lịch thi' },
    { href: '/sinh-vien/hoan-thi', groupTitle: 'Học vụ > Thi cử', pageTitle: 'Hoãn thi & Thi lại' },
    { href: '/sinh-vien/phuc-khao', groupTitle: 'Học vụ > Thi cử', pageTitle: 'Phúc khảo điểm' },
    { href: '/sinh-vien/lich-coi-thi', groupTitle: 'Học vụ > Thi cử', pageTitle: 'Lịch coi thi' },
    { href: '/sinh-vien/tot-nghiep', groupTitle: 'Học vụ > Tốt nghiệp', pageTitle: 'Đăng ký xét tốt nghiệp' },
    { href: '/sinh-vien/khoa-luan', groupTitle: 'Học vụ > Tốt nghiệp', pageTitle: 'Khóa luận tốt nghiệp' },
    { href: '/sinh-vien/de-tai-sinh-vien', groupTitle: 'Học vụ > Nghiên cứu khoa học', pageTitle: 'Đề tài sinh viên' },
    { href: '/sinh-vien/bai-bao-khoa-hoc', groupTitle: 'Học vụ > Nghiên cứu khoa học', pageTitle: 'Bài báo khoa học' },
    { href: '/sinh-vien/lich-sinh-hoat', groupTitle: 'Hoạt động sinh hoạt', pageTitle: 'Lịch sinh hoạt' },
    { href: '/sinh-vien/diem-ren-luyen', groupTitle: 'Hoạt động sinh hoạt', pageTitle: 'Điểm rèn luyện' },
    { href: '/khao-sat', groupTitle: 'Hoạt động sinh hoạt', pageTitle: 'Khảo sát nhà trường' },
    { href: '/sinh-vien/hoc-phi', groupTitle: 'Hành chính > Tài chính', pageTitle: 'Học phí' },
    { href: '/sinh-vien/gia-han-hoc-phi', groupTitle: 'Hành chính > Tài chính', pageTitle: 'Gia hạn học phí' },
    { href: '/sinh-vien/hoc-bong', groupTitle: 'Hành chính > Tài chính', pageTitle: 'Học bổng' },
    { href: '/sinh-vien/giay-xac-nhan', groupTitle: 'Hành chính > Giấy tờ và thủ tục', pageTitle: 'Giấy xác nhận' },
    { href: '/sinh-vien/xac-nhan-chung-chi', groupTitle: 'Hành chính > Giấy tờ và thủ tục', pageTitle: 'Chứng chỉ' },
    { href: '/sinh-vien/xin-bang-diem', groupTitle: 'Hành chính > Giấy tờ và thủ tục', pageTitle: 'Bảng điểm' },
    { href: '/sinh-vien/gui-xe', groupTitle: 'Hành chính > Giấy tờ và thủ tục', pageTitle: 'Gửi xe' },
    { href: '/sinh-vien/ngoai-tru', groupTitle: 'Hành chính > Giấy tờ và thủ tục', pageTitle: 'Ngoại trú & tạm trú' },
    { href: '/sinh-vien/thoi-hoc-bao-luu', groupTitle: 'Hành chính > Giấy tờ và thủ tục', pageTitle: 'Thôi học / Bảo lưu' },
    { href: '/sinh-vien/dang-vien', groupTitle: 'Hành chính > Giấy tờ và thủ tục', pageTitle: 'Đảng viên' },
    { href: '/sinh-vien/bao-hiem', groupTitle: 'Hành chính > Y tế và bảo hiểm', pageTitle: 'Bảo hiểm' },
    { href: '/sinh-vien/kham-suc-khoe', groupTitle: 'Hành chính > Y tế và bảo hiểm', pageTitle: 'Khám sức khỏe' },
    { href: '/sinh-vien/do-that-lac', groupTitle: 'Tiện ích', pageTitle: 'Tìm đồ thất lạc' },
    { href: 'https://nms.uit.edu.vn', groupTitle: 'Tiện ích', pageTitle: 'Lưu lượng mạng' },
    { href: '/sinh-vien/ho-tro', groupTitle: 'Tiện ích', pageTitle: 'Hỗ trợ' }
  ];

  const normalizeCatalogKey = (rawHref) => {
    const str = String(rawHref || '').trim();
    if (/^https?:\/\//i.test(str)) {
      return str.replace(/\/+$/, '');
    }
    return normalizePath(str);
  };

  const collectSidebarHierarchy = () => {
    const byHref = new Map();
    const entries = [];
    const firstYear = isFirstYearStudent();

    PORTAL_NAV_CATALOG.forEach((item) => {
      const href = normalizeCatalogKey(item.href);
      const info = {
        href,
        rawHref: item.href,
        groupTitle: item.groupTitle,
        pageTitle: item.pageTitle,
        disabled: firstYear && FIRST_YEAR_DISABLED_HREFS.has(href)
      };
      byHref.set(href, info);
      entries.push(info);
    });

    return { byHref, entries };
  };

  const resolveDestinationHierarchy = (item, navByHref) => {
    const targetHref = normalizeCatalogKey(item.href);
    const navInfo = navByHref.get(targetHref);

    if (navInfo) {
      const isPageRoot =
        !item.tabMatch &&
        normalizeText(item.title) === normalizeText(navInfo.pageTitle);

      if (isPageRoot) {
        return navInfo.groupTitle || 'Trang chính';
      }

      const chain = [navInfo.groupTitle, navInfo.pageTitle].filter(Boolean);
      if (chain.length > 0) {
        return chain.join(' > ');
      }
    }

    return item.sub || 'Trang chính';
  };

  const buildSearchIndex = () => {
    const firstYear = isFirstYearStudent();
    const { byHref: navByHref, entries: sidebarEntries } = collectSidebarHierarchy();

    const filteredDeepItems = DEEP_SEARCH_ITEMS
      .filter((item) => {
        const targetHref = normalizeCatalogKey(item.href);
        if (firstYear && FIRST_YEAR_DISABLED_HREFS.has(targetHref)) {
          return false;
        }
        const navInfo = navByHref.get(targetHref);
        if (navInfo?.disabled) {
          return false;
        }
        return true;
      })
      .map((item) => ({
        ...item,
        sub: resolveDestinationHierarchy(item, navByHref)
      }));

    const customPageHrefs = new Set(
      filteredDeepItems.filter((item) => !item.tabMatch).map((item) => normalizeCatalogKey(item.href))
    );
    const excludedTitleSet = new Set(
      EXCLUDED_SEARCH_TITLES.map((t) => normalizeText(String(t).trim())).filter(Boolean)
    );

    const navItems = sidebarEntries
      .filter((entry) => {
        if (entry.disabled) return false;
        if (firstYear && FIRST_YEAR_DISABLED_HREFS.has(entry.href)) return false;
        const titleNorm = normalizeText(entry.pageTitle);
        return !customPageHrefs.has(entry.href) && !excludedTitleSet.has(titleNorm);
      })
      .map((entry) => ({
        title: entry.pageTitle,
        sub: entry.groupTitle || 'Trang chính',
        href: entry.rawHref || entry.href,
        tabMatch: null,
        keywords: ''
      }));

    return [...filteredDeepItems, ...navItems];
  };

  const bindTitlebarSearch = () => {
    const titlebar = document.getElementById('cd-titlebar');
    const searchInput = document.getElementById('cd-search-input');
    const searchResults = document.getElementById('cd-search-results');
    const searchToggleBtn = document.getElementById('cd-search-toggle-btn');
    const itemTemplate = document.getElementById('cd-search-item-template');
    const emptyTemplate = document.getElementById('cd-search-empty-template');
    if (!searchInput || !searchResults || searchInput.dataset.bound === '1') return;

    searchInput.dataset.bound = '1';
    let activeIndex = 0;
    let currentMatches = [];

    const setCompactSearchOpen = (open) => {
      if (!titlebar) return;
      titlebar.classList.toggle('is-compact-search-open', Boolean(open));
      if (searchToggleBtn) {
        searchToggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      }
      if (!open) {
        searchResults.hidden = true;
      }
    };

    const clampDropdownPosition = () => {
      if (searchResults.hidden) return;
      searchResults.style.left = '50%';
      searchResults.style.transform = 'translateX(-50%)';
      const rect = searchResults.getBoundingClientRect();
      const margin = 12;
      let shiftX = 0;
      if (rect.left < margin) {
        shiftX = margin - rect.left;
      } else if (rect.right > window.innerWidth - margin) {
        shiftX = (window.innerWidth - margin) - rect.right;
      }
      if (shiftX !== 0) {
        searchResults.style.transform = `translateX(calc(-50% + ${Math.round(shiftX)}px))`;
      }
    };

    const renderResults = (query) => {
      const q = normalizeText(query.trim()).replace(/\s+/g, ' ');
      if (!q) {
        searchResults.hidden = true;
        return;
      }

      const queryTokens = q.split(' ').filter(Boolean);

      currentMatches = buildSearchIndex()
        .map((item, idx) => {
          const keywordsText = Array.isArray(item.keywords)
            ? item.keywords.join(' ')
            : (item.keywords || '');
          const normTitle = normalizeText(item.title);
          const normSub = normalizeText(item.sub);
          const normKeywords = normalizeText(keywordsText);
          const haystack = `${normTitle} ${normSub} ${normKeywords}`;

          const matched =
            haystack.includes(q) ||
            queryTokens.every((token) => haystack.includes(token));
          if (!matched) return null;

          let score = 4;
          if (normTitle === q) score = 0;
          else if (normTitle.startsWith(q)) score = 1;
          else if (normTitle.includes(q)) score = 2;
          else if (normSub.includes(q)) score = 3;

          return { item, score, idx };
        })
        .filter(Boolean)
        .sort((a, b) => (a.score - b.score) || (a.idx - b.idx))
        .slice(0, 8)
        .map((entry) => entry.item);

      activeIndex = 0;
      searchResults.replaceChildren();

      if (currentMatches.length === 0) {
        if (emptyTemplate) {
          searchResults.appendChild(emptyTemplate.content.cloneNode(true));
        }
        searchResults.hidden = false;
        clampDropdownPosition();
        return;
      }

      currentMatches.forEach((item, idx) => {
        let btn;
        if (itemTemplate) {
          const fragment = itemTemplate.content.cloneNode(true);
          btn = fragment.querySelector('.cd-search-item');
          const titleEl = fragment.querySelector('.cd-search-item-title');
          const subEl = fragment.querySelector('.cd-search-item-sub');
          if (titleEl) titleEl.textContent = item.title;
          if (subEl) subEl.textContent = `trong: ${item.sub}`;
          if (btn && idx === 0) btn.classList.add('is-selected');
          if (btn) {
            btn.addEventListener('mousedown', (e) => {
              e.preventDefault();
              searchResults.hidden = true;
              searchInput.value = '';
              setCompactSearchOpen(false);
              navigateAndSelectTab(item.href, item.tabMatch, item.title);
            });
          }
          searchResults.appendChild(fragment);
        }
      });

      searchResults.hidden = false;
      clampDropdownPosition();
    };

    if (searchToggleBtn && searchToggleBtn.dataset.bound !== '1') {
      searchToggleBtn.dataset.bound = '1';
      searchToggleBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const nextState = !titlebar?.classList.contains('is-compact-search-open');
        setCompactSearchOpen(nextState);
        if (nextState) {
          searchInput.focus();
          renderResults(searchInput.value);
        }
      });
    }

    searchInput.addEventListener('input', (e) => renderResults(e.target.value));
    searchInput.addEventListener('focus', (e) => renderResults(e.target.value));
    searchInput.addEventListener('blur', () => {
      setTimeout(() => {
        searchResults.hidden = true;
        setCompactSearchOpen(false);
      }, 150);
    });

    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        searchResults.hidden = true;
        setCompactSearchOpen(false);
        searchInput.blur();
        return;
      }

      if (searchResults.hidden || currentMatches.length === 0) return;

      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const delta = e.key === 'ArrowDown' ? 1 : -1;
        activeIndex = (activeIndex + delta + currentMatches.length) % currentMatches.length;
        const items = searchResults.querySelectorAll('.cd-search-item');
        items.forEach((el, i) => {
          el.classList.toggle('is-selected', i === activeIndex);
        });
        items[activeIndex]?.scrollIntoView({ block: 'nearest' });
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const chosen = currentMatches[activeIndex];
        if (chosen) {
          searchResults.hidden = true;
          searchInput.value = '';
          setCompactSearchOpen(false);
          searchInput.blur();
          navigateAndSelectTab(chosen.href, chosen.tabMatch, chosen.title);
        }
      }
    });

    if (!window.__cdSearchShortcutBound) {
      window.__cdSearchShortcutBound = true;
      window.addEventListener('resize', () => {
        if (window.innerWidth > 780) {
          document.getElementById('cd-titlebar')?.classList.remove('is-compact-search-open');
          document.getElementById('cd-search-toggle-btn')?.setAttribute('aria-expanded', 'false');
        }
        clampDropdownPosition();
      });

      document.addEventListener('click', (e) => {
        const tb = document.getElementById('cd-titlebar');
        const wrap = document.getElementById('cd-search-wrap');
        const toggle = document.getElementById('cd-search-toggle-btn');
        if (
          tb?.classList.contains('is-compact-search-open') &&
          wrap &&
          !wrap.contains(e.target) &&
          (!toggle || !toggle.contains(e.target))
        ) {
          setCompactSearchOpen(false);
        }
      });

      document.addEventListener('keydown', (e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
          if (!document.documentElement.classList.contains('uit-custom-shell')) return;
          if (document.documentElement.classList.contains('uit-webview-active')) return;
          if (document.documentElement.classList.contains('uit-config-modal-open')) return;
          e.preventDefault();
          const tb = document.getElementById('cd-titlebar');
          if (tb && window.innerWidth <= 780) {
            tb.classList.add('is-compact-search-open');
            document.getElementById('cd-search-toggle-btn')?.setAttribute('aria-expanded', 'true');
          }
          document.getElementById('cd-search-input')?.focus();
        }
      });
    }
  };

  // 5. Folder-based theme pack management & titlebar dropdown menus
  const closeThemeDropdown = () => {
    const themeDropdown = document.getElementById('cd-theme-dropdown');
    const importBtn = document.getElementById('cd-import-theme-btn');
    if (themeDropdown) themeDropdown.classList.remove('is-open');
    if (importBtn) importBtn.setAttribute('aria-expanded', 'false');
  };

  const themeSupportsMode = (state, mode) => {
    if (!state || !state.hasTheme) return true;
    const effective = resolveEffectiveTheme(mode);
    const declared = state.metadata?.colorSchemes;
    if (Array.isArray(declared) && declared.length > 0) {
      return declared.includes(effective);
    }
    return Boolean(state.rawHasColorSchemes);
  };

  const applyThemeState = (nextState = currentThemeState) => {
    currentThemeState = nextState || {
      hasTheme: false,
      enabled: false,
      themeDir: '',
      folderName: '',
      metadata: null,
      compatibility: null,
      compiledCss: '',
      rawHasColorSchemes: false
    };
    window.__UIT_THEME_STATE__ = currentThemeState;

    const disableTheme = isExcludedPage(window.location.pathname);
    hasCustomTheme = Boolean(
      currentThemeState.hasTheme && currentThemeState.enabled && currentThemeState.compiledCss
    );

    let styleEl = document.getElementById('cd-custom-theme-style');
    if (hasCustomTheme && !disableTheme) {
      if (!styleEl) {
        styleEl = document.createElement('style');
        styleEl.id = 'cd-custom-theme-style';
      }
      styleEl.textContent = currentThemeState.compiledCss;
      if (document.documentElement) {
        document.documentElement.appendChild(styleEl);
      }
    } else if (styleEl) {
      styleEl.remove();
    }

    const importBtn = document.getElementById('cd-import-theme-btn');
    const packInfoEl = document.getElementById('cd-theme-pack-info');
    const packIconEl = document.getElementById('cd-theme-pack-icon');
    const packNameEl = document.getElementById('cd-theme-pack-name');
    const packVersionEl = document.getElementById('cd-theme-pack-version');
    const packSubEl = document.getElementById('cd-theme-pack-sub');
    const packWarnEl = document.getElementById('cd-theme-pack-warn');
    const toggleBtn = document.getElementById('cd-theme-toggle-btn');
    const reloadBtn = document.getElementById('cd-theme-reload-btn');
    const selectBtn = document.getElementById('cd-theme-select-btn');
    const removeBtn = document.getElementById('cd-theme-remove-btn');

    const meta = currentThemeState.metadata;
    if (importBtn) {
      const nextImportTooltip = currentThemeState.hasTheme && meta?.name
        ? `Gói giao diện: ${meta.name}${currentThemeState.enabled ? '' : ' (Đã tắt)'}`
        : 'Gói giao diện';
      importBtn.setAttribute('data-tooltip', nextImportTooltip);
      importBtn.removeAttribute('title');
    }

    if (packInfoEl) {
      if (currentThemeState.hasTheme && meta) {
        packInfoEl.hidden = false;
        const tooltipLines = [meta.name];
        if (meta.author) tooltipLines.push(`Tác giả: ${meta.author}`);
        if (meta.description) tooltipLines.push(meta.description);
        if (meta.version) tooltipLines.push(`Phiên bản gói: ${meta.version}`);
        if (meta.compatibleAppVersion) {
          tooltipLines.push(`Phiên bản tương thích: ${meta.compatibleAppVersion}`);
        }
        if (currentThemeState.themeDir) tooltipLines.push(`Vị trí thư mục: ${currentThemeState.themeDir}`);
        packInfoEl.title = tooltipLines.join('\n');

        if (packIconEl) {
          if (meta.iconUrl) {
            packIconEl.src = meta.iconUrl;
            packIconEl.hidden = false;
          } else {
            packIconEl.removeAttribute('src');
            packIconEl.hidden = true;
          }
        }

        if (packNameEl) {
          packNameEl.textContent = meta.name;
        }

        if (packVersionEl) {
          if (meta.version) {
            packVersionEl.textContent = `v${meta.version.replace(/^v/i, '')}`;
            packVersionEl.hidden = false;
          } else {
            packVersionEl.textContent = '';
            packVersionEl.hidden = true;
          }
        }

        if (packSubEl) {
          const subText = meta.author ? `Tác giả: ${meta.author}` : meta.description;
          if (subText) {
            packSubEl.textContent = subText;
            packSubEl.hidden = false;
          } else {
            packSubEl.textContent = '';
            packSubEl.hidden = true;
          }
        }

        if (packWarnEl) {
          if (currentThemeState.compatibility && !currentThemeState.compatibility.compatible) {
            packWarnEl.textContent = `Yêu cầu phiên bản ${currentThemeState.compatibility.requiredVersion}`;
            packWarnEl.hidden = false;
          } else {
            packWarnEl.textContent = '';
            packWarnEl.hidden = true;
          }
        }
      } else {
        packInfoEl.hidden = true;
        packInfoEl.removeAttribute('title');
      }
    }

    if (toggleBtn) {
      toggleBtn.hidden = !currentThemeState.hasTheme;
      toggleBtn.textContent = currentThemeState.enabled ? 'Trạng thái: Bật' : 'Trạng thái: Tắt';
    }

    if (reloadBtn) {
      reloadBtn.hidden = !currentThemeState.hasTheme;
    }

    if (selectBtn) {
      selectBtn.textContent = currentThemeState.hasTheme
        ? 'Đổi thư mục giao diện'
        : 'Chọn thư mục giao diện';
    }

    if (removeBtn) {
      removeBtn.hidden = !currentThemeState.hasTheme;
    }

    applyColorScheme(getSavedThemeMode());
    window.__uitConfig?.syncThemeWidget?.();
  };

  const setThemeColorScheme = async (nextMode) => {
    const validMode = THEME_MODES.includes(nextMode) ? nextMode : 'system';
    localStorage.setItem('uit_theme_mode', validMode);

    // Pause an active theme pack if it does not support the chosen color scheme
    if (currentThemeState.hasTheme && currentThemeState.enabled && !themeSupportsMode(currentThemeState, validMode)) {
      if (window.uitTheme && typeof window.uitTheme.setEnabled === 'function') {
        const updated = await window.uitTheme.setEnabled(false);
        if (updated) {
          applyThemeState(updated);
          return;
        }
      }
    }

    applyColorScheme(validMode);
  };

  window.__getThemeState = () => currentThemeState;
  window.__applyThemeState = (nextState) => applyThemeState(nextState);
  window.__applySavedCustomTheme = () => applyThemeState(currentThemeState);
  window.__setThemeColorScheme = (nextMode) => setThemeColorScheme(nextMode);

  const bindTitlebarLanguageMenu = () => {
    const wrap = document.getElementById('cd-language-wrap');
    const button = document.getElementById('cd-translate-btn');
    const dropdown = document.getElementById('cd-language-dropdown');
    if (!wrap || !button || !dropdown || button.dataset.bound === '1') return;
    button.dataset.bound = '1';

    const setOpen = (open) => {
      dropdown.classList.toggle('is-open', open);
      button.setAttribute('aria-expanded', String(open));
    };
    button.addEventListener('click', () => {
      closeThemeDropdown();
      setOpen(!dropdown.classList.contains('is-open'));
    });
    dropdown.querySelector('.is-active').addEventListener('click', () => {
      button.focus();
      setOpen(false);
    });
    wrap.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && dropdown.classList.contains('is-open')) {
        button.focus();
        setOpen(false);
      }
    });
    wrap.addEventListener('focusout', (event) => {
      if (!wrap.contains(event.relatedTarget)) setOpen(false);
    });
  };

  const bindTitlebarThemeMenu = () => {
    const importBtn = document.getElementById('cd-import-theme-btn');
    const themeDropdown = document.getElementById('cd-theme-dropdown');
    const schemeBtn = document.getElementById('cd-theme-scheme-btn');
    const toggleBtn = document.getElementById('cd-theme-toggle-btn');
    const reloadBtn = document.getElementById('cd-theme-reload-btn');
    const selectBtn = document.getElementById('cd-theme-select-btn');
    const removeBtn = document.getElementById('cd-theme-remove-btn');

    if (importBtn && themeDropdown && importBtn.dataset.bound !== '1') {
      importBtn.dataset.bound = '1';
      importBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const willOpen = !themeDropdown.classList.contains('is-open');
        themeDropdown.classList.toggle('is-open', willOpen);
        importBtn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      });
    }

    if (schemeBtn && schemeBtn.dataset.bound !== '1') {
      schemeBtn.dataset.bound = '1';
      schemeBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const currentMode = getSavedThemeMode();
        const nextMode = THEME_MODES[(THEME_MODES.indexOf(currentMode) + 1) % THEME_MODES.length];
        await setThemeColorScheme(nextMode);
      });
    }

    if (toggleBtn && toggleBtn.dataset.bound !== '1') {
      toggleBtn.dataset.bound = '1';
      toggleBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        if (!window.uitTheme || typeof window.uitTheme.setEnabled !== 'function') return;
        const updated = await window.uitTheme.setEnabled(!currentThemeState.enabled);
        if (updated) {
          applyThemeState(updated);
        }
      });
    }

    if (reloadBtn && reloadBtn.dataset.bound !== '1') {
      reloadBtn.dataset.bound = '1';
      reloadBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        closeThemeDropdown();
        if (!window.uitTheme || typeof window.uitTheme.reload !== 'function') return;
        const updated = await window.uitTheme.reload();
        if (updated) {
          applyThemeState(updated);
        }
      });
    }

    if (selectBtn && selectBtn.dataset.bound !== '1') {
      selectBtn.dataset.bound = '1';
      selectBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        closeThemeDropdown();
        if (!window.uitTheme || typeof window.uitTheme.selectFolder !== 'function') return;
        const res = await window.uitTheme.selectFolder();
        if (res && !res.canceled && res.state) {
          const suggestedScheme = res.state.metadata?.defaultScheme;
          if (res.newlyApplied && ['light', 'dark', 'system'].includes(suggestedScheme)) {
            localStorage.setItem('uit_theme_mode', suggestedScheme);
          }
          applyThemeState(res.state);
        }
      });
    }

    if (removeBtn && removeBtn.dataset.bound !== '1') {
      removeBtn.dataset.bound = '1';
      removeBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        closeThemeDropdown();
        if (!window.uitTheme || typeof window.uitTheme.clear !== 'function') return;
        const updated = await window.uitTheme.clear();
        if (updated) {
          applyThemeState(updated);
        }
      });
    }
  };

  const bindTitlebarMoreMenu = () => {
    const moreBtn = document.getElementById('cd-more-menu-btn');

    if (moreBtn && moreBtn.dataset.bound !== '1') {
      moreBtn.dataset.bound = '1';
      moreBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        window.__uitConfig?.openModal?.();
      });
    }
  };

  const isWebviewActive = () =>
    document.documentElement.classList.contains('uit-webview-active');

  const getExternalWebview = () => document.getElementById('cd-external-webview');

  const syncNavHistoryButtons = () => {
    const backBtn = document.getElementById('cd-webview-back-btn');
    const forwardBtn = document.getElementById('cd-webview-forward-btn');
    if (!backBtn && !forwardBtn) return;

    let canBack = false;
    let canForward = false;

    if (isWebviewActive()) {
      canBack = true;
      const wv = getExternalWebview();
      try {
        canForward = Boolean(wv && typeof wv.canGoForward === 'function' && wv.canGoForward());
      } catch {
        canForward = false;
      }
    } else if (window.navigation && typeof window.navigation.entries === 'function') {
      const entries = window.navigation.entries();
      const curIdx = window.navigation.currentEntry ? window.navigation.currentEntry.index : -1;
      if (isSupportedShellPage(window.location.pathname) && curIdx >= 0) {
        canBack = entries.slice(0, curIdx).some((entry) => {
          try {
            return isSupportedShellPage(new URL(entry.url).pathname);
          } catch {
            return false;
          }
        });
        canForward = entries.slice(curIdx + 1).some((entry) => {
          try {
            return isSupportedShellPage(new URL(entry.url).pathname);
          } catch {
            return false;
          }
        });
      } else {
        canBack = Boolean(window.navigation.canGoBack);
        canForward = Boolean(window.navigation.canGoForward);
      }
    } else {
      canBack = window.history.length > 1;
      canForward = false;
    }

    const applyBtnState = (btn, enabled) => {
      if (!btn) return;
      btn.disabled = false;
      btn.classList.toggle('is-disabled', !enabled);
      btn.setAttribute('aria-disabled', enabled ? 'false' : 'true');
      if (!enabled) {
        const tip = document.getElementById('cd-titlebar-floating-tooltip');
        if (tip?.classList.contains('is-visible') && tip.dataset.activeBtnId === btn.id) {
          window.__hideTitlebarTooltip?.();
        }
      }
    };

    applyBtnState(backBtn, canBack);
    applyBtnState(forwardBtn, canForward);
  };

  window.__syncNavHistoryButtons = syncNavHistoryButtons;

  const bindWebviewNavControls = () => {
    const backBtn = document.getElementById('cd-webview-back-btn');
    const forwardBtn = document.getElementById('cd-webview-forward-btn');

    if (backBtn && backBtn.dataset.bound !== '1') {
      backBtn.dataset.bound = '1';
      backBtn.addEventListener('click', () => {
        if (backBtn.classList.contains('is-disabled') || backBtn.getAttribute('aria-disabled') === 'true') {
          return;
        }
        if (isWebviewActive()) {
          const wv = getExternalWebview();
          let wvCanBack = false;
          try {
            wvCanBack = Boolean(wv && typeof wv.canGoBack === 'function' && wv.canGoBack());
          } catch {}
          if (wvCanBack) {
            wv.goBack();
          } else {
            window.__closeExternalWebview?.();
          }
          syncNavHistoryButtons();
          return;
        }
        if (window.history.length > 1) window.history.back();
      });
    }

    if (forwardBtn && forwardBtn.dataset.bound !== '1') {
      forwardBtn.dataset.bound = '1';
      forwardBtn.addEventListener('click', () => {
        if (forwardBtn.classList.contains('is-disabled') || forwardBtn.getAttribute('aria-disabled') === 'true') {
          return;
        }
        if (isWebviewActive()) {
          const wv = getExternalWebview();
          let wvCanForward = false;
          try {
            wvCanForward = Boolean(wv && typeof wv.canGoForward === 'function' && wv.canGoForward());
          } catch {}
          if (wvCanForward) {
            wv.goForward();
          }
          syncNavHistoryButtons();
          return;
        }
        window.history.forward();
      });
    }

    if (!window.__uitNavigationHistoryBound && window.navigation) {
      window.__uitNavigationHistoryBound = true;
      window.navigation.addEventListener('currententrychange', () => {
        syncNavHistoryButtons();
      });
    }

    syncNavHistoryButtons();
  };

  const bindTitlebarTooltips = (titlebar) => {
    if (!titlebar) return;
    if (!window.__hideTitlebarTooltip) {
      window.__hideTitlebarTooltip = () => {
        const tip = document.getElementById('cd-titlebar-floating-tooltip');
        if (tip) {
          tip.classList.remove('is-visible');
          delete tip.dataset.activeBtnId;
        }
      };
    }
    if (!window.__showTitlebarTooltip) {
      window.__showTitlebarTooltip = (btn) => {
        if (!btn || !document.documentElement) return;
        const isDisabledNavBtn =
          (btn.id === 'cd-webview-back-btn' || btn.id === 'cd-webview-forward-btn') &&
          (btn.classList.contains('is-disabled') || btn.getAttribute('aria-disabled') === 'true');
        if (btn.hidden || btn.getAttribute('aria-expanded') === 'true' || isDisabledNavBtn) {
          window.__hideTitlebarTooltip();
          return;
        }
        const text = (btn.getAttribute('data-tooltip') || btn.getAttribute('title') || '').trim();
        if (btn.hasAttribute('title')) {
          if (!btn.hasAttribute('data-tooltip') && text) btn.setAttribute('data-tooltip', text);
          btn.removeAttribute('title');
        }
        if (!text) {
          window.__hideTitlebarTooltip();
          return;
        }
        let tip = document.getElementById('cd-titlebar-floating-tooltip');
        if (!tip) {
          tip = document.createElement('div');
          tip.id = 'cd-titlebar-floating-tooltip';
          tip.setAttribute('role', 'tooltip');
          tip.setAttribute('aria-hidden', 'true');
          document.documentElement.appendChild(tip);
        }
        const rect = btn.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) return;
        tip.textContent = text;
        if (btn.id) tip.dataset.activeBtnId = btn.id;
        const tipRect = tip.getBoundingClientRect();
        const clampedLeft = Math.max(8, Math.min(rect.left, window.innerWidth - tipRect.width - 8));
        tip.style.top = `${Math.round(rect.bottom + 6)}px`;
        tip.style.left = `${Math.round(clampedLeft)}px`;
        tip.classList.add('is-visible');
      };
    }

    titlebar.querySelectorAll('.cd-titlebar-btn').forEach((btn) => {
      if (btn.hasAttribute('title')) {
        const rawTitle = btn.getAttribute('title');
        if (!btn.hasAttribute('data-tooltip') && rawTitle) {
          btn.setAttribute('data-tooltip', rawTitle);
        }
        btn.removeAttribute('title');
      }
      if (btn.dataset.tooltipBound === '1') return;
      btn.dataset.tooltipBound = '1';
      btn.addEventListener('mouseenter', () => window.__showTitlebarTooltip(btn));
      btn.addEventListener('mouseleave', () => window.__hideTitlebarTooltip());
      btn.addEventListener('focus', () => window.__showTitlebarTooltip(btn));
      btn.addEventListener('blur', () => window.__hideTitlebarTooltip());
      btn.addEventListener('click', () => {
        if (btn.getAttribute('aria-expanded') === 'true') {
          window.__hideTitlebarTooltip();
        } else if (btn.matches(':hover')) {
          requestAnimationFrame(() => {
            if (btn.matches(':hover') && btn.getAttribute('aria-expanded') !== 'true') {
              window.__showTitlebarTooltip(btn);
            } else {
              window.__hideTitlebarTooltip();
            }
          });
        } else {
          window.__hideTitlebarTooltip();
        }
      });
    });
  };

  const mountTitlebar = () => {
    const target = document.documentElement;
    if (!target) return;

    let titlebar = document.getElementById('cd-titlebar');
    if (!titlebar && window.__UIT_TITLEBAR_HTML__) {
      target.insertAdjacentHTML('beforeend', window.__UIT_TITLEBAR_HTML__);
      titlebar = document.getElementById('cd-titlebar');
    } else if (titlebar && titlebar.parentElement !== target) {
      target.appendChild(titlebar);
    }

    if (!titlebar) return;

    window.__hydrateLucideIcons?.(titlebar);

    if (titlebar.dataset.bound !== '1') {
      titlebar.dataset.bound = '1';

      window.__showBootCurtainForRefresh = () => showBootCurtain(true);
      const refreshBtn = document.getElementById('cd-refresh-btn');
      if (refreshBtn && refreshBtn.dataset.refreshBound !== '1') {
        refreshBtn.dataset.refreshBound = '1';
        refreshBtn.addEventListener('click', () => {
          if (isWebviewActive()) {
            const wv = getExternalWebview();
            if (wv && typeof wv.reload === 'function') wv.reload();
            return;
          }
          if (window.__clearHoSoRscCache) window.__clearHoSoRscCache();
          showBootCurtain(true);
          requestAnimationFrame(() => window.location.reload());
        });
      }

      document.getElementById('cd-toggle-sidebar-btn')?.addEventListener('click', (e) => {
        const btn = e.currentTarget;
        if (
          btn instanceof HTMLElement &&
          (btn.hasAttribute('disabled') || btn.classList.contains('is-disabled') || btn.getAttribute('aria-disabled') === 'true')
        ) {
          return;
        }
        window.__setSidebarCollapsed(!isSidebarHidden);
      });

      const helpBtn = document.getElementById('cd-help-btn');
      if (helpBtn && helpBtn.dataset.bound !== '1') {
        helpBtn.dataset.bound = '1';
        helpBtn.addEventListener('click', () => {
          if (isWebviewActive()) window.__closeExternalWebview?.();
          if (typeof window.__navigateAndSelectTab === 'function') {
            window.__navigateAndSelectTab('/sinh-vien/ho-tro', null);
          } else {
            window.location.href = '/sinh-vien/ho-tro';
          }
        });
      }
    }

    bindWebviewNavControls();
    bindTitlebarLanguageMenu();
    bindTitlebarThemeMenu();
    bindTitlebarMoreMenu();
    bindTitlebarSearch();
    bindTitlebarTooltips(titlebar);

    const iconEl = document.getElementById('cd-titlebar-icon');
    if (iconEl) {
      if (window.__UIT_BRAND__) {
        iconEl.src = window.__UIT_BRAND__;
        iconEl.style.display = 'block';
      } else {
        iconEl.style.display = 'none';
      }
    }

    applyThemeState(currentThemeState);
  };

  mountTitlebar();

  // External <webview> manager for non-shell & external routes
  const isNativePortalUrl = (rawUrl) => {
    const raw = String(rawUrl || '').trim();
    if (!raw || raw === 'about:blank') return true;

    let parsed;
    try {
      parsed = new URL(raw, window.location.origin);
    } catch {
      return true;
    }

    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return true;
    }

    const host = parsed.hostname.toLowerCase();
    if (host === 'sso.uit.edu.vn') return true;

    const p = (parsed.pathname || '/').toLowerCase();
    if (/\.pdf($|[?#])/i.test(p) || parsed.searchParams.has('print')) {
      return true;
    }

    if (host === 'portal.uit.edu.vn') {
      return (
        p.startsWith('/trang-chu') ||
        p.startsWith('/sinh-vien') ||
        p.startsWith('/login') ||
        p.startsWith('/api/') ||
        p.includes('/print') ||
        p.includes('/in-bang-diem')
      );
    }

    return false;
  };

  let defaultPortalTitle = '';

  const wecodeBase = 'https://khmt.uit.edu.vn/wecode25/it00x/';
  let openRequest = 0;
  window.__closeExternalWebview = () => {
    openRequest++;
    const container = document.getElementById('cd-webview-container');
    const wasWecode = container?.querySelector('webview')?.partition?.startsWith('persist:wecode-');
    if (container) {
      container.remove();
    }
    document.documentElement?.classList.remove('uit-webview-active');
    if (wasWecode) window.__refreshWecode?.();

    const navWrap = document.getElementById('cd-webview-nav-controls');
    if (navWrap) navWrap.hidden = true;

    const titleEl = document.getElementById('cd-titlebar-title');
    if (titleEl && defaultPortalTitle) {
      titleEl.textContent = defaultPortalTitle;
    }
    syncNavHistoryButtons();
    syncTitlebarOverlayColor();
  };

  window.__openInWebview = async (targetUrl, initialTitle = '', connectWecode = false) => {
    if (!targetUrl || isNativePortalUrl(targetUrl)) return;
    const request = ++openRequest;
    let account;
    if (targetUrl.startsWith(wecodeBase)) {
      try {
        account = await window.uitWecode.getSession();
      } catch {
        showShellToast('Chưa xác định được MSSV. Hãy tải lại Portal.');
        return;
      }
      if (request !== openRequest) return;
      if (targetUrl === wecodeBase + 'login') targetUrl = wecodeBase + 'assignments';
    }

    mountTitlebar();
    const navWrap = document.getElementById('cd-webview-nav-controls');
    if (navWrap) navWrap.hidden = false;

    const titleEl = document.getElementById('cd-titlebar-title');
    if (titleEl) {
      if (!defaultPortalTitle) defaultPortalTitle = titleEl.textContent || 'UIT Student Portal';
      if (initialTitle) titleEl.textContent = initialTitle;
    }

    let container = document.getElementById('cd-webview-container');
    let wv = document.getElementById('cd-external-webview');
    if (wv && (account || wv.partition)) {
      wv.remove();
      wv = null;
    }

    if (!container) {
      container = document.createElement('div');
      container.id = 'cd-webview-container';
      document.documentElement.appendChild(container);
    }

    if (!wv) {
      wv = document.createElement('webview');
      wv.id = 'cd-external-webview';
      wv.setAttribute('allowpopups', '');
      if (account) {
        wv.setAttribute('partition', account.partition);
        if (connectWecode) window.__bindWecodeLogin(wv, account.studentId);
      }
      wv.addEventListener('page-title-updated', (e) => {
        const tEl = document.getElementById('cd-titlebar-title');
        if (tEl && e.title) tEl.textContent = e.title;
      });

      const handleWebviewCustomShellRedirect = (navUrl) => {
        if (!navUrl) return;
        let parsed;
        try {
          parsed = new URL(navUrl, window.location.origin);
        } catch {
          return;
        }
        if (parsed.hostname.toLowerCase() === 'portal.uit.edu.vn') {
          const p = parsed.pathname || '/';
          if (p.startsWith('/trang-chu') || p.startsWith('/sinh-vien')) {
            window.__closeExternalWebview();
            const targetPath = normalizePath(p);
            if (normalizePath(window.location.pathname) !== targetPath) {
              navigateAndSelectTab(targetPath, null);
            }
          }
        }
      };

      wv.addEventListener('will-navigate', (e) => {
        handleWebviewCustomShellRedirect(e.url);
      });
      wv.addEventListener('did-navigate', (e) => {
        handleWebviewCustomShellRedirect(e.url);
        syncNavHistoryButtons();
      });
      wv.addEventListener('did-navigate-in-page', (e) => {
        if (e.isMainFrame !== false) {
          handleWebviewCustomShellRedirect(e.url);
        }
        syncNavHistoryButtons();
      });
      wv.addEventListener('dom-ready', () => {
        syncNavHistoryButtons();
      });
      wv.addEventListener('did-stop-loading', () => {
        syncNavHistoryButtons();
      });

      wv.src = targetUrl;
      container.appendChild(wv);
    } else {
      wv.src = targetUrl;
    }

    container.hidden = false;
    document.documentElement?.classList.add('uit-webview-active');
    syncNavHistoryButtons();
  };

  if (!window.__uitExternalLinkInterceptorBound) {
    window.__uitExternalLinkInterceptorBound = true;

    document.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const anchor = e.target instanceof Element ? e.target.closest('a[href]') : null;
      if (!anchor || anchor.closest('#cd-sidebar')) return;

      const rawHref = anchor.getAttribute('href') || '';
      if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('javascript:')) return;

      let resolvedUrl;
      try {
        resolvedUrl = new URL(anchor.href, window.location.href).href;
      } catch {
        return;
      }

      if (!isNativePortalUrl(resolvedUrl)) {
        e.preventDefault();
        e.stopPropagation();
        const label =
          anchor.querySelector('.cd-shortcut-name')?.textContent?.trim() ||
          anchor.textContent?.trim() ||
          resolvedUrl;
        window.__openInWebview(resolvedUrl, label);
      }
    }, true);
  }

  // 7. Portal version detection
  const extractVersionToken = (rawText) => {
    if (!rawText) return '';
    const text = rawText.replace(/\s+/g, ' ').trim();
    if (!text || text.length > 100) return '';

    const labeledRev = text.match(/(?:phiên bản|version|ver\.?|build|release)\s*[:\-]?\s*(r\d+(?:[-+][\w.]+)?)\b/i);
    if (labeledRev) return labeledRev[1].toLowerCase();

    const standaloneRev = text.match(/^(r\d+(?:[-+][\w.]+)?)$/i);
    if (standaloneRev) return standaloneRev[1].toLowerCase();

    const labeled = text.match(/(?:phiên bản|version|ver\.?|build|release)\s*[:\-]?\s*v?(\d+(?:\.\d+){1,3}(?:[-+][\w.]+)?)/i);
    if (labeled) return `v${labeled[1]}`;

    const vPrefixed = text.match(/\bv(\d+(?:\.\d+){1,3}(?:[-+][\w.]+)?)\b/i);
    if (vPrefixed) return `v${vPrefixed[1]}`;

    const standalone = text.match(/^v?(\d+\.\d+(?:\.\d+){0,2}(?:[-+][\w.]+)?)$/i);
    if (standalone) return `v${standalone[1]}`;

    return '';
  };

  const detectPortalVersion = () => {
    if (cachedPortalVersion) return cachedPortalVersion;

    const nativeNav = document.querySelector('nav[aria-label="Điều hướng chính"]');
    const nativeSidebarWrapper = nativeNav
      ? (nativeNav.closest('div.shrink-0') || nativeNav.parentElement?.parentElement || nativeNav.parentElement)
      : null;

    const containers = [
      document.querySelector('[title^="Build time:"]'),
      nativeSidebarWrapper,
      document.querySelector('body > div.flex.min-h-screen > div.hidden.shrink-0'),
      document.querySelector('footer'),
      document.querySelector('aside:not(#cd-sidebar)'),
      document.querySelector('header.sticky')
    ].filter(Boolean);

    for (const container of containers) {
      for (const el of [container, ...container.querySelectorAll('*')]) {
        if (el.closest('#cd-sidebar, #cd-titlebar')) continue;
        const found = extractVersionToken(el.textContent);
        if (found) {
          cachedPortalVersion = found;
          sessionStorage.setItem('uit_portal_version', found);
          return found;
        }
      }
    }

    return '';
  };

  const updateSidebarVersionDisplay = () => {
    const versionEl = document.getElementById('cd-version-info');
    if (!versionEl) return;
    const portalVer = detectPortalVersion();
    const rawAppVer = window.__UIT_APP_VERSION__ || '1.0.0';
    const appVer = String(rawAppVer).replace(/^v/i, '');
    const versionText = `Phiên bản ${appVer}`;
    versionEl.textContent = versionText;
    versionEl.title = portalVer
      ? `Phiên bản ${appVer} • Cổng thông tin ${portalVer}`
      : versionText;
  };

  // 8. Profile state & /trang-chu card controls
  const getGreetingByHour = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Chào buổi sáng,';
    if (hour < 18) return 'Chào buổi chiều,';
    return 'Chào buổi tối,';
  };

  const renderProfileMetaPills = (metaEl, metaText) => {
    if (!metaEl) return;
    metaEl.innerHTML = '';
    const tokens = String(metaText || '')
      .split('|')
      .map((part) => part.trim())
      .filter(Boolean);
    tokens.forEach((token) => {
      const pill = document.createElement('span');
      pill.className = 'cd-user-meta-pill';
      pill.textContent = token;
      metaEl.appendChild(pill);
    });
  };

  const syncRailUserAvatar = () => {
    const avatarImg = document.getElementById('cd-rail-user-avatar');
    const iconSlot = document.querySelector('#cd-rail-user-btn .cd-nav-icon[data-icon="circle-user"]');
    if (!avatarImg) return;

    const hideAvatar = window.__uitConfig?.isHideRailAvatarEnabled?.() ?? false;
    if (hideAvatar) {
      avatarImg.src = '';
      avatarImg.classList.remove('is-loaded');
      return;
    }

    const effective = window.__uitConfig?.getEffectiveProfile
      ? window.__uitConfig.getEffectiveProfile(cachedProfile || { avatar: '/api/sinh-vien/anh-the' })
      : cachedProfile;
    const src = effective?.avatar || '/api/sinh-vien/anh-the';

    if (avatarImg.dataset.currentSrc === src) return;
    avatarImg.dataset.currentSrc = src;
    avatarImg.classList.remove('is-loaded');

    const tempImg = new Image();
    tempImg.onload = () => {
      if (avatarImg.dataset.currentSrc !== src) return;
      avatarImg.src = src;
      avatarImg.classList.add('is-loaded');
    };
    tempImg.onerror = () => {
      avatarImg.src = '';
      avatarImg.classList.remove('is-loaded');
    };
    tempImg.src = src;
  };

  window.__syncRailUserAvatar = syncRailUserAvatar;

  // Boss Key listener — nhấn nhanh N lần để tắt toàn bộ chế độ giải trí
  (() => {
    let pressCount = 0;
    let pressTimer = null;
    const PRESS_WINDOW_MS = 600;

    const triggerBossMode = () => {
      window.__uitConfig?.setFunBossModeActive?.(true);
      window.__uitConfig?.syncBodyPrivacyClasses?.();
      window.__syncGradeLootboxButton?.();
      window.__syncNoClassConfettiSetting?.(false);
      window.__uitConfig?.syncBossModeRestoreBtn?.();
    };

    const handleBossKey = (e) => {
      if (!window.__uitConfig?.isFunBossModeEnabled?.()) return;
      if (window.__uitConfig?.isFunBossModeActive?.()) return;
      const targetKey = window.__uitConfig?.getFunBossKey?.() ?? 'Escape';
      if (e.key !== targetKey) { pressCount = 0; clearTimeout(pressTimer); return; }
      // Bỏ qua khi đang ghi phím trong settings
      if (document.querySelector('#cd-cfg-fun-boss-key-btn[data-recording]')) return;
      pressCount += 1;
      clearTimeout(pressTimer);
      const needed = window.__uitConfig?.getFunBossKeyCount?.() ?? 2;
      if (pressCount >= needed) {
        pressCount = 0;
        triggerBossMode();
      } else {
        pressTimer = setTimeout(() => { pressCount = 0; }, PRESS_WINDOW_MS);
      }
    };

    window.__syncBossKeyListener = () => {
      // Listener luôn gắn 1 lần — handleBossKey tự kiểm tra enabled/active
    };

    if (!window.__cdBossKeyBound) {
      window.__cdBossKeyBound = true;
      document.addEventListener('keydown', handleBossKey, true);
    }
  })();

  const applyProfile = (profile) => {    if (!profile) return;
    cachedProfile = profile;
    profileFetchSettled = true;
    if (!isExcludedPage(window.location.pathname)) {
      const effective = window.__uitConfig?.getEffectiveProfile
        ? window.__uitConfig.getEffectiveProfile(profile)
        : profile;
      const greetingEl = document.getElementById('cd-user-greeting');
      const nameEl = document.getElementById('cd-user-name');
      const avatarEl = document.getElementById('cd-user-avatar');
      const metaEl = document.getElementById('cd-user-meta');
      if (greetingEl) greetingEl.textContent = effective.greeting || getGreetingByHour();
      if (nameEl && effective.name) nameEl.textContent = effective.name;
      if (avatarEl && effective.avatar) avatarEl.src = effective.avatar;
      if (metaEl && typeof effective.meta === 'string') renderProfileMetaPills(metaEl, effective.meta);
      window.__uitConfig?.bindTrangChuAnonEditor?.();
      updateFirstYearNavState();
      syncActivityFilter();
      syncUserTooltipCardContent();
      syncRailUserAvatar();
    }
    window.__scheduleBootCurtainCheck();
  };

  window.__bindTrangChuControls = () => {
    applyThemeState(currentThemeState);
    const greetingEl = document.getElementById('cd-user-greeting');
    if (greetingEl) greetingEl.textContent = getGreetingByHour();
    if (cachedProfile) {
      applyProfile(cachedProfile);
    } else if (profileFetchSettled) {
      const nameEl = document.getElementById('cd-user-name');
      if (nameEl) nameEl.textContent = 'Sinh viên UIT';
    }
    if (window.__renderCachedUserStats) {
      window.__renderCachedUserStats();
    }
  };

  if (!window.__cdMenuDismissBound) {
    window.__cdMenuDismissBound = true;
    document.addEventListener('click', (e) => {
      const themeWrap = document.getElementById('cd-theme-menu-wrap');
      if (themeWrap && !themeWrap.contains(e.target)) {
        closeThemeDropdown();
      }

      if (isUserCardOpen) {
        const userCard = document.getElementById('cd-user-tooltip-card');
        const userBtn = document.getElementById('cd-rail-user-btn') ||
          document.querySelector('#cd-sidebar .cd-rail-btn[data-section="tai-khoan"]');
        if (
          (!userCard || !userCard.contains(e.target)) &&
          (!userBtn || !userBtn.contains(e.target))
        ) {
          closeUserTooltipCard();
          syncSidebarActiveLinks(pendingRouteHref || normalizePath(window.location.pathname));
          scheduleSidebarPeekClose();
        }
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        closeThemeDropdown();
        if (isUserCardOpen) {
          closeUserTooltipCard();
          syncSidebarActiveLinks(pendingRouteHref || normalizePath(window.location.pathname));
          scheduleSidebarPeekClose();
        }
      }
    });
    window.addEventListener('resize', () => {
      if (isUserCardOpen) positionUserTooltipCard();
    });
  }

  // 9. Shell mounter
  const mountShell = () => {
    mountTitlebar();
    if (isExcludedPage(window.location.pathname)) return;
    if (!document.querySelector('#cd-sidebar #cd-sidebar-footer') && window.__UIT_SHELL_HTML__) {
      document.getElementById('cd-sidebar')?.remove();
      document.body.insertAdjacentHTML('afterbegin', window.__UIT_SHELL_HTML__);

      const sidebarEl = document.getElementById('cd-sidebar');
      sidebarEl?.addEventListener('mouseenter', () => {
        if (isSidebarHidden) {
          setSidebarPeek(true);
        }
      });
      sidebarEl?.addEventListener('mouseleave', () => {
        if (isSidebarHidden) {
          scheduleSidebarPeekClose();
        }
      });

      renderedSubnavSection = '';
      document.querySelectorAll('#cd-sidebar .cd-rail-btn').forEach((btn) => {
        btn.addEventListener('mouseenter', () => showRailFloatingTooltip(btn));
        btn.addEventListener('mouseleave', hideRailFloatingTooltip);
        btn.addEventListener('focus', () => showRailFloatingTooltip(btn));
        btn.addEventListener('blur', hideRailFloatingTooltip);

        const section = btn.getAttribute('data-section') || '';
        const externalUrl = btn.getAttribute('data-external-url') || '';
        const rawHref = btn.getAttribute('href');
        const href = rawHref && !externalUrl ? normalizePath(rawHref) : '';

        if (href) {
          btn.addEventListener('mouseenter', () => {
            if (href === normalizePath(window.location.pathname) || btn.classList.contains('cd-nav-disabled')) return;
            const nextLink = document.querySelector(`nav[aria-label="Điều hướng chính"] a[href="${href}"]`);
            nextLink?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, cancelable: true, view: window }));
          });
        }

        if (section === 'tai-khoan') {
          btn.addEventListener('mouseenter', () => {
            if (normalizePath(window.location.pathname) !== '/sinh-vien/ho-so') {
              window.__preloadHoSoRsc?.(null, window.location.pathname || '/trang-chu');
            }
          });
        }

        btn.addEventListener('click', (e) => {
          hideRailFloatingTooltip();

          if (section === 'tai-khoan') {
            e.preventDefault();
            e.stopPropagation();
            toggleUserTooltipCard();
            syncSidebarActiveLinks(pendingRouteHref || normalizePath(window.location.pathname));
            return;
          }

          closeUserTooltipCard();

          if (externalUrl) {
            e.preventDefault();
            e.stopPropagation();
            setSidebarPeek(false);
            const label = btn.getAttribute('data-tooltip') || 'Cổng thông tin chung';
            window.__openInWebview?.(externalUrl, label);
            return;
          }

          if (Array.isArray(SIDEBAR_SECTION_TABS[section])) {
            e.preventDefault();
            e.stopPropagation();
            if (isSidebarHidden) {
              openSubnavSection = section;
              setSidebarPeek(true);
            } else {
              openSubnavSection = openSubnavSection === section ? '' : section;
            }
            syncSidebarActiveLinks(pendingRouteHref || normalizePath(window.location.pathname));
            return;
          }

          if (href) {
            openSubnavSection = '';
            setSidebarPeek(false);
            const curPath = normalizePath(window.location.pathname);
            if (href === curPath || btn.classList.contains('cd-nav-disabled')) {
              e.preventDefault();
              e.stopPropagation();
              syncSidebarActiveLinks(curPath);
              return;
            }

            if (pendingRouteHref) {
              window.__hideHoSoRouteLoader(false);
            }

            syncSidebarActiveLinks(href);
            const nextLink = document.querySelector(`nav[aria-label="Điều hướng chính"] a[href="${href}"]`);
            if (nextLink) {
              e.preventDefault();
              nextLink.click();
            }
          }
        });
      });

      const sidebarLogo = document.getElementById('cd-sidebar-logo');
      if (sidebarLogo) {
        if (window.__UIT_BRAND__) {
          sidebarLogo.src = window.__UIT_BRAND__;
        } else {
          sidebarLogo.style.display = 'none';
        }
      }

      applyThemeState(currentThemeState);
      if (cachedProfile) applyProfile(cachedProfile);
      updateFirstYearNavState();
    }

    renderSidebarIcons();
    updateSidebarVersionDisplay();
    syncShellToggles();
  };

  if (isPortalHost) {
    document
      .querySelectorAll('[data-uma-nhung], script[src*="uma.uit.edu.vn"], link[href*="uma.uit.edu.vn"], iframe[src*="uma.uit.edu.vn"]')
      .forEach((el) => el.remove());
  }

  if (!isExcludedPage(window.location.pathname)) {
    window.uitProfile.get().then(profile => {
      sessionStorage.setItem('uit_user_profile', JSON.stringify(profile));
      applyProfile(profile);
    }).catch(() => {
      const nameEl = document.getElementById('cd-user-name');
      if (nameEl) nameEl.textContent = 'Sinh viên UIT';
      profileFetchSettled = true;
      window.__scheduleBootCurtainCheck();
    });
  }

  // 10. Route state updater
  window.__updateCustomRouteState = () => {
    const currentPath = window.location.pathname;
    const excluded = isExcludedPage(currentPath);
    const normalizedPath = normalizePath(currentPath);
    const isTrangChu = isPortalHost && normalizedPath === '/trang-chu';
    const isTkb = isPortalHost && normalizedPath === '/sinh-vien/tkb';
    const isDrl = isPortalHost && normalizedPath === '/sinh-vien/diem-ren-luyen';

    document.documentElement?.classList.toggle('uit-custom-shell', !excluded);
    syncActivityFilter();
    mountTitlebar();
    syncNavHistoryButtons();
    if (!excluded) mountShell();
    applyThemeState(currentThemeState);

    const sidebar = document.getElementById('cd-sidebar');

    if (excluded) {
      profileFetchSettled = true;
      dismissBootCurtainNow();
      document.documentElement?.removeAttribute('data-theme');
      document.getElementById('cd-custom-theme-style')?.remove();
      if (sidebar) sidebar.style.display = 'none';
      closeUserTooltipCard();
      setSidebarPeek(false);
      const existingGroupBar = document.getElementById('cd-group-filter-bar');
      if (existingGroupBar) existingGroupBar.hidden = true;
      document.body.classList.remove(
        'with-custom-shell',
        'is-trang-chu',
        'is-tkb',
        'is-drl',
        'cd-sidebar-hidden',
        'cd-subnav-collapsed',
        'cd-sidebar-peek',
        'cd-subnav-open',
        'has-cd-group-tabs'
      );
      hideRailFloatingTooltip();
      document.body.style.removeProperty('--cd-status-banner-height');
      Array.from(document.body.classList).forEach(cls => {
        if (cls.startsWith('route-')) document.body.classList.remove(cls);
      });
    } else {
      if (sidebar) sidebar.style.display = 'flex';

      document.body.classList.add('with-custom-shell');
      document.body.classList.toggle('is-trang-chu', isTrangChu);
      document.body.classList.toggle('is-tkb', isTkb);
      document.body.classList.toggle('is-drl', isDrl);
      syncShellToggles();
      updateSidebarVersionDisplay();
      updateFirstYearNavState();

      Array.from(document.body.classList).forEach(cls => {
        if (cls.startsWith('route-')) document.body.classList.remove(cls);
      });
      const slug = currentPath.replace(/^\/|\/$/g, '').replace(/\//g, '-') || 'trang-chu';
      document.body.classList.add(`route-${slug}`);

      syncSidebarActiveLinks(pendingRouteHref || normalizedPath);
      syncGroupFilterBar(normalizedPath);

      if (pendingRouteHref && normalizedPath === pendingRouteHref) {
        window.__scheduleHideHoSoRouteLoader();
      } else if (!pendingRouteHref && document.body.classList.contains('cd-route-loading')) {
        window.__hideHoSoRouteLoader(false);
      }

      if (normalizedPath === '/sinh-vien/ho-so') {
        customizeHoSoHeader();
        hideHoSoBhytTab();
      }

      if (isTrangChu && window.__renderTrangChuView) {
        window.__renderTrangChuView();
      }

      if (isTkb && window.__renderTkbView) {
        window.__renderTkbView();
      }

      if (isDrl && window.__renderDrlView) {
        window.__renderDrlView();
      }
    }

    window.__scheduleBootCurtainCheck();
  };

  window.__updateCustomRouteState();

  if (!window.__uitHistoryHooked) {
    window.__uitHistoryHooked = true;
    const wrapHistoryMethod = (methodName) => {
      const orig = history[methodName];
      if (typeof orig !== 'function') return;
      history[methodName] = function (...args) {
        const result = orig.apply(this, args);
        if (typeof window.__updateCustomRouteState === 'function') {
          window.__updateCustomRouteState();
        }
        return result;
      };
    };
    wrapHistoryMethod('pushState');
    wrapHistoryMethod('replaceState');
    window.addEventListener('popstate', () => {
      if (typeof window.__updateCustomRouteState === 'function') {
        window.__updateCustomRouteState();
      }
    });
  }

  // 11. Hydration defender
  const enforceBodyClasses = new MutationObserver((mutations) => {
    const currentPath = window.location.pathname;
    const excluded = isExcludedPage(currentPath);
    const normalizedPath = normalizePath(currentPath);
    const isTrangChu = isPortalHost && normalizedPath === '/trang-chu';
    const isTkb = isPortalHost && normalizedPath === '/sinh-vien/tkb';
    const isDrl = isPortalHost && normalizedPath === '/sinh-vien/diem-ren-luyen';

    if (document.documentElement) {
      document.documentElement.classList.toggle('uit-custom-shell', !excluded);
    }

    if (!document.getElementById('cd-titlebar')) {
      mountTitlebar();
    }

    if (!excluded) {
      if (!document.querySelector('#cd-sidebar #cd-sidebar-footer')) {
        mountShell();
        window.__updateCustomRouteState();
      }
      if (!document.body.classList.contains('with-custom-shell')) {
        document.body.classList.add('with-custom-shell');
      }
      if (isTrangChu && !document.body.classList.contains('is-trang-chu')) {
        document.body.classList.add('is-trang-chu');
      }
      if (isTkb && !document.body.classList.contains('is-tkb')) {
        document.body.classList.add('is-tkb');
      }
      if (isDrl && !document.body.classList.contains('is-drl')) {
        document.body.classList.add('is-drl');
      }
      const expectedSlug = currentPath.replace(/^\/|\/$/g, '').replace(/\//g, '-') || 'trang-chu';
      const expectedRouteClass = `route-${expectedSlug}`;
      if (!document.body.classList.contains(expectedRouteClass)) {
        Array.from(document.body.classList).forEach(cls => {
          if (cls.startsWith('route-')) document.body.classList.remove(cls);
        });
        document.body.classList.add(expectedRouteClass);
      }
      if (pendingRouteHref && !document.body.classList.contains('cd-route-loading')) {
        document.body.classList.add('cd-route-loading');
      }
      if (isTrangChu && !document.getElementById('cd-trang-chu-view') && window.__renderTrangChuView) {
        window.__renderTrangChuView();
      }
      if (isTkb && !document.getElementById('cd-tkb-view') && window.__renderTkbView) {
        window.__renderTkbView();
      }
      if (isDrl && !document.getElementById('cd-drl-view') && window.__renderDrlView) {
        window.__renderDrlView();
      }
      updateFirstYearNavState();
      syncShellToggles();
      if (!cachedPortalVersion) {
        updateSidebarVersionDisplay();
      }
      if (hasCustomTheme && !document.getElementById('cd-custom-theme-style')) {
        const sidebarLogo = document.getElementById('cd-sidebar-logo');
      if (sidebarLogo) {
        if (window.__UIT_BRAND__) {
          sidebarLogo.src = window.__UIT_BRAND__;
        } else {
          sidebarLogo.style.display = 'none';
        }
      }

      applyThemeState(currentThemeState);
      }
      if (!document.documentElement.getAttribute('data-theme')) {
        applyColorScheme(getSavedThemeMode());
      }

      const mainChanged = mutations.some(
        (m) =>
          m.type === 'childList' &&
          m.target instanceof Element &&
          (Boolean(m.target.closest('main')) ||
            Array.from(m.addedNodes).some(
              (node) => node instanceof Element && (node.matches('main') || Boolean(node.querySelector('main')))
            ))
      );
      if (mainChanged) {
        syncGroupFilterBar(normalizedPath);
        if (normalizedPath === '/sinh-vien/lich-sinh-hoat') syncActivityFilter();
        if (normalizedPath === '/sinh-vien/ho-so') {
          customizeHoSoHeader();
          hideHoSoBhytTab();
          if (pendingRouteHref === '/sinh-vien/ho-so') {
            window.__scheduleHideHoSoRouteLoader();
          }
        }
        if (isTkb && typeof window.__syncTkbFromNativeDom === 'function') {
          window.__syncTkbFromNativeDom();
        }
        window.__scheduleBootCurtainCheck();
      }
    }
  });

  if (document.body) {
    enforceBodyClasses.observe(document.body, { attributes: true, attributeFilter: ['class'], childList: true, subtree: true });
  }

  // 12. Modal viewport manager: inspect the live DOM after React opens dialogs.
  const installModalViewportManager = () => {
    if (!document.body || window.__uitModalViewportManagerInstalled) return;
    window.__uitModalViewportManagerInstalled = true;
    window.__UIT_MODAL_FIX_VERSION__ = 3;

    const dialogSelector = '[role="dialog"], [role="alertdialog"], [aria-modal="true"], dialog[open]';
    const directViewportFixSelector = [
      'body.with-custom-shell [role="dialog"].fixed.inset-0',
      'body.with-custom-shell [role="alertdialog"].fixed.inset-0',
      'body.with-custom-shell [aria-modal="true"].fixed.inset-0',
      'body.with-custom-shell [data-slot="sheet-content"]',
      'body.with-custom-shell [data-slot="drawer-content"].inset-y-0'
    ].join(',');

    const applyDirectViewportFix = (el) => {
      if (!(el instanceof HTMLElement) || !el.matches(directViewportFixSelector)) return;
      el.style.setProperty('margin', '0', 'important');
      el.style.setProperty('max-height', 'none', 'important');
    };

    const overlaySelector = [
      '[data-slot="dialog-overlay"]',
      '[data-slot="alert-dialog-overlay"]',
      '[data-slot="sheet-overlay"]',
      '[data-slot="drawer-overlay"]',
      '[data-radix-dialog-overlay]',
      '[data-radix-alert-dialog-overlay]',
      '.fixed.inset-0'
    ].join(',');

    const normalizeModalText = (value) => String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();

    const isVisible = (el) => {
      if (!(el instanceof HTMLElement)) return false;
      if (el.hidden || el.getAttribute('aria-hidden') === 'true') return false;
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    };

    const isSupportRoute = () => normalizePath(window.location.pathname) === '/sinh-vien/ho-tro';

    const markOverlay = (el) => {
      if (!(el instanceof HTMLElement) || el.id === 'cd-boot-curtain' || el.matches(dialogSelector)) return;
      if (!isVisible(el)) return;
      const rect = el.getBoundingClientRect();
      const coversViewport = rect.width >= window.innerWidth * 0.8 && rect.height >= window.innerHeight * 0.8;
      const hasOverlayMarker = el.matches('[data-slot$="-overlay"], [data-radix-dialog-overlay], [data-radix-alert-dialog-overlay]');
      const className = typeof el.className === 'string' ? el.className : (el.className?.baseVal || '');
      const hasBackdropClass = /(^|\s)(bg-black|bg-background|bg-foreground|bg-slate-|bg-gray-|bg-zinc-)/.test(className);
      if (!hasOverlayMarker && !(coversViewport && hasBackdropClass)) return;
      el.setAttribute('data-uit-modal-overlay', '1');
      el.style.setProperty('position', 'fixed', 'important');
      el.style.setProperty('inset', '0', 'important');
      el.style.setProperty('width', '100vw', 'important');
      el.style.setProperty('height', '100vh', 'important');
      el.style.setProperty('z-index', '10000', 'important');
    };

    const markDialog = (el) => {
      if (!(el instanceof HTMLElement) || el.id === 'cd-user-tooltip-card' || !isVisible(el)) return;
      const text = normalizeModalText(el.innerText || el.textContent);
      let kind = 'default';
      if (isSupportRoute()) {
        kind = (text.includes('tao ticket moi') || text.includes('tao yeu cau moi'))
          ? 'ticket-create'
          : 'ticket-detail';
      }
      el.setAttribute('data-uit-modal-fix', kind);
      el.style.setProperty('z-index', '10001', 'important');
      if (el.matches(directViewportFixSelector)) {
        applyDirectViewportFix(el);
      } else {
        el.style.setProperty('max-height', kind === 'ticket-detail'
          ? 'calc(100vh - 64px)'
          : (kind === 'ticket-create' ? 'calc(100vh - 80px)' : 'calc(100vh - 72px)'), 'important');
      }
      el.style.setProperty('overflow-y', 'auto', 'important');
      el.style.setProperty('overscroll-behavior', 'contain', 'important');

      if (kind === 'ticket-create') {
        el.style.setProperty('top', 'calc(50% + 18px)', 'important');
      } else if (kind === 'ticket-detail') {
        el.style.setProperty('position', 'fixed', 'important');
        el.style.setProperty('left', '50%', 'important');
        el.style.setProperty('top', '48px', 'important');
        el.style.setProperty('transform', 'translateX(-50%)', 'important');
      } else {
        const className = typeof el.className === 'string' ? el.className : '';
        if (className.includes('top-1/2') || className.includes('top-[50%]')) {
          el.style.setProperty('top', '50%', 'important');
        }
      }
    };

    const refresh = () => {
      if (!document.body.classList.contains('with-custom-shell')) {
        document.body.classList.remove('cd-portal-modal-open');
        return;
      }
      document.querySelectorAll(overlaySelector).forEach(markOverlay);
      document.querySelectorAll(directViewportFixSelector).forEach(applyDirectViewportFix);
      document.querySelectorAll(dialogSelector).forEach(markDialog);

      const mainShellContainer = document.querySelector('body > div.flex.min-h-screen');
      let hasOpenPortalModal = false;
      if (mainShellContainer) {
        const modalNodes = mainShellContainer.querySelectorAll(
          '[data-uit-modal-overlay="1"], [role="dialog"], [role="alertdialog"], [aria-modal="true"], dialog[open]'
        );
        for (const node of modalNodes) {
          if (node instanceof HTMLElement && isVisible(node)) {
            hasOpenPortalModal = true;
            break;
          }
        }
      }
      document.body.classList.toggle('cd-portal-modal-open', hasOpenPortalModal);
    };

    refresh();
    const observer = new MutationObserver(() => refresh());
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'data-state', 'aria-hidden', 'hidden']
    });
    window.__uitModalViewportObserver = observer;
  };

  installModalViewportManager();
})();

/* Custom overlay scrollbar (fade-in/fade-out muot cho main & sidebar) */
(() => {
  if (window.__cdOverlayScrollInitialized) return;
  window.__cdOverlayScrollInitialized = true;

  const TARGETS = [
    { key: 'main', selector: 'body > div.flex.min-h-screen', insetY: 10, insetRight: 3, borderRight: 1 }
  ];

  const instances = new Map();
  let rafSync = 0;
  let slideRaf = 0;

  const createInstance = (el, cfg) => {
    el.dataset.cdOverlayScroll = 'true';

    const track = document.createElement('div');
    track.className = 'cd-ov-scroll';
    track.dataset.for = cfg.key;
    track.setAttribute('aria-hidden', 'true');

    const thumb = document.createElement('div');
    thumb.className = 'cd-ov-scroll-thumb';
    track.appendChild(thumb);
    document.body.appendChild(track);

    let overHost = false;
    let overTrack = false;
    let dragging = false;
    let hasOverflow = false;
    let leaveTimer = null;
    let scrollTimer = null;
    let childRaf = 0;

    const syncVisibility = () => {
      if (!hasOverflow) { track.classList.remove('is-visible'); return; }
      const active = overHost || overTrack || dragging || Boolean(scrollTimer);
      track.classList.toggle('is-visible', active);
    };

    const update = () => {
      const rect = el.getBoundingClientRect();
      const trackH = Math.max(0, rect.height - cfg.insetY * 2);
      const overflow = el.scrollHeight - el.clientHeight > 1 && rect.width > 0 && trackH > 0;
      hasOverflow = overflow;
      if (!overflow) {
        track.classList.remove('is-visible');
        return;
      }

      track.style.top = `${rect.top + cfg.insetY}px`;
      track.style.left = `${rect.right - cfg.borderRight - cfg.insetRight - 10}px`;
      track.style.height = `${trackH}px`;

      const ratio = el.clientHeight / el.scrollHeight;
      const thumbH = Math.max(28, Math.min(trackH, Math.round(trackH * ratio)));
      const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight);
      const maxTop = Math.max(0, trackH - thumbH);
      const thumbTop = Math.round((el.scrollTop / maxScroll) * maxTop);

      thumb.style.height = `${thumbH}px`;
      thumb.style.transform = `translateY(${thumbTop}px)`;
      syncVisibility();
    };

    const scheduleUpdate = () => {
      if (childRaf) return;
      childRaf = requestAnimationFrame(() => {
        childRaf = 0;
        update();
      });
    };

    const scheduleLeave = () => {
      clearTimeout(leaveTimer);
      leaveTimer = setTimeout(() => {
        leaveTimer = null;
        if (!dragging) {
          try {
            if (!el.matches(':hover')) overHost = false;
            if (!track.matches(':hover')) overTrack = false;
          } catch {}
        }
        syncVisibility();
      }, 60);
    };

    const onHostEnter = () => {
      clearTimeout(leaveTimer);
      overHost = true;
      update();
    };

    const onHostLeave = (e) => {
      overHost = false;
      if (e.relatedTarget && track.contains(e.relatedTarget)) {
        overTrack = true;
      }
      scheduleLeave();
    };

    const onTrackEnter = () => {
      clearTimeout(leaveTimer);
      overTrack = true;
      update();
    };

    const onTrackLeave = (e) => {
      overTrack = false;
      if (e.relatedTarget && el.contains(e.relatedTarget)) {
        overHost = true;
      }
      scheduleLeave();
    };

    const onScroll = () => {
      update();
      if (!overHost && !overTrack && !dragging) {
        clearTimeout(scrollTimer);
        scrollTimer = setTimeout(() => {
          scrollTimer = null;
          syncVisibility();
        }, 800);
        syncVisibility();
      }
    };

    const onTrackDown = (e) => {
      if (e.button !== 0 || !hasOverflow) return;
      e.preventDefault();
      e.stopPropagation();

      if (e.target === thumb) {
        dragging = true;
        track.classList.add('is-dragging');
        const startY = e.clientY;
        const startScroll = el.scrollTop;

        const onMove = (ev) => {
          const trH = Math.max(1, track.getBoundingClientRect().height);
          const thH = thumb.getBoundingClientRect().height;
          const maxTop = Math.max(1, trH - thH);
          const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
          el.scrollTop = startScroll + ((ev.clientY - startY) / maxTop) * maxScroll;
        };

        const onUp = () => {
          dragging = false;
          track.classList.remove('is-dragging');
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          overHost = el.matches(':hover');
          overTrack = track.matches(':hover');
          syncVisibility();
        };

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      } else {
        const tr = track.getBoundingClientRect();
        const thH = thumb.getBoundingClientRect().height;
        const maxTop = Math.max(1, tr.height - thH);
        const targetTop = Math.max(0, Math.min(maxTop, e.clientY - tr.top - thH / 2));
        const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
        el.scrollTo({ top: (targetTop / maxTop) * maxScroll, behavior: 'smooth' });
      }
    };

    el.addEventListener('mouseenter', onHostEnter);
    el.addEventListener('mouseleave', onHostLeave);
    el.addEventListener('scroll', onScroll, { passive: true });
    track.addEventListener('mouseenter', onTrackEnter);
    track.addEventListener('mouseleave', onTrackLeave);
    track.addEventListener('pointerdown', onTrackDown);

    const ro = new ResizeObserver(scheduleUpdate);
    ro.observe(el);

    const mo = new MutationObserver(scheduleUpdate);
    mo.observe(el, { childList: true, subtree: true });

    overHost = false;
    try { overHost = el.matches(':hover'); } catch {}
    update();

    return {
      el,
      update,
      hideAll() {
        overHost = false;
        overTrack = false;
        if (!dragging) syncVisibility();
      },
      destroy() {
        clearTimeout(leaveTimer);
        clearTimeout(scrollTimer);
        cancelAnimationFrame(childRaf);
        ro.disconnect();
        mo.disconnect();
        el.removeEventListener('mouseenter', onHostEnter);
        el.removeEventListener('mouseleave', onHostLeave);
        el.removeEventListener('scroll', onScroll);
        track.removeEventListener('mouseenter', onTrackEnter);
        track.removeEventListener('mouseleave', onTrackLeave);
        track.removeEventListener('pointerdown', onTrackDown);
        track.remove();
      }
    };
  };

  const syncAll = () => {
    for (const [el, inst] of instances.entries()) {
      if (!el.isConnected) {
        inst.destroy();
        instances.delete(el);
      } else {
        inst.update();
      }
    }

    for (const cfg of TARGETS) {
      const el = document.querySelector(cfg.selector);
      if (el && !instances.has(el)) {
        instances.set(el, createInstance(el, cfg));
      }
    }
  };

  const scheduleSync = () => {
    if (rafSync) return;
    rafSync = requestAnimationFrame(() => {
      rafSync = 0;
      syncAll();
    });
  };

  const trackPositionBriefly = () => {
    cancelAnimationFrame(slideRaf);
    const endAt = performance.now() + 280;
    const tick = () => {
      syncAll();
      if (performance.now() < endAt) {
        slideRaf = requestAnimationFrame(tick);
      }
    };
    slideRaf = requestAnimationFrame(tick);
  };

  const init = () => {
    syncAll();
    window.addEventListener('resize', scheduleSync);
    document.documentElement.addEventListener('mouseleave', () => {
      for (const inst of instances.values()) inst.hideAll();
    });

    const domMo = new MutationObserver(scheduleSync);
    domMo.observe(document.body, { childList: true, subtree: true });

    const bodyClassMo = new MutationObserver(trackPositionBriefly);
    bodyClassMo.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();

(() => {
  if (document.getElementById("cd-google-fonts-link")) return;
  const pre1 = document.createElement("link"); pre1.rel = "preconnect"; pre1.href = "https://fonts.googleapis.com";
  const pre2 = document.createElement("link"); pre2.rel = "preconnect"; pre2.href = "https://fonts.gstatic.com"; pre2.crossOrigin = "anonymous";
  const link = document.createElement("link"); link.id = "cd-google-fonts-link"; link.rel = "stylesheet"; link.href = "https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap";
  (document.head || document.documentElement).append(pre1, pre2, link);
})();
