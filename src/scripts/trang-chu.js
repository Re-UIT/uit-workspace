(() => {
  const normalizeText = (str) =>
    (str || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/\s+/g, " ")
      .trim();

  const navigateToPortalTarget = (href, tabMatch = null) => {
    if (!href) return;
    if (typeof window.__navigateAndSelectTab === "function") {
      window.__navigateAndSelectTab(href, tabMatch);
    } else {
      window.location.href = href;
    }
  };

  const DEFAULT_CTDT_PATH =
    "/chuong-trinh-dao-tao/cu-nhan-nganh-khoa-hoc-may-tinh-khoa-21-2026";

  const resolveStudentCtdtPath = () => {
    try {
      const link = document.querySelector('a[href*="/chuong-trinh-dao-tao/"]');
      if (link) {
        const parsed = new URL(link.getAttribute("href"), window.location.origin);
        if (parsed.pathname.startsWith("/chuong-trinh-dao-tao/")) {
          return parsed.pathname;
        }
      }
      if (Array.isArray(window.__next_f)) {
        const flight = window.__next_f
          .map((e) => (Array.isArray(e) && typeof e[1] === "string" ? e[1] : ""))
          .join("\n");
        const match = flight.match(/\/chuong-trinh-dao-tao\/[a-z0-9-]+/i);
        if (match) return match[0];
      }
    } catch {}
    return DEFAULT_CTDT_PATH;
  };

  const resolveUserStatLink = (normTitle) => {
    if (normTitle.includes("gpa tich luy")) {
      return {
        href: "/sinh-vien/bang-diem",
        tabMatch: null,
        hint: "Nhấp để mở Bảng điểm",
      };
    }
    if (
      normTitle.includes("gpa hoc ky") ||
      normTitle.includes("gpa hk truoc")
    ) {
      return null;
    }
    if (
      normTitle.includes("tc tich luy") ||
      normTitle.includes("tin chi tich luy")
    ) {
      return {
        href: resolveStudentCtdtPath(),
        tabMatch: null,
        hint: "Nhấp để xem Chương trình đào tạo",
      };
    }
    if (normTitle.includes("diem ren luyen")) {
      return {
        href: "/sinh-vien/diem-ren-luyen",
        tabMatch: null,
        hint: "Nhấp để mở Điểm rèn luyện",
      };
    }
    if (
      normTitle.includes("dich vu dang xu ly") ||
      normTitle.includes("dich vu")
    ) {
      return {
        href: "/sinh-vien/ho-tro",
        tabMatch: null,
        hint: "Nhấp để mở Hỗ trợ sinh viên",
      };
    }
    return null;
  };

  const getPreviousSemesterLabel = (now = new Date()) => {
    let sem = null;
    try {
      sem = resolveTkbSemesterParams(now);
    } catch {}
    const hocKy = Number(sem?.hocKy);
    const namHoc = Number(sem?.namHoc);
    if (!Number.isFinite(hocKy) || !Number.isFinite(namHoc)) {
      const y = now.getFullYear();
      const m = now.getMonth() + 1;
      const curNamHoc = m === 1 ? y - 1 : y;
      const curHk = m >= 9 || m === 1 ? 1 : m <= 6 ? 2 : 3;
      if (curHk === 1) {
        return `học kỳ 2, năm ${curNamHoc - 1}-${curNamHoc}`;
      }
      return `học kỳ ${curHk - 1}, năm ${curNamHoc}-${curNamHoc + 1}`;
    }
    if (hocKy === 1) {
      return `học kỳ 2, năm ${namHoc - 1}-${namHoc}`;
    }
    return `học kỳ ${hocKy - 1}, năm ${namHoc}-${namHoc + 1}`;
  };

  const extractProgressPercent = (statBlock, descText) => {
    if (statBlock) {
      const bar = statBlock.querySelector(
        '[role="progressbar"] > div, [style*="width:"]',
      );
      if (bar) {
        const inlineWidth = bar.style?.width || "";
        const pctMatch = inlineWidth.match(/([0-9]+(?:\.[0-9]+)?)%/);
        if (pctMatch) {
          const val = Number(pctMatch[1]);
          if (!Number.isNaN(val)) return Math.max(0, Math.min(100, val));
        }
      }
      const progressEl = statBlock.querySelector('[role="progressbar"]');
      if (progressEl) {
        const ariaNow = Number(progressEl.getAttribute("aria-valuenow"));
        const ariaMax = Number(
          progressEl.getAttribute("aria-valuemax") || "100",
        );
        if (!Number.isNaN(ariaNow) && ariaMax > 0) {
          return Math.max(0, Math.min(100, (ariaNow / ariaMax) * 100));
        }
      }
    }
    const descMatch = (descText || "").match(/([0-9]+(?:\.[0-9]+)?)%/);
    if (descMatch) {
      const val = Number(descMatch[1]);
      if (!Number.isNaN(val)) return Math.max(0, Math.min(100, val));
    }
    return null;
  };

  const sanitizeStatItem = (item) => {
    if (!item) return null;
    const title = String(item.title || "Chỉ số")
      .replace(/\s+/g, " ")
      .trim();
    let value = String(item.value ?? "")
      .replace(/\s+/g, " ")
      .trim();
    let desc = String(item.desc ?? "")
      .replace(/\s+/g, " ")
      .trim();
    let progress =
      typeof item.progress === "number" && !Number.isNaN(item.progress)
        ? item.progress
        : null;

    const normTitle = normalizeText(title);
    const normVal = normalizeText(value);
    const normDesc = normalizeText(desc);

    const isPlaceholderValue =
      !value ||
      value === "-" ||
      value === "--" ||
      value === "——" ||
      value === "\u2014" ||
      normVal === "n/a" ||
      normVal === "null" ||
      normVal === "undefined" ||
      normVal.includes("chua co du lieu") ||
      normVal === "chua co";

    let isUnavailable = isPlaceholderValue;

    if (!isUnavailable && normTitle.includes("gpa")) {
      const numericGpa = Number.parseFloat(value.replace(",", "."));
      if (!Number.isNaN(numericGpa) && numericGpa <= 0) {
        isUnavailable = true;
      }
    }

    if (!isUnavailable && normTitle.includes("diem ren luyen")) {
      const numericDrl = Number.parseFloat(value.replace(",", "."));
      if (
        !Number.isNaN(numericDrl) &&
        numericDrl <= 0 &&
        (!desc || normDesc.includes("chua co"))
      ) {
        isUnavailable = true;
      }
    }

    if (
      !isUnavailable &&
      (normTitle.includes("tc tich luy") ||
        normTitle.includes("tin chi tich luy"))
    ) {
      const fractionMatch = value.match(
        /^([0-9]+(?:\.[0-9]+)?)\s*\/\s*([0-9]+(?:\.[0-9]+)?)$/,
      );
      if (fractionMatch && Number.parseFloat(fractionMatch[1]) <= 0) {
        isUnavailable = true;
      }
    }

    if (isUnavailable) {
      value = "——";
      desc = "Chưa có dữ liệu";
      progress = null;
    } else if (!desc && normTitle.includes("dich vu")) {
      desc = "Chưa có yêu cầu đang xử lý";
    }

    return { title, value, desc, progress };
  };

  const GPA_SCALE_STORAGE_KEY = "uit_gpa_scale";
  const GPA_PREV_SCALE_STORAGE_KEY = "uit_gpa_scale_prev";
  const GPA_SCALE_OPTIONS = [
    { value: "10", label: "Thang điểm 10" },
    { value: "100", label: "Thang điểm 100" },
    { value: "4", label: "Thang điểm 4" },
    { value: "letter", label: "Thang điểm chữ" },
  ];

  // Bảng xếp loại và thang điểm tương ứng (cận dưới bao gồm, cận trên không bao gồm)
  const GPA_CONVERSION_TABLE = [
    { min: 9.0, gpa4: 4.0, letter: "A+", rank: "Xuất sắc", tone: "excellent" },
    { min: 8.0, gpa4: 3.5, letter: "A", rank: "Giỏi", tone: "good" },
    { min: 7.0, gpa4: 3.0, letter: "B+", rank: "Khá", tone: "fair" },
    {
      min: 6.0,
      gpa4: 2.5,
      letter: "B",
      rank: "Trung bình khá",
      tone: "above-average",
    },
    { min: 5.0, gpa4: 2.0, letter: "C", rank: "Trung bình", tone: "average" },
    { min: 4.0, gpa4: 1.5, letter: "D+", rank: "Yếu", tone: "weak" },
    { min: 3.0, gpa4: 1.0, letter: "D", rank: "Kém", tone: "poor" },
    { min: 0.0, gpa4: 0.0, letter: "F", rank: "Kém", tone: "poor" },
  ];

  // Bảng xếp loại điểm rèn luyện (cận dưới bao gồm, cận trên không bao gồm)
  const DRL_RANK_TABLE = [
    { min: 90, rank: "Xuất sắc", tone: "excellent" },
    { min: 80, rank: "Tốt", tone: "good" },
    { min: 65, rank: "Khá", tone: "fair" },
    { min: 50, rank: "Trung bình", tone: "average" },
    { min: 35, rank: "Yếu", tone: "weak" },
    { min: 0, rank: "Kém", tone: "poor" },
  ];

  const getSavedGpaScale = (storageKey = GPA_SCALE_STORAGE_KEY) => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (GPA_SCALE_OPTIONS.some((opt) => opt.value === saved)) {
        return saved;
      }
    } catch {}
    return "10";
  };

  const saveGpaScale = (scale, storageKey = GPA_SCALE_STORAGE_KEY) => {
    if (!GPA_SCALE_OPTIONS.some((opt) => opt.value === scale)) return;
    try {
      localStorage.setItem(storageKey, scale);
    } catch {}
  };

  const parseGpa10 = (rawValue) => {
    const cleaned = String(rawValue ?? "")
      .replace(/\u00A0/g, " ")
      .trim()
      .replace(",", ".");
    if (
      !cleaned ||
      cleaned === "-" ||
      cleaned === "--" ||
      cleaned === "——" ||
      cleaned === "\u2014"
    ) {
      return null;
    }
    const match = cleaned.match(
      /^([0-9]+(?:\.[0-9]+)?)(?:\s*\/\s*10(?:\.0+)?)?$/,
    );
    if (!match) return null;
    const num = Number.parseFloat(match[1]);
    if (!Number.isFinite(num) || num <= 0 || num > 10) return null;
    return num;
  };

  const getGpaTier = (gpa10) => {
    if (gpa10 === null) return null;
    const score = Math.round(gpa10 * 100) / 100;
    return (
      GPA_CONVERSION_TABLE.find((row) => score >= row.min) ||
      GPA_CONVERSION_TABLE[GPA_CONVERSION_TABLE.length - 1]
    );
  };

  const getDrlTier = (drlScore) => {
    if (drlScore === null) return null;
    return (
      DRL_RANK_TABLE.find((row) => drlScore >= row.min) ||
      DRL_RANK_TABLE[DRL_RANK_TABLE.length - 1]
    );
  };

  const convertGpaFrom10 = (gpa10, scale) => {
    if (gpa10 === null) return null;
    const score = Math.round(gpa10 * 100) / 100;
    if (scale === "10") return score.toFixed(2);
    if (scale === "100") return (score * 10).toFixed(1);
    const tier = getGpaTier(score);
    if (scale === "4") return tier.gpa4.toFixed(2);
    return tier.letter;
  };

  const formatGpaDisplay = (rawValue, scale) => {
    const gpa10 = parseGpa10(rawValue);
    const converted = convertGpaFrom10(gpa10, scale);
    const scaleHint =
      scale === "10"
        ? "/10.00"
        : scale === "100"
          ? "/100"
          : scale === "4"
            ? "/4.00"
            : "";
    return {
      valueText: converted ?? "——",
      scaleHint,
    };
  };

  const parseDrlScore = (rawValue) => {
    const cleaned = String(rawValue ?? "")
      .replace(/\u00A0/g, " ")
      .trim()
      .replace(",", ".");
    if (
      !cleaned ||
      cleaned === "-" ||
      cleaned === "--" ||
      cleaned === "——" ||
      cleaned === "\u2014"
    ) {
      return null;
    }
    const match = cleaned.match(
      /^([0-9]+(?:\.[0-9]+)?)(?:\s*\/\s*100(?:\.0+)?)?$/,
    );
    if (!match) return null;
    const num = Number.parseFloat(match[1]);
    if (!Number.isFinite(num) || num < 0) return null;
    return num;
  };

  const parseCredits = (rawValue) => {
    const match = String(rawValue ?? "")
      .replace(/\u00A0/g, " ")
      .trim()
      .match(/^([0-9]+(?:\.[0-9]+)?)\s*\/\s*([0-9]+(?:\.[0-9]+)?)$/);
    if (!match) return null;
    const current = Number.parseFloat(match[1]);
    const total = Number.parseFloat(match[2]);
    if (!Number.isFinite(current) || !Number.isFinite(total) || total <= 0) {
      return null;
    }
    return {
      current,
      total,
      currentText: match[1],
      totalText: match[2],
      percent: Math.max(0, Math.min(100, (current / total) * 100)),
    };
  };

  const resolveStatProgress = (item, normTitle) => {
    if (
      normTitle.includes("tc tich luy") ||
      normTitle.includes("tin chi tich luy")
    ) {
      const credits = parseCredits(item.value);
      if (credits) return credits.percent;
    }

    if (typeof item.progress === "number" && Number.isFinite(item.progress)) {
      return Math.max(0, Math.min(100, item.progress));
    }

    if (normTitle.includes("gpa")) {
      const gpa10 = parseGpa10(item.value);
      return gpa10 !== null
        ? Math.max(0, Math.min(100, (gpa10 / 10) * 100))
        : 0;
    }

    if (normTitle.includes("diem ren luyen")) {
      const drl = parseDrlScore(item.value);
      return drl !== null ? Math.max(0, Math.min(100, drl)) : 0;
    }

    return 0;
  };

  const appendValueScaleHint = (valueEl, hintText, hintTitle = "") => {
    if (!valueEl || !valueEl.parentNode || !hintText) return null;
    const valueRowEl = document.createElement("div");
    valueRowEl.className = "cd-gpa-value-row";

    const scaleHintEl = document.createElement("span");
    scaleHintEl.className = "cd-gpa-scale-hint";
    scaleHintEl.textContent = hintText;
    if (hintTitle) scaleHintEl.title = hintTitle;

    valueEl.parentNode.insertBefore(valueRowEl, valueEl);
    valueRowEl.appendChild(valueEl);
    valueRowEl.appendChild(scaleHintEl);
    return scaleHintEl;
  };

  const renderSplitStatDesc = (card, descEl, labelText, valueText, tone) => {
    if (!descEl) return;
    descEl.replaceChildren();
    descEl.classList.add("is-split");

    const labelSpan = document.createElement("span");
    labelSpan.className = "cd-user-stat-desc-label";
    labelSpan.textContent = labelText;

    const valueSpan = document.createElement("span");
    valueSpan.className = "cd-user-stat-desc-value";
    valueSpan.textContent = valueText;

    descEl.appendChild(labelSpan);
    descEl.appendChild(valueSpan);

    if (card && tone) {
      card.dataset.statTone = tone;
    }
  };

  const createGpaIconSvg = (type) => {
    const iconName = type === "swap" ? "arrow-left-right" : "check";
    const attrs =
      type === "swap"
        ? { width: 16, height: 16, "stroke-width": 2 }
        : {
            width: 13,
            height: 13,
            "stroke-width": 2,
            class: "cd-gpa-option-check",
          };
    const svg = window.__createLucideIcon?.(iconName, attrs);
    if (svg) return svg;
    const span = document.createElement("span");
    if (type !== "swap") span.className = "cd-gpa-option-check";
    return span;
  };

  const bindFolderPage = (card, region = card) => {
    const setRevealed = (reveal) => {
      if (card.classList.contains("is-revealed") === reveal) return;
      card.classList.toggle("is-revealed", reveal);
      card.classList.toggle(
        "is-covering",
        !reveal &&
          document.body.matches(".cd-mask-stats-active:not(.cd-capture-locked)") &&
          !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      );
    };

    // Chỉ mở khi chuột di chuyển trên thẻ, tránh tự mở khi dropdown biến mất.
    card.addEventListener("mousemove", () => {
      if (!region.classList.contains("is-menu-open")) setRevealed(true);
    });
    region.addEventListener("mouseleave", () => setRevealed(card.matches(":focus-visible")));
    card.addEventListener("focus", () => {
      if (card.matches(":focus-visible")) setRevealed(true);
    });
    card.addEventListener("blur", () => {
      if (!region.matches(":hover")) setRevealed(false);
    });

    const finishCover = (event) => {
      if (event.animationName === "cd-tear-page" && event.target.matches(".cd-folder-sheet")) {
        card.classList.remove("is-covering");
      }
    };
    card.addEventListener("animationend", finishCover);
    card.addEventListener("animationcancel", finishCover);
  };

  const closeAllGpaDropdowns = () => {
    document
      .querySelectorAll(".cd-user-stat-card-wrap.is-menu-open")
      .forEach((wrap) => {
        wrap.classList.remove("is-menu-open");
        wrap.querySelector(".cd-gpa-dropdown")?.classList.remove("is-open");
        wrap
          .querySelector(".cd-gpa-convert-btn")
          ?.setAttribute("aria-expanded", "false");
      });
  };

  const ensureGpaDropdownGlobalListeners = () => {
    if (window.__uitGpaDropdownGlobalBound) return;
    window.__uitGpaDropdownGlobalBound = true;

    document.addEventListener("click", (e) => {
      if (e.target instanceof Element && e.target.closest(".cd-gpa-converter"))
        return;
      closeAllGpaDropdowns();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      const openWrap = document.querySelector(
        ".cd-user-stat-card-wrap.is-menu-open",
      );
      if (!openWrap) return;
      closeAllGpaDropdowns();
      openWrap.querySelector(".cd-gpa-convert-btn")?.focus();
    });
  };

  const wrapGpaStatCard = (card, item, valueEl, options = {}) => {
    const { menuId = "cd-gpa-scale-menu", storageKey = GPA_SCALE_STORAGE_KEY } =
      options;
    const shortTitle = String(item.title || "GPA")
      .replace(/^điểm\s+/i, "")
      .trim();
    ensureGpaDropdownGlobalListeners();

    const wrap = document.createElement("div");
    wrap.className = "cd-user-stat-card-wrap";

    const valueRowEl = document.createElement("div");
    valueRowEl.className = "cd-gpa-value-row";

    const scaleHintEl = document.createElement("span");
    scaleHintEl.className = "cd-gpa-scale-hint";

    if (valueEl && valueEl.parentNode) {
      valueEl.parentNode.insertBefore(valueRowEl, valueEl);
      valueRowEl.appendChild(valueEl);
      valueRowEl.appendChild(scaleHintEl);
    }

    const converter = document.createElement("div");
    converter.className = "cd-gpa-converter";

    const toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.className = "cd-gpa-convert-btn";
    toggleBtn.setAttribute("aria-haspopup", "listbox");
    toggleBtn.setAttribute("aria-expanded", "false");
    toggleBtn.setAttribute("aria-controls", menuId);
    toggleBtn.setAttribute("aria-label", `Đổi thang điểm ${shortTitle}`);
    toggleBtn.title = `Đổi thang điểm ${shortTitle}`;
    toggleBtn.appendChild(createGpaIconSvg("swap"));

    const menu = document.createElement("div");
    menu.id = menuId;
    menu.className = "cd-gpa-dropdown cd-choice-dropdown";
    menu.setAttribute("role", "listbox");
    menu.setAttribute("aria-label", `Chọn thang điểm ${shortTitle}`);

    const optionButtons = [];

    const setOpen = (open) => {
      wrap.classList.toggle("is-menu-open", open);
      menu.classList.toggle("is-open", open);
      toggleBtn.setAttribute("aria-expanded", open ? "true" : "false");
    };

    const applyScale = (scale) => {
      const { valueText, scaleHint } = formatGpaDisplay(item.value, scale);
      if (valueEl) valueEl.textContent = valueText;

      if (scaleHint) {
        scaleHintEl.textContent = scaleHint;
        scaleHintEl.hidden = false;
        scaleHintEl.title =
          scale === "10"
            ? "GPA trên thang điểm 10"
            : scale === "100"
              ? "Quy đổi từ GPA thang 10 sang thang 100"
              : "Quy đổi tham khảo từ GPA thang 10";
      } else {
        scaleHintEl.textContent = "";
        scaleHintEl.hidden = true;
        scaleHintEl.removeAttribute("title");
      }

      optionButtons.forEach((btn) => {
        const isActive = btn.dataset.scale === scale;
        btn.classList.toggle("is-active", isActive);
        btn.setAttribute("aria-selected", isActive ? "true" : "false");
      });
    };

    GPA_SCALE_OPTIONS.forEach((opt) => {
      const optBtn = document.createElement("button");
      optBtn.type = "button";
      optBtn.className = "cd-gpa-option cd-choice-option";
      optBtn.dataset.scale = opt.value;
      optBtn.setAttribute("role", "option");
      optBtn.setAttribute("aria-selected", "false");

      const labelSpan = document.createElement("span");
      labelSpan.textContent = opt.label;

      optBtn.appendChild(labelSpan);
      optBtn.appendChild(createGpaIconSvg("check"));

      optBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        saveGpaScale(opt.value, storageKey);
        applyScale(opt.value);
        setOpen(false);
        toggleBtn.focus();
      });

      optionButtons.push(optBtn);
      menu.appendChild(optBtn);
    });

    toggleBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const willOpen = !menu.classList.contains("is-open");
      closeAllGpaDropdowns();
      closeCancelledNoticeDropdown();
      setOpen(willOpen);
    });

    const fillet = card.querySelector(".cd-folder-fillet").cloneNode(true);
    converter.append(fillet, toggleBtn);
    converter.appendChild(menu);

    wrap.appendChild(card);
    wrap.appendChild(converter);

    applyScale(getSavedGpaScale(storageKey));
    return wrap;
  };

  const renderUserStats = (statsList) => {
    const container = document.getElementById("cd-user-stats");
    const template = document.getElementById("cd-user-stat-card-template");
    if (!container || !template) return;
    container.replaceChildren();

    (statsList || []).forEach((rawItem) => {
      const item = sanitizeStatItem(rawItem);
      if (!item) return;

      const fragment = template.content.cloneNode(true);
      const card = fragment.querySelector(".cd-user-stat-card");
      const labelTextEl = fragment.querySelector(".cd-user-stat-label-text");
      const kickerEl = fragment.querySelector(".cd-folder-sheet-kicker");
      const noteEl = fragment.querySelector(".cd-folder-note");
      const linkHintEl = fragment.querySelector(".cd-folder-link-hint");
      const valueEl = fragment.querySelector(".cd-user-stat-value");
      const descEl = fragment.querySelector(".cd-user-stat-desc");
      const progressTrackEl = fragment.querySelector(".cd-user-stat-progress");
      const progressBarEl = fragment.querySelector(
        ".cd-user-stat-progress-bar",
      );

      const normTitle = normalizeText(item.title);
      const isGpaTichLuy = normTitle.includes("gpa tich luy");
      const isGpaHocKyTruoc =
        normTitle.includes("gpa hoc ky") || normTitle.includes("gpa hk truoc");
      const isGpaCard = isGpaTichLuy || isGpaHocKyTruoc;
      const isCreditsCard =
        normTitle.includes("tc tich luy") ||
        normTitle.includes("tin chi tich luy");
      const isDrlCard = normTitle.includes("diem ren luyen");

      const prevSemLabel = isGpaCard ? getPreviousSemesterLabel() : "";
      const hasGpaData = isGpaCard && parseGpa10(item.value) !== null;

      const folderNote = isGpaTichLuy
        ? hasGpaData
          ? `Điểm này được tính từ đầu năm học đến hết ${prevSemLabel}.`
          : "Điểm này được chốt khi đã có kết quả tổng kết của học kỳ đầu tiên."
        : isGpaHocKyTruoc
          ? hasGpaData
            ? `Đây là điểm của ${prevSemLabel}.`
            : "Điểm này được chốt khi đã có kết quả tổng kết của học kỳ đầu tiên."
          : isCreditsCard
            ? "Tín chỉ tích lũy trên tổng chương trình (gồm miễn, chuyển đổi); chưa xét các điều kiện tốt nghiệp khác."
            : isDrlCard
              ? "Điểm rèn luyện được cập nhật sau khi kết thúc học kỳ và xét duyệt."
              : "Dữ liệu có thể được cập nhật sau khi kết thúc học phần.";

      if (labelTextEl) labelTextEl.textContent = item.title;
      if (kickerEl) kickerEl.textContent = item.title;
      if (noteEl) noteEl.textContent = folderNote;
      if (valueEl) valueEl.textContent = item.value;

      if (progressTrackEl && progressBarEl) {
        const progress = resolveStatProgress(item, normTitle);
        progressBarEl.style.width = `${progress}%`;
      }

      let hasCustomDesc = false;

      if (isGpaCard) {
        const tier = getGpaTier(parseGpa10(item.value));
        if (tier) {
          renderSplitStatDesc(card, descEl, "Xếp loại:", tier.rank, tier.tone);
          hasCustomDesc = true;
        }
      } else if (isCreditsCard) {
        const credits = parseCredits(item.value);
        if (credits) {
          if (valueEl) valueEl.textContent = credits.currentText;
          appendValueScaleHint(
            valueEl,
            `/${credits.totalText}`,
            "Tổng số tín chỉ cần tích lũy",
          );
          renderSplitStatDesc(
            card,
            descEl,
            "Đã đạt:",
            `${credits.percent.toFixed(2)}%`,
            "credits",
          );
          hasCustomDesc = true;
        }
      } else if (isDrlCard) {
        const drl = parseDrlScore(item.value);
        const drlMatch = String(item.value ?? "")
          .replace(/\u00A0/g, " ")
          .trim()
          .match(/^([0-9]+(?:[.,][0-9]+)?)(?:\s*\/\s*100(?:\.0+)?)?$/);
        if (drlMatch && valueEl) {
          valueEl.textContent = drlMatch[1];
        }
        appendValueScaleHint(
          valueEl,
          "/100",
          "Điểm rèn luyện trên thang điểm 100",
        );

        const tier = getDrlTier(drl);
        if (tier) {
          renderSplitStatDesc(
            card,
            descEl,
            "Xếp loại (tạm tính):",
            tier.rank,
            tier.tone,
          );
          hasCustomDesc = true;
        }
      }

      if (!hasCustomDesc && descEl) {
        if (item.desc) {
          descEl.textContent = item.desc;
        } else {
          descEl.remove();
        }
      }

      const linkConfig = resolveUserStatLink(normTitle);
      if (card && linkConfig) {
        card.classList.add("is-link");
        card.href = linkConfig.href;
        card.dataset.href = linkConfig.href;
        if (linkConfig.tabMatch) {
          card.dataset.tabMatch = linkConfig.tabMatch;
        }
        if (linkHintEl && linkConfig.hint) {
          linkHintEl.textContent = linkConfig.hint;
          const arrowIcon = window.__createLucideIcon?.("arrow-up-right", {
            width: 11,
            height: 11,
            "stroke-width": 2,
            class: "cd-folder-link-hint-arrow",
          });
          if (arrowIcon) linkHintEl.appendChild(arrowIcon);
        }
        card.addEventListener("click", (e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
          e.preventDefault();
          navigateToPortalTarget(linkConfig.href, linkConfig.tabMatch);
        });
      } else if (card) {
        card.removeAttribute("href");
        card.querySelector(".cd-link-arrow")?.remove();
        linkHintEl?.remove();
      }

      if (card && isGpaCard) {
        const menuId = isGpaTichLuy
          ? "cd-gpa-scale-menu-cumulative"
          : "cd-gpa-scale-menu-prev";
        const storageKey = isGpaTichLuy
          ? GPA_SCALE_STORAGE_KEY
          : GPA_PREV_SCALE_STORAGE_KEY;
        const wrap = wrapGpaStatCard(card, item, valueEl, { menuId, storageKey });
        bindFolderPage(card, wrap);
        container.appendChild(wrap);
      } else {
        if (card) bindFolderPage(card);
        container.appendChild(fragment);
      }
    });
  };

  window.__renderCachedUserStats = () => {
    try {
      const cached = JSON.parse(sessionStorage.getItem("uit_user_stats"));
      if (Array.isArray(cached) && cached.length > 0) {
        renderUserStats(cached);
      }
    } catch {}
  };

  const getScheduleTargetDate = (offset = window.__uitScheduleDayOffset || 0) => {
    const now = new Date();
    return new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + offset,
      now.getHours(),
      now.getMinutes(),
      now.getSeconds(),
    );
  };

  const syncDaySwapButton = (btn, offset) => {
    if (!btn) return;
    const isTomorrow = offset === 1;
    btn.dataset.day = isTomorrow ? "tomorrow" : "today";
    btn.setAttribute(
      "aria-label",
      isTomorrow
        ? "Chuyển về thời khóa biểu hôm nay"
        : "Chuyển sang thời khóa biểu ngày mai",
    );
    btn.title = isTomorrow
      ? "Nhấp để quay lại lịch hôm nay"
      : "Nhấp để xem lịch ngày mai";
  };

  const fetchWeekPayloadOnly = async (targetDate) => {
    const startDate = getWeekStartYmd(targetDate);
    const params = resolveTkbSemesterParams(targetDate);
    const url = new URL("https://portal.uit.edu.vn/api/sinh-vien/tkb");
    url.searchParams.set("hocKy", String(params.hocKy));
    url.searchParams.set("namHoc", String(params.namHoc));
    url.searchParams.set("yearId", String(params.yearId));
    url.searchParams.set("startDate", String(startDate));

    const res = await fetch(url.toString(), {
      method: "GET",
      credentials: "include",
      headers: { Accept: "application/json" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!data || !Array.isArray(data.tiets)) {
      throw new Error("Invalid TKB payload");
    }
    if (!data._requestedStartDate) data._requestedStartDate = startDate;
    return data;
  };

  const showScheduleForDayOffset = (nextOffset) => {
    const normalizedNext = nextOffset === 1 ? 1 : 0;
    if ((window.__uitScheduleDayOffset || 0) !== normalizedNext) {
      resetCancelledRevealState();
    }
    window.__uitScheduleDayOffset = normalizedNext;
    const swapBtn = document.querySelector("#cd-widget-schedule .cd-tkb-day-swap");
    syncDaySwapButton(swapBtn, window.__uitScheduleDayOffset);

    const targetDate = getScheduleTargetDate(window.__uitScheduleDayOffset);
    const basePayload =
      window.__uitTkbCurrentPayload || window.__uitTkbCache || null;

    if (basePayload && isCachedTkbFreshForDate(basePayload, targetDate)) {
      renderTodayScheduleFromApi(basePayload, window.__uitScheduleDayOffset);
      return;
    }

    if (
      window.__uitScheduleDayOffset === 1 &&
      window.__uitTkbNextWeekCache &&
      isCachedTkbFreshForDate(window.__uitTkbNextWeekCache, targetDate)
    ) {
      renderTodayScheduleFromApi(window.__uitTkbNextWeekCache, 1);
      return;
    }

    if (window.__uitScheduleDayOffset === 1) {
      syncCancelledNoticeDropdown([]);
      const container = document.getElementById("cd-schedule-content");
      if (container) {
        renderScheduleEmptyMessage(container, "Đang tải thời khóa biểu ngày mai...");
      }
      startScheduleStatusTicker();
      const requestedOffset = window.__uitScheduleDayOffset;
      fetchWeekPayloadOnly(targetDate)
        .then((nextWeekData) => {
          window.__uitTkbNextWeekCache = nextWeekData;
          if (window.__uitScheduleDayOffset !== requestedOffset) return;
          renderTodayScheduleFromApi(nextWeekData, 1);
        })
        .catch(() => {
          if (window.__uitScheduleDayOffset !== requestedOffset) return;
          syncCancelledNoticeDropdown([]);
          if (container) {
            renderScheduleEmptyMessage(
              container,
              "Không thể tải thời khóa biểu ngày mai.",
            );
          }
          startScheduleStatusTicker();
        });
      return;
    }

    if (!basePayload) {
      syncCancelledNoticeDropdown([]);
      const container = document.getElementById("cd-schedule-content");
      if (container) {
        renderScheduleEmptyMessage(container, "Đang tải thời khóa biểu...");
      }
      startScheduleStatusTicker();
      return;
    }

    renderTodayScheduleFromApi(basePayload, 0);
  };

  const enhanceScheduleTitleHover = () => {
    const widget = document.getElementById("cd-widget-schedule");
    if (!widget || widget.dataset.titleEnhanced === "1") return;

    const heading = Array.from(
      widget.querySelectorAll("h2, h3, h4, .cd-widget-title, div, span"),
    ).find(
      (el) =>
        el.children.length === 0 &&
        /thời khóa biểu hôm nay/i.test(el.textContent || ""),
    );
    if (!heading) return;

    widget.dataset.titleEnhanced = "1";
    heading.classList.add("cd-tkb-heading-lg");
    heading.innerHTML =
      "Thời khóa biểu " +
      '<button type="button" class="cd-tkb-day-swap" data-day="today">' +
      '<i data-lucide="chevron-left" class="cd-tkb-day-chevron is-prev" width="15" height="15" stroke-width="2.2"></i>' +
      '<span class="cd-tkb-day-window">' +
      '<span class="cd-tkb-day-item is-today">hôm nay</span>' +
      '<span class="cd-tkb-day-item is-tomorrow">ngày mai</span>' +
      "</span>" +
      '<i data-lucide="chevron-right" class="cd-tkb-day-chevron is-next" width="15" height="15" stroke-width="2.2"></i>' +
      "</button>";

    const swapBtn = heading.querySelector(".cd-tkb-day-swap");
    window.__hydrateLucideIcons?.(swapBtn);
    syncDaySwapButton(swapBtn, window.__uitScheduleDayOffset || 0);
    swapBtn?.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const nextOffset = (window.__uitScheduleDayOffset || 0) === 0 ? 1 : 0;
      swapBtn.classList.add("is-hover-locked");
      showScheduleForDayOffset(nextOffset);
    });
    const unlockHover = () => swapBtn?.classList.remove("is-hover-locked");
    swapBtn?.addEventListener("mouseleave", unlockHover);
    swapBtn?.addEventListener("blur", unlockHover);
  };

  const bindScheduleWidgetLink = () => {
    enhanceScheduleTitleHover();
    bindCancelledNoticeDropdown();

    const weekBtn = document.getElementById("cd-schedule-week-btn");
    if (!weekBtn || weekBtn.dataset.linkBound === "1") return;
    weekBtn.dataset.linkBound = "1";

    const href = weekBtn.dataset.href || "/sinh-vien/tkb";
    const tabMatch = weekBtn.dataset.tabMatch || "Lịch tuần";

    weekBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      navigateToPortalTarget(href, tabMatch);
    });
  };

  const copyTextToClipboard = async (text) => {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        // Fallback bên dưới nếu trình duyệt chặn quyền clipboard
      }
    }

    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.cssText =
      "position:fixed;top:-9999px;left:-9999px;opacity:0;";
    document.body.appendChild(textarea);
    textarea.select();

    try {
      return document.execCommand("copy");
    } catch {
      return false;
    } finally {
      textarea.remove();
    }
  };

  const createMssvIconContainer = () => {
    const wrap = document.createElement("span");
    wrap.className = "cd-mssv-icon";
    wrap.setAttribute("aria-hidden", "true");

    const copySvg = window.__createLucideIcon?.("copy", {
      width: 13,
      height: 13,
      "stroke-width": 2,
      class: "cd-mssv-icon-copy",
    });
    const checkSvg = window.__createLucideIcon?.("check", {
      width: 13,
      height: 13,
      "stroke-width": 2.2,
      class: "cd-mssv-icon-check",
    });

    if (copySvg) wrap.appendChild(copySvg);
    if (checkSvg) wrap.appendChild(checkSvg);
    return wrap;
  };

  const bindCopyMssv = () => {
    const metaContainer = document.getElementById("cd-user-meta");
    if (!metaContainer || metaContainer.dataset.copyMssvBound === "1") return;
    metaContainer.dataset.copyMssvBound = "1";

    const MSSV_REGEX = /^\d{7,10}$/;
    const copiedTimers = new WeakMap();

    const getMssvPill = (target) => {
      if (!(target instanceof Element)) return null;
      const pill = target.closest(".cd-user-meta-pill");
      if (!pill || !metaContainer.contains(pill)) return null;
      const text = (pill.dataset.mssv || pill.textContent || "").trim();
      return MSSV_REGEX.test(text) ? pill : null;
    };

    const syncMssvPills = () => {
      metaContainer.querySelectorAll(".cd-user-meta-pill").forEach((pill) => {
        const text = (pill.textContent || "").trim();
        const isMssv = MSSV_REGEX.test(text);
        const isFaculty = normalizeText(text).startsWith("khoa ");

        pill.classList.toggle("is-meta-hidden", isFaculty);
        if (isFaculty) {
          pill.setAttribute("aria-hidden", "true");
        } else {
          pill.removeAttribute("aria-hidden");
        }

        if (isMssv) {
          const alreadyReady =
            pill.classList.contains("is-copyable") &&
            pill.dataset.mssv === text &&
            pill.querySelector(".cd-mssv-icon");
          if (alreadyReady) return;

          pill.classList.add("is-copyable");
          pill.dataset.mssv = text;
          pill.setAttribute("role", "button");
          pill.setAttribute("tabindex", "0");
          pill.setAttribute("title", "Nhấp để sao chép MSSV");
          pill.setAttribute("aria-label", `Sao chép mã số sinh viên ${text}`);

          if (!pill.querySelector(".cd-mssv-icon")) {
            pill.appendChild(createMssvIconContainer());
          }
        } else if (pill.classList.contains("is-copyable")) {
          pill.classList.remove("is-copyable", "is-copied");
          pill.querySelector(".cd-mssv-icon")?.remove();
          delete pill.dataset.mssv;
          pill.removeAttribute("role");
          pill.removeAttribute("tabindex");
          pill.removeAttribute("title");
          pill.removeAttribute("aria-label");
        }

        if (!isMssv && !isFaculty && text && !pill.querySelector(".cd-class-pill-arrow")) {
          const arrowIcon = window.__createLucideIcon?.("arrow-up-right", {
            width: 12,
            height: 12,
            "stroke-width": 2,
            class: "cd-class-pill-arrow",
          });
          if (arrowIcon) pill.appendChild(arrowIcon);
        } else if ((isMssv || isFaculty || !text) && pill.querySelector(".cd-class-pill-arrow")) {
          pill.querySelector(".cd-class-pill-arrow")?.remove();
        }
      });
    };

    const triggerCopy = async (pill) => {
      const mssv = (pill.dataset.mssv || pill.textContent || "").trim();
      if (!MSSV_REGEX.test(mssv)) return;

      const ok = await copyTextToClipboard(mssv);
      if (!ok) return;

      pill.classList.add("is-copied");

      const prevTimer = copiedTimers.get(pill);
      if (prevTimer) clearTimeout(prevTimer);
      copiedTimers.set(
        pill,
        setTimeout(() => {
          pill.classList.remove("is-copied");
        }, 1500),
      );
    };

    metaContainer.addEventListener("click", (e) => {
      const pill = getMssvPill(e.target);
      if (!pill) return;
      e.preventDefault();
      triggerCopy(pill);
    });

    metaContainer.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const pill = getMssvPill(e.target);
      if (!pill) return;
      e.preventDefault();
      triggerCopy(pill);
    });

    syncMssvPills();

    if (window.__uitMssvMetaObserver) {
      window.__uitMssvMetaObserver.disconnect();
    }
    const observer = new MutationObserver(() => syncMssvPills());
    observer.observe(metaContainer, {
      childList: true,
      subtree: true,
      characterData: true,
    });
    window.__uitMssvMetaObserver = observer;
  };

  const WEEKDAYS_VI = [
    "Chủ Nhật",
    "Thứ Hai",
    "Thứ Ba",
    "Thứ Tư",
    "Thứ Năm",
    "Thứ Sáu",
    "Thứ Bảy",
  ];

  const formatVietnameseDate = (date = new Date()) => {
    const weekday = WEEKDAYS_VI[date.getDay()] || "";
    const dd = String(date.getDate()).padStart(2, "0");
    const mm = String(date.getMonth() + 1).padStart(2, "0");
    const yyyy = date.getFullYear();
    return `${weekday} \u00B7 ${dd}/${mm}/${yyyy}`;
  };

  const parseTimeRangeSeconds = (text) => {
    if (!text) return null;
    const match = String(text).match(
      /(\d{1,2})\s*[:hH]\s*(\d{2})\s*(?:-|–|\u2014|to|đến)\s*(\d{1,2})\s*[:hH]\s*(\d{2})/i,
    );
    if (!match) return null;

    const startH = Number.parseInt(match[1], 10);
    const startM = Number.parseInt(match[2], 10);
    const endH = Number.parseInt(match[3], 10);
    const endM = Number.parseInt(match[4], 10);

    if (
      Number.isNaN(startH) ||
      Number.isNaN(startM) ||
      Number.isNaN(endH) ||
      Number.isNaN(endM) ||
      startH < 0 ||
      startH > 23 ||
      startM < 0 ||
      startM > 59 ||
      endH < 0 ||
      endH > 23 ||
      endM < 0 ||
      endM > 59
    ) {
      return null;
    }

    const startSeconds = startH * 3600 + startM * 60;
    const endSeconds = endH * 3600 + endM * 60;
    if (endSeconds <= startSeconds) return null;

    return { startSeconds, endSeconds };
  };

  const evaluateScheduleStatus = (range, now = new Date()) => {
    const nowSeconds =
      now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
    if (nowSeconds < range.startSeconds) {
      return { status: "upcoming", label: "Chưa học" };
    }
    if (nowSeconds < range.endSeconds) {
      return { status: "ongoing", label: "Đang học" };
    }
    return { status: "completed", label: "Đã học" };
  };

  const findScheduleDotAnchor = (li) => {
    const leafCandidates = Array.from(
      li.querySelectorAll("p, span, div, code, strong"),
    ).filter(
      (el) =>
        el.children.length === 0 && (el.textContent || "").trim().length > 0,
    );

    const fullClassCodeEl = leafCandidates.find((el) =>
      /^[A-Z]{2,6}\d{2,4}(?:\.[A-Z0-9]+)+$/i.test(
        (el.textContent || "").trim(),
      ),
    );
    if (fullClassCodeEl) return fullClassCodeEl;

    const shortClassCodeEl = leafCandidates.find((el) =>
      /^[A-Z]{2,6}\d{2,4}$/i.test((el.textContent || "").trim()),
    );
    if (shortClassCodeEl) return shortClassCodeEl;

    return leafCandidates[0] || null;
  };

  const applyScheduleStatusToItem = (li, now) => {
    if (li.dataset.tkbCancelled === "1") {
      li.dataset.tkbStatus = "cancelled";
      li.title = "Nghỉ lớp";
      const dot = li.querySelector(".cd-tkb-tl-dot");
      if (dot) {
        dot.dataset.status = "cancelled";
        dot.setAttribute("aria-label", "Nghỉ lớp");
      }
      return "cancelled";
    }

    if (li.classList.contains("cd-tkb-tl-item")) {
      const timeEl = li.querySelector(".cd-tkb-tl-time");
      const range = parseTimeRangeSeconds(
        timeEl?.textContent || li.textContent || "",
      );
      const dot = li.querySelector(".cd-tkb-tl-dot");
      if (!range) {
        li.removeAttribute("data-tkb-status");
        li.removeAttribute("title");
        dot?.removeAttribute("data-status");
        dot?.removeAttribute("aria-label");
        return null;
      }

      const { status, label } = evaluateScheduleStatus(range, now);
      li.dataset.tkbStatus = status;
      li.title = label;
      if (dot) {
        dot.dataset.status = status;
        dot.setAttribute("aria-label", label);
      }
      return status;
    }

    li.querySelectorAll(".cd-tkb-status-dot").forEach((dot) => dot.remove());
    li.querySelectorAll(".cd-tkb-code-with-dot").forEach((el) =>
      el.classList.remove("cd-tkb-code-with-dot"),
    );

    const range = parseTimeRangeSeconds(li.textContent || "");
    if (!range) {
      li.removeAttribute("data-tkb-status");
      return null;
    }

    const { status, label } = evaluateScheduleStatus(range, now);
    li.dataset.tkbStatus = status;
    li.title = label;

    li.querySelectorAll(
      'span[class*="rounded-full"], div[class*="rounded-full"]',
    ).forEach((el) => {
      if ((el.textContent || "").trim() === "" && el.children.length === 0) {
        el.style.display = "none";
      }
    });

    const anchor = findScheduleDotAnchor(li);
    if (anchor) {
      anchor.classList.add("cd-tkb-code-with-dot");
      const dot = document.createElement("span");
      dot.className = "cd-tkb-status-dot";
      dot.dataset.status = status;
      dot.title = label;
      dot.setAttribute("aria-label", label);
      anchor.appendChild(dot);
    }
    return status;
  };

  const updateScheduleStatuses = () => {
    const dayOffset = window.__uitScheduleDayOffset || 0;
    const isTomorrow = dayOffset === 1;
    const targetDate = getScheduleTargetDate(dayOffset);
    const dateEl = document.getElementById("cd-schedule-date");
    if (dateEl) {
      dateEl.textContent = formatVietnameseDate(targetDate);
    }

    const scheduleContainer = document.getElementById("cd-schedule-content");
    if (!scheduleContainer) return;

    const tlItems = Array.from(
      scheduleContainer.querySelectorAll("li.cd-tkb-tl-item"),
    );
    if (tlItems.length > 0) {
      tlItems.forEach((li) => {
        li.removeAttribute("data-tkb-focus");
        if (li.dataset.tkbCancelled === "1") {
          li.dataset.tkbStatus = "cancelled";
          li.title = "Nghỉ lớp";
          const dot = li.querySelector(".cd-tkb-tl-dot");
          if (dot) {
            dot.dataset.status = "cancelled";
            dot.setAttribute("aria-label", "Nghỉ lớp");
          }
          return;
        }
        if (isTomorrow) {
          li.dataset.tkbStatus = "upcoming";
          li.removeAttribute("title");
          const dot = li.querySelector(".cd-tkb-tl-dot");
          if (dot) {
            dot.dataset.status = "upcoming";
            dot.removeAttribute("aria-label");
          }
          return;
        }

        const status = applyScheduleStatusToItem(li, targetDate);
        if (status === "ongoing") {
          li.dataset.tkbFocus = "ongoing";
        }
      });
      return;
    }

    scheduleContainer.querySelectorAll("li").forEach((li) => {
      if (!isTomorrow) applyScheduleStatusToItem(li, targetDate);
    });
  };

  const startScheduleStatusTicker = () => {
    if (window.__uitScheduleStatusTimer) {
      clearInterval(window.__uitScheduleStatusTimer);
      window.__uitScheduleStatusTimer = null;
    }
    updateScheduleStatuses();
    window.__uitScheduleStatusTimer = setInterval(() => {
      if (!document.getElementById("cd-schedule-content")) {
        clearInterval(window.__uitScheduleStatusTimer);
        window.__uitScheduleStatusTimer = null;
        return;
      }
      updateScheduleStatuses();
    }, 15000);
  };

  const ensureMakeupBadgeStyles = () => {
    if (document.getElementById("cd-tkb-makeup-style")) return;
    const style = document.createElement("style");
    style.id = "cd-tkb-makeup-style";
    style.textContent = `
      .cd-tkb-makeup-badge {
        background: rgba(245, 158, 11, 0.14);
        color: #b45309;
        border-color: rgba(245, 158, 11, 0.34);
      }
      html.dark .cd-tkb-makeup-badge,
      [data-theme="dark"] .cd-tkb-makeup-badge {
        background: rgba(251, 191, 36, 0.16);
        color: #fbbf24;
        border-color: rgba(251, 191, 36, 0.36);
      }
    `;
    (document.head || document.documentElement).appendChild(style);
  };

  const isMakeupTiet = (tiet) => {
    if (!tiet || typeof tiet !== "object") return false;
    if (
      tiet.hocBu === true ||
      tiet.isHocBu === true ||
      tiet.hocBu === 1 ||
      tiet.isHocBu === 1
    ) {
      return true;
    }
    const candidates = [tiet.loai, tiet.loaiLich, tiet.trangThai, tiet.ghiChu];
    return candidates.some((val) => {
      const norm = normalizeText(val);
      return (
        norm === "hoc_bu" ||
        norm === "hoc bu" ||
        norm.includes("hoc bu") ||
        norm.includes("hoc_bu")
      );
    });
  };

  const TKB_PERIOD_TIMES = {
    1: { start: "07:30", end: "08:15" },
    2: { start: "08:15", end: "09:00" },
    3: { start: "09:00", end: "09:45" },
    4: { start: "09:55", end: "10:40" },
    5: { start: "10:40", end: "11:25" },
    6: { start: "13:00", end: "13:45" },
    7: { start: "13:45", end: "14:30" },
    8: { start: "14:30", end: "15:15" },
    9: { start: "15:25", end: "16:10" },
    10: { start: "16:10", end: "17:00" },
    11: { start: "16:55", end: "17:40" },
    12: { start: "17:45", end: "18:30" },
    13: { start: "18:30", end: "19:15" },
  };

  const TKB_METHOD_LABELS = {
    LT: "LÝ THUYẾT",
    HT1: "THỰC HÀNH 1",
    HT2: "THỰC HÀNH 2",
    TH: "THỰC HÀNH",
    TT: "TRỰC TUYẾN",
    ONLINE: "TRỰC TUYẾN",
    DA: "ĐỒ ÁN",
    KLTN: "KHÓA LUẬN TỐT NGHIỆP",
    TTTN: "THỰC TẬP TỐT NGHIỆP",
  };

  const CANCELLED_TKB_STATUSES = new Set([
    "nghi",
    "nghi_hoc",
    "nghi hoc",
    "bao_nghi",
    "bao nghi",
    "tam_nghi",
    "tam nghi",
    "cancelled",
    "canceled",
    "off",
    "holiday",
  ]);

  const isDraftTietEntry = (tiet) => {
    const st = normalizeText(tiet?.trangThai || tiet?.status || "");
    return st === "draft";
  };

  const isCancelledTiet = (tiet) => {
    if (!tiet || typeof tiet !== "object") return false;
    if (
      tiet.isNghi === true ||
      tiet.nghiHoc === true ||
      tiet.baoNghi === true ||
      tiet.isCancelled === true ||
      tiet.nghi === true ||
      tiet.nghi === 1
    ) {
      return true;
    }
    return [tiet.trangThai, tiet.status, tiet.loai, tiet.loaiLich].some((val) => {
      const norm = normalizeText(val);
      return Boolean(norm && CANCELLED_TKB_STATUSES.has(norm));
    });
  };

  const cleanClassCode = (val) =>
    String(val || "")
      .replace(/[\s\u00A0]+/g, "")
      .trim()
      .toUpperCase();

  const formatMethodCodeLabel = (methodCode) => {
    const code = String(methodCode || "")
      .replace(/[\s\u00A0]+/g, "")
      .toUpperCase();
    if (!code) return "";
    return TKB_METHOD_LABELS[code] || code;
  };

  const formatLecturerName = (raw) => {
    const cleaned = String(raw || "")
      .replace(/[\s\u00A0]+/g, " ")
      .trim();
    if (!cleaned) return "";
    return (
      cleaned
        .replace(/^(?:(?:PGS|GS)\.?\s*)?(?:TS|ThS|CN|KS|GV)\.?\s+/i, "")
        .trim() || cleaned
    );
  };

  const parseLocalYmd = (ymd) => {
    const match = String(ymd || "")
      .trim()
      .match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) return null;
    const year = Number.parseInt(match[1], 10);
    const month = Number.parseInt(match[2], 10);
    const day = Number.parseInt(match[3], 10);
    if (Number.isNaN(year) || Number.isNaN(month) || Number.isNaN(day))
      return null;
    return new Date(year, month - 1, day);
  };

  const toLocalYmdString = (date) => {
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, "0");
    const dd = String(date.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
  };

  const getWeekStartYmd = (date = new Date()) => {
    const local = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    const day = local.getDay();
    const diffToMonday = day === 0 ? -6 : 1 - day;
    local.setDate(local.getDate() + diffToMonday);
    return toLocalYmdString(local);
  };

  const isHolidayDate = (payload, todayStr) => {
    const holidays = Array.isArray(payload?.ngayLe) ? payload.ngayLe : [];
    return holidays.some((entry) => {
      if (typeof entry === "string") return entry.slice(0, 10) === todayStr;
      if (entry && typeof entry === "object") {
        const rawDate = entry.ngay || entry.date || entry.ngayLe || "";
        return String(rawDate).slice(0, 10) === todayStr;
      }
      return false;
    });
  };

  const isCachedTkbFreshForDate = (payload, now = new Date()) => {
    if (!payload || !Array.isArray(payload.tiets)) return false;
    const startOfWeekStr = String(
      payload.startOfWeek || payload._requestedStartDate || "",
    ).trim();
    if (!startOfWeekStr) return true;
    const weekStart = parseLocalYmd(startOfWeekStr);
    if (!weekStart) return true;
    const todayLocal = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
    );
    const diffDays = Math.floor(
      (todayLocal.getTime() - weekStart.getTime()) / 86400000,
    );
    return diffDays >= 0 && diffDays < 7;
  };

  const formatYmdToDdMmYyyy = (ymd) => {
    const dt = parseLocalYmd(ymd);
    if (!dt) return String(ymd || "").trim();
    const dd = String(dt.getDate()).padStart(2, "0");
    const mm = String(dt.getMonth() + 1).padStart(2, "0");
    return `${dd}/${mm}/${dt.getFullYear()}`;
  };

  const getKnownMakeupPayloads = (primaryPayload) => {
    const list = [];
    const pushUnique = (p) => {
      if (p && Array.isArray(p.tiets) && !list.includes(p)) {
        list.push(p);
      }
    };
    pushUnique(primaryPayload);
    pushUnique(window.__uitTkbCurrentPayload);
    pushUnique(window.__uitTkbCache);
    pushUnique(window.__uitTkbNextWeekCache);
    if (window.__uitMakeupWeekPayloads instanceof Map) {
      window.__uitMakeupWeekPayloads.forEach((p) => pushUnique(p));
    }
    return list;
  };

  const formatMakeupTietTooltip = (otherTiet) => {
    const rawDate = String(otherTiet?.ngay || "").trim().slice(0, 10);
    const datePart = rawDate ? formatYmdToDdMmYyyy(rawDate) : "";
    const pStart = Number(otherTiet?.tietBatDau);
    const pEnd = Number(otherTiet?.tietKetThuc || pStart);
    const periodPart =
      Number.isFinite(pStart) && pStart > 0
        ? pEnd > pStart
          ? `Tiết ${pStart}–${pEnd}`
          : `Tiết ${pStart}`
        : "";
    const roomPart = String(otherTiet?.phong || "").trim();
    const details = [datePart, periodPart, roomPart ? `Phòng ${roomPart}` : ""]
      .filter(Boolean)
      .join(" · ");
    return details ? `Lịch học bù: ${details}` : "Đã xếp lịch học bù";
  };

  const resolveMakeupScheduleInfo = (tiet, targetDateStr, payloadsList) => {
    if (!tiet || typeof tiet !== "object") {
      return { hasMakeupSchedule: false, makeupDetail: "" };
    }

    const explicitTrueFlags = [
      tiet.daCoLichBu,
      tiet.coLichBu,
      tiet.hasMakeup,
      tiet.hasHocBu,
      tiet.daXepLichBu,
    ];
    if (explicitTrueFlags.some((v) => v === true || v === 1)) {
      return { hasMakeupSchedule: true, makeupDetail: "Đã xếp lịch học bù" };
    }

    const linkedMakeup =
      tiet.ngayHocBu ||
      tiet.ngayBu ||
      tiet.makeupDate ||
      tiet.lichHocBu ||
      tiet.buoiHocBu ||
      tiet.hocBuInfo ||
      null;

    if (typeof linkedMakeup === "string" && linkedMakeup.trim()) {
      const cleaned = linkedMakeup.trim();
      const formatted = /^\d{4}-\d{2}-\d{2}/.test(cleaned)
        ? formatYmdToDdMmYyyy(cleaned.slice(0, 10))
        : cleaned;
      return {
        hasMakeupSchedule: true,
        makeupDetail: `Lịch học bù: ${formatted}`,
      };
    }
    if (linkedMakeup && typeof linkedMakeup === "object") {
      if (Array.isArray(linkedMakeup) && linkedMakeup.length > 0) {
        return {
          hasMakeupSchedule: true,
          makeupDetail: formatMakeupTietTooltip(linkedMakeup[0]),
        };
      }
      if (
        linkedMakeup.ngay ||
        linkedMakeup.date ||
        linkedMakeup.tietBatDau ||
        linkedMakeup.phong
      ) {
        return {
          hasMakeupSchedule: true,
          makeupDetail: formatMakeupTietTooltip(linkedMakeup),
        };
      }
    }

    const rawNote = [tiet.ghiChu, tiet.lyDo, tiet.moTa, tiet.thongBao]
      .map((s) => String(s || "").trim())
      .filter(Boolean)
      .join(" · ");
    const normNote = normalizeText(rawNote);
    const noteExplicitlyPending =
      normNote.includes("chua co lich") ||
      normNote.includes("chua xep lich") ||
      normNote.includes("se thong bao lich");

    if (
      !noteExplicitlyPending &&
      (normNote.includes("da co lich hoc bu") ||
        normNote.includes("da xep lich") ||
        normNote.includes("hoc bu ngay") ||
        normNote.includes("hoc bu vao") ||
        normNote.includes("bu ngay") ||
        normNote.includes("lich hoc bu:"))
    ) {
      return { hasMakeupSchedule: true, makeupDetail: rawNote };
    }

    const classCode = cleanClassCode(tiet.maLop);
    const subjectCode = cleanClassCode(tiet.maMonHoc);
    const tietId = String(tiet.id || "").trim();
    const targetDt = parseLocalYmd(targetDateStr);
    const targetWeekStart = targetDt ? getWeekStartYmd(targetDt) : "";
    const ddMmToken = targetDt
      ? `${String(targetDt.getDate()).padStart(2, "0")}/${String(targetDt.getMonth() + 1).padStart(2, "0")}`
      : "";

    for (const weekPayload of payloadsList || []) {
      const weekTiets = Array.isArray(weekPayload?.tiets) ? weekPayload.tiets : [];
      const payloadWeekStart = String(
        weekPayload?.startOfWeek || weekPayload?._requestedStartDate || "",
      )
        .trim()
        .slice(0, 10);

      for (const other of weekTiets) {
        if (!other || other === tiet || isCancelledTiet(other) || !isMakeupTiet(other)) {
          continue;
        }
        const otherClass = cleanClassCode(other.maLop);
        const otherSubj = cleanClassCode(other.maMonHoc);
        const sameClass = classCode
          ? otherClass === classCode
          : Boolean(subjectCode && otherSubj === subjectCode);
        if (!sameClass) continue;

        const refId = String(
          other.refId || other.parentId || other.nghiId || other.idTietNghi || "",
        ).trim();
        const refNgay = String(
          other.ngayNghi || other.ngayGoc || other.cancelledDate || "",
        )
          .trim()
          .slice(0, 10);
        const otherNoteNorm = normalizeText(other.ghiChu || other.lyDo || "");

        if (
          (tietId && refId && refId === tietId) ||
          (refNgay && refNgay === targetDateStr) ||
          (ddMmToken && otherNoteNorm.includes(ddMmToken))
        ) {
          return {
            hasMakeupSchedule: true,
            makeupDetail: formatMakeupTietTooltip(other),
          };
        }

        const otherNgay = String(other.ngay || "").trim().slice(0, 10);
        if (otherNgay) {
          if (otherNgay >= targetDateStr) {
            return {
              hasMakeupSchedule: true,
              makeupDetail: formatMakeupTietTooltip(other),
            };
          }
        } else if (payloadWeekStart && targetWeekStart && payloadWeekStart >= targetWeekStart) {
          return {
            hasMakeupSchedule: true,
            makeupDetail: formatMakeupTietTooltip(other),
          };
        }
      }
    }

    return { hasMakeupSchedule: false, makeupDetail: "" };
  };

  const applyMakeupStateToDotBtn = (dotBtn, item) => {
    if (!dotBtn || !item) return;
    const isScheduled = Boolean(item.hasMakeupSchedule);
    dotBtn.dataset.makeupState = isScheduled ? "scheduled" : "pending";
    const baseLabel = isScheduled
      ? "Xem thông báo lịch học bù"
      : "Xem thông báo nghỉ";
    const fullTitle =
      isScheduled && item.makeupDetail
        ? `${baseLabel} · ${item.makeupDetail}`
        : baseLabel;
    dotBtn.title = fullTitle;
    dotBtn.setAttribute("aria-label", `${baseLabel}: ${item.subjectName}`);
  };

  const syncRenderedMakeupChips = (cancelledItems) => {
    if (!Array.isArray(cancelledItems)) return;
    const listEl = document.getElementById("cd-tkb-cancel-list");
    const container = document.getElementById("cd-schedule-content");
    cancelledItems.forEach((item) => {
      if (!item.cancelKey) return;
      const escapedKey = CSS.escape(item.cancelKey);
      listEl
        ?.querySelectorAll(`.cd-tkb-cancel-dot-btn[data-cancel-key="${escapedKey}"]`)
        .forEach((dotBtn) => {
          applyMakeupStateToDotBtn(dotBtn, item);
        });
      container
        ?.querySelectorAll(`.cd-tkb-makeup-status-chip[data-cancel-key="${escapedKey}"]`)
        .forEach((chip) => {
          chip.dataset.makeupState = item.hasMakeupSchedule ? "scheduled" : "pending";
          chip.textContent = item.hasMakeupSchedule
            ? "Đã có lịch học bù"
            : "Chưa có lịch học bù";
          if (item.makeupDetail) {
            chip.title = item.makeupDetail;
          } else {
            chip.removeAttribute("title");
          }
        });
    });
  };

  const scanUpcomingWeeksForMakeup = (cancelledItems, targetDate, basePayload) => {
    if (!Array.isArray(cancelledItems) || cancelledItems.length === 0) return;
    const pendingItems = cancelledItems.filter(
      (item) => !item.hasMakeupSchedule && (item.classCode || item.rawTiet?.maMonHoc),
    );
    if (pendingItems.length === 0) return;

    if (!(window.__uitMakeupWeekPayloads instanceof Map)) {
      window.__uitMakeupWeekPayloads = new Map();
    }
    const cacheMap = window.__uitMakeupWeekPayloads;
    const targetDateStr = toLocalYmdString(targetDate);

    const futureDates = [7, 14, 21].map(
      (delta) =>
        new Date(
          targetDate.getFullYear(),
          targetDate.getMonth(),
          targetDate.getDate() + delta,
        ),
    );

    const tasks = futureDates.map(async (dt) => {
      const wk = getWeekStartYmd(dt);
      if (cacheMap.has(wk)) return cacheMap.get(wk);
      try {
        const weekData = await fetchWeekPayloadOnly(dt);
        cacheMap.set(wk, weekData);
        return weekData;
      } catch {
        cacheMap.set(wk, null);
        return null;
      }
    });

    Promise.all(tasks).then(() => {
      const allPayloads = getKnownMakeupPayloads(basePayload);
      let updated = false;
      pendingItems.forEach((item) => {
        if (item.hasMakeupSchedule || !item.rawTiet) return;
        const info = resolveMakeupScheduleInfo(
          item.rawTiet,
          targetDateStr,
          allPayloads,
        );
        if (info.hasMakeupSchedule) {
          item.hasMakeupSchedule = true;
          item.makeupDetail = info.makeupDetail;
          updated = true;
        }
      });
      if (updated) {
        syncRenderedMakeupChips(cancelledItems);
      }
    });
  };

  const buildTodayScheduleData = (payload, now = new Date()) => {
    const tiets = Array.isArray(payload?.tiets) ? payload.tiets : [];
    if (tiets.length === 0) {
      return { activeItems: [], cancelledItems: [], allItems: [] };
    }

    const todayStr = toLocalYmdString(now);
    if (isHolidayDate(payload, todayStr)) {
      return { activeItems: [], cancelledItems: [], allItems: [] };
    }

    const jsDay = now.getDay();
    const todayThuList = jsDay === 0 ? [8, 1] : [jsDay + 1];
    const seenIds = new Set();
    const knownPayloads = getKnownMakeupPayloads(payload);
    const activeItems = [];
    const cancelledItems = [];

    tiets.forEach((tiet) => {
      if (!tiet || typeof tiet !== "object" || isDraftTietEntry(tiet)) return;

      const rawNgay = String(tiet.ngay || "").trim();
      if (rawNgay) {
        if (rawNgay.slice(0, 10) !== todayStr) return;
      } else {
        const thu = Number(tiet.thu);
        if (!todayThuList.includes(thu)) return;
      }

      const id = String(tiet.id || "").trim();
      if (id) {
        if (seenIds.has(id)) return;
        seenIds.add(id);
      }

      const startPeriod = Number(tiet.tietBatDau);
      const endPeriod = Number(tiet.tietKetThuc || startPeriod);
      if (!Number.isFinite(startPeriod) || startPeriod <= 0) return;

      const startInfo = TKB_PERIOD_TIMES[startPeriod];
      const endInfo = TKB_PERIOD_TIMES[endPeriod] || startInfo;
      const timeRange =
        startInfo && endInfo ? `${startInfo.start} – ${endInfo.end}` : "";
      const periodLabel =
        endPeriod > startPeriod
          ? `Tiết ${startPeriod}–${endPeriod}`
          : `Tiết ${startPeriod}`;

      const subjectName = String(
        tiet.tenMonHoc || tiet.maLop || tiet.maMonHoc || "Môn học",
      )
        .replace(/[\s\u00A0]+/g, " ")
        .trim();
      const classCode = String(tiet.maLop || "")
        .replace(/[\s\u00A0]+/g, "")
        .trim();
      const subjectCode = cleanClassCode(
        tiet.maMonHoc || (classCode ? classCode.split(".")[0] : ""),
      );
      const displayCode = classCode || subjectCode;
      const methodLabel = formatMethodCodeLabel(tiet.hinhThuc);
      const room = String(tiet.phong || "")
        .replace(/[\s\u00A0]+/g, " ")
        .trim();
      const lecturer = formatLecturerName(tiet.tenGiangVien);
      const lecturerEmail = String(
        tiet.emailGiangVien || tiet.lecturerEmail || "",
      ).trim();
      const isCancelled = isCancelledTiet(tiet);
      const isMakeup = !isCancelled && isMakeupTiet(tiet);
      const cancelKey =
        id || `${todayStr}:${classCode || subjectName}:${startPeriod}-${endPeriod}`;

      const makeupInfo = isCancelled
        ? resolveMakeupScheduleInfo(tiet, todayStr, knownPayloads)
        : { hasMakeupSchedule: false, makeupDetail: "" };

      const entry = {
        cancelKey,
        rawTiet: isCancelled ? tiet : null,
        startPeriod,
        endPeriod,
        timeRange,
        periodLabel,
        subjectName,
        classCode,
        subjectCode,
        displayCode,
        methodLabel,
        isMakeup,
        isCancelled,
        hasMakeupSchedule: makeupInfo.hasMakeupSchedule,
        makeupDetail: makeupInfo.makeupDetail,
        room,
        lecturer,
        lecturerEmail,
      };

      if (isCancelled) {
        cancelledItems.push(entry);
      } else {
        activeItems.push(entry);
      }
    });

    const sortScheduleEntries = (a, b) => {
      if (a.startPeriod !== b.startPeriod) return a.startPeriod - b.startPeriod;
      if (a.endPeriod !== b.endPeriod) return a.endPeriod - b.endPeriod;
      return a.classCode.localeCompare(b.classCode);
    };

    activeItems.sort(sortScheduleEntries);
    cancelledItems.sort(sortScheduleEntries);
    const allItems = [...activeItems, ...cancelledItems].sort(sortScheduleEntries);

    return { activeItems, cancelledItems, allItems };
  };

  /**
   * Floating tooltip cho phòng học — dùng chung kiểu với titlebar tooltip.
   */
  const showRoomTooltip = (anchor, text) => {
    let tip = document.getElementById('cd-tkb-room-tooltip');
    if (!tip) {
      tip = document.createElement('div');
      tip.id = 'cd-tkb-room-tooltip';
      tip.setAttribute('role', 'tooltip');
      tip.setAttribute('aria-hidden', 'true');
      document.body.appendChild(tip);
    }
    tip.textContent = text;
    tip.classList.remove('is-visible');
    // Đo vị trí sau khi set text để có tipRect chính xác
    requestAnimationFrame(() => {
      const rect = anchor.getBoundingClientRect();
      const tipRect = tip.getBoundingClientRect();
      const left = Math.max(8, Math.min(
        rect.left + rect.width / 2 - tipRect.width / 2,
        window.innerWidth - tipRect.width - 8
      ));
      tip.style.top = `${Math.round(rect.bottom + 6)}px`;
      tip.style.left = `${Math.round(left)}px`;
      tip.classList.add('is-visible');
    });
  };

  const hideRoomTooltip = () => {
    document.getElementById('cd-tkb-room-tooltip')?.classList.remove('is-visible');
  };

  /**
   * Giải mã mã phòng học UIT thành mô tả đầy đủ.
   * Quy tắc:
   *   A/B/C/E + số  → Toà X, tầng Y, phòng Z
   *     Dạng Xab: a = tầng, bc = số phòng  (vd: B118 → tầng 1, phòng 18)
   *     Dạng Xabc: a = tầng, bc = số phòng (vd: C111 → tầng 1, phòng 11)
   *     Dạng X.a.bc (có dấu chấm): B1.18 → tầng 1, phòng 18
   *   GD1/GD2/GD3/GĐC → Giảng đường 1/2/3 / Giảng đường chính
   *   HTA              → Hội trường A
   *   HTE              → Hội trường E
   *   ITC-A.<số>       → Toà ITC, khu A, phòng <số>
   *   ONLINE           → Học trực tuyến
   *   Sân *            → Sân bãi Giáo dục thể chất
   */
  const describeRoom = (raw) => {
    if (!raw) return '';
    const s = raw.trim().toUpperCase();

    if (s === 'ONLINE') return 'Học trực tuyến';

    if (/^GD[123]$/.test(s)) return `Giảng đường ${s.slice(2)}`;
    if (s === 'GĐC' || s === 'GDC') return 'Giảng đường chính';

    if (s === 'HTA') return 'Hội trường A';
    if (s === 'HTE') return 'Hội trường E';

    // ITC-A.202 hoặc ITC-A202
    const itcMatch = s.match(/^ITC-?([A-Z])[\.\-]?(\d+)$/);
    if (itcMatch) return `Toà ITC, khu ${itcMatch[1]}, phòng ${itcMatch[2]}`;

    // Sân bãi (Sân bóng đá, Sân cầu lông, Sân Pickleball...)
    if (/^SÂN /i.test(raw.trim()) || /^SAN /i.test(s)) return 'Sân bãi Giáo dục thể chất';

    // Toà A/B/C/E — dạng có dấu chấm: B1.18, C1.11
    const dotMatch = s.match(/^([ABCE])(\d+)\.(\d+)$/);
    if (dotMatch) {
      const [, toa, tang, phong] = dotMatch;
      return `Toà ${toa}, tầng ${parseInt(tang, 10)}, phòng ${phong}`;
    }

    // Toà A/B/C/E — dạng liền: B118, C111, A204, E302
    const solidMatch = s.match(/^([ABCE])(\d)(\d{2,})$/);
    if (solidMatch) {
      const [, toa, tang, phong] = solidMatch;
      return `Toà ${toa}, tầng ${parseInt(tang, 10)}, phòng ${phong}`;
    }

    return '';
  };

  const renderScheduleEmptyMessage = (container, text) => {
    const emptyTemplate = document.getElementById("cd-tkb-empty-template");
    container.replaceChildren();
    if (emptyTemplate) {
      const fragment = emptyTemplate.content.cloneNode(true);
      const p = fragment.querySelector(".cd-tkb-empty");
      if (p) p.textContent = text;
      container.appendChild(fragment);
    } else {
      const p = document.createElement("p");
      p.className = "cd-tkb-empty";
      p.textContent = text;
      container.appendChild(p);
    }
  };

  const createEmptyDayNode = (isTomorrow) => {
    const dayPrefix = isTomorrow ? "Ngày mai" : "Hôm nay";
    const emptyDayTemplate = document.getElementById(
      "cd-tkb-empty-day-template",
    );
    if (emptyDayTemplate) {
      const fragment = emptyDayTemplate.content.cloneNode(true);
      const prefixEl = fragment.querySelector(".cd-tkb-empty-day-prefix");
      if (prefixEl) prefixEl.textContent = dayPrefix;
      return fragment;
    }

    const wrap = document.createElement("div");
    wrap.className = "cd-tkb-empty-day";

    const headline = document.createElement("p");
    headline.className = "cd-tkb-empty-headline";

    const prefix = document.createElement("span");
    prefix.className = "cd-tkb-empty-day-prefix";
    prefix.textContent = dayPrefix;

    const mid = document.createTextNode(" bạn ");

    const highlight = document.createElement("span");
    highlight.className = "cd-tkb-empty-highlight";
    highlight.textContent = "không có";

    const tail = document.createTextNode(" lịch học");

    headline.append(prefix, mid, highlight, tail);

    const sub = document.createElement("p");
    sub.className = "cd-tkb-empty-sub";
    sub.textContent = "Chúc bạn tự ôn tập hoặc nghỉ ngơi thật tốt";

    wrap.append(headline, sub);
    return wrap;
  };

  const renderNoScheduleState = (container, isTomorrow) => {
    container.replaceChildren(createEmptyDayNode(isTomorrow));
  };

  const setCancelledNoticeDropdownOpen = (open, { restoreFocus = false } = {}) => {
    const wrap = document.getElementById("cd-tkb-cancel-wrap");
    const badgeBtn = document.getElementById("cd-tkb-cancel-badge-btn");
    const dropdown = document.getElementById("cd-tkb-cancel-dropdown");
    if (!wrap || !badgeBtn || !dropdown) return;

    const shouldOpen = Boolean(open && !wrap.hidden);
    wrap.classList.toggle("is-open", shouldOpen);
    dropdown.classList.toggle("is-open", shouldOpen);
    badgeBtn.setAttribute("aria-expanded", shouldOpen ? "true" : "false");

    if (!shouldOpen && restoreFocus) {
      badgeBtn.focus();
    }
  };

  const closeCancelledNoticeDropdown = (opts) => {
    setCancelledNoticeDropdownOpen(false, opts);
  };

  const ensureCancelledDropdownGlobalListeners = () => {
    if (window.__uitCancelDropdownGlobalBound) return;
    window.__uitCancelDropdownGlobalBound = true;

    document.addEventListener("click", (e) => {
      if (e.target instanceof Element && e.target.closest("#cd-tkb-cancel-wrap")) {
        return;
      }
      closeCancelledNoticeDropdown();
    });

    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      const wrap = document.getElementById("cd-tkb-cancel-wrap");
      if (!wrap || !wrap.classList.contains("is-open")) return;
      closeCancelledNoticeDropdown({ restoreFocus: true });
    });
  };

  const ensureBadgeExclamationIcon = (badgeBtn) => {
    if (!badgeBtn) return;
    const placeholder = badgeBtn.querySelector("i.cd-tkb-cancel-badge-icon");
    if (!placeholder) return;
    const lucideSvg = window.__createLucideIcon?.("circle-alert", {
      width: 13,
      height: 13,
      "stroke-width": 2.3,
      class: "cd-tkb-cancel-badge-icon",
    });
    if (lucideSvg) {
      placeholder.replaceWith(lucideSvg);
      return;
    }
    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("xmlns", svgNS);
    svg.setAttribute("width", "13");
    svg.setAttribute("height", "13");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2.3");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("class", "lucide lucide-circle-alert cd-tkb-cancel-badge-icon");

    const circle = document.createElementNS(svgNS, "circle");
    circle.setAttribute("cx", "12");
    circle.setAttribute("cy", "12");
    circle.setAttribute("r", "10");

    const line1 = document.createElementNS(svgNS, "line");
    line1.setAttribute("x1", "12");
    line1.setAttribute("y1", "8");
    line1.setAttribute("x2", "12");
    line1.setAttribute("y2", "12");

    const line2 = document.createElementNS(svgNS, "line");
    line2.setAttribute("x1", "12");
    line2.setAttribute("y1", "16");
    line2.setAttribute("x2", "12.01");
    line2.setAttribute("y2", "16");

    svg.append(circle, line1, line2);
    placeholder.replaceWith(svg);
  };

  const bindCancelledNoticeDropdown = () => {
    ensureCancelledDropdownGlobalListeners();
    const badgeBtn = document.getElementById("cd-tkb-cancel-badge-btn");
    if (!badgeBtn) return;
    ensureBadgeExclamationIcon(badgeBtn);
    if (badgeBtn.dataset.dropdownBound === "1") return;
    badgeBtn.dataset.dropdownBound = "1";

    badgeBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const wrap = document.getElementById("cd-tkb-cancel-wrap");
      const willOpen = Boolean(wrap && !wrap.classList.contains("is-open"));
      closeAllGpaDropdowns();
      setCancelledNoticeDropdownOpen(willOpen);
    });
  };

  const syncCancelledNoticeDropdown = (
    cancelledItems,
    { isTomorrow = false } = {},
  ) => {
    const wrap = document.getElementById("cd-tkb-cancel-wrap");
    const badgeBtn = document.getElementById("cd-tkb-cancel-badge-btn");
    const countEl = document.getElementById("cd-tkb-cancel-badge-count");
    const listEl = document.getElementById("cd-tkb-cancel-list");
    const itemTpl = document.getElementById("cd-tkb-cancel-item-template");
    if (!wrap || !badgeBtn || !countEl || !listEl) return;

    bindCancelledNoticeDropdown();

    if (!Array.isArray(cancelledItems) || cancelledItems.length === 0) {
      closeCancelledNoticeDropdown();
      wrap.hidden = true;
      listEl.replaceChildren();
      return;
    }

    const count = cancelledItems.length;
    const dayLabel = isTomorrow ? "ngày mai" : "hôm nay";
    const summaryLabel = `${count} thông báo nghỉ lớp ${dayLabel}`;

    wrap.hidden = false;
    countEl.textContent = String(count);
    badgeBtn.title = summaryLabel;
    badgeBtn.setAttribute("aria-label", summaryLabel);

    listEl.replaceChildren();

    cancelledItems.forEach((item) => {
      let liEl = null;
      let dotBtn = null;
      let subjectEl = null;
      let metaEl = null;
      let codeEl = null;
      let methodEl = null;

      if (itemTpl) {
        const frag = itemTpl.content.cloneNode(true);
        window.__hydrateLucideIcons?.(frag);
        liEl = frag.querySelector(".cd-tkb-cancel-item");
        dotBtn = frag.querySelector(".cd-tkb-cancel-dot-btn");
        subjectEl = frag.querySelector(".cd-tkb-cancel-item-subject");
        metaEl = frag.querySelector(".cd-tkb-cancel-item-meta");
        codeEl = frag.querySelector(".cd-tkb-cancel-item-code");
        methodEl = frag.querySelector(".cd-tkb-cancel-item-method");
      } else {
        liEl = document.createElement("li");
        liEl.className = "cd-tkb-cancel-item";

        dotBtn = document.createElement("button");
        dotBtn.type = "button";
        dotBtn.className = "cd-tkb-cancel-dot-btn";
        const arrowIcon = window.__createLucideIcon?.("arrow-up-right", {
          width: 11,
          height: 11,
          "stroke-width": 2.5,
          class: "cd-tkb-cancel-dot-arrow",
        });
        if (arrowIcon) dotBtn.appendChild(arrowIcon);

        const bodyEl = document.createElement("div");
        bodyEl.className = "cd-tkb-cancel-item-body";

        subjectEl = document.createElement("span");
        subjectEl.className = "cd-tkb-cancel-item-subject";

        metaEl = document.createElement("div");
        metaEl.className = "cd-tkb-cancel-item-meta";

        codeEl = document.createElement("span");
        codeEl.className = "cd-tkb-cancel-item-code";

        methodEl = document.createElement("span");
        methodEl.className = "cd-tkb-cancel-item-method";

        metaEl.append(codeEl, methodEl);
        bodyEl.append(subjectEl, metaEl);
        liEl.append(dotBtn, bodyEl);
      }

      if (dotBtn) {
        dotBtn.dataset.cancelKey = item.cancelKey || "";
        applyMakeupStateToDotBtn(dotBtn, item);
        dotBtn.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
        });
      }

      if (subjectEl) {
        subjectEl.textContent = item.subjectName || "Môn học";
      }

      const codeText = item.displayCode || item.classCode || item.subjectCode || "";
      if (codeText && codeEl) {
        codeEl.textContent = codeText;
      } else {
        codeEl?.remove();
      }

      if (item.methodLabel && methodEl) {
        methodEl.textContent = item.methodLabel;
      } else {
        methodEl?.remove();
      }

      if (metaEl && metaEl.children.length === 0) {
        metaEl.remove();
      }

      if (liEl) {
        listEl.appendChild(liEl);
      }
    });
  };

  const resetCancelledRevealState = () => {
    closeCancelledNoticeDropdown();
  };

  const mountScheduleTimelineList = (
    hostEl,
    items,
    { isTomorrow = false, animateFromLeft = false } = {},
  ) => {
    const itemTemplate = document.getElementById("cd-tkb-item-template");
    if (!hostEl || !itemTemplate) return null;

    const listEl = document.createElement("ul");
    listEl.className = "cd-tkb-list cd-tkb-timeline";
    listEl.dataset.day = isTomorrow ? "tomorrow" : "today";
    if (animateFromLeft) {
      listEl.classList.add("is-reveal-enter");
    }

    items.forEach((item, idx) => {
      const fragment = itemTemplate.content.cloneNode(true);
      window.__hydrateLucideIcons?.(fragment);
      const liEl = fragment.querySelector(".cd-tkb-item");
      const dotEl = fragment.querySelector(".cd-tkb-tl-dot");
      const periodEl = fragment.querySelector(".cd-tkb-period-text");
      const timeTextEl = fragment.querySelector(".cd-tkb-time-text");
      const subjectEl = fragment.querySelector(".cd-tkb-subject-name");
      const codeRowEl = fragment.querySelector(".cd-tkb-tl-code-row");
      const codeEl = fragment.querySelector(".cd-tkb-class-code");
      const makeupRowEl = fragment.querySelector(".cd-tkb-tl-makeup-row");
      const makeupChipEl = fragment.querySelector(".cd-tkb-makeup-status-chip");
      const bodyEl = fragment.querySelector(".cd-tkb-tl-body");
      const dividerEl = fragment.querySelector(".cd-tkb-tl-divider");
      const badgesEl = fragment.querySelector(".cd-tkb-tl-badges");
      const badgeEl = fragment.querySelector(".cd-tkb-method-badge");
      const roomEl = fragment.querySelector(".cd-tkb-meta-room");
      const lecturerColEl = fragment.querySelector(".cd-tkb-tl-col-lecturer");
      const lecturerEl = fragment.querySelector(".cd-tkb-meta-lecturer");
      const contactBtn = fragment.querySelector(".cd-tkb-contact-btn");

      if (liEl && animateFromLeft) {
        liEl.style.setProperty("--tl-enter-idx", String(idx));
      }

      if (timeTextEl) {
        timeTextEl.textContent = item.timeRange || item.periodLabel || "";
      }

      const hasPeriod = Boolean(item.periodLabel && item.timeRange);
      if (hasPeriod && periodEl) {
        periodEl.textContent = item.periodLabel;
      } else {
        periodEl?.remove();
      }

      if (subjectEl) subjectEl.textContent = item.subjectName;

      if (item.classCode && codeEl) {
        codeEl.textContent = item.classCode;
      } else {
        codeEl?.remove();
      }

      if (item.methodLabel && badgeEl) {
        badgeEl.textContent = item.methodLabel;
      } else {
        badgeEl?.remove();
      }

      if (item.isMakeup && badgesEl) {
        ensureMakeupBadgeStyles();
        if (liEl) liEl.dataset.tkbMakeup = "1";
        const makeupBadge = document.createElement("span");
        makeupBadge.className = "cd-tkb-method-badge cd-tkb-makeup-badge";
        makeupBadge.textContent = "HỌC BÙ";
        badgesEl.appendChild(makeupBadge);
      }

      if (item.isCancelled) {
        if (liEl) {
          liEl.dataset.tkbCancelled = "1";
          liEl.dataset.tkbStatus = "cancelled";
          liEl.classList.add("is-cancelled");
          liEl.title = "Nghỉ lớp";
        }
        if (dotEl) {
          dotEl.dataset.status = "cancelled";
          dotEl.setAttribute("aria-label", "Nghỉ lớp");
        }
        if (makeupRowEl && makeupChipEl) {
          makeupRowEl.hidden = false;
          makeupChipEl.dataset.cancelKey = item.cancelKey || "";
          makeupChipEl.dataset.makeupState = item.hasMakeupSchedule
            ? "scheduled"
            : "pending";
          makeupChipEl.textContent = item.hasMakeupSchedule
            ? "Đã có lịch học bù"
            : "Chưa có lịch học bù";
          if (item.makeupDetail) {
            makeupChipEl.title = item.makeupDetail;
          }

          // Dot → chip mũi tên khi có lịch học bù
          if (item.hasMakeupSchedule && dotEl && liEl) {
            liEl.dataset.hasMakeup = "1";
            dotEl.textContent = '';
            const arrowIcon = window.__createLucideIcon?.('arrow-up-right', {
              width: 10, height: 10, 'stroke-width': 2.5
            });
            if (arrowIcon) dotEl.appendChild(arrowIcon);
            const makeupLabel = item.makeupDetail || 'Xem lịch học bù';
            dotEl.setAttribute('aria-label', makeupLabel);
            dotEl.setAttribute('title', makeupLabel);
            dotEl.setAttribute('role', 'button');
            dotEl.setAttribute('tabindex', '0');
            dotEl.addEventListener('click', (e) => {
              e.stopPropagation();
              if (item.makeupDetail) {
                const chip = liEl.querySelector('.cd-tkb-makeup-status-chip');
                chip?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                chip?.classList.add('is-highlight');
                setTimeout(() => chip?.classList.remove('is-highlight'), 1200);
              }
            });
            dotEl.addEventListener('keydown', (e) => {
              if (e.key === 'Enter' || e.key === ' ') dotEl.click();
            });
          }
        }
      } else {
        makeupRowEl?.remove();
      }

      if (badgesEl && badgesEl.children.length === 0) {
        badgesEl.remove();
      }

      if (codeRowEl && codeRowEl.children.length === 0) {
        codeRowEl.remove();
      }

      if (item.room && roomEl) {
        const roomText = roomEl.querySelector(".cd-tkb-meta-text");
        if (roomText) {
          roomText.textContent = item.room;
          const desc = describeRoom(item.room);
          if (desc) {
            roomText.dataset.roomDesc = desc;
            roomText.style.cursor = 'help';
            roomText.addEventListener('mouseenter', () => showRoomTooltip(roomText, desc));
            roomText.addEventListener('mouseleave', hideRoomTooltip);
          }
        }
      } else {
        roomEl?.remove();
      }

      if (item.lecturer && lecturerEl) {
        const lecturerText = lecturerEl.querySelector(".cd-tkb-meta-text");
        if (lecturerText) lecturerText.textContent = item.lecturer;
      } else {
        lecturerEl?.remove();
      }

      if (contactBtn) {
        const lecturerEmail = String(item.lecturerEmail || "").trim();
        let feedbackTimer = null;

        contactBtn.title = lecturerEmail
          ? `Gửi email đến ${lecturerEmail}`
          : "Chưa có thông tin email giảng viên";

        contactBtn.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (lecturerEmail) {
            const subject = encodeURIComponent(
              `[${item.classCode || item.subjectName}] `,
            );
            const mailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(lecturerEmail)}&su=${subject}`;
            if (typeof window.__openInWebview === "function") {
              window.__openInWebview(mailUrl, "Gmail");
            } else {
              window.open(mailUrl, "_blank", "noopener");
            }
            return;
          }

          contactBtn.classList.remove("is-feedback");
          void contactBtn.offsetWidth;
          contactBtn.classList.add("is-feedback");
          if (feedbackTimer) clearTimeout(feedbackTimer);
          feedbackTimer = setTimeout(() => {
            contactBtn.classList.remove("is-feedback");
          }, 900);
        });
      }

      if (!item.room || (!item.lecturer && !lecturerColEl)) {
        dividerEl?.remove();
      }

      if (bodyEl && !item.room && !item.lecturer) {
        bodyEl.remove();
      }

      listEl.appendChild(fragment);
    });

    const calibrateLeftSlideDistances = () => {
      if (!animateFromLeft) return;
      const hostRect = hostEl.getBoundingClientRect();
      const cardEls = Array.from(listEl.querySelectorAll("li.cd-tkb-tl-item"));
      cardEls.forEach((li) => {
        const rect = li.getBoundingClientRect();
        const distToLeft = Math.round(
          Math.min(340, Math.max(120, rect.left - hostRect.left + 72)),
        );
        li.style.setProperty("--tl-slide-from", `-${distToLeft}px`);
      });
      const totalAnimMs = 520 + Math.max(0, cardEls.length - 1) * 75;
      setTimeout(() => {
        listEl.classList.remove("is-reveal-enter");
        cardEls.forEach((li) => {
          li.style.removeProperty("--tl-slide-from");
          li.style.removeProperty("--tl-enter-idx");
        });
      }, totalAnimMs);
    };

    const pulseCancelledCards = () => {
      listEl
        .querySelectorAll('li.cd-tkb-tl-item[data-tkb-cancelled="1"] .cd-tkb-tl-card')
        .forEach((card) => {
          card.classList.remove("is-pulse-focus");
          void card.offsetWidth;
          card.classList.add("is-pulse-focus");
        });
    };

    const isSlider = items.length > 3;
    if (!isSlider) {
      hostEl.appendChild(listEl);
      calibrateLeftSlideDistances();
      startScheduleStatusTicker();
      return {
        focusCancelled: () => pulseCancelledCards(),
      };
    }

    listEl.classList.add("is-slider");
    const sliderEl = document.createElement("div");
    sliderEl.className = "cd-tkb-slider";
    sliderEl.setAttribute("tabindex", "0");
    sliderEl.setAttribute("role", "region");
    sliderEl.setAttribute(
      "aria-label",
      isTomorrow ? "Lịch học ngày mai" : "Lịch học hôm nay",
    );

    const viewportEl = document.createElement("div");
    viewportEl.className = "cd-tkb-slider-viewport";
    const peekEl = document.createElement("div");
    peekEl.className = "cd-tkb-slider-peek";
    peekEl.appendChild(listEl);
    viewportEl.appendChild(peekEl);
    sliderEl.appendChild(viewportEl);
    hostEl.appendChild(sliderEl);

    calibrateLeftSlideDistances();
    startScheduleStatusTicker();

    const visibleCount = 3;
    const maxIndex = items.length - visibleCount;
    const slides = Array.from(listEl.querySelectorAll("li.cd-tkb-tl-item"));

    let focusIdx = isTomorrow
      ? 0
      : slides.findIndex((li) => li.dataset.tkbStatus === "ongoing");
    if (focusIdx < 0) {
      focusIdx = slides.findIndex((li) => li.dataset.tkbStatus === "upcoming");
    }
    if (focusIdx < 0) focusIdx = 0;

    let activeIndex = Math.max(0, Math.min(maxIndex, focusIdx));

    const footerEl = document.createElement("div");
    footerEl.className = "cd-tkb-slider-footer";

    const dotsEl = document.createElement("div");
    dotsEl.className = "cd-tkb-slider-dots";
    dotsEl.setAttribute("role", "tablist");

    const hintEl = document.createElement("span");
    hintEl.className = "cd-tkb-slider-hint";
    hintEl.textContent = "Kéo hoặc cuộn để xem thêm";
    const hintArrow = window.__createLucideIcon?.("arrow-right", {
      width: 13,
      height: 13,
      "stroke-width": 2,
      class: "cd-tkb-slider-hint-arrow",
    });
    if (hintArrow) hintEl.appendChild(hintArrow);

    const dotButtons = Array.from({ length: maxIndex + 1 }, (_, idx) => {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = "cd-tkb-slider-dot";
      dot.setAttribute("role", "tab");
      dot.setAttribute(
        "aria-label",
        `Hiển thị môn ${idx + 1} đến ${idx + visibleCount} trên ${items.length}`,
      );
      dot.addEventListener("click", () => goToSlide(idx));
      dotsEl.appendChild(dot);
      return dot;
    });

    const stepPct = 100 / visibleCount;
    const goToSlide = (idx) => {
      activeIndex = Math.max(0, Math.min(maxIndex, idx));
      listEl.style.transform = `translateX(${-activeIndex * stepPct}%)`;
      sliderEl.classList.toggle("can-prev", activeIndex > 0);
      sliderEl.classList.toggle("can-next", activeIndex < maxIndex);
      if (
        (activeIndex === 0 && sliderEl.dataset.edgeHover === "left") ||
        (activeIndex === maxIndex && sliderEl.dataset.edgeHover === "right")
      ) {
        delete sliderEl.dataset.edgeHover;
      }
      dotButtons.forEach((d, i) => {
        const active = i === activeIndex;
        d.classList.toggle("is-active", active);
        d.setAttribute("aria-selected", active ? "true" : "false");
      });
    };

    sliderEl.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        goToSlide(activeIndex - 1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        goToSlide(activeIndex + 1);
      }
    });

    // Edge hover peek: gently oscillate cards in opposite direction to signal draggability
    const EDGE_ZONE_PX = 64;
    const clearEdgeHover = () => {
      delete sliderEl.dataset.edgeHover;
    };

    // Pointer drag + rubber-band resistance at ends
    let dragStartX = null;
    let dragPointerId = null;
    let dragging = false;
    let dragCaptured = false;

    viewportEl.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      if (e.target instanceof Element && e.target.closest("button")) return;
      dragStartX = e.clientX;
      dragPointerId = e.pointerId;
      dragging = true;
      dragCaptured = false;
      clearEdgeHover();
      viewportEl.classList.add("is-dragging");
      listEl.classList.add("is-dragging");
    });

    viewportEl.addEventListener("pointermove", (e) => {
      if (!dragging || dragStartX === null) {
        const rect = viewportEl.getBoundingClientRect();
        const x = e.clientX - rect.left;
        if (x <= EDGE_ZONE_PX && activeIndex > 0) {
          sliderEl.dataset.edgeHover = "left";
        } else if (x >= rect.width - EDGE_ZONE_PX && activeIndex < maxIndex) {
          sliderEl.dataset.edgeHover = "right";
        } else {
          clearEdgeHover();
        }
        return;
      }

      const rawDx = e.clientX - dragStartX;
      if (!dragCaptured && Math.abs(rawDx) > 4 && dragPointerId !== null) {
        dragCaptured = true;
        try {
          viewportEl.setPointerCapture(dragPointerId);
        } catch {}
      }
      const atStart = activeIndex === 0 && rawDx > 0;
      const atEnd = activeIndex === maxIndex && rawDx < 0;
      const dx = atStart || atEnd ? rawDx * 0.25 : rawDx;
      listEl.style.transform = `translateX(calc(${-activeIndex * stepPct}% + ${dx}px))`;
    });

    const finishDrag = (e) => {
      if (!dragging) return;
      dragging = false;
      if (dragCaptured && dragPointerId !== null) {
        try {
          viewportEl.releasePointerCapture(dragPointerId);
        } catch {}
      }
      dragCaptured = false;
      dragPointerId = null;
      viewportEl.classList.remove("is-dragging");
      listEl.classList.remove("is-dragging");
      const dx = dragStartX !== null ? e.clientX - dragStartX : 0;
      dragStartX = null;
      if (dx < -48 && activeIndex < maxIndex) goToSlide(activeIndex + 1);
      else if (dx > 48 && activeIndex > 0) goToSlide(activeIndex - 1);
      else goToSlide(activeIndex);
    };
    viewportEl.addEventListener("pointerup", finishDrag);
    viewportEl.addEventListener("pointercancel", finishDrag);
    viewportEl.addEventListener("pointerleave", () => {
      clearEdgeHover();
    });

    // Mouse wheel / trackpad horizontal & vertical scroll support
    let wheelDeltaAccum = 0;
    let wheelLockedUntil = 0;
    viewportEl.addEventListener(
      "wheel",
      (e) => {
        const delta =
          Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        if (!delta) return;

        const dir = delta > 0 ? 1 : -1;
        const canMove =
          (dir > 0 && activeIndex < maxIndex) || (dir < 0 && activeIndex > 0);
        if (!canMove) return;

        e.preventDefault();
        const now = Date.now();
        if (now < wheelLockedUntil) return;

        wheelDeltaAccum += delta;
        if (Math.abs(wheelDeltaAccum) >= 35) {
          goToSlide(activeIndex + dir);
          wheelDeltaAccum = 0;
          wheelLockedUntil = now + 280;
        }
      },
      { passive: false },
    );

    footerEl.append(dotsEl, hintEl);
    sliderEl.append(footerEl);
    goToSlide(activeIndex);

    return {
      focusCancelled: () => {
        const firstCancelledIdx = slides.findIndex(
          (li) => li.dataset.tkbCancelled === "1",
        );
        if (firstCancelledIdx >= 0) {
          goToSlide(Math.min(maxIndex, Math.max(0, firstCancelledIdx)));
        }
        pulseCancelledCards();
      },
    };
  };

  const renderTodayScheduleFromApi = (
    payload,
    dayOffset = window.__uitScheduleDayOffset || 0,
  ) => {
    const container = document.getElementById("cd-schedule-content");
    const itemTemplate = document.getElementById("cd-tkb-item-template");
    if (!container) return;

    const isTomorrow = dayOffset === 1;
    const normalizedOffset = isTomorrow ? 1 : 0;
    const hasConfirmedPayload = Boolean(payload && Array.isArray(payload.tiets));
    const targetDate = getScheduleTargetDate(dayOffset);
    const { activeItems, cancelledItems } = buildTodayScheduleData(
      payload,
      targetDate,
    );

    syncCancelledNoticeDropdown(cancelledItems, { isTomorrow });

    if (cancelledItems.length > 0 && hasConfirmedPayload) {
      scanUpcomingWeeksForMakeup(cancelledItems, targetDate, payload);
    }

    // Ngày không có lịch học hoạt động (bao gồm cả trường hợp tất cả lớp trong ngày đều nghỉ)
    if (activeItems.length === 0 || !itemTemplate) {
      renderNoScheduleState(container, isTomorrow);
      if (activeItems.length === 0 && hasConfirmedPayload) {
        window.__notifyTrangChuScheduleState?.({
          hasClasses: false,
          dayOffset: normalizedOffset,
          confirmed: true,
        });
      }
      startScheduleStatusTicker();
      return;
    }

    // Ngày có lớp học hoạt động bình thường
    window.__notifyTrangChuScheduleState?.({
      hasClasses: true,
      dayOffset: normalizedOffset,
      confirmed: true,
    });

    container.replaceChildren();
    mountScheduleTimelineList(container, activeItems, {
      isTomorrow,
      animateFromLeft: false,
    });
  };

  window.__clearTkbCache = () => {
    window.__uitTkbCache = null;
    window.__uitTkbInFlight = null;
    window.__uitTkbNextWeekCache = null;
    if (window.__uitMakeupWeekPayloads instanceof Map) {
      window.__uitMakeupWeekPayloads.clear();
    }
    resetCancelledRevealState();
    try {
      sessionStorage.removeItem("uit_tkb_cache");
      sessionStorage.removeItem("uit_tkb_dang_ky_cache");
    } catch {}
  };

  window.__clearTkbDangKyCache = window.__clearTkbCache;

  const extractSemesterParamsFromNextFlight = () => {
    if (!Array.isArray(window.__next_f)) return null;
    const flightText = window.__next_f
      .map((entry) =>
        Array.isArray(entry) && typeof entry[1] === "string" ? entry[1] : "",
      )
      .join("\n");
    if (!flightText) return null;

    const yearIdMatch = flightText.match(/"yearId"\s*:\s*(\d+)/);
    const namHocMatch = flightText.match(/"namHoc"\s*:\s*(\d{4})/);
    const hocKyMatch = flightText.match(/"hocKy"\s*:\s*([123])/);
    if (!yearIdMatch || !namHocMatch || !hocKyMatch) return null;

    return {
      hocKy: hocKyMatch[1],
      namHoc: namHocMatch[1],
      yearId: yearIdMatch[1],
    };
  };

  const deriveDefaultSemesterParams = (now = new Date()) => {
    const year = now.getFullYear();
    const month = now.getMonth() + 1;
    const namHoc = month === 1 ? year - 1 : year;
    const hocKy = month >= 9 || month === 1 ? 1 : month <= 6 ? 2 : 3;
    const yearId = namHoc - 1979;
    return {
      hocKy: String(hocKy),
      namHoc: String(namHoc),
      yearId: String(yearId),
    };
  };

  const resolveTkbSemesterParams = (now = new Date()) => {
    const maxAgeMs = 21 * 86400000;
    const candidates = [window.__uitTkbSemesterParams];
    try {
      const raw = localStorage.getItem("uit_tkb_semester_params");
      if (raw) candidates.push(JSON.parse(raw));
    } catch {}

    for (const item of candidates) {
      if (
        item &&
        item.hocKy &&
        item.namHoc &&
        item.yearId &&
        (!item.savedAt || Date.now() - item.savedAt < maxAgeMs)
      ) {
        return {
          hocKy: String(item.hocKy),
          namHoc: String(item.namHoc),
          yearId: String(item.yearId),
        };
      }
    }

    const fromFlight = extractSemesterParamsFromNextFlight();
    if (fromFlight) return fromFlight;

    return deriveDefaultSemesterParams(now);
  };

  const requestTkbPayload = async ({ hocKy, namHoc, yearId, startDate }) => {
    const url = new URL("https://portal.uit.edu.vn/api/sinh-vien/tkb");
    url.searchParams.set("hocKy", String(hocKy));
    url.searchParams.set("namHoc", String(namHoc));
    url.searchParams.set("yearId", String(yearId));
    url.searchParams.set("startDate", String(startDate));

    const res = await fetch(url.toString(), {
      method: "GET",
      credentials: "include",
      headers: {
        Accept: "application/json",
      },
    });

    let data = null;
    try {
      data = await res.json();
    } catch {}

    if (!res.ok) {
      const err = new Error(data?.error || `HTTP ${res.status}`);
      err.code = data?.error || "";
      throw err;
    }

    if (!data || !Array.isArray(data.tiets)) {
      throw new Error("Invalid TKB payload");
    }

    if (!data._requestedStartDate) {
      data._requestedStartDate = startDate;
    }

    const semParams = {
      hocKy: String(hocKy),
      namHoc: String(namHoc),
      yearId: String(yearId),
      savedAt: Date.now(),
    };
    window.__uitTkbSemesterParams = semParams;
    window.__uitTkbCache = data;
    try {
      localStorage.setItem(
        "uit_tkb_semester_params",
        JSON.stringify(semParams),
      );
      sessionStorage.setItem("uit_tkb_cache", JSON.stringify(data));
    } catch {}

    return data;
  };

  const fetchTkb = (forceRefresh = false) => {
    if (window.__uitTkbInFlight) return window.__uitTkbInFlight;
    const now = new Date();
    if (!forceRefresh && isCachedTkbFreshForDate(window.__uitTkbCache, now)) {
      return Promise.resolve(window.__uitTkbCache);
    }

    const startDate = getWeekStartYmd(now);
    const primary = resolveTkbSemesterParams(now);

    const task = (async () => {
      try {
        return await requestTkbPayload({ ...primary, startDate });
      } catch (err) {
        if (err?.code === "invalid_hocKy") {
          window.__uitTkbSemesterParams = null;
          try {
            localStorage.removeItem("uit_tkb_semester_params");
          } catch {}

          const fallback = deriveDefaultSemesterParams(now);
          const candidateHocKys = [fallback.hocKy, "1", "2", "3"].filter(
            (hk, idx, arr) => hk !== primary.hocKy && arr.indexOf(hk) === idx,
          );

          for (const altHocKy of candidateHocKys) {
            try {
              return await requestTkbPayload({
                hocKy: altHocKy,
                namHoc: fallback.namHoc,
                yearId: fallback.yearId,
                startDate,
              });
            } catch {}
          }
        }
        throw err;
      }
    })().finally(() => {
      window.__uitTkbInFlight = null;
    });

    window.__uitTkbInFlight = task;
    return task;
  };

  window.__onNativeTkbFetched = (data) => {
    if (window.__uitTkbInFlight) return;
    if (!data || !Array.isArray(data.tiets)) return;
    if (!isCachedTkbFreshForDate(data, new Date())) return;
    if (!document.getElementById("cd-schedule-content")) return;
    resetCancelledRevealState();
    window.__uitTkbCurrentPayload = data;
    renderTodayScheduleFromApi(data, window.__uitScheduleDayOffset || 0);
    window.__trangChuPopulated = true;
    window.__scheduleBootCurtainCheck?.();
  };

  const FALLBACK_SHORTCUTS = [
    {
      id: "uit-portal",
      name: "Cổng thông tin",
      url: "https://portal.uit.edu.vn",
      icon: "shortcut-portal.png",
      iconSrc: "",
    },
    {
      id: "uit-drl",
      name: "Điểm rèn luyện",
      url: "https://drl.uit.edu.vn",
      icon: "shortcut-drl.png",
      iconSrc: "",
    },
    {
      id: "uit-dkhp",
      name: "Đăng ký học phần",
      url: "https://dkhp.uit.edu.vn",
      icon: "shortcut-dkhp.png",
      iconSrc: "",
    },
    {
      id: "uit-wecode",
      name: "Website chính thức",
      url: "https://uit.edu.vn",
      icon: "shortcut-uit.png",
      iconSrc: "",
    },
    {
      id: "uit-moodle",
      name: "Moodle",
      url: "https://courses.uit.edu.vn",
      icon: "shortcut-moodle.png",
      iconSrc: "",
    },
    {
      id: "uit-forum",
      name: "Forum",
      url: "https://forum.uit.edu.vn",
      icon: "shortcut-forum.png",
      iconSrc: "",
    },
  ];

  const createFallbackShortcutIcon = () =>
    window.__createLucideIcon?.("globe", {
      width: 24,
      height: 24,
      "stroke-width": 2,
      class: "cd-shortcut-fallback-svg",
    }) || document.createElement("span");

  window.__injectMockSchedule = (tiets) => {
    const payload = { tiets };
    window.__uitTkbCurrentPayload = payload;
    window.__uitTkbCache = payload;
    renderTodayScheduleFromApi(payload, window.__uitScheduleDayOffset || 0);
  };

  const renderWebShortcuts = () => {
    const container = document.getElementById("cd-shortcuts-content");
    const template = document.getElementById("cd-shortcut-item-template");
    if (!container || !template) return;

    const shortcuts =
      Array.isArray(window.__UIT_WEB_SHORTCUTS__) &&
      window.__UIT_WEB_SHORTCUTS__.length > 0
        ? window.__UIT_WEB_SHORTCUTS__
        : FALLBACK_SHORTCUTS;

    container.replaceChildren();

    shortcuts.forEach((item) => {
      if (!item || !item.url) return;

      const fragment = template.content.cloneNode(true);
      const link = fragment.querySelector(".cd-shortcut-item");
      const iconBox = fragment.querySelector(".cd-shortcut-icon-box");
      const img = fragment.querySelector(".cd-shortcut-icon");
      const fallbackSvg = fragment.querySelector(".cd-shortcut-fallback-svg");
      const nameEl = fragment.querySelector(".cd-shortcut-name");

      if (!link) return;
      fallbackSvg?.remove();
      link.href = item.url;
      if (item.id) link.dataset.shortcutId = item.id;
      link.title = `${item.name || item.url} (${item.url})`;
      if (nameEl) nameEl.textContent = item.name || item.url;

      if (item.iconSrc && img) {
        img.src = item.iconSrc;
        img.addEventListener(
          "error",
          () => {
            img.remove();
            iconBox?.appendChild(createFallbackShortcutIcon());
          },
          { once: true },
        );
      } else {
        img?.remove();
        iconBox?.appendChild(createFallbackShortcutIcon());
      }

      link.addEventListener("click", (e) => {
        if (window.__openInWebview) {
          try {
            const parsed = new URL(item.url);
            const isNative =
              parsed.hostname === "sso.uit.edu.vn" ||
              (parsed.hostname === "portal.uit.edu.vn" &&
                (parsed.pathname.startsWith("/trang-chu") ||
                  parsed.pathname.startsWith("/sinh-vien") ||
                  parsed.pathname.startsWith("/login") ||
                  parsed.pathname.startsWith("/api/auth")));
            if (!isNative) {
              e.preventDefault();
              window.__openInWebview(item.url, item.name || item.url);
            }
          } catch {}
        }
      });

      container.appendChild(fragment);
    });
  };

  window.__renderTrangChuView = () => {
    window.__trangChuPopulated = false;

    const reactRightColumn = document.querySelector(
      "body > div.flex.min-h-screen > div.flex.min-w-0.flex-1",
    );
    if (!reactRightColumn || !window.__UIT_TRANG_CHU_HTML__) return;

    let customView = document.getElementById("cd-trang-chu-view");
    if (!customView) {
      customView = document.createElement("div");
      customView.id = "cd-trang-chu-view";
      reactRightColumn.appendChild(customView);
    }

    const populateFromDom = () => {
      const originalStats = document.querySelectorAll(
        'main#main-content section[aria-label="Chỉ số tổng quan"] > div',
      );
      if (originalStats.length === 0) return false;

      customView.innerHTML = window.__UIT_TRANG_CHU_HTML__;
      window.__hydrateLucideIcons?.(customView);

      if (window.__bindTrangChuControls) {
        window.__bindTrangChuControls();
      }
      window.__syncGradeLootboxButton?.();
      bindScheduleWidgetLink();
      bindCopyMssv();

      let gpaTichLuy = null;
      let gpaHocKyTruoc = null;
      let tcTichLuy = null;
      let diemRenLuyen = null;
      const fallbackStats = [];

      originalStats.forEach((statBlock) => {
        const title = (
          statBlock.querySelector("p.uppercase")?.textContent || "Chỉ số"
        ).trim();
        const value = (
          statBlock.querySelector(".text-2xl, .text-lg")?.textContent || "——"
        ).trim();
        const desc = (
          statBlock.querySelector(
            "p.text-xs.text-muted-foreground:not(.uppercase)",
          )?.textContent || ""
        ).trim();
        const progress = extractProgressPercent(statBlock, desc);
        const normTitle = normalizeText(title);

        if (
          normTitle.includes("dich vu dang xu ly") ||
          normTitle.includes("dich vu")
        ) {
          return;
        }

        const item = sanitizeStatItem({ title, value, desc, progress });

        if (normTitle.includes("gpa tich luy")) {
          gpaTichLuy = { ...item, title: "Điểm GPA tích lũy" };
        } else if (
          normTitle.includes("gpa hoc ky") ||
          normTitle.includes("gpa hk truoc")
        ) {
          gpaHocKyTruoc = { ...item, title: "Điểm GPA học kỳ" };
        } else if (
          normTitle.includes("tc tich luy") ||
          normTitle.includes("tin chi tich luy")
        ) {
          tcTichLuy = { ...item, title: "Số tín chỉ tích lũy" };
        } else if (normTitle.includes("diem ren luyen")) {
          diemRenLuyen = item;
        } else {
          fallbackStats.push(item);
        }
      });

      if (!gpaHocKyTruoc) {
        gpaHocKyTruoc = sanitizeStatItem({
          title: "Điểm GPA học kỳ",
          value: "——",
          desc: "Chưa có dữ liệu",
          progress: null,
        });
      }

      const userStats = [
        gpaTichLuy,
        gpaHocKyTruoc,
        tcTichLuy,
        diemRenLuyen,
      ].filter(Boolean);

      try {
        sessionStorage.setItem("uit_user_stats", JSON.stringify(userStats));
      } catch {}
      renderUserStats(userStats);

      const statGrid = document.getElementById("cd-stats-grid");
      const cardTemplate = document.getElementById("cd-stat-card-template");
      if (statGrid && cardTemplate && fallbackStats.length > 0) {
        fallbackStats.forEach((rawFallback) => {
          const { title, value, desc } = sanitizeStatItem(rawFallback);
          const fragment = cardTemplate.content.cloneNode(true);
          fragment.querySelector("h4").textContent = title;
          fragment.querySelector("h2").textContent = value;
          fragment.querySelector("p").textContent = desc;
          statGrid.appendChild(fragment);
        });
      }

      const extractWidgetContent = (titleSubstring, targetId) => {
        const heading = Array.from(
          document.querySelectorAll("main#main-content .font-heading"),
        ).find((h) => h.textContent.includes(titleSubstring));
        const section = heading ? heading.closest(".rounded-xl") : null;
        const target = document.getElementById(targetId);

        if (section && target) {
          section
            .querySelectorAll(":scope > div:not(:first-child)")
            .forEach((part) => target.appendChild(part.cloneNode(true)));
        }
      };

      const renderToken = (window.__uitTrangChuRenderToken || 0) + 1;
      window.__uitTrangChuRenderToken = renderToken;
      resetCancelledRevealState();

      const now = new Date();
      let cachedTkb = isCachedTkbFreshForDate(window.__uitTkbCache, now)
        ? window.__uitTkbCache
        : null;
      if (!cachedTkb) {
        try {
          const rawCachedTkb = sessionStorage.getItem("uit_tkb_cache");
          if (rawCachedTkb) {
            const parsedCachedTkb = JSON.parse(rawCachedTkb);
            if (isCachedTkbFreshForDate(parsedCachedTkb, now)) {
              cachedTkb = parsedCachedTkb;
              window.__uitTkbCache = parsedCachedTkb;
            }
          }
        } catch {}
      }

      const markTrangChuReady = () => {
        if (window.__uitTrangChuRenderToken !== renderToken) return;
        window.__trangChuPopulated = true;
        if (window.__scheduleBootCurtainCheck) {
          window.__scheduleBootCurtainCheck();
        }
      };

      if (cachedTkb) {
        window.__uitTkbCurrentPayload = cachedTkb;
        renderTodayScheduleFromApi(cachedTkb, window.__uitScheduleDayOffset || 0);
        markTrangChuReady();
      } else {
        const scheduleEl = document.getElementById("cd-schedule-content");
        if (scheduleEl) {
          renderScheduleEmptyMessage(scheduleEl, "Đang tải thời khóa biểu...");
        }
        startScheduleStatusTicker();
      }

      fetchTkb()
        .then((freshTkb) => {
          if (window.__uitTrangChuRenderToken !== renderToken) return;
          window.__uitTkbCurrentPayload = freshTkb;
          renderTodayScheduleFromApi(
            freshTkb,
            window.__uitScheduleDayOffset || 0,
          );
          markTrangChuReady();
        })
        .catch(() => {
          if (window.__uitTrangChuRenderToken !== renderToken) return;
          if (!cachedTkb) {
            const scheduleEl = document.getElementById("cd-schedule-content");
            if (scheduleEl) scheduleEl.replaceChildren();
            extractWidgetContent("Thời khóa biểu", "cd-schedule-content");
            if (
              scheduleEl &&
              normalizeText(scheduleEl.textContent).includes("khong co lich hoc")
            ) {
              window.__notifyTrangChuScheduleState?.({
                hasClasses: false,
                dayOffset: window.__uitScheduleDayOffset || 0,
                confirmed: true,
              });
            }
            startScheduleStatusTicker();
          }
          markTrangChuReady();
        });

      return true;
    };

    if (!populateFromDom()) {
      const targetNode = document.body || document.documentElement;
      const observer = new MutationObserver(() => {
        if (populateFromDom()) observer.disconnect();
      });
      observer.observe(targetNode, { childList: true, subtree: true });
    }
  };

  if (window.__updateCustomRouteState) {
    window.__updateCustomRouteState();
  }
})();
