(() => {
  const options = select => [...select.options].filter(option => !option.disabled && !option.hidden);
  const chevron = () => window.__createLucideIcon('chevron-down', { width: 17, height: 17 });
  const yearName = option => option.value
    ? option.label.replace(/^Năm học\s*/i, '').replace(/\s*[–-]\s*/, ' - ')
    : 'Tất cả năm học';

  function semesterName(option) {
    if (!option.value) return 'Tất cả học kỳ';
    if (/hè|^(?:học kỳ |hk\s*)?3$/i.test(option.label)) return 'Học kỳ hè';
    return option.label.replace(/^(?:hk\s*)?([12])$/i, 'Học kỳ $1');
  }

  // Keep the original controls as the source of truth. Do not replace forms
  // with other filters, e.g. the exam schedule's separate exam type.
  function findSource(path) {
    if (path === '/sinh-vien/tkb') {
      const card = document.querySelector('#cd-tkb-view .cd-tkb-filter-group');
      if (!card) return;
      return {
        card, host: card.parentElement, timetable: true,
        semester: card.querySelector('#cd-tkb-semester-select'),
        year: card.querySelector('#cd-tkb-year-select')
      };
    }
    const main = document.querySelector('main#main-content');
    if (!main || !path.startsWith('/sinh-vien/')) return;
    const semester = main.querySelector('select[aria-label="Chọn học kỳ"], select[aria-label="Học kỳ"], select#lct-semester');
    if (!semester) return;
    const card = semester.closest('.bg-card') || semester.closest('div.flex');
    const year = card?.querySelector('select[aria-label="Chọn năm học"], select[aria-label="Năm học"], select#lct-year');
    if (!year || card.querySelectorAll('select, input:not([type="hidden"]), textarea, [role="combobox"], [role="checkbox"]').length !== 2) return;
    const buttons = card.querySelectorAll('button');
    if (buttons.length > 1 || (buttons.length && buttons[0].textContent.trim() !== 'Áp dụng')) return;
    const heading = main.querySelector('header h1');
    const host = heading?.parentElement.closest('div.flex, header');
    return { card, host, semester, year, apply: buttons[0] };
  }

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

  function mount(source) {
    const { card, host, semester, year, apply, timetable } = source;
    const root = document.createElement('div');
    root.id = 'cd-semester-filter';
    root.innerHTML = `
      <button type="button" class="cd-semester-trigger" popovertarget="cd-semester-menu">
        <span></span><span></span>
      </button>
      <div id="cd-semester-menu" popover="auto" role="group" aria-label="Học kỳ và năm học">
        <details>
          <summary class="cd-choice-option"><span></span></summary>
          <div class="cd-semester-years"></div>
        </details>
        <div class="cd-semester-terms"></div>
      </div>`;
    const trigger = root.querySelector('.cd-semester-trigger');
    const menu = root.querySelector('#cd-semester-menu');
    const yearPicker = menu.querySelector('details');
    const yearTitle = yearPicker.querySelector('summary');
    const years = menu.querySelector('.cd-semester-years');
    const terms = menu.querySelector('.cd-semester-terms');
    trigger.append(chevron());
    yearTitle.append(chevron());
    let pendingYear;

    function chooseTerm(option) {
      menu.hidePopover();
      trigger.focus();
      if (year.value === pendingYear && semester.value === option.value) return;
      if (timetable) {
        // The custom timetable must load both changes in one pass.
        year.value = pendingYear;
        semester.value = option.value;
        semester.dispatchEvent(new Event('change', { bubbles: true }));
      } else {
        setSelection(year, pendingYear);
        setSelection(semester, option.value);
        if (apply) requestAnimationFrame(() => {
          if (root.isConnected && apply.isConnected) apply.click();
        });
      }
      syncLabel();
    }

    function showYears() {
      const current = options(year).find(o => o.value === pendingYear) || year.selectedOptions[0];
      yearTitle.firstElementChild.textContent = (current.value ? 'Năm học ' : '') + yearName(current);
      years.replaceChildren(...options(year).map(option =>
        choice(yearName(option), option === current, () => {
          pendingYear = option.value;
          yearPicker.open = false;
          // On auto-filter pages the available semester IDs depend on the year.
          if (!apply && !timetable) {
            setSelection(year, pendingYear);
            syncLabel();
          }
          showYears();
          yearTitle.focus();
        })
      ));
    }

    function showTerms() {
      const choices = options(semester);
      terms.replaceChildren(...choices.map(option => {
        const label = semesterName(option);
        const button = choice(label, option.selected, () => chooseTerm(option));
        if (!option.value || label === 'Học kỳ hè' || choices.length === 1) button.classList.add('is-wide');
        return button;
      }));
    }

    menu.addEventListener('beforetoggle', event => {
      if (event.newState !== 'open') return;
      pendingYear = year.value;
      yearPicker.open = false;
      if (!yearPicker.hidden) showYears();
      showTerms();
    });

    let termSignature;
    function syncLabel() {
      if (!semester.selectedOptions.length || !year.selectedOptions.length) return;
      const labels = [semesterName(semester.selectedOptions[0]), yearName(year.selectedOptions[0])];
      labels.forEach((label, index) => {
        if (trigger.children[index].textContent !== label) trigger.children[index].textContent = label;
      });
      trigger.disabled = semester.disabled || !!apply?.disabled;
      const signature = JSON.stringify(options(semester).map(o => [o.value, o.label, o.selected]));
      if (signature !== termSignature && menu.matches(':popover-open')) showTerms();
      termSignature = signature;
    }

    if (host) host.append(root);
    else card.before(root);
    card.setAttribute('data-cd-semester-source', '');
    return { ...source, root, yearPicker, syncLabel };
  }

  let mounted;
  window.__syncSemesterFilter = (path, cohort) => {
    const source = findSource(path);
    if (mounted && (!mounted.root.isConnected || !source ||
        Object.keys(source).some(key => source[key] !== mounted[key]))) {
      mounted.root.remove();
      mounted.card.removeAttribute('data-cd-semester-source');
      mounted = null;
    }
    if (!source?.semester?.selectedOptions.length || !source.year?.selectedOptions.length) return;
    mounted ??= mount(source);
    const today = new Date();
    const academicYear = today.getFullYear() - (today.getMonth() < 8 ? 1 : 0);
    mounted.yearPicker.hidden = source.year.disabled || options(source.year).length < 2 || cohort >= academicYear;
    mounted.syncLabel();
  };
})();
