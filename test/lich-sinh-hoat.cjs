// Run with: npx electron test/lich-sinh-hoat.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { app, BrowserWindow } = require('electron');
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'uit-lich-test-')));

const source = file => fs.readFileSync(path.join(__dirname, '../src', file), 'utf8');
async function test() {
  const win = new BrowserWindow({ show: false, webPreferences: { backgroundThrottling: false } });
  const run = code => win.webContents.executeJavaScript(code);
  await win.loadURL('about:blank');
  await win.webContents.insertCSS(source('styles/choice-dropdown.css') + source('styles/semester-filter.css') + source('styles/lich-sinh-hoat.css'));
  await run(`
    document.body.innerHTML = \`
      <main id="main-content"><header><div class="flex"><div><h1>Test</h1></div></div></header><div class="bg-card">
        <select aria-label="Chọn học kỳ">
          <option disabled value="">Học kỳ</option>
          <option value="1">Học kỳ 1</option><option value="2">Học kỳ 2</option>
          <option value="3">Học kỳ 3 (Hè)</option>
        </select>
        <select aria-label="Chọn năm học">
          <option value="2026">2026–2027</option><option value="2025">2025–2026</option>
        </select>
        <button>Áp dụng</button>
      </div></main>\`;
    window.__createLucideIcon = name => {
      const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      icon.dataset.lucide = name;
      return icon;
    };
    window.applied = [];
    window.q = selector => document.querySelector(selector);
    q('.bg-card button').onclick = () => applied.push([...document.querySelectorAll('select')].map(el => el.value));
    ${source('scripts/semester-filter.js')}
    ${source('scripts/lich-sinh-hoat.js')}
    const today = new Date();
    const cohort = today.getFullYear() - (today.getMonth() < 8 ? 1 : 0);
    window.sync = year => { __syncSemesterFilter('/sinh-vien/lich-sinh-hoat', year); __syncClassPanel(); };
    sync(cohort);
    window.openFilter = () => q('.cd-semester-trigger').click();
    window.choose = index => {
      q('.cd-semester-terms').children[index].click();
      return new Promise(resolve => requestAnimationFrame(() => resolve(applied)));
    };
    true
  `);
  assert.equal(await run('getComputedStyle(q(".bg-card")).display'), 'none');
  assert.equal(await run('!!q("header .cd-semester-trigger")'), true);
  assert.equal(await run('q("details").hidden'), true);
  assert.deepEqual(await run('openFilter(); [...q(".cd-semester-terms").children].map(b => b.textContent)'),
    ['Học kỳ 1', 'Học kỳ 2', 'Học kỳ hè']);
  assert.deepEqual(await run('choose(2)'), [['3', '2026']]);
  assert.equal(await run('q(".cd-semester-trigger span").textContent'), 'Học kỳ hè');
  await run('sync(2020); sync(2020); openFilter()');
  assert.equal(await run('document.querySelectorAll("#cd-semester-filter").length'), 1);
  assert.equal(await run('q("details").hidden'), false);
  const changeYear = 'q("summary").click(); q(".cd-semester-years button:last-child").click();';
  await run(changeYear + 'q("#cd-semester-menu").hidePopover(); openFilter()');
  assert.equal(await run('q("summary").textContent'), 'Năm học 2026 - 2027');
  assert.deepEqual(await run(changeYear + 'choose(1)'), [['3', '2026'], ['2', '2025']]);
  assert.equal(await run('q(".cd-semester-trigger span + span").textContent'), '2025 - 2026');
  await run('q(".bg-card").replaceWith(q(".bg-card").cloneNode(true)); sync(2020)');
  assert.equal(await run('document.querySelectorAll("#cd-semester-filter").length'), 1);
  await run('q(".bg-card").append(document.createElement("select")); sync(2020)');
  assert.equal(await run('!!q("#cd-semester-filter")'), false);
  assert.equal(await run('getComputedStyle(q(".bg-card")).display'), 'block');

  await run(`
    window.updateFilter = path => __syncSemesterFilter('/sinh-vien/' + path, 2020);
    q('.bg-card').innerHTML = \`
      <select id="lct-year"><option value="">Tất cả</option><option value="2026">2026–2027</option></select>
      <select id="lct-semester"><option value="">Tất cả</option><option value="1">1</option></select>\`;
    updateFilter('lich-coi-thi');
    openFilter();
  `);
  assert.equal(await run('q(".cd-semester-terms button").textContent'), 'Tất cả học kỳ');
  await run(changeYear + 'choose(1)');
  assert.deepEqual(await run('[q("#lct-year").value, q("#lct-semester").value]'), ['2026', '1']);
  await run(`
    q('.bg-card').outerHTML = \`
      <div class="flex">
        <span><select aria-label="Năm học"><option value="2026-2027">Năm học 2026-2027</option></select></span>
        <span><select aria-label="Học kỳ"><option value="23">Học kỳ 1</option></select></span>
      </div>\`;
    updateFilter('ren-luyen');
  `);
  assert.equal(await run('q(".cd-semester-trigger span + span").textContent'), '2026 - 2027');
  await run(`
    const view = document.createElement('div');
    view.id = 'cd-tkb-view';
    view.innerHTML = ${JSON.stringify(source('layouts/tkb.html'))};
    document.body.append(view);
    q('#cd-tkb-year-select').append(new Option('2026-2027','2026'), new Option('2025-2026','2025'));
    window.changes = [];
    q('.cd-tkb-filter-group').onchange = () => changes.push([q('#cd-tkb-year-select').value, q('#cd-tkb-semester-select').value]);
    updateFilter('tkb');
    openFilter();
  `);
  assert.equal(await run('!!q(".cd-tkb-topbar-row .cd-semester-trigger")'), true);
  await run(changeYear + 'choose(1)');
  assert.deepEqual(await run('changes'), [['2025', '2']]);
  await run('updateFilter("ho-so"); view.remove()');

  await run(`
    document.body.className = 'route-sinh-vien-lich-sinh-hoat';
    window.calls = 0;
    window.now = Date.parse('2026-11-03T09:29:59+07:00');
    Date.now = () => now;
    window.setTimeout = (fn, delay) => { window.nextStatus = { fn, delay }; };
    window.records = {
      meetings: [
        { lan: 2, ngay: '03/11/2026', gio: '09:30 – 10:30', loai: 'Họp lớp định kỳ',
          classCode: 'KHMT2026.2', trangThai: 'Approve', daChot: true, toiVang: null },
        { lan: 1, ngay: '08/09/2026', phong: '<b>P.1</b>', toiVang: 'P', daChot: true },
        { ngay: '03/11/2026', gio: '23:00-00:30', loai: 'Bầu lớp trưởng', coTheDiemDanh: true },
        { ngay: '31/02/2026', gio: '9:30 - 10:30' }
      ],
      tongVang: 0, tongVangP: 1
    };
    window.fetch = async path => {
      if (path !== '/api/sinh-vien/hop-lop') throw Error('Unexpected endpoint');
      calls++;
      return {ok: !!records, json: async () => ({data: records})};
    };
    q('main').innerHTML = \`
      <header><p>Lịch sinh hoạt lớp, đoàn và các buổi gặp CVHT theo học kỳ.</p></header>
      <button role="tab" id="test-trigger-advisor"><svg></svg>CVHT</button>
      <div role="tabpanel" id="test-content-class" data-state="active">
        <div class="border-dashed">
          <svg></svg><h3>Không có lịch sinh hoạt lớp</h3><p>Không tìm thấy buổi sinh hoạt lớp.</p>
        </div>
      </div>
      <div role="tabpanel" id="test-content-union"><div class="border-dashed"><h3>Đoàn</h3></div></div>\`;
    window.panel = q('#test-content-class');
    sync(2026);
    q('#cd-lsh-meetings').remove();
    sync(2026);
  `);
  assert.equal(await run('calls'), 1);
  assert.equal(await run('q("header p").textContent'), 'Lịch sinh hoạt lớp, đoàn và các buổi gặp cố vấn học tập theo học kỳ.');
  assert.equal(await run('q("#test-trigger-advisor").textContent'), 'Cố vấn học tập');
  assert.equal(await run('!!q("#test-trigger-advisor svg")'), true);
  assert.equal(await run('sync(2026); document.querySelectorAll(".cd-lsh-note").length'), 1);
  assert.equal(await run('q(".cd-lsh-records + .cd-lsh-note").textContent'),
    'Số buổi vắng sinh hoạt lớp có thể được xem xét khi xét điểm rèn luyện.');
  assert.equal(await run('q(".cd-lsh-note svg").dataset.lucide'), 'circle-alert');
  assert.equal(await run('getComputedStyle(q(".border-dashed")).display'), 'none');
  assert.equal(await run('q("#test-content-union").innerText'), 'Đoàn');
  assert.equal(await run('q("#cd-lsh-meetings").firstElementChild.className'), 'cd-lsh-records');
  assert.equal(await run('q("#cd-lsh-meetings").innerText.includes("Xem trên Portal")'), false);
  assert.equal(await run('q(".cd-lsh-records tbody").rows[2].cells[5].querySelector("a").getAttribute("href")'), '/sinh-vien/hop-lop');
  assert.deepEqual(await run('[...q(".cd-lsh-records thead tr").cells].map(c => c.textContent)'),
    ['Ngày', 'Giờ', 'Phòng', 'Ghi chú', 'Trạng thái', 'Điểm danh']);
  assert.equal(await run('q(".cd-lsh-records tbody tr").cells[3].textContent'), 'Sinh hoạt lớp định kỳ');
  assert.equal(await run('q(".cd-lsh-records tbody").rows[2].cells[3].textContent'), 'Bầu lớp trưởng');
  const statuses = () => run('[...q(".cd-lsh-records tbody").rows].map(r => r.cells[4].textContent)');
  assert.deepEqual(await statuses(), ['Sắp tới', 'Đã qua', 'Sắp tới', '—']);
  assert.equal(await run('nextStatus.delay'), 1000);
  await run('now += nextStatus.delay; nextStatus.fn()');
  assert.equal((await statuses())[0], 'Đang diễn ra');
  assert.equal(await run('nextStatus.delay'), 3600000);
  await run('now += nextStatus.delay; nextStatus.fn()');
  assert.equal((await statuses())[0], 'Đã qua');
  await run('now = Date.parse("2026-11-04T00:05:00+07:00"); nextStatus.fn()');
  assert.equal((await statuses())[2], 'Đang diễn ra');
  assert.equal(await run('calls'), 1);
  assert.equal(await run('q(".cd-lsh-present").textContent'), 'Có mặt');
  assert.equal(await run('q(".cd-lsh-absent").textContent'), 'Vắng có phép');
  assert.equal(await run('!!q(".cd-lsh-records b")'), false);
  await run('panel.dataset.state = "inactive"; sync(2026)');
  assert.equal(await run('!!q("#cd-lsh-meetings")'), false);
  assert.equal(await run('!!q(".cd-lsh-note")'), false);
  await run(`
    records = null;
    panel.dataset.state = 'active';
    panel.innerHTML = '<p>Buổi sinh hoạt sắp tới</p>';
    sync(2026);
  `);
  assert.equal(await run('q("#test-content-class p").textContent'), 'Buổi sinh hoạt sắp tới');
  assert.equal(await run('q("#cd-lsh-meetings button").textContent'), 'Thử lại');
  await run('records = {meetings: []}; q("#cd-lsh-meetings button").click()');
  assert.equal(await run('q("#cd-lsh-meetings").hidden'), true);
  console.log('Activity filter tests passed');
}

app.whenReady().then(test).then(() => app.quit()).catch(error => {
  console.error(error);
  app.exit(1);
});
