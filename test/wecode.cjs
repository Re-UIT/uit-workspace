// Run with: npx electron test/wecode.cjs
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { app, BrowserWindow, ipcMain, session } = require('electron');
const { registerWecodeService } = require('../src/services/wecode-service');
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'uit-wecode-test-')));

const base = 'https://khmt.uit.edu.vn/wecode25/it00x/assignment/';
function assignment(id, total, status = '', finish = '') {
  return '<tr data-id="' + id + '"><td><a href="' + base + id + '/0"><strong>Lab ' + id +
    '</strong> (by:teacher)</a></td><td><a href="/submissions/assignment/' + id +
    '">180 sub - ' + total + ' prob</a>' + status + '</td>' +
    '<td><small>Tue, 22 Dec 2026 13:30</small></td><td><small>' + finish + '</small></td></tr>';
}

const submitBox = `<div class="problems_widget">
  <form method="post" action="/submissions/store">
    <input type="file" name="userfile">
    <select name="language"><option>C++</option></select>
    <input type="submit" value="SUBMIT">
  </form>
</div>`;

function problem(id, number, status) {
  return '<tr><td>' + number + '</td><td><a href="' + base + id + '/' + (number + 40) +
    '">Bài ' + number + '</a></td><td class="' + status + '"><span>100</span></td></tr>';
}

