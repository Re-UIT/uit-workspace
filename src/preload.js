const { ipcRenderer, contextBridge } = require('electron');

// Use the authenticated profile, never an editable display name or the last student's cached profile.
let portalProfile;
function getPortalProfile() {
  if (!portalProfile) {
    portalProfile = fetch('https://portal.uit.edu.vn/sinh-vien/', {
      cache: 'no-store', signal: AbortSignal.timeout(15000)
    }).then(async response => {
      if (!response.ok || new URL(response.url).origin !== location.origin) throw new Error('profile');
      const template = document.createElement('template');
      template.innerHTML = await response.text();
      const doc = template.content;
      const name = doc.querySelector('main header h2') || doc.querySelector('.font-heading.text-2xl');
      const avatar = doc.querySelector('main header img') || doc.querySelector('img[src*="anh-the"]');
      const fields = name?.nextElementSibling?.querySelectorAll('span:not([aria-hidden])') || [];
      const meta = [...fields].map(el => el.textContent.trim());
      const studentId = meta.find(field => /^\d{6,12}$/.test(field));
      if (!studentId) portalProfile = null;
      return {
        name: name?.textContent.trim() || 'Sinh viên UIT',
        avatar: avatar?.getAttribute('src') || '/api/sinh-vien/anh-the',
        meta: meta.join(' | '),
        studentId
      };
    }).catch(error => {
      portalProfile = null;
      throw error;
    });
  }
  return portalProfile;
}

// Parse remote HTML in the isolated world. Never expose the page, forms or tokens to the portal.
function createWecodeReader() {
  const base = 'https://khmt.uit.edu.vn/wecode25/it00x/assignment/';
  const text = (el) => el?.textContent.replace(/\s+/g, ' ').trim() || '';

  async function getSession() {
    const { studentId } = await getPortalProfile();
    if (!studentId) throw new Error('profile');
    const partition = await ipcRenderer.invoke('uit-wecode:session', studentId);
    if (!partition) throw new Error('profile');
    return { partition, studentId };
  }

  async function readPage(id) {
    const { html, error } = await ipcRenderer.invoke('uit-wecode:read', id);
    if (error) throw new Error(error);
    const template = document.createElement('template');
    template.innerHTML = html;
    const page = template.content;
    if (page.querySelector('form input[type="password"]')) throw new Error('login');
    return page;
  }

  function parseDeadline(value) {
    // WeCode's Finish column uses UIT local time, e.g. "Tue, 22 Dec 2026 15:00".
    const parts = /^(?:[A-Za-z]{3}, )?(\d{1,2}) ([A-Za-z]{3}) (\d{4}) ([01]?\d|2[0-3]):([0-5]\d)$/.exec(value);
    if (!parts) return null;
    const [, day, month, year, hour, minute] = parts;
    const monthIndex = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ').indexOf(month);
    if (monthIndex < 0) return null;
    const local = new Date(Date.UTC(year, monthIndex, day, hour, minute));
    if (local.getUTCDate() !== Number(day)) return null;
    return local.getTime() - 7 * 60 * 60 * 1000;
  }

  function assignments(page) {
    const entries = new Map();
    for (const row of page.querySelectorAll('tr[data-id]')) {
      const id = Number(row.dataset.id);
      const link = row.querySelector('a[href="' + base + id + '/0"]');
      if (!link) continue;
      const name = text(link.querySelector('strong')) || text(link);
      const count = text(row.querySelector('a[href*="/submissions/assignment/"]')).match(/(\d+)\s*prob/i);
      const finish = [...row.closest('table').querySelectorAll('th')].find(th => text(th) === 'Finish');
      const deadline = finish ? parseDeadline(text(row.cells[finish.cellIndex])) : null;
      entries.set(id, { id, name, deadline, total: count ? Number(count[1]) : null });
    }
    const headers = [...page.querySelectorAll('th')].map(text);
    if (!entries.size && !(headers.includes('Name') && headers.includes('Submit') &&
        !page.querySelector('tr[data-id]'))) throw new Error('format');
    return [...entries.values()];
  }

  function canSubmit(page) {
    // The /0 page includes the first problem. WeCode keeps its form for late submissions.
    const available = control => !control.closest(':disabled, [hidden], .d-none, [aria-disabled="true"]');
    for (const form of page.querySelectorAll('.problems_widget form')) {
      const file = form.querySelector('input[type="file"][name="userfile"]');
      const submit = form.querySelector('input[type="submit"], button[type="submit"], button:not([type])');
      if (file && submit && available(file) && available(submit)) return true;
    }
    return false;
  }

  function problems(page, assignment) {
    const prefix = base + assignment.id + '/';
    const rows = new Map();
    for (const link of page.querySelectorAll('td a[href^="' + prefix + '"]')) {
      const id = link.getAttribute('href').slice(prefix.length);
      if (!/^[1-9]\d*$/.test(id)) continue;
      const row = link.closest('tr');
      const score = link.closest('td').nextElementSibling;
      if (!score || !text(link) || !/^\d+$/.test(text(row.cells[0]))) continue;
      // The displayed number is the problem's maximum, even for unattempted problems.
      rows.set(id, { id, number: text(row.cells[0]), name: text(link), solved: score.classList.contains('bg-success') });
    }
    if (!rows.size || (assignment.total !== null && rows.size !== assignment.total)) {
      throw new Error('format');
    }
    return { ...assignment, total: rows.size, remaining: [...rows.values()].filter(p => !p.solved) };
  }

  async function load() {
    await getSession();
    const entries = assignments(await readPage(null)).filter(entry => entry.total !== 0);
    const results = [];
    let failed = 0;
    let expired = false;
    // Bound the number of simultaneous requests, preserving WeCode's display order.
    const queue = entries.entries();
    async function worker() {
      for (const [index, entry] of queue) {
        if (expired) return;
        try {
          const page = await readPage(entry.id);
          const progress = problems(page, entry);
          if (progress.remaining.length && canSubmit(page)) results[index] = progress;
        } catch (error) {
          if (error.message === 'login') expired = true;
          failed++;
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(entries.length, 3) }, worker));
    if (expired) throw new Error('login');
    return { items: results.filter(Boolean), failed, total: entries.length };
  }

  let inFlight;
  function getProgress() {
    if (!inFlight) {
      inFlight = load().catch(error => ({
        error: ['login', 'profile'].includes(error.message) ? error.message : 'unavailable'
      }))
        .finally(() => { inFlight = null; });
    }
    return inFlight;
  }
  return { getSession, getProgress };
}

