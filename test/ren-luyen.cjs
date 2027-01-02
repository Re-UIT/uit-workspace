// Run with: npx electron test/ren-luyen.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { app, BrowserWindow } = require('electron');
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'uit-ren-luyen-')));
app.disableHardwareAcceleration();

const source = file => fs.readFileSync(path.join(__dirname, '../src', file), 'utf8');
const portal = 'https://portal.uit.edu.vn';
const route = '/sinh-vien/ren-luyen';

async function test() {
  const search = require('../src/config/search-items.json').items.find(item => item.title === 'Điểm rèn luyện');
  const shortcut = require('../src/config/web-shortcuts.json').shortcuts.find(item => item.id === 'uit-drl');
  assert.equal(search.href, route);
  assert.equal(shortcut.url, portal + route);

  const win = new BrowserWindow({ show: false, webPreferences: { backgroundThrottling: false } });
  const run = code => win.webContents.executeJavaScript(code).catch(error => {
    throw new Error(code.trim().slice(0, 120), { cause: error });
  });
  win.webContents.on('console-message', details => {
    if (details.level === 'error') console.error(details.lineNumber, details.message);
  });
  win.webContents.session.protocol.handle('https', () => new Response('<!doctype html><body></body>', {
    headers: { 'Content-Type': 'text/html' }
  }));
  await win.loadURL(portal + '/trang-chu');
  await win.webContents.insertCSS(source('styles/shell.css'));
  await run(`
    window.__UIT_SHELL_HTML__ = ${JSON.stringify(source('layouts/shell.html'))};
    window.__UIT_TRANG_CHU_HTML__ = ${JSON.stringify(source('layouts/trang-chu.html'))};
    window.__mountWecode = () => {};
    window.uitProfile = { get: async () => ({ name: 'Sinh viên UIT' }) };
    window.fetch = async () => Response.json({});
    window.q = selector => document.querySelector(selector);
    document.body.innerHTML = '<div class="flex min-h-screen">' +
      '<nav aria-label="Điều hướng chính"><a href="${route}">Hoạt động rèn luyện</a></nav>' +
      '<div class="flex min-w-0 flex-1"><main id="main-content">' +
      '<section aria-label="Chỉ số tổng quan"><div><p class="uppercase">Điểm rèn luyện</p>' +
      '<span class="text-lg">80</span></div></section></main></div></div>';
    window.visits = 0;
    q('nav a').onclick = event => {
      event.preventDefault();
      visits++;
      q('main').innerHTML = '<header><h1>Hoạt động rèn luyện</h1></header>';
      history.pushState({}, '', event.currentTarget.pathname);
    };
    ${source('scripts/semester-filter.js')}
    ${source('scripts/shell.js')}
    ${source('scripts/trang-chu.js')}
    true
  `);
  await run(`q('.cd-user-stat-card[href="${route}"]').click()`);
  assert.equal(await run('visits'), 1);
  assert.equal(await run('q("#cd-sidebar-subnav a[aria-current=page]").pathname'), route);
  assert.equal(await run('q("main").getClientRects().length > 0'), true);
  assert.equal(await run('q("main h1").innerText'), 'Hoạt động rèn luyện');
  await run('history.pushState({}, "", "/sinh-vien/bang-diem"); q("[data-section=sinh-hoat]").click()');
  await run(`q('#cd-sidebar-subnav a[href="${route}"]').click()`);
  assert.equal(await run('visits'), 2);
  assert.equal(await run('location.pathname'), route);
  console.log('Native activity navigation passed');
}

setTimeout(() => app.exit(1), 15000).unref();
app.whenReady().then(test).then(() => app.quit()).catch(error => {
  console.error(error);
  app.exit(1);
});
