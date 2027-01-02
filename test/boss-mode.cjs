// Run with: npx electron test/boss-mode.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { app, BrowserWindow } = require('electron');
app.disableHardwareAcceleration();
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'uit-boss-test-')));

const source = file => fs.readFileSync(path.join(__dirname, '../src', file), 'utf8');
async function test() {
  const win = new BrowserWindow({ show: false, webPreferences: { backgroundThrottling: false } });
  let step = 'load';
  setTimeout(() => {
    console.error('Test timed out at', step);
    app.exit(1);
  }, 15000).unref();
  const run = code => {
    step = code.trim().slice(0, 100);
    return win.webContents.executeJavaScript(code).catch(error => {
      throw new Error('Failed at ' + step, { cause: error });
    });
  };
  win.webContents.session.protocol.handle('https', () => new Response('<!doctype html><body></body>', {
    headers: { 'Content-Type': 'text/html' }
  }));
  const load = async (init = false) => {
    await win.loadURL('https://test.invalid/trang-chu');
    await win.webContents.insertCSS(['theme', 'config-modal', 'lootbox-lens']
      .map(name => source('styles/' + name + '.css')).join('\n'));
    await run(`
      window.fetch = async () => Response.json({ data: [] });
      // The fixture has no native Portal dialogs or app shell.
      window.__uitModalViewportManagerInstalled = true;
      window.__uitShellInitialized = true;
      window.__createLucideIcon = (name, attrs) => {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.dataset.lucide = name;
        for (const [key, value] of Object.entries(attrs)) svg.setAttribute(key, value);
        return svg;
      };
      document.documentElement.dataset.theme = 'dark';
      window.__UIT_CONFIG_MODAL_HTML__ = ${JSON.stringify(source('layouts/config-modal.html'))};
      window.__UIT_GRADE_LOOTBOX_HTML__ = ${JSON.stringify(source('layouts/grade-lootbox.html'))};
      document.body.innerHTML = '<div id="cd-trang-chu-view"><div id="cd-schedule-content">' +
        '<button class="cd-tkb-empty-day">Không có lịch học</button></div>' +
        '<button id="cd-grade-lootbox-trigger-btn"></button></div>';
      window.emptyDay = document.querySelector('.cd-tkb-empty-day');
      window.lootbox = document.getElementById('cd-grade-lootbox-trigger-btn');
      window.hasConfetti = () => !!document.getElementById('cd-no-class-confetti-canvas');
      window.press = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'F8', bubbles: true }));
      window.byId = id => document.getElementById(id);
      window.shortcutText = (id = 'cd-boss-draft') => [...byId(id).children].map(el =>
        ({ 'arrow-right': '→', plus: '+' })[el.dataset.lucide] ?? el.textContent
      ).join('');
      window.key = (key, options = {}, type = 'keydown') =>
        document.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true, cancelable: true, ...options }));
      void 0;
    `);
    if (init) await run(`
      localStorage.setItem('uit_cfg_fun_no_class_confetti', '1');
      localStorage.setItem('uit_cfg_fun_lootbox', '1');
      localStorage.setItem('uit_cfg_fun_boss_mode', '1');
      localStorage.setItem('uit_cfg_fun_boss_key', 'F8');
      localStorage.setItem('uit_cfg_fun_boss_key_count', '2');
    `);
    for (const script of ['semester-filter', 'shell', 'config-modal', 'grade-lootbox', 'no-class-confetti']) {
      await run(source('scripts/' + script + '.js'));
    }
  };
  await load(true);
  assert.equal(await run('emptyDay.click(); hasConfetti()'), true);
  assert.equal(await run('lootbox.click(); document.getElementById("cd-lootbox-modal-overlay").hidden'), false);
  assert.equal(await run('press(); __uitConfig.isFunBossModeActive()'), false);
  assert.equal(await run('press(); __uitConfig.isFunBossModeActive()'), true);
  assert.equal(await run('hasConfetti()'), false);
  assert.equal(await run('document.getElementById("cd-lootbox-modal-overlay").hidden'), true);
  assert.equal(await run('lootbox.hidden && !emptyDay.title'), true);
  // Wait past the click cooldown so it cannot mask an unwanted second burst.
  await run('new Promise(resolve => setTimeout(resolve, 300))');
  assert.equal(await run('emptyDay.click(); hasConfetti()'), false);
  assert.equal(await run('lootbox.click(); document.getElementById("cd-lootbox-modal-overlay").hidden'), true);

  await load();
  assert.equal(await run('emptyDay.click(); !hasConfetti() && lootbox.hidden'), true);
  await run(`
    history.pushState({}, '', '/sinh-vien/tkb');
    document.body.insertAdjacentHTML('beforeend', '<div id="cd-tkb-view"></div>');
    __notifyTkbDaySelected({ hasClasses: false });
    __notifyTkbWeekScheduleState({ hasClasses: false, weekKey: 'test' });
  `);
  assert.equal(await run('hasConfetti()'), false);
  await run('history.pushState({}, "", "/trang-chu"); __openConfigModal()');
  await run(`
    const toggle = document.getElementById('cd-cfg-fun-confetti');
    toggle.click();
    toggle.click();
  `);
  assert.equal(await run('hasConfetti()'), false);
  await run('document.getElementById("cd-cfg-fun-boss-restore-btn").click(); __closeConfigModal()');
  assert.equal(await run('emptyDay.click(); hasConfetti() && !lootbox.hidden'), true);
  await run('press(); press(); __openConfigModal()');
  await run(`
    document.getElementById('cd-cfg-fun-confetti').click();
    document.getElementById('cd-cfg-fun-boss-restore-btn').click();
    __closeConfigModal();
  `);
  assert.equal(await run('!hasConfetti() && !emptyDay.title && !lootbox.hidden'), true);
  assert.equal(await run('shortcutText("cd-boss-current")'), 'F8→F8');
  await run('__openConfigModal()');
  await run('byId("cd-cfg-fun-boss-key-btn").click()');
  assert.equal(await run('byId("cd-boss-dialog").open && byId("cd-boss-save").disabled'), true);
  assert.equal(await run('byId("cd-boss-undo").disabled && byId("cd-boss-clear").disabled'), true);
  assert.equal(await run('byId("cd-boss-draft").offsetHeight'), 48);
  await run('press(); press(); key("Escape"); key("Escape", {repeat: true})');
  assert.equal(await run('shortcutText()'), 'F8→F8→Esc');
  assert.equal(await run('byId("cd-boss-undo").click(); shortcutText()'), 'F8→F8');
  assert.equal(await run('byId("cd-boss-undo").click(); shortcutText()'), 'F8');
  assert.equal(await run('byId("cd-boss-undo").click(); byId("cd-boss-save").disabled && byId("cd-boss-undo").disabled'), true);
  assert.equal(await run('__uitConfig.isFunBossModeActive()'), false);
  await run('byId("cd-boss-cancel").click()');
  assert.equal(await run('shortcutText("cd-boss-current")'), 'F8→F8');
  assert.equal(await run('localStorage.getItem("uit_cfg_fun_boss_shortcut")'), null);
  await run(`
    byId('cd-cfg-fun-boss-key-btn').click();
    key('Enter');
    byId('cd-boss-clear').click();
    key('Control', {ctrlKey:true});
    key('Shift', {ctrlKey:true, shiftKey:true});
    key('K', {ctrlKey:true, shiftKey:true});
    key('Shift', {ctrlKey:true}, 'keyup');
    key('Control', {}, 'keyup');
    key('Escape');
  `);
  assert.equal(await run('shortcutText()'), 'Ctrl+Shift+K→Esc');
  assert.equal(await run(`
    const centerY = el => { const r = el.getBoundingClientRect(); return r.top + r.height / 2; };
    [...byId('cd-boss-draft').querySelectorAll('svg')].every(icon =>
      Math.abs(centerY(icon) - centerY(icon.previousElementSibling)) < 0.5)
  `), true);
  assert.equal(await run('byId("cd-boss-undo").offsetTop === byId("cd-boss-save").offsetTop'), true);
  await run('key("P", {ctrlKey:true}); byId("cd-boss-undo").click()');
  assert.equal(await run('shortcutText()'), 'Ctrl+Shift+K→Esc→Ctrl');
  assert.equal(await run('byId("cd-boss-undo").click(); shortcutText()'), 'Ctrl+Shift+K→Esc');
  assert.equal(await run('byId("cd-boss-dialog").matches(":modal") && !byId("cd-boss-save").disabled'), true);
  assert.equal(await run('localStorage.getItem("uit_cfg_fun_boss_shortcut")'), null);
  await run('byId("cd-boss-save").click(); __closeConfigModal()');
  assert.deepEqual(await run('JSON.parse(localStorage.getItem("uit_cfg_fun_boss_shortcut"))'), ['Ctrl + Shift + K', 'Esc']);
  await load();
  assert.equal(await run('press(); press(); key("k"); key("Escape"); __uitConfig.isFunBossModeActive()'), false);
  assert.equal(await run('key("k", {shiftKey:true, ctrlKey:true}); __uitConfig.isFunBossModeActive()'), false);
  assert.equal(await run('key("Escape"); __uitConfig.isFunBossModeActive()'), true);
  console.log('Boss mode tests passed');
}

app.whenReady().then(test).then(() => app.quit()).catch(error => {
  console.error(error);
  app.exit(1);
});
