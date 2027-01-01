// Run with: npx electron test/wecode.cjs
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { app, BrowserWindow, ipcMain, session } = require('electron');
const { registerWecodeService } = require('../src/services/wecode-service');
app.setPath('userData', fs.mkdtempSync(path.join(os.tmpdir(), 'uit-wecode-test-')));

const base = 'https://khmt.uit.edu.vn/wecode25/it00x/assignment/';
function assignment(id, total) {
  return '<tr data-id="' + id + '"><td><a href="' + base + id + '/0"><strong>Lab ' + id +
    '</strong> (by:teacher)</a></td><td><a href="/submissions/assignment/' + id +
    '">180 sub - ' + total + ' prob</a></td></tr>';
}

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
  wecode.protocol.handle('https', req => {
    const id = req.url.startsWith(base) ? Number(req.url.slice(base.length).split('/')[0]) : null;
    const page = pages.get(id);
    return page?.error ? new Response('', { status: 401 }) : html(page?.html || '');
  });
  pages.set(null, { html: '<form><input type="password"></form>' });
  assert.equal((await read()).error, 'login');

  pages.set(null, { html: '<table>' + assignment(1, 3) + assignment(2, 1) + '</table>' });
  pages.set(1, { html: '<table>' + problem(1, 1, 'text-light bg-success') +
    problem(1, 2, 'bg-danger') + problem(1, 3, '') + '</table>' });
  pages.set(2, { html: '<table>' + problem(2, 1, 'bg-success') + '</table>' });
  const { items, failed, total } = await read();
  assert.equal(total, 2);
  assert.equal(failed, 0);
  assert.deepEqual(items.map(item => item.name), ['Lab 1']);
  assert.deepEqual(items[0].remaining.map(p => p.id), ['42', '43']);
  assert.equal(items[0].total, 3);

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
