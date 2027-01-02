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
  const css = ['theme', 'shell', 'semester-filter', 'collapse', 'ren-luyen']
    .map(name => source('styles/' + name + '.css')).join('\n');
  await run(`
    document.head.appendChild(document.createElement('style')).textContent = ${JSON.stringify(css)};
    window.__UIT_SHELL_HTML__ = ${JSON.stringify(source('layouts/shell.html'))};
    window.__UIT_TRANG_CHU_HTML__ = ${JSON.stringify(source('layouts/trang-chu.html'))};
    window.__mountWecode = () => {};
    window.uitProfile = { get: async () => ({ name: 'Sinh viên UIT' }) };
    window.__createLucideIcon = (name, attrs) => {
      const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      for (const [key, value] of Object.entries(attrs)) icon.setAttribute(key, value);
      return icon;
    };
    window.trainingCalls = 0;
    window.scores = {
      average_training_point: 40, average_rank: 'Trung bình',
      training_point_history: [
        { semester_label: 'HK2', year_name: '2025-2026', specialized_class_name: 'Lớp A', point: 80, rank: 'Tốt', note: '<b>Đã chốt</b>' },
        { semester_label: 'HK1', year_name: '2025-2026', point: 0 }
      ]
    };
    window.fetch = async url => {
      if (url !== '/api/sinh-vien/diem-ren-luyen') return Response.json({});
      trainingCalls++;
      return scores ? Response.json(scores) : new Response(null, {status: 503});
    };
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
      q('main').innerHTML = '<header><h1>Hoạt động rèn luyện</h1></header>' +
        '<div role="alert">Điểm chính thức tại <a href="/sinh-vien/diem-ren-luyen">Điểm rèn luyện</a></div>' +
        '<div role="alert" id="other-notice">Thông báo khác</div>' +
        '<div class="flex"><select aria-label="Năm học"><option>2025-2026</option></select>' +
        '<select aria-label="Học kỳ"><option>1</option><option>2</option></select></div>' +
        '<div id="activities"><div class="bg-card"><details><summary><svg class="lucide-chevron-right"></svg>' +
        '<span class="text-primary">Tiêu chí</span></summary><div><details><summary>Hoạt động</summary>' +
        '<div>Chi tiết</div></details></div></details></div></div>';
      q('select[aria-label="Học kỳ"]').onchange = () => {
        q('#activities').innerHTML = '<div class="bg-card"><details><summary>Học kỳ 2</summary></details></div>';
      };
      history.pushState({}, '', event.currentTarget.pathname);
    };
    ${source('scripts/semester-filter.js')}
    ${source('scripts/ren-luyen.js')}
    ${source('scripts/shell.js')}
    ${source('scripts/trang-chu.js')}
    true
  `);
  await run(`q('.cd-user-stat-card[href="${route}"]').click()`);
  assert.equal(await run('visits'), 1);
  assert.equal(await run('q("#cd-sidebar-subnav a[aria-current=page]").pathname'), route);
  assert.equal(await run('q("main").getClientRects().length > 0'), true);
  assert.equal(await run('q("main h1").innerText'), 'Điểm rèn luyện');
  assert.equal(await run('q("main [role=alert]").hidden && !q("#other-notice").hidden'), true);
  assert.equal(await run('trainingCalls'), 1);
  assert.deepEqual(await run(`[...q('#cd-training-history tbody').rows].map(row =>
    [...row.cells].map(cell => cell.textContent))`), [
    ['HK2', '2025-2026', 'Lớp A', '80', 'Tốt', '<b>Đã chốt</b>'],
    ['HK1', '2025-2026', '—', '0', '—', '—']
  ]);
  assert.equal(await run('q(".cd-training-average").innerText'), 'Trung bình toàn khóa: 40 · Trung bình');
  await run(`
    q('#activities summary').click();
    q('#activities details details summary').click();
    __syncPageFilters();
    __syncPageFilters();
  `);
  assert.equal(await run('document.querySelectorAll("#activities .cd-collapse-item[open]").length'), 2);
  assert.equal(await run('document.querySelectorAll("#activities .cd-training-chevron").length'), 2);
  assert.equal(await run('trainingCalls'), 1);
  assert.equal(await run('getComputedStyle(q("#activities .lucide-chevron-right")).display'), 'none');
  await run(`
    q('#cd-training-history summary').click();
    q('.cd-semester-trigger').click();
    q('.cd-semester-terms button:nth-child(2)').click();
  `);
  assert.equal(await run('q("#activities .cd-collapse-item summary").textContent'), 'Học kỳ 2');
  assert.equal(await run('q("#cd-training-history details").open'), true);
  assert.equal(await run('trainingCalls'), 1);
  await run('scores = null');
  await run('history.pushState({}, "", "/sinh-vien/bang-diem"); q("[data-section=sinh-hoat]").click()');
  await run(`q('#cd-sidebar-subnav a[href="${route}"]').click()`);
  assert.equal(await run('visits'), 2);
  assert.equal(await run('location.pathname'), route);
  assert.equal(await run('q("#cd-training-history button").textContent'), 'Thử lại');
  await run('scores = { training_point_history: [] }; q("#cd-training-history button").click()');
  assert.match(await run('q("#cd-training-history").innerText'), /Chưa có điểm/);
  assert.equal(await run('trainingCalls'), 3);
  console.log('Training history and activity tests passed');
}

setTimeout(() => app.exit(1), 15000).unref();
app.whenReady().then(test).then(() => app.quit()).catch(error => {
  console.error(error);
  app.exit(1);
});
