(() => {
  const chevron = () => window.__createLucideIcon('chevron-down', {
    width: 17, height: 17, class: 'cd-training-chevron'
  });

  function styleActivities(main) {
    // Keep Portal's details nodes so its filters and "expand all" still work.
    for (const details of main.querySelectorAll('.bg-card > details, .bg-card > details details')) {
      const summary = details.querySelector(':scope > summary');
      if (!summary || summary.querySelector('.cd-training-chevron')) continue;
      const card = details.parentElement;
      if (card.classList.contains('bg-card')) {
        card.parentElement.classList.add('cd-collapse-list', 'cd-training-list');
        card.classList.add('cd-training-card');
      }
      details.classList.add('cd-collapse-item');
      summary.querySelector(':scope > .text-primary')?.classList.remove('text-primary');
      summary.append(chevron());
    }
  }

  function renderHistory(section, data) {
    const rows = data.training_point_history;
    if (!rows.length && data.average_training_point == null && !data.average_rank) {
      section.textContent = 'Chưa có điểm rèn luyện chính thức theo học kỳ.';
      return;
    }

    section.innerHTML = `
      <div class="cd-collapse-list cd-training-list">
        <details class="cd-collapse-item">
          <summary>
            <span>Điểm rèn luyện theo học kỳ</span>
            <span class="cd-training-average"></span>
          </summary>
          <div class="cd-training-table">
            <table aria-label="Điểm rèn luyện chính thức theo học kỳ">
              <thead><tr>
                <th>Học kỳ</th><th>Năm học</th><th>Lớp</th>
                <th>Điểm</th><th>Xếp loại</th><th>Ghi chú</th>
              </tr></thead>
              <tbody></tbody>
            </table>
          </div>
        </details>
      </div>`;
    section.querySelector('summary').append(chevron());
    const average = section.querySelector('.cd-training-average');
    const parts = [];
    if (data.average_training_point != null) parts.push('Trung bình toàn khóa: ' + data.average_training_point);
    if (data.average_rank) parts.push(data.average_rank);
    average.textContent = parts.join(' · ');

    const body = section.querySelector('tbody');
    for (const item of rows) {
      const row = body.insertRow();
      for (const value of [item.semester_label, item.year_name, item.specialized_class_name,
        item.point, item.rank, item.note]) {
        row.insertCell().textContent = value == null || value === '' ? '—' : value;
      }
    }
    if (!rows.length) {
      const cell = body.insertRow().insertCell();
      cell.colSpan = 6;
      cell.textContent = 'Chưa có điểm theo học kỳ.';
    }
  }

  async function fetchHistory() {
    const response = await fetch('/api/sinh-vien/diem-ren-luyen', {
      cache: 'no-store', signal: AbortSignal.timeout(15000)
    });
    if (!response.ok) throw new Error('Training history unavailable');
    const data = await response.json();
    if (!Array.isArray(data?.training_point_history)) throw new Error('Invalid training history');
    return data;
  }

  let pendingHistory;
  async function loadHistory(section) {
    section.textContent = 'Đang tải điểm rèn luyện theo học kỳ…';
    try {
      pendingHistory ??= fetchHistory().finally(() => { pendingHistory = null; });
      const data = await pendingHistory;
      if (section.isConnected) renderHistory(section, data);
    } catch {
      if (!section.isConnected) return;
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.textContent = 'Thử lại';
      retry.onclick = () => loadHistory(section);
      section.replaceChildren('Không tải được điểm rèn luyện theo học kỳ. ', retry);
    }
  }

  window.__syncTrainingPage = () => {
    const main = document.querySelector('main#main-content');
    const heading = main?.querySelector('header h1');
    if (!heading) return;
    if (heading.textContent.trim() === 'Hoạt động rèn luyện') heading.textContent = 'Điểm rèn luyện';
    if (heading.textContent.trim() !== 'Điểm rèn luyện') return;

    const notice = main.querySelector('[role="alert"]:has(a[href="/sinh-vien/diem-ren-luyen"])');
    if (notice && !notice.hidden) notice.hidden = true;
    if (!main.querySelector('#cd-training-history')) {
      const section = document.createElement('section');
      section.id = 'cd-training-history';
      section.setAttribute('aria-label', 'Điểm rèn luyện chính thức');
      heading.closest('header').after(section);
      loadHistory(section);
    }
    styleActivities(main);
  };
})();