async function test() {
  // Use the actual sandboxed preload and DOM parser, with no connection to either school site.
  const isolated = session.fromPartition('wecode-test');
  const portal = 'https://portal.uit.edu.vn/trang-chu';
  let studentId = '11111111';
  const html = body => new Response(body, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  isolated.protocol.handle('https', req => req.url.endsWith('/sinh-vien/')
    ? html('<main><header><h2>Student</h2><div><span>' + studentId + '</span></div></header></main>')
    : html('<html></html>'));
  ipcMain.on('uit:get-bootstrap-data', event => { event.returnValue = { useCustomShell: true }; });
  const pages = new Map();
  const win = new BrowserWindow({
    show: false,
    webPreferences: { session: isolated, preload: path.resolve(__dirname, '../src/preload.js'), webviewTag: true }
  });
  registerWecodeService(win.webContents, url => url === portal);
  await win.loadURL(portal);
  const account = () => win.webContents.executeJavaScript('window.uitWecode.getSession()');
  const read = () => win.webContents.executeJavaScript('window.uitWecode.getProgress()');
  const first = await account();
  assert.equal(first.studentId, studentId);
  assert.match(first.partition, /^persist:wecode-/);
  const wecode = session.fromPartition(first.partition);
  const requests = [];
  wecode.protocol.handle('https', req => {
    requests.push([req.method, req.url]);
    const id = req.url.startsWith(base) ? Number(req.url.slice(base.length).split('/')[0]) : null;
    const page = pages.get(id);
    return page?.error ? new Response('', { status: 401 }) : html(page?.html || '');
  });
  pages.set(null, { html: '<form><input type="password"></form>' });
  assert.equal((await read()).error, 'login');

  requests.length = 0;
  const headers = '<tr><th>Name</th><th>Submit</th><th>Start</th><th>Finish</th></tr>';
  pages.set(null, { html: '<table>' + headers + assignment(1, 3, '0% if submit now', 'Tue, 22 Dec 2026 15:00') + assignment(2, 1) +
    assignment(3, 1, 'Finished') + assignment(4, 1) + '</table>' });
  pages.set(1, { html: '<table>' + problem(1, 1, 'text-light bg-success') +
    problem(1, 2, 'bg-danger') + problem(1, 3, '') + '</table>' + submitBox });
  pages.set(2, { html: '<table>' + problem(2, 1, 'bg-success') + '</table>' + submitBox });
  pages.set(3, { html: '<table>' + problem(3, 1, '') + '</table>' });
  pages.set(4, { html: '<table>' + problem(4, 1, '') + '</table>' + submitBox.replace('type="submit"', 'disabled type="submit"') });
  const { items, failed, total } = await read();
  assert.equal(total, 4);
  assert.equal(failed, 0);
  assert.deepEqual(items.map(item => item.name), ['Lab 1'], 'Keep late submissions but skip solved, closed and disabled assignments');
  assert.deepEqual(items[0].remaining.map(p => p.id), ['42', '43']);
  assert.equal(items[0].total, 3);
  assert.equal(items[0].deadline, Date.parse('2026-12-22T08:00:00Z'), 'Use Finish in Vietnam time, not Start');
  assert.equal(requests.length, 5, 'Read only the index and one page per assignment');
  assert(requests.every(([method]) => method === 'GET'));

  const late = pages.get(1).html;
  pages.set(1, { html: late.replace(submitBox, '<div class="problems_widget">Submit</div>') });
  assert.deepEqual((await read()).items, [], 'A heading alone does not allow submissions');
  pages.set(1, { html: late.replace('<form', '<form hidden') });
  assert.deepEqual((await read()).items, [], 'Ignore hidden forms');
  pages.set(1, { html: late.replace('<input type="submit" value="SUBMIT">', '<button>Submit</button>') });
  assert.equal((await read()).items.length, 1, 'Show the assignment again when submissions reopen');

  pages.set(null, { html: '<table>' + headers + assignment(1, 3, '', 'Tue, 31 Feb 2026 15:00') +
    assignment(5, 1, '', 'Fri, 1 Jan 2027 00:05') + assignment(6, 1) + '</table>' });
  pages.set(5, { html: '<table>' + problem(5, 1, '') + '</table>' + submitBox });
  pages.set(6, { html: '<table>' + problem(6, 1, '') + '</table>' + submitBox });
  const deadlines = (await read()).items.map(item => item.deadline);
  assert.deepEqual(deadlines, [null, Date.parse('2026-12-31T17:05:00Z'), null]);

  const layout = fs.readFileSync(path.resolve(__dirname, '../src/layouts/trang-chu.html'), 'utf8');
  const widget = layout.match(/<section id="cd-wecode"[\s\S]*?<\/section>/)[0];
  const script = fs.readFileSync(path.resolve(__dirname, '../src/scripts/wecode.js'), 'utf8');
  const render = code => win.webContents.executeJavaScript(code);
  await render(`
    document.body.innerHTML = ${JSON.stringify(widget)};
    window.__createLucideIcon = () => document.createElement('i');
    Date.now = () => Date.parse('2027-01-01T00:04:59+07:00');
    window.setTimeout = (fn, delay) => { window.deadlineCheck = { fn, delay }; };
    ${script}
    window.__mountWecode(document.querySelector('#cd-wecode'));
  `);
  assert.equal(await render('document.querySelectorAll("time").length'), 1);
  assert.match(await render('document.querySelector("time").textContent'), /00:05.*01\/01\/2027/);
  assert.equal(await render('document.querySelectorAll(".cd-wecode-late").length'), 0);
  assert.equal(await render('deadlineCheck.delay'), 1000);
  await render(`Date.now = () => Date.parse('2027-01-01T00:05:00+07:00'); deadlineCheck.fn();`);
  assert.deepEqual(await render(`[...document.querySelectorAll('.cd-wecode-late')].map(el => el.closest('details').dataset.id)`), ['5']);
  assert.equal(await render('document.querySelector(".cd-wecode-late").textContent'), 'Quá hạn');
  pages.set(5, { html: '<table>' + problem(5, 1, '') + '</table>' });
  await render('window.__refreshWecode()');
  assert.equal(await render('document.querySelectorAll(".cd-wecode-late").length'), 0);

  pages.set(1, { html: '<table>' + problem(1, 1, 'bg-success') + '</table>' });
  assert.equal((await read()).failed, 1, 'An incomplete table must not count as solved');
  pages.set(1, { error: 'login' });
  assert.equal((await read()).error, 'login');
  pages.set(null, { html: '<html>Unknown format</html>' });
  assert.equal((await read()).error, 'unavailable');

  studentId = '22222222';
  await win.loadURL(portal);
  assert.notEqual((await account()).partition, first.partition);
  studentId = '';
  await win.loadURL(portal);
  assert.equal((await read()).error, 'profile');
  studentId = first.studentId;
  await win.loadURL(portal);
  assert.equal((await account()).partition, first.partition);
  console.log('WeCode tests passed');
}

app.whenReady().then(test).then(() => app.quit()).catch(error => {
  console.error(error);
  app.exit(1);
});
