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
  await win.webContents.insertCSS(source('styles/choice-dropdown.css') + source('styles/lich-sinh-hoat.css'));
  await run(`
    document.body.innerHTML = \`
      <main id="main-content"><div class="bg-card">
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
    window.__createLucideIcon = () => document.createElement('i');
    window.applied = [];
    window.q = selector => document.querySelector(selector);
    q('.bg-card button').onclick = () => applied.push([...document.querySelectorAll('select')].map(el => el.value));
    ${source('scripts/lich-sinh-hoat.js')}
    const today = new Date();
    const cohort = today.getFullYear() - (today.getMonth() < 8 ? 1 : 0);
    window.sync = __syncLichSinhHoatFilter;
    sync(cohort);
    window.openFilter = () => q('.cd-lsh-trigger').click();
    window.choose = index => {
      q('.cd-lsh-semesters').children[index].click();
      return new Promise(resolve => requestAnimationFrame(() => resolve(applied)));
    };
    true
  `);
  assert.equal(await run('getComputedStyle(q(".bg-card")).display'), 'none');
  assert.equal(await run('q("details").hidden'), true);
  assert.deepEqual(await run('openFilter(); [...q(".cd-lsh-semesters").children].map(b => b.textContent)'),
    ['Học kỳ 1', 'Học kỳ 2', 'Học kỳ hè']);
  assert.deepEqual(await run('choose(2)'), [['3', '2026']]);
  assert.equal(await run('q(".cd-lsh-trigger span").textContent'), 'Học kỳ hè');
  await run('sync(2020); sync(2020); openFilter()');
  assert.equal(await run('document.querySelectorAll("#cd-lsh-filter").length'), 1);
  assert.equal(await run('q("details").hidden'), false);
  const changeYear = 'q("summary").click(); q(".cd-lsh-years button:last-child").click();';
  await run(changeYear + 'q("#cd-lsh-menu").hidePopover(); openFilter()');
  assert.equal(await run('q("summary").textContent'), 'Năm học 2026 - 2027');
  assert.deepEqual(await run(changeYear + 'choose(1)'), [['3', '2026'], ['2', '2025']]);
  assert.equal(await run('q(".cd-lsh-trigger span + span").textContent'), '2025 - 2026');
  await run('q(".bg-card").replaceWith(q(".bg-card").cloneNode(true)); sync(2020)');
  assert.equal(await run('document.querySelectorAll("#cd-lsh-filter").length'), 1);
  await run('q(".bg-card button").remove(); sync(2020)');
  assert.equal(await run('!!q("#cd-lsh-filter")'), false);
  assert.equal(await run('getComputedStyle(q(".bg-card")).display'), 'block');
  console.log('Activity filter tests passed');
}

app.whenReady().then(test).then(() => app.quit()).catch(error => {
  console.error(error);
  app.exit(1);
});
