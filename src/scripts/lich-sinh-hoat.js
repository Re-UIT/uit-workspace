(() => {
  const semesterName = option => option.value === '3' ? 'Học kỳ hè' : option.label;
  const yearName = option => option.label.replace(/\s*[–-]\s*/, ' - ');
  const options = select => [...select.options].filter(option => option.value && !option.disabled);
  const chevron = () => window.__createLucideIcon('chevron-down', { width: 17, height: 17 });

  function choice(label, selected, onClick) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'cd-choice-option';
    button.textContent = label;
    button.classList.toggle('is-active', selected);
    button.setAttribute('aria-pressed', String(selected));
    button.onclick = onClick;
    return button;
  }

  function setSelection(select, value) {
    if (select.value === value) return;
    select.value = value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function mount(card, semester, year, apply) {
    const root = document.createElement('div');
    root.id = 'cd-lsh-filter';
    root.innerHTML = `
      <button type="button" class="cd-lsh-trigger" popovertarget="cd-lsh-menu">
        <span></span><span></span>
      </button>
      <div id="cd-lsh-menu" popover="auto" role="group" aria-label="Lọc lịch sinh hoạt">
        <details>
          <summary class="cd-choice-option"><span></span></summary>
          <div class="cd-lsh-years"></div>
        </details>
        <div class="cd-lsh-semesters"></div>
      </div>`;
    const trigger = root.querySelector('.cd-lsh-trigger');
    const menu = root.querySelector('#cd-lsh-menu');
    const yearPicker = menu.querySelector('details');
    const yearTitle = yearPicker.querySelector('summary');
    const years = menu.querySelector('.cd-lsh-years');
    const terms = menu.querySelector('.cd-lsh-semesters');
    trigger.append(chevron());
    yearTitle.append(chevron());

    // Keep the year provisional until a semester is chosen. Dismissing cancels it.
    menu.addEventListener('beforetoggle', event => {
      if (event.newState !== 'open') return;
      yearPicker.open = false;
      let pendingYear = year.selectedOptions[0];
      const showYears = () => {
        yearTitle.firstElementChild.textContent = 'Năm học ' + yearName(pendingYear);
        years.replaceChildren(...options(year).map(option =>
          choice(yearName(option), option === pendingYear, () => {
            pendingYear = option;
            showYears();
            yearPicker.open = false;
            yearTitle.focus();
          })
        ));
      };
      if (!yearPicker.hidden) showYears();
      terms.replaceChildren(...options(semester).map(option =>
        choice(semesterName(option), option.selected, () => {
          menu.hidePopover();
          trigger.focus();
          if (year.value === pendingYear.value && semester.value === option.value) return;
          setSelection(year, pendingYear.value);
          setSelection(semester, option.value);
          // Allow the portal's change handlers to commit both values before applying.
          requestAnimationFrame(() => {
            if (!root.isConnected || !apply.isConnected) return;
            apply.click();
            syncLabel();
          });
        })
      ));
    });

    function syncLabel() {
      const labels = [semesterName(semester.selectedOptions[0]), yearName(year.selectedOptions[0])];
      labels.forEach((label, index) => {
        if (trigger.children[index].textContent !== label) trigger.children[index].textContent = label;
      });
      trigger.disabled = semester.disabled || apply.disabled;
    }

    card.before(root);
    return { root, semester, year, apply, yearPicker, syncLabel };
  }

  let mounted;
  window.__syncLichSinhHoatFilter = (cohort) => {
    const semester = document.querySelector('main#main-content select[aria-label="Chọn học kỳ"]');
    const card = semester?.closest('.bg-card');
    const year = card?.querySelector('select[aria-label="Chọn năm học"]');
    const apply = card && [...card.querySelectorAll('button')].find(btn => btn.textContent.trim() === 'Áp dụng');
    if (!apply || !semester.value || !year?.value) {
      mounted?.root.remove();
      mounted = null;
      return;
    }
    if (!mounted?.root.isConnected || mounted.semester !== semester || mounted.year !== year || mounted.apply !== apply) {
      mounted?.root.remove();
      mounted = mount(card, semester, year, apply);
    }
    // The portal offers past and future years even to first-year students.
    const today = new Date();
    const academicYear = today.getFullYear() - (today.getMonth() < 8 ? 1 : 0);
    mounted.yearPicker.hidden = year.disabled || options(year).length < 2 || cohort >= academicYear;
    mounted.syncLabel();
  };
})();
