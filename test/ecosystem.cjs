// Run with: npx electron test/ecosystem.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { app, BrowserWindow } = require('electron');
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'uit-ecosystem-')));
app.disableHardwareAcceleration();

const source = file => fs.readFileSync(path.join(__dirname, '../src', file), 'utf8');
const lucide = fs.readFileSync(path.resolve(require.resolve('lucide'), '../../umd/lucide.min.js'), 'utf8');
async function test() {
  const win = new BrowserWindow({ show: false, width: 1280, webPreferences: { backgroundThrottling: false } });
  const run = code => win.webContents.executeJavaScript(code);
  win.webContents.on('console-message', details => {
    if (details.level === 'error') console.error(details.lineNumber, details.message);
  });
  win.webContents.session.protocol.handle('https', () => new Response('<!doctype html><body></body>', {
    headers: { 'Content-Type': 'text/html' }
  }));
  const load = async () => {
    await win.loadURL('https://portal.uit.edu.vn/trang-chu');
    await win.webContents.insertCSS(['choice-dropdown', 'theme', 'shell'].map(name => source('styles/' + name + '.css')).join('\n'));
    await run(lucide);
    await run(`
      window.__UIT_TITLEBAR_HTML__ = ${JSON.stringify(source('layouts/titlebar.html'))};
      window.__UIT_SHELL_HTML__ = ${JSON.stringify(source('layouts/shell.html'))};
      window.__hydrateLucideIcons = () => lucide.createIcons({ icons: lucide.icons });
      window.__createLucideIcon = (name, attrs) => {
        const key = name.replace(/(^|-)(.)/g, (_, dash, char) => char.toUpperCase());
        const svg = lucide.createElement(lucide.icons[key]);
        for (const [attribute, value] of Object.entries(attrs)) svg.setAttribute(attribute, value);
        return svg;
      };
      window.uitProfile = { get: async () => ({ name: 'Sinh viên UIT' }) };
      window.uitWecode = { getSession: async () => ({ partition: 'persist:wecode-test' }) };
      window.q = selector => document.querySelector(selector);
      window.click = element => { element.focus(); element.click(); };
      window.pins = () => [...document.querySelectorAll('.cd-ecosystem-pin')];
      window.pinned = () => [...document.querySelectorAll('#cd-ecosystem-pins button:not([hidden])')]
        .map(button => button.dataset.tooltip);
      ${source('scripts/semester-filter.js')}
      ${source('scripts/shell.js')}
      window.trigger = q('#cd-ecosystem-btn');
      window.menu = q('#cd-ecosystem-dropdown');
      true
    `);
  };
  await load();
  const names = ['Cổng thông tin', 'Quản lý học tập', 'Thư viện', 'WeCode'];
  assert.deepEqual(await run('pinned()'), []);
  assert.equal(await run('q("#cd-ecosystem-group").offsetWidth'), await run('trigger.offsetWidth'));
  assert.deepEqual(await run('click(trigger); [...menu.querySelectorAll(".cd-choice-option")].map(el => el.textContent)'), names);
  const checkSpacing = async () => assert.deepEqual(await run(`(() => {
    const group = q('#cd-ecosystem-group').getBoundingClientRect();
    const left = q('#cd-ecosystem-pins');
    const lastPin = [...left.querySelectorAll('button:not([hidden])')].at(-1).getBoundingClientRect();
    const dividerWidth = parseFloat(getComputedStyle(left, '::after').width);
    const dividerRight = left.getBoundingClientRect().right;
    const grid = trigger.getBoundingClientRect();
    return [left.getBoundingClientRect().left - group.left, dividerRight - dividerWidth - lastPin.right,
      dividerWidth, grid.left - dividerRight, group.right - grid.right];
  })()`), [0, 4, 1, 4, 0]);
  await run('click(pins()[0]); document.documentElement.dataset.theme="dark"; true');
  await checkSpacing();
  await run('pins().slice(1).forEach(click)');
  assert.deepEqual(await run('pinned()'), names);
  await checkSpacing();
  assert.equal(await run('menu.classList.contains("is-open") && !q("webview")'), true);
  // The hidden window cannot receive pointer input. Force the hover state on the link and its row.
  const debug = win.webContents.debugger;
  debug.attach();
  await debug.sendCommand('DOM.enable');
  await debug.sendCommand('CSS.enable');
  const { root } = await debug.sendCommand('DOM.getDocument');
  for (const selector of ['.cd-ecosystem-row:nth-child(2)', '.cd-ecosystem-row:nth-child(2) .cd-choice-option']) {
    const { nodeId } = await debug.sendCommand('DOM.querySelector', { nodeId: root.nodeId, selector });
    await debug.sendCommand('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: ['hover'] });
  }
  await run('new Promise(resolve => setTimeout(resolve, 200))');
  await run('const row = pins()[1].parentElement; const link = row.querySelector(".cd-choice-option"); true');
  assert.equal(await run('getComputedStyle(link).backgroundColor'), 'rgba(0, 0, 0, 0)');
  assert.notEqual(await run('getComputedStyle(row).backgroundColor'), 'rgba(0, 0, 0, 0)');
  assert.equal(await run('row.getBoundingClientRect().right > pins()[1].getBoundingClientRect().right'), true);
  debug.detach();
  await run('pins()[3].dispatchEvent(new KeyboardEvent("keydown", {key:"Escape", bubbles:true}))');
  assert.equal(await run('trigger.getAttribute("aria-expanded")'), 'false');
  for (const width of [880, 1081, 1280]) {
    win.setContentSize(width, 680);
    await run('new Promise(r => requestAnimationFrame(() => r(true)))');
    assert.equal(await run('q("#cd-search-wrap").getBoundingClientRect().right + 6 <= q("#cd-titlebar-controls").getBoundingClientRect().left'), true);
  }
  await load();
  assert.deepEqual(await run('pinned()'), names);
  await run('click(trigger); click(pins()[1]); click(q("#cd-translate-btn"))');
  assert.equal(await run('trigger.getAttribute("aria-expanded")'), 'false');
  assert.equal(await run('q("#cd-language-dropdown").classList.contains("is-open")'), true);
  assert.deepEqual(await run('pinned()'), names.filter((_, i) => i !== 1));
  // With webviewTag disabled the shell sets the destination without loading the site.
  await run('click(trigger); click(menu.querySelectorAll(".cd-choice-option")[1])');
  assert.equal(await run('q("webview").src'), 'https://courses.uit.edu.vn/');
  assert.equal(await run('click(q("#cd-ecosystem-portal")); q("webview").src'), 'https://portal.uit.edu.vn/');
  assert.equal(await run('click(q("#cd-ecosystem-library")); q("webview").src'), 'https://thuvien.uit.edu.vn/');
  await run('click(q("#cd-ecosystem-wecode"))');
  assert.equal(await run('q("webview").src'), 'https://khmt.uit.edu.vn/wecode25/it00x/assignments');
  assert.equal(await run('q("webview").getAttribute("partition")'), 'persist:wecode-test');
  assert.equal(await run('pins().length'), 4);
  await run('click(trigger); pins().filter(pin => pin.getAttribute("aria-pressed") === "true").forEach(click)');
  assert.equal(await run('q("#cd-ecosystem-group").offsetWidth'), await run('trigger.offsetWidth'));
  console.log('Ecosystem tests passed');
}

setTimeout(() => app.exit(1), 20000).unref();
app.whenReady().then(test).then(() => app.quit()).catch(error => {
  console.error(error);
  app.exit(1);
});
