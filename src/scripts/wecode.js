(() => {
  const base = 'https://khmt.uit.edu.vn/wecode25/it00x/';
  const open = (path) => window.__openInWebview(base + path, 'WeCode');
  let cached;
  // Restore a remembered session in parallel with the Portal shell, without delaying the home page.
  let startup = window.uitWecode && location.pathname === '/trang-chu'
    ? window.uitWecode.getProgress().catch(() => ({ error: 'unavailable' }))
    : null;

  window.__bindWecodeLogin = (view, studentId) => {
    // Only the explicit "Kết nối và ghi nhớ" action enables WeCode's own, still editable checkbox.
    view.addEventListener('dom-ready', () => {
      if (view.getURL() !== base + 'login') return;
      view.executeJavaScript(`
        if (location.href === ${JSON.stringify(base + 'login')}) {
          const user = document.querySelector('form input[name="username"]');
          const remember = user?.form.querySelector('input[type="checkbox"][name="remember"]');
          if (user && !user.value) user.value = ${JSON.stringify(studentId)};
          if (remember) remember.checked = true;
        }
      `).catch(() => {});
    }, { once: true });
    view.addEventListener('did-finish-load', () => {
      if (!view.isConnected) return;
      const url = view.getURL();
      if (url === base + 'home' || url === base + 'assignments') window.__closeExternalWebview();
    });
  };

  function element(tag, className, label) {
    const el = document.createElement(tag);
    el.className = className;
    if (label) el.textContent = label;
    return el;
  }

  function assignmentRow({ id, name, total, remaining }) {
    const row = element('details', 'cd-wecode-item');
    row.dataset.id = id;
    const summary = document.createElement('summary');
    const progress = document.createElement('progress');
    progress.max = total;
    progress.value = total - remaining.length;
    progress.setAttribute('aria-label', 'Số bài đã giải');
    summary.append(
      element('span', 'cd-wecode-name', name),
      progress,
      element('span', 'cd-wecode-count', 'Còn ' + remaining.length + '/' + total + ' bài'),
      window.__createLucideIcon('chevron-down', { width: 17, height: 17 })
    );
    row.append(summary);

    for (const problem of remaining) {
      const button = element('button', 'cd-wecode-problem');
      button.type = 'button';
      button.append(
        element('span', 'cd-wecode-number', 'Bài ' + problem.number),
        element('span', 'cd-wecode-name', problem.name),
        window.__createLucideIcon('arrow-up-right', { width: 15, height: 15 })
      );
      button.onclick = () => open('assignment/' + id + '/' + problem.id);
      row.append(button);
    }
    return row;
  }

  function describe({ items, failed, total, error }) {
    if (error === 'login') return 'Đăng nhập một lần trên WeCode để tự kết nối trên thiết bị này.';
    if (error === 'profile') return 'Chưa xác định được MSSV. Hãy thử làm mới.';
    if (error) return 'Không tải được tiến độ từ WeCode. Hãy thử làm mới.';
    if (!total) return 'Chưa có assignment nào trên WeCode.';
    const pending = items.reduce((sum, item) => sum + item.remaining.length, 0);
    const parts = [];
    if (pending) parts.push(pending + ' bài chưa giải trong ' + items.length + ' assignment');
    if (failed) parts.push('Chưa đọc được ' + failed + ' assignment');
    return parts.join(' · ') || 'Đã hoàn thành tất cả bài tập.';
  }

  window.__mountWecode = (root) => {
    if (!root) return;
    const status = root.querySelector('[role="status"]');
    const refresh = root.querySelector('.cd-wecode-refresh');
    const list = root.querySelector('.cd-wecode-list');
    const launch = root.querySelector('.cd-wecode-open');
    launch.onclick = () => open('assignments');

    let refreshPending = false;
    async function update(force = false) {
      if (force) {
        cached = null;
        startup = null;
      }
      if (!root.isConnected) return;
      if (refresh.disabled) {
        refreshPending = true;
        return;
      }
      refresh.disabled = true;
      status.textContent = 'Đang tải tiến độ…';
      let result;
      try {
        // Navigating between portal tabs remounts the home view. Reuse a recent successful read.
        result = cached?.expires > Date.now() ? cached.result : await (startup || window.uitWecode.getProgress());
        startup = null;
      } catch {
        result = { error: 'unavailable' };
      }
      if (!root.isConnected) return;
      refresh.disabled = false;
      if (refreshPending) {
        refreshPending = false;
        return update(true);
      }
      if (!result.error && !result.failed && cached?.result !== result) {
        cached = { result, expires: Date.now() + 60000 };
      }
      const connect = result.error === 'login';
      launch.querySelector('span').textContent = connect ? 'Kết nối và ghi nhớ' : 'Mở WeCode';
      launch.onclick = () => window.__openInWebview(base + 'assignments', 'WeCode', connect);
      status.textContent = describe(result);
      const expanded = new Set([...list.querySelectorAll('details[open]')].map(row => row.dataset.id));
      list.replaceChildren(...(result.items || []).map(item => {
        const row = assignmentRow(item);
        row.open = expanded.has(row.dataset.id);
        return row;
      }));
    }

    refresh.onclick = window.__refreshWecode = () => update(true);
    update();
  };
})();
