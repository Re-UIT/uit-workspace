const { session } = require('electron');
const { createHash } = require('node:crypto');

const base = 'https://khmt.uit.edu.vn/wecode25/it00x/';

function registerWecodeService(host, isCustomShellUrl) {
  let partition;
  function isPortal(frame) {
    return frame && frame === host.mainFrame && frame.url.startsWith('https://portal.uit.edu.vn/') &&
      isCustomShellUrl(frame.url);
  }

  // A new Portal document must verify its own profile, even when switching users in the same window.
  host.on('did-start-navigation', ({ isMainFrame, isSameDocument }) => {
    if (isMainFrame && !isSameDocument) partition = null;
  });

  host.ipc.handle('uit-wecode:session', (event, studentId) => {
    if (!isPortal(event.senderFrame) || typeof studentId !== 'string' || !/^\d{6,12}$/.test(studentId)) return null;
    const key = createHash('sha256').update(studentId).digest('hex');
    partition = 'persist:wecode-' + key;
    return partition;
  });

  host.on('will-attach-webview', (event, preferences, params) => {
    const requested = params.partition || preferences.partition;
    if (!requested) return;
    if (!isPortal(host.mainFrame) || requested !== partition || !params.src?.startsWith(base)) {
      event.preventDefault();
      return;
    }
    delete preferences.preload;
    preferences.nodeIntegration = false;
    preferences.contextIsolation = true;
    preferences.sandbox = true;
  });

  host.ipc.handle('uit-wecode:read', async (event, id) => {
    if (!isPortal(event.senderFrame) || !partition) return { error: 'denied' };
    if (id !== null && (!Number.isSafeInteger(id) || id <= 0)) return { error: 'invalid' };

    // The webview and widget share WeCode's own Remember Me cookie. No password is needed here.
    const url = base + (id === null ? 'assignments' : 'assignment/' + id + '/0');
    try {
      const response = await session.fromPartition(partition).fetch(url, {
        credentials: 'include',
        cache: 'no-store',
        signal: AbortSignal.timeout(20000)
      });
      if (response.status === 401 || response.url === base + 'login') return { error: 'login' };
      // Electron may leave response.url empty after a redirect. The preload also detects the login form.
      if (!response.ok || (response.url && !response.url.startsWith(base))) return { error: 'unavailable' };
      return { html: await response.text() };
    } catch {
      return { error: 'unavailable' };
    }
  });
}

module.exports = { registerWecodeService };