(() => {
  const protocol = window.location.protocol;
  if (protocol !== 'http:' && protocol !== 'https:') return;

  // Capture credentials on UIT SSO login page (Keycloak #kc-form-login or CAS)
  if (window.location.hostname.toLowerCase() === 'sso.uit.edu.vn') {
    let lastCapturedKey = '';

    const captureSsoForm = (root = document) => {
      const scope =
        (root instanceof Element && root.closest('#kc-form-login, form')) ||
        document.getElementById('kc-form-login') ||
        root;

      const passInput = scope.querySelector('input[type="password"]');
      if (!passInput || !passInput.value) return;

      const form = passInput.form || scope;
      const userInput =
        form.querySelector('input[name="username"]') ||
        form.querySelector('input[name="name"]') ||
        form.querySelector('#username') ||
        Array.from(form.querySelectorAll('input[type="text"], input[type="email"], input:not([type])'))
          .find((el) => el !== passInput && !el.hidden && el.offsetParent !== null);

      const username = String(userInput?.value || '').trim();
      const password = String(passInput.value || '');
      if (!username || !password) return;

      const key = `${username}\n${password}`;
      if (key === lastCapturedKey) return;
      lastCapturedKey = key;

      ipcRenderer.send('uit-drl:store-credentials', { username, password });
    };

    document.addEventListener('submit', (e) => {
      if (e.target instanceof Element) captureSsoForm(e.target);
    }, true);
  }

  contextBridge.exposeInMainWorld('uitConfig', {
    getState:     () => ipcRenderer.invoke('uit-config:get-state'),
    update:       (patch) => ipcRenderer.invoke('uit-config:update', patch),
    clearCache:   () => ipcRenderer.invoke('uit-config:clear-cache'),
    resetDefaults: () => ipcRenderer.invoke('uit-config:reset-defaults'),
    relaunch:     () => ipcRenderer.invoke('uit-config:relaunch'),
    getCaptureState: () => ipcRenderer.invoke('uit-config:get-capture-state'),
    onCaptureStateChange: (callback) => {
      const handler = (_event, state) => callback(state);
      ipcRenderer.on('uit-config:capture-state', handler);
      return () => ipcRenderer.removeListener('uit-config:capture-state', handler);
    },
    setContentProtection: (enabled) =>
    ipcRenderer.invoke('uit-config:set-content-protection', Boolean(enabled)),
    onCaptureLock: (callback) => {
      const handler = () => callback();
      ipcRenderer.on('uit-config:capture-lock', handler);
      return () => ipcRenderer.removeListener('uit-config:capture-lock', handler);
    }
  });
  contextBridge.exposeInMainWorld('uitTheme', {
    getState:     () => ipcRenderer.invoke('uit-theme:get-state'),
    selectFolder: () => ipcRenderer.invoke('uit-theme:select-folder'),
    setEnabled:   (enabled) => ipcRenderer.invoke('uit-theme:set-enabled', Boolean(enabled)),
    reload:       () => ipcRenderer.invoke('uit-theme:reload'),
    clear:        () => ipcRenderer.invoke('uit-theme:clear')
  });
  contextBridge.exposeInMainWorld('uitDrl', {
    fetchPage: (options) => ipcRenderer.invoke('uit-drl:fetch-page', options),
    fetchOptions: (options) => ipcRenderer.invoke('uit-drl:fetch-options', options),
    submitFilters: (options) => ipcRenderer.invoke('uit-drl:submit-filters', options)
  });

  const data = ipcRenderer.sendSync('uit:get-bootstrap-data', window.location.href);
  if (!data) return;

  const pathname = window.location.pathname || '';
  const useCustomShell =
    Boolean(data.useCustomShell) &&
    window.location.hostname === 'portal.uit.edu.vn' &&
    (pathname.startsWith('/trang-chu') || pathname.startsWith('/sinh-vien'));

  if (window === window.top && location.origin === 'https://portal.uit.edu.vn') {
    contextBridge.exposeInMainWorld('uitProfile', { get: getPortalProfile });
    contextBridge.exposeInMainWorld('uitWecode', createWecodeReader());
  }

  const injectIntoRoot = (root) => {
    if (!root || root.dataset.uitBootstrapped === '1') return;
    root.dataset.uitBootstrapped = '1';

    if (useCustomShell) {
      root.classList.add('uit-custom-shell');
    }

    if (data.combinedCss && !document.getElementById('cd-early-css')) {
      const cssEl = document.createElement('style');
      cssEl.id = 'cd-early-css';
      cssEl.textContent = data.combinedCss;
      root.appendChild(cssEl);
    }

    if (useCustomShell) {
      try {
        localStorage.removeItem('uit_custom_theme_css');
        localStorage.removeItem('uit_custom_theme_name');
        localStorage.removeItem('uit_custom_theme_path');
        localStorage.removeItem('uit_custom_theme_active');

        const themeState = data.themeState;
        if (
          themeState &&
          themeState.hasTheme &&
          themeState.enabled &&
          themeState.compiledCss &&
          !document.getElementById('cd-custom-theme-style')
        ) {
          const themeEl = document.createElement('style');
          themeEl.id = 'cd-custom-theme-style';
          themeEl.textContent = themeState.compiledCss;
          root.appendChild(themeEl);
        }
      } catch {}

      if (data.bootCurtainHtml && !document.getElementById('cd-boot-curtain')) {
        root.insertAdjacentHTML('beforeend', data.bootCurtainHtml);
        const curtain = document.getElementById('cd-boot-curtain');
        if (curtain) {
          curtain.style.cssText =
            'position:fixed;inset:0;z-index:2147483646;background-color:var(--col-pri-bg, #0d1117);' +
            'opacity:1;display:flex;align-items:center;justify-content:center;' +
            'transition:opacity 0.65s cubic-bezier(0.22, 1, 0.36, 1);pointer-events:none;';
        }
        const logo = document.getElementById('cd-boot-curtain-logo');
        if (logo) {
          if (data.brandWhite) logo.src = data.brandWhite;
          else logo.remove();
        }
      }
    }

    if (data.earlyBootstrapScript) {
      const scriptEl = document.createElement('script');
      scriptEl.textContent = data.earlyBootstrapScript;
      root.appendChild(scriptEl);
      scriptEl.remove();
    }
  };

  if (document.documentElement) {
    injectIntoRoot(document.documentElement);
  } else {
    const rootObserver = new MutationObserver(() => {
      if (document.documentElement) {
        rootObserver.disconnect();
        injectIntoRoot(document.documentElement);
      }
    });
    rootObserver.observe(document, { childList: true });
  }

  console.log("%cDừng lại!", "color: red; font-size:4em;");
  console.log("%cViệc sử dụng console chỉ nên được dùng để debug", "color: white; font-size:2em;");
  console.log("%cKhông nên dán mã lạ vào console nếu bạn không biết bạn đang làm gì", "color: white; font-size:2em;");
})();
