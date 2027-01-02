// Run with: npx electron test/settings-interactions.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { app, BrowserWindow } = require('electron');

app.disableHardwareAcceleration();
const source = file => fs.readFileSync(path.join(__dirname, '../src', file), 'utf8');

async function test() {
  const win = new BrowserWindow({
    show: false,
    webPreferences: { partition: 'settings-test', backgroundThrottling: false }
  });
  const run = code => win.webContents.executeJavaScript(code).catch(error => {
    throw new Error(code.trim().slice(0, 100), { cause: error });
  });
  win.webContents.session.protocol.handle('https', () => new Response('<!doctype html><body></body>', {
    headers: { 'Content-Type': 'text/html' }
  }));
  await win.loadURL('https://test.invalid/trang-chu');
  await win.webContents.insertCSS(['theme', 'shell', 'trang-chu', 'config-modal']
    .map(name => source('styles/' + name + '.css')).join('\n'));
  await run(`
    // Simulate a foreground window while running without a visible desktop.
    document.hasFocus = () => true;
    Object.defineProperty(document, 'hidden', { value: false });
    // This fixture has no native Portal dialogs.
    window.__uitModalViewportManagerInstalled = true;
    localStorage.setItem('uit_cfg_mask_stats', '1');
    sessionStorage.setItem('uit_user_stats', JSON.stringify([{ title: 'GPA tích lũy', value: '8.5' }]));
    window.__UIT_TITLEBAR_HTML__ = ${JSON.stringify(source('layouts/titlebar.html'))};
    window.__UIT_CONFIG_MODAL_HTML__ = ${JSON.stringify(source('layouts/config-modal.html'))};
    window.__createLucideIcon = () => document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    window.q = selector => document.querySelector(selector);
    document.body.innerHTML = ${JSON.stringify(source('layouts/trang-chu.html'))};
    void 0;
  `);
  for (const script of ['semester-filter', 'shell', 'trang-chu', 'config-modal']) {
    await run(source('scripts/' + script + '.js'));
  }
  await run(`
    document.body.classList.add('with-custom-shell');
    __renderCachedUserStats();
    window.frame = () => new Promise(resolve => requestAnimationFrame(() => resolve(true)));
    window.themeOpen = () => q('#cd-import-theme-btn').getAttribute('aria-expanded') === 'true'
      && q('#cd-theme-dropdown').getClientRects().length > 0
      && getComputedStyle(q('#cd-theme-dropdown')).visibility === 'visible';
    window.hoverCard = () => {
      const card = q('.cd-folder-card');
      card.dispatchEvent(new MouseEvent('mousemove', { bubbles: true }));
      const sheet = card.querySelector('.cd-folder-sheet');
      sheet.getAnimations().forEach(animation => animation.finish());
      const revealed = getComputedStyle(sheet).visibility === 'visible';
      card.parentElement.dispatchEvent(new MouseEvent('mouseleave'));
      return revealed;
    };
    void 0;
  `);
  assert.equal(await run('hoverCard()'), true);
  assert.equal(await run("q('#cd-import-theme-btn').click(); themeOpen()"), true);
  await run("q('#cd-import-theme-btn').click()");
  for (const close of [
    "q('#cd-config-close-btn').click()",
    "document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))",
    "q('#cd-config-modal-overlay').dispatchEvent(new MouseEvent('mousedown'))"
  ]) {
    await run("q('#cd-more-menu-btn').click(); frame().then(frame)");
    assert.equal(await run("q('#cd-config-modal-overlay').hidden"), false, close);
    assert.equal(await run("q('#cd-import-theme-btn').getAttribute('aria-expanded')"), 'false');
    // Hidden windows don't dispatch native focus changes when a control disappears.
    await run("q('#cd-config-close-btn').dispatchEvent(new FocusEvent('blur'))");
    await run(close);
    assert.equal(await run("q('#cd-config-modal-overlay').hidden"), true, close);
    assert.equal(await run('hoverCard()'), true, close);
    assert.equal(await run("q('#cd-import-theme-btn').click(); themeOpen()"), true, close);
  }
  await run("window.dispatchEvent(new Event('blur')); q('#cd-import-theme-btn').dispatchEvent(new FocusEvent('focus'))");
  assert.equal(await run('hoverCard()'), false);
  await run("window.dispatchEvent(new Event('focus'))");
  assert.equal(await run('hoverCard()'), true);
  console.log('Settings interactions passed');
}

setTimeout(() => app.exit(1), 15000).unref();
app.whenReady().then(test).then(() => app.quit()).catch(error => {
  console.error(error);
  app.exit(1);
});
