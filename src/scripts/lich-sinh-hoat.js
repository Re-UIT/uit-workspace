(() => {
  function expandAdvisorLabels() {
    const labels = document.querySelectorAll(
      'main header p, main [role="tab"][id$="-trigger-advisor"], main [role="tabpanel"][id$="-content-advisor"] :is(h2, h3, p, th)'
    );
    for (const label of labels) {
      const walker = document.createTreeWalker(label, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.data.includes('CVHT')) continue;
        node.data = node.data.replace(/\bCVHT\b/g, (_, offset, text) =>
          text.slice(0, offset).trim() ? 'cố vấn học tập' : 'Cố vấn học tập'
        );
      }
    }
  }

  function meetingLink(label) {
    const link = document.createElement('a');
    link.href = '/sinh-vien/hop-lop';
    link.textContent = label;
    link.append(window.__createLucideIcon('arrow-up-right', { width: 14, height: 14 }));
    return link;
  }

  function attendance(meeting) {
    const badge = document.createElement('span');
    if (meeting.toiVang != null) {
      badge.className = 'cd-lsh-absent';
      badge.textContent = meeting.toiVang === 'P' ? 'Vắng có phép' :
        meeting.toiVang === 'K' ? 'Vắng không phép' : 'Vắng';
    } else if (meeting.daChot || meeting.daDiemDanh) {
      badge.className = 'cd-lsh-present';
      badge.textContent = 'Có mặt';
    } else {
      badge.textContent = 'Chưa điểm danh';
    }
    return badge;
  }

  function meetingTimes({ ngay, gio }) {
    // Portal uses dd/mm/yyyy and local time in Vietnam, regardless of the device time zone.
    const date = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(ngay?.trim());
    if (!date) return null;
    const [, day, month, year] = date;
    const midnight = Date.UTC(year, month - 1, day);
    const check = new Date(midnight);
    if (check.getUTCMonth() !== month - 1 || check.getUTCDate() !== Number(day)) return null;
    const base = midnight - 7 * 3600000;
    const range = /^([01]?\d|2[0-3]):([0-5]\d)\s*[-–—]\s*([01]?\d|2[0-3]):([0-5]\d)$/.exec(gio?.trim());
    if (!range) return { start: base, end: base + 86400000, dateOnly: true };
    const [, h1, m1, h2, m2] = range.map(Number);
    const start = base + (h1 * 60 + m1) * 60000;
    let end = base + (h2 * 60 + m2) * 60000;
    if (end < start) end += 86400000;
    return { start, end };
  }

  let statusTimer;
  function updateStatuses(section, rows) {
    clearTimeout(statusTimer);
    if (!section.isConnected) return;
    const now = Date.now();
    let next = Infinity;
    for (const { cell, times } of rows) {
      let label = '—';
      if (times && now < times.start) {
        label = 'Sắp tới';
        next = Math.min(next, times.start);
      } else if (times && now < times.end) {
        if (!times.dateOnly) label = 'Đang diễn ra';
        next = Math.min(next, times.end);
      } else if (times) {
        label = 'Đã qua';
      }
      if (cell.textContent !== label) cell.textContent = label;
    }
    if (Number.isFinite(next)) {
      statusTimer = setTimeout(() => updateStatuses(section, rows), Math.min(next - now, 2147483647));
    }
  }

  function renderMeetings(section, { meetings, tongVangP, tongVang }) {
    if (!meetings.length) {
      section.hidden = true;
      return;
    }
    section.innerHTML = `
      <div class="cd-lsh-records">
        <div class="cd-lsh-stats"></div>
        <table aria-label="Các buổi sinh hoạt lớp">
          <thead><tr>
            <th>Ngày</th><th>Giờ</th><th>Phòng</th>
            <th>Ghi chú</th><th>Trạng thái</th><th>Điểm danh</th>
          </tr></thead>
          <tbody></tbody>
        </table>
      </div>
      <p class="cd-lsh-note">Số buổi vắng sinh hoạt lớp có thể được xem xét khi xét điểm rèn luyện.</p>`;
    section.querySelector('.cd-lsh-note').prepend(
      window.__createLucideIcon('circle-alert', { width: 16, height: 16 })
    );
    const stats = section.querySelector('.cd-lsh-stats');
    for (const [label, value] of [
      ['Số buổi sinh hoạt lớp', meetings.length], ['Vắng có phép', tongVangP], ['Vắng không phép', tongVang]
    ]) {
      const stat = document.createElement('span');
      const count = document.createElement('strong');
      count.textContent = value ?? '—';
      stat.append(label, count);
      stats.append(stat);
    }
    const body = section.querySelector('tbody');
    const statuses = [];
    for (const meeting of meetings) {
      const row = body.insertRow();
      const note = meeting.loai?.replace(/họp lớp/gi, match => match.startsWith('h') ? 'sinh hoạt lớp' : 'Sinh hoạt lớp');
      for (const value of [meeting.ngay, meeting.gio, meeting.phong, note]) {
        row.insertCell().textContent = value || '—';
      }
      statuses.push({ cell: row.insertCell(), times: meetingTimes(meeting) });
      const attendanceCell = row.insertCell();
      attendanceCell.append(attendance(meeting));
      if (meeting.coTheDiemDanh || meeting.coTheChot) {
        attendanceCell.append(meetingLink('Quản lý điểm danh'));
      }
    }
    updateStatuses(section, statuses);
  }

  // The meetings endpoint returns the entire class record, independent of the schedule filter.
  async function fetchMeetings() {
    const response = await fetch('/api/sinh-vien/hop-lop', {
      cache: 'no-store', signal: AbortSignal.timeout(15000)
    });
    if (!response.ok) throw new Error('meetings');
    const { data } = await response.json();
    if (!Array.isArray(data?.meetings)) throw new Error('meetings');
    return data;
  }

  let pendingMeetings;
  async function loadMeetings(section) {
    section.textContent = 'Đang tải lịch sinh hoạt lớp…';
    try {
      // Hydration can replace the tab panel while the first request is in flight.
      pendingMeetings ??= fetchMeetings().finally(() => { pendingMeetings = null; });
      const data = await pendingMeetings;
      if (section.isConnected) renderMeetings(section, data);
    } catch {
      if (!section.isConnected) return;
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.textContent = 'Thử lại';
      retry.onclick = () => loadMeetings(section);
      section.replaceChildren('Không tải được lịch sinh hoạt lớp. ', retry, meetingLink('Xem trên Portal'));
    }
  }

  window.__syncClassPanel = () => {
    expandAdvisorLabels();
    const panel = document.querySelector('main [role="tabpanel"][id$="-content-class"][data-state="active"]');
    const previous = document.getElementById('cd-lsh-meetings');
    if (previous && previous.parentElement !== panel) {
      clearTimeout(statusTimer);
      previous.remove();
    }
    if (!panel) return;

    const empty = panel.querySelector('.border-dashed');
    if (empty) {
      empty.classList.toggle('cd-lsh-empty', empty.querySelector('h3')?.textContent.trim() === 'Không có lịch sinh hoạt lớp');
    }

    if (previous?.isConnected) {
      if (panel.lastElementChild !== previous) panel.append(previous);
      return;
    }
    const section = document.createElement('section');
    section.id = 'cd-lsh-meetings';
    panel.append(section);
    loadMeetings(section);
  };
})();
