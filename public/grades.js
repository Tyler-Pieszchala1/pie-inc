(function () {
  const STORAGE_KEY = "pie-grades-v2";
  const LEGACY_KEY = "pie-grades";

  const PRESETS = [
    { type: "attendance", label: "Attendance" },
    { type: "homework", label: "Homework" },
    { type: "quizzes", label: "Quiz" },
    { type: "exams", label: "Exam" },
    { type: "projects", label: "Project" },
    { type: "custom", label: "Custom" },
  ];

  const TYPE_ALIASES = {
    attendance: "attendance",
    homework: "homework",
    quiz: "quizzes",
    quizzes: "quizzes",
    exam: "exams",
    exams: "exams",
    project: "projects",
    projects: "projects",
    custom: "custom",
  };

  const PLURAL_DEFAULT_NAMES = {
    Quizzes: "Quiz",
    Projects: "Project",
    Exams: "Exam",
  };

  const courseSelect = document.querySelector("#grades-course-select");
  const courseAdd = document.querySelector("#grades-course-add");
  const courseRemove = document.querySelector("#grades-course-remove");
  const courseNameEl = document.querySelector("#grades-course-name");
  const catAdd = document.querySelector("#grades-cat-add");
  const setupEl = document.querySelector("#grades-setup");
  const categoriesEl = document.querySelector("#grades-categories");
  const weightNote = document.querySelector("#grades-weight-note");
  const currentEl = document.querySelector("#grades-current");
  const currentNote = document.querySelector("#grades-current-note");
  const neededEl = document.querySelector("#grades-needed");
  const neededNote = document.querySelector("#grades-needed-note");
  const remainingEl = document.querySelector("#grades-remaining");
  const goalEl = document.querySelector("#grades-goal");
  const courseFields = document.querySelector("#grades-course-fields");
  const whatIfPanel = document.querySelector("#grades-whatif");
  const whatIfList = document.querySelector("#grades-whatif-list");
  const whatIfHint = document.querySelector("#grades-whatif-hint");
  const neededCheck = document.querySelector("#grades-needed-check");
  const neededEyebrow = document.querySelector("#grades-needed-eyebrow");
  const scoreModeBar = document.querySelector("#grades-score-mode");
  const scoresHint = document.querySelector("#grades-scores-hint");
  const exportOpen = document.querySelector("#grades-export-open");
  const exportDialog = document.querySelector("#grades-export");
  const exportClose = document.querySelector("#grades-export-close");
  const exportCancel = document.querySelector("#grades-export-cancel");
  const exportAll = document.querySelector("#grades-export-all");
  const exportNone = document.querySelector("#grades-export-none");
  const exportList = document.querySelector("#grades-export-list");
  const exportNote = document.querySelector("#grades-export-note");
  const exportDownload = document.querySelector("#grades-export-download");
  const removeCourseDialog = document.querySelector("#grades-remove-course");
  const removeCourseName = document.querySelector("#grades-remove-course-name");
  const removeCourseConfirm = document.querySelector("#grades-remove-course-confirm");
  const removeCourseCancel = document.querySelector("#grades-remove-course-cancel");
  const removeCourseClose = document.querySelector("#grades-remove-course-close");
  const undoEl = document.querySelector("#grades-undo");
  const undoMsg = document.querySelector("#grades-undo-msg");
  const undoAction = document.querySelector("#grades-undo-action");
  const undoLast = document.querySelector("#grades-undo-last");
  const folderAdd = document.querySelector("#grades-folder-add");
  const folderListEl = document.querySelector("#grades-folder-list");
  const courseFolderEl = document.querySelector("#grades-course-folder");
  const phoneCurrentEl = document.querySelector("#grades-phone-current");
  const phoneCurrentNote = document.querySelector("#grades-phone-current-note");
  const phoneNeededEl = document.querySelector("#grades-phone-needed");
  const phoneNeededEyebrow = document.querySelector("#grades-phone-needed-eyebrow");
  const UNDO_MS = 8000;
  const UNDO_STORE_KEY = "pie-grades-undo-v1";
  const UNDO_HISTORY_MAX = 8;
  let pendingUndo = null;
  let undoHistory = [];
  let loadedFromRealSave = false;
  let blockDefaultOverwrite = false;
  const deletedCourseIds = new Set();

  function uid() {
    return `g-${Math.random().toString(36).slice(2, 9)}`;
  }

  function sanitizeDecimalInput(value) {
    let text = String(value ?? "").replace(/[^\d.]/g, "");
    const dot = text.indexOf(".");
    if (dot !== -1) {
      text = text.slice(0, dot + 1) + text.slice(dot + 1).replace(/\./g, "");
    }
    return text;
  }

  function num(value) {
    if (value === "" || value == null) return null;
    const raw = String(value).trim();
    if (raw === "" || raw === "." || raw === "-" || raw === "-.") return null;
    if (!/^-?\d*\.?\d*$/.test(raw) || !/\d/.test(raw)) return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  }

  function formatGrade(value) {
    if (!Number.isFinite(value)) return "—";
    const rounded = Math.round(value * 100) / 100;
    return `${rounded % 1 === 0 ? rounded.toFixed(0) : rounded.toFixed(2)}%`;
  }

  function canonicalType(type) {
    const key = String(type || "homework");
    return TYPE_ALIASES[key] || (PRESETS.some((preset) => preset.type === key) ? key : "custom");
  }

  function presetLabel(type) {
    return PRESETS.find((p) => p.type === canonicalType(type))?.label || "Custom";
  }

  function migratePluralDefaultName(name) {
    const trimmed = String(name ?? "").trim();
    return PLURAL_DEFAULT_NAMES[trimmed] || name;
  }

  function migratePluralItemName(name) {
    const label = String(name ?? "");
    const match = label.match(/^(Quizzes|Projects|Exams) (\d+)$/);
    if (!match) return label;
    return `${PLURAL_DEFAULT_NAMES[match[1]]} ${match[2]}`;
  }

  // Short stems from older builds; treated as auto-generated when cascading renames.
  const LEGACY_AUTO_STEMS = [
    "Day",
    "HW",
    "Homework",
    "Quiz",
    "Quizzes",
    "Exam",
    "Exams",
    "Project",
    "Projects",
    "Item",
    "Attendance",
    "Custom",
  ];

  function categoryNameStem(category) {
    const trimmed = String(category?.name ?? "").trim();
    if (trimmed) return trimmed;
    if (category?.type === "custom") return "Item";
    return presetLabel(category?.type || "custom");
  }

  function examNameParts(sectionName) {
    const trimmed = String(sectionName ?? "").trim() || "Exam";
    const match = trimmed.match(/^(.*\S)\s+(\d+)$/);
    if (match) return { stem: match[1], start: Number(match[2]) };
    return { stem: trimmed, start: 1 };
  }

  function defaultItemName(stemOrCategory, index, type) {
    const category = typeof stemOrCategory === "string" ? null : stemOrCategory;
    const stem =
      typeof stemOrCategory === "string" ? stemOrCategory : categoryNameStem(stemOrCategory);
    const itemType = type || category?.type;
    if (itemType === "exams") {
      const parts = examNameParts(stem);
      return `${parts.stem} ${parts.start + index}`;
    }
    return `${stem || "Item"} ${index + 1}`;
  }

  function autoNameStems(category, previousName) {
    const stems = new Set(LEGACY_AUTO_STEMS);
    const add = (value) => {
      const trimmed = String(value ?? "").trim();
      if (trimmed) stems.add(trimmed);
    };
    add(previousName);
    add(category?.name);
    add(presetLabel(category?.type));
    return stems;
  }

  function isAutoItemName(name, index, stems, type) {
    const label = String(name ?? "");
    for (const stem of stems) {
      if (type === "exams") {
        const parts = examNameParts(stem);
        if (label === `${parts.stem} ${parts.start + index}`) return true;
        if (label === `${stem} ${index + 1}`) return true;
      } else if (label === `${stem} ${index + 1}`) {
        return true;
      }
    }
    return false;
  }

  function syncAutoItemNames(category, previousName) {
    const nextStem = categoryNameStem(category);
    const stems = autoNameStems(category, previousName);
    let changed = false;
    category.items.forEach((item, index) => {
      if (!isAutoItemName(item.name, index, stems, category?.type)) return;
      const next = defaultItemName(nextStem, index, category?.type);
      if (item.name !== next) {
        item.name = next;
        changed = true;
      }
    });
    return changed;
  }

  function refreshItemNameFields(category) {
    const label = category.name.trim() || "Untitled";
    category.items.forEach((item, index) => {
      const row = categoriesEl.querySelector(`[data-item-id="${CSS.escape(item.id)}"]`);
      if (!row) return;
      const nameInput = row.querySelector('input[data-field="name"]');
      if (nameInput && document.activeElement !== nameInput) {
        nameInput.value = item.name;
      }
      row.querySelectorAll("input[data-field], button").forEach((el) => {
        const field = el.getAttribute("data-field");
        if (field === "name") {
          el.setAttribute("aria-label", `${label} item ${index + 1} name`);
        } else if (field === "earned") {
          el.setAttribute("aria-label", `${label} item ${index + 1} points earned`);
        } else if (field === "possible") {
          el.setAttribute("aria-label", `${label} item ${index + 1} points possible`);
        } else if (field === "score") {
          el.setAttribute("aria-label", `${label} item ${index + 1} score`);
        } else if (el.classList.contains("grade-exempt")) {
          el.setAttribute(
            "aria-label",
            item.exempt
              ? `Include ${item.name || "item"} in the grade again`
              : `Exempt ${item.name || "item"} so it is not a 0 or 100`
          );
        } else if (el.classList.contains("grade-remove")) {
          el.setAttribute("aria-label", `Remove ${item.name.trim() || "assignment"}`);
        }
      });
    });
  }

  function makeItems(category, count, existing) {
    const n = Math.max(1, Math.min(40, Math.round(count) || 1));
    const prior = Array.isArray(existing) ? existing : [];
    const items = [];
    for (let i = 0; i < n; i += 1) {
      const prev = prior[i];
      items.push(
        prev
          ? {
              id: prev.id || uid(),
              name: String(prev.name || defaultItemName(category, i)),
              score: prev.score == null ? "" : String(prev.score),
              earned: prev.earned == null ? "" : String(prev.earned),
              possible: prev.possible == null ? "" : String(prev.possible),
              exempt: Boolean(prev.exempt),
            }
          : {
              id: uid(),
              name: defaultItemName(category, i),
              score: "",
              earned: "",
              possible: "",
              exempt: false,
            }
      );
    }
    return items;
  }

  function makeCategory(partial) {
    const type = canonicalType(partial?.type || "homework");
    const count = num(partial?.count) ?? (partial?.items?.length || 5);
    let name = partial?.name != null ? String(partial.name) : presetLabel(type);
    name = migratePluralDefaultName(name);
    if ((type === "exams" || type === "quizzes" || type === "projects") && String(name).trim() === "") {
      name = presetLabel(type);
    }
    const items = Array.isArray(partial?.items)
      ? partial.items.map((item) =>
          item && typeof item === "object"
            ? { ...item, name: migratePluralItemName(item.name) }
            : item
        )
      : partial?.items;
    return {
      id: partial?.id || uid(),
      type,
      name,
      weight: String(partial?.weight ?? "20"),
      dropLowest: String(partial?.dropLowest ?? "0"),
      count: String(count),
      items: makeItems({ type, name }, count, items),
    };
  }

  function normalizeTag(value) {
    return String(value ?? "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 24);
  }

  function normalizeTags(raw) {
    const tags = [];
    const seen = new Set();
    (Array.isArray(raw) ? raw : []).forEach((entry) => {
      const tag = normalizeTag(entry);
      const key = tag.toLowerCase();
      if (!tag || seen.has(key)) return;
      seen.add(key);
      tags.push(tag);
    });
    return tags;
  }

  function normalizeFolders(raw) {
    const folders = [];
    const seen = new Set();
    (Array.isArray(raw) ? raw : []).forEach((entry) => {
      if (!entry || typeof entry !== "object") return;
      const id = entry.id ? String(entry.id) : uid();
      if (seen.has(id)) return;
      seen.add(id);
      folders.push({
        id,
        name: String(entry.name ?? "").trim() || "Folder",
        collapsed: Boolean(entry.collapsed),
      });
    });
    return folders;
  }

  function makeCourse(partial) {
    return {
      id: partial?.id || uid(),
      name: partial?.name != null ? String(partial.name) : "New course",
      goal: String(partial?.goal ?? "90"),
      scoreMode: partial?.scoreMode === "points" ? "points" : "percent",
      whatIfs: partial?.whatIfs && typeof partial.whatIfs === "object" ? partial.whatIfs : {},
      folderId: partial?.folderId ? String(partial.folderId) : null,
      tags: normalizeTags(partial?.tags),
      categories: Array.isArray(partial?.categories)
        ? partial.categories.map(makeCategory)
        : [
            makeCategory({ type: "homework", weight: "20", count: 5, dropLowest: "1" }),
            makeCategory({ type: "quizzes", weight: "15", count: 4, dropLowest: "1" }),
            makeCategory({
              type: "exams",
              weight: "65",
              count: 3,
              dropLowest: "0",
              items: [
                { id: uid(), name: "Exam 1", score: "", earned: "", possible: "" },
                { id: uid(), name: "Exam 2", score: "", earned: "", possible: "" },
                { id: uid(), name: "Final", score: "", earned: "", possible: "" },
              ],
            }),
          ],
    };
  }

  function itemPercent(item, mode) {
    if (mode === "points") {
      const earned = num(item.earned);
      const possible = num(item.possible);
      if (earned == null || possible == null || possible <= 0) return null;
      return (earned / possible) * 100;
    }
    return num(item.score);
  }

  function convertCourseMode(course, nextMode) {
    if (course.scoreMode === nextMode) return;
    course.categories.forEach((category) => {
      category.items.forEach((item) => {
        if (nextMode === "points") {
          const score = num(item.score);
          if (score != null) {
            item.earned = String(score);
            item.possible = item.possible || "100";
          } else if (!item.earned && !item.possible) {
            item.earned = "";
            item.possible = "";
          }
        } else {
          const percent = itemPercent(item, "points");
          item.score = percent == null ? "" : String(Math.round(percent * 100) / 100);
        }
      });
    });
    course.scoreMode = nextMode;
  }

  function blankState() {
    const course = makeCourse({
      name: "Default Class",
      goal: "90",
      categories: [
        makeCategory({
          type: "homework",
          weight: "20",
          count: 8,
          dropLowest: "2",
          items: [
            { id: uid(), name: "Homework 1", score: "95" },
            { id: uid(), name: "Homework 2", score: "88" },
            { id: uid(), name: "Homework 3", score: "72" },
            { id: uid(), name: "Homework 4", score: "91" },
            { id: uid(), name: "Homework 5", score: "86" },
            { id: uid(), name: "Homework 6", score: "" },
            { id: uid(), name: "Homework 7", score: "" },
            { id: uid(), name: "Homework 8", score: "" },
          ],
        }),
        makeCategory({
          type: "quizzes",
          weight: "15",
          count: 4,
          dropLowest: "1",
          items: [
            { id: uid(), name: "Quiz 1", score: "90" },
            { id: uid(), name: "Quiz 2", score: "78" },
            { id: uid(), name: "Quiz 3", score: "94" },
            { id: uid(), name: "Quiz 4", score: "" },
          ],
        }),
        makeCategory({
          type: "exams",
          weight: "65",
          count: 3,
          dropLowest: "0",
          items: [
            { id: uid(), name: "Exam 1", score: "84" },
            { id: uid(), name: "Exam 2", score: "" },
            { id: uid(), name: "Final", score: "" },
          ],
        }),
      ],
    });
    return { version: 2, activeCourseId: course.id, courses: [course], folders: [], tagFilter: "" };
  }

  function migrateLegacy(raw) {
    if (!raw || !Array.isArray(raw.rows) || !raw.rows.length) return null;
    const categories = raw.rows.map((row) =>
      makeCategory({
        type: "custom",
        name: row.name || "Score",
        weight: String(row.weight ?? "0"),
        count: 1,
        dropLowest: "0",
        items: [{ id: uid(), name: row.name || "Score", score: String(row.score ?? "") }],
      })
    );
    const finalW = num(raw.finalWeight);
    if (finalW != null && finalW > 0) {
      categories.push(
        makeCategory({
          type: "exams",
          name: "Final",
          weight: String(finalW),
          count: 1,
          dropLowest: "0",
          items: [{ id: uid(), name: "Final", score: "" }],
        })
      );
    }
    const course = makeCourse({
      name: "Imported course",
      goal: String(raw.goal ?? "90"),
      categories,
    });
    return { version: 2, activeCourseId: course.id, courses: [course], folders: [], tagFilter: "" };
  }

  function savedCourseList(saved) {
    if (!saved || !Array.isArray(saved.courses)) return null;
    const courses = saved.courses.filter((course) => course && typeof course === "object");
    return courses.length ? courses : null;
  }

  function readStorage(key) {
    try {
      return localStorage.getItem(key);
    } catch (error) {
      return null;
    }
  }

  function normalizeLoadedState(saved, coursePartials) {
    const folders = normalizeFolders(saved?.folders);
    const folderIds = new Set(folders.map((folder) => folder.id));
    const courses = coursePartials.map((partial) => {
      const course = makeCourse(partial);
      if (!course.folderId || !folderIds.has(course.folderId)) course.folderId = null;
      return course;
    });
    const tagFilter = normalizeTag(saved?.tagFilter);
    return {
      version: 2,
      activeCourseId: saved?.activeCourseId || courses[0].id,
      courses,
      folders,
      tagFilter,
    };
  }

  function loadState() {
    const rawV2 = readStorage(STORAGE_KEY);
    try {
      const saved = JSON.parse(rawV2 || "null");
      const courses = savedCourseList(saved);
      if (courses) {
        loadedFromRealSave = true;
        return normalizeLoadedState(saved, courses);
      }
    } catch (error) {
      if (rawV2) blockDefaultOverwrite = true;
    }
    try {
      const legacy = JSON.parse(readStorage(LEGACY_KEY) || "null");
      const migrated = migrateLegacy(legacy);
      if (migrated) {
        loadedFromRealSave = true;
        return normalizeLoadedState(migrated, migrated.courses);
      }
    } catch (error) {
      // Defaults stay in place only when no real save can be recovered.
    }
    if (rawV2) {
      try {
        const leftover = JSON.parse(rawV2);
        if (savedCourseList(leftover)) blockDefaultOverwrite = true;
      } catch (error) {
        blockDefaultOverwrite = true;
      }
    }
    return blankState();
  }

  let state = loadState();
  loadUndoHistory();
  let seenCourseIds = new Set();
  let courseBaseline = new Map();
  let painting = false;

  function activeCourse() {
    return state.courses.find((c) => c.id === state.activeCourseId) || state.courses[0];
  }

  function courseSnapshot(course) {
    return JSON.stringify(course);
  }

  function rememberSyncPoint() {
    seenCourseIds = new Set(state.courses.map((course) => course.id));
    courseBaseline = new Map(state.courses.map((course) => [course.id, courseSnapshot(course)]));
  }

  function courseChangedHere(course) {
    const previous = courseBaseline.get(course.id);
    return previous == null || previous !== courseSnapshot(course);
  }

  function adoptStoredCourse(partial, folderIds) {
    const course = makeCourse(partial);
    if (!course.folderId || !folderIds.has(course.folderId)) course.folderId = null;
    return course;
  }

  function mergeSavedCourses() {
    let saved = null;
    try {
      saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    } catch (error) {
      return false;
    }
    const courses = savedCourseList(saved);
    if (!courses) return false;
    let changed = false;
    if (!Array.isArray(state.folders)) state.folders = [];
    normalizeFolders(saved.folders).forEach((folder) => {
      if (state.folders.some((entry) => entry.id === folder.id)) return;
      state.folders.push(folder);
      changed = true;
    });
    const folderIds = new Set(state.folders.map((folder) => folder.id));
    const storedById = new Map();
    courses.forEach((partial) => {
      const id = partial?.id ? String(partial.id) : "";
      if (id) storedById.set(id, partial);
    });

    const kept = [];
    state.courses.forEach((course) => {
      if (storedById.has(course.id) || !seenCourseIds.has(course.id)) {
        kept.push(course);
        return;
      }
      // Another tab removed a course this tab had already loaded.
      changed = true;
    });
    state.courses = kept;

    storedById.forEach((partial, id) => {
      if (deletedCourseIds.has(id)) return;
      const index = state.courses.findIndex((course) => course.id === id);
      if (index === -1) {
        state.courses.push(adoptStoredCourse(partial, folderIds));
        changed = true;
        return;
      }
      if (courseChangedHere(state.courses[index])) return;
      const stored = adoptStoredCourse(partial, folderIds);
      if (courseSnapshot(state.courses[index]) === courseSnapshot(stored)) return;
      state.courses[index] = stored;
      changed = true;
    });

    if (!state.courses.length) return changed;
    if (!state.courses.some((course) => course.id === state.activeCourseId)) {
      state.activeCourseId = state.courses[0].id;
      changed = true;
    }
    return changed;
  }

  function save() {
    try {
      const existing = localStorage.getItem(STORAGE_KEY);
      if (existing && !loadedFromRealSave) {
        try {
          if (savedCourseList(JSON.parse(existing))) return false;
        } catch (error) {
          return false;
        }
      }
      if (blockDefaultOverwrite && existing) return false;
      const merged = mergeSavedCourses();
      const next = JSON.stringify(state);
      if (existing !== next) localStorage.setItem(STORAGE_KEY, next);
      loadedFromRealSave = true;
      blockDefaultOverwrite = false;
      rememberSyncPoint();
      if (merged && !painting) queueMicrotask(() => paint());
      return merged;
    } catch (error) {
      // The page still works for this visit if storage is blocked.
      return false;
    }
  }

  rememberSyncPoint();

  function cloneJson(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function cloneItem(item) {
    return {
      id: item?.id || uid(),
      name: String(item?.name ?? ""),
      score: item?.score == null ? "" : String(item.score),
      earned: item?.earned == null ? "" : String(item.earned),
      possible: item?.possible == null ? "" : String(item.possible),
      exempt: Boolean(item?.exempt),
    };
  }

  function hideUndoToast() {
    if (pendingUndo?.timer) clearTimeout(pendingUndo.timer);
    pendingUndo = null;
    if (undoEl) undoEl.hidden = true;
  }

  function lastUndoEntry() {
    return undoHistory.length ? undoHistory[undoHistory.length - 1] : null;
  }

  function syncUndoControl() {
    if (!undoLast) return;
    const last = lastUndoEntry();
    undoLast.disabled = !last;
    undoLast.setAttribute(
      "aria-label",
      last ? `Undo ${last.message}` : "Nothing to undo"
    );
  }

  function persistUndoHistory() {
    try {
      if (!undoHistory.length) {
        localStorage.removeItem(UNDO_STORE_KEY);
        return;
      }
      localStorage.setItem(
        UNDO_STORE_KEY,
        JSON.stringify({ version: 1, entries: undoHistory })
      );
    } catch (error) {
      // Lasting undo still works for this visit if the extra store is full or blocked.
    }
  }

  function normalizeUndoEntry(raw) {
    if (!raw || typeof raw !== "object") return null;
    const message = String(raw.message || "Removed an item");
    const id = raw.id ? String(raw.id) : uid();
    if (raw.kind === "assignment" && raw.courseId && raw.categoryId && raw.item && typeof raw.item === "object") {
      return {
        id,
        kind: "assignment",
        message,
        courseId: String(raw.courseId),
        categoryId: String(raw.categoryId),
        index: Math.max(0, Math.round(Number(raw.index) || 0)),
        item: cloneItem(raw.item),
      };
    }
    if (raw.kind === "assignments" && raw.courseId && raw.categoryId && Array.isArray(raw.items)) {
      const items = raw.items
        .filter((entry) => entry && typeof entry.item === "object")
        .map((entry) => ({
          index: Math.max(0, Math.round(Number(entry.index) || 0)),
          item: cloneItem(entry.item),
        }));
      if (!items.length) return null;
      return {
        id,
        kind: "assignments",
        message,
        courseId: String(raw.courseId),
        categoryId: String(raw.categoryId),
        items,
      };
    }
    if (raw.kind === "category" && raw.courseId && raw.category && typeof raw.category === "object") {
      return {
        id,
        kind: "category",
        message,
        courseId: String(raw.courseId),
        index: Math.max(0, Math.round(Number(raw.index) || 0)),
        category: cloneJson(raw.category),
      };
    }
    if (raw.kind === "course" && raw.course && typeof raw.course === "object" && raw.course.id) {
      return {
        id,
        kind: "course",
        message,
        index: Math.max(0, Math.round(Number(raw.index) || 0)),
        activeCourseId: raw.activeCourseId ? String(raw.activeCourseId) : String(raw.course.id),
        course: cloneJson(raw.course),
      };
    }
    if (raw.kind === "folder" && raw.folder && typeof raw.folder === "object") {
      const courseIds = Array.isArray(raw.courseIds)
        ? raw.courseIds.map((entry) => String(entry)).filter(Boolean)
        : [];
      return {
        id,
        kind: "folder",
        message,
        folder: {
          id: raw.folder.id ? String(raw.folder.id) : uid(),
          name: String(raw.folder.name ?? "").trim() || "Folder",
          collapsed: Boolean(raw.folder.collapsed),
        },
        courseIds,
      };
    }
    return null;
  }

  function loadUndoHistory() {
    try {
      const raw = JSON.parse(readStorage(UNDO_STORE_KEY) || "null");
      if (!raw || raw.version !== 1 || !Array.isArray(raw.entries)) {
        undoHistory = [];
        return;
      }
      undoHistory = raw.entries.map(normalizeUndoEntry).filter(Boolean).slice(-UNDO_HISTORY_MAX);
    } catch (error) {
      undoHistory = [];
    }
  }

  function rememberUndo(entry) {
    const next = normalizeUndoEntry(entry);
    if (!next) return;
    undoHistory.push(next);
    if (undoHistory.length > UNDO_HISTORY_MAX) {
      undoHistory = undoHistory.slice(-UNDO_HISTORY_MAX);
    }
    persistUndoHistory();
    syncUndoControl();
  }

  function findCourseById(courseId) {
    return state.courses.find((course) => course.id === courseId) || null;
  }

  function restoreAssignment(course, category, item, index) {
    if (category.items.some((entry) => entry.id === item.id)) return true;
    if (category.items.length >= 40) return false;
    const at = Math.max(0, Math.min(index, category.items.length));
    category.items.splice(at, 0, cloneItem(item));
    category.count = String(category.items.length);
    return true;
  }

  function applyUndoEntry(entry) {
    if (!entry) return false;
    if (entry.kind === "assignment") {
      const course = findCourseById(entry.courseId);
      const category = course?.categories.find((item) => item.id === entry.categoryId);
      if (!course || !category) return false;
      return restoreAssignment(course, category, entry.item, entry.index);
    }
    if (entry.kind === "assignments") {
      const course = findCourseById(entry.courseId);
      const category = course?.categories.find((item) => item.id === entry.categoryId);
      if (!course || !category) return false;
      const pending = entry.items
        .slice()
        .sort((a, b) => a.index - b.index)
        .filter((row) => !category.items.some((item) => item.id === row.item.id));
      if (category.items.length + pending.length > 40) return false;
      pending.forEach((row) => {
        restoreAssignment(course, category, row.item, row.index);
      });
      return true;
    }
    if (entry.kind === "category") {
      const course = findCourseById(entry.courseId);
      if (!course) return false;
      if (course.categories.some((item) => item.id === entry.category.id)) return true;
      const category = makeCategory(cloneJson(entry.category));
      const at = Math.max(0, Math.min(entry.index, course.categories.length));
      course.categories.splice(at, 0, category);
      state.activeCourseId = course.id;
      return true;
    }
    if (entry.kind === "course") {
      if (state.courses.some((course) => course.id === entry.course.id)) return true;
      const folders = normalizeFolders(state.folders);
      const folderIds = new Set(folders.map((folder) => folder.id));
      const course = makeCourse(cloneJson(entry.course));
      deletedCourseIds.delete(course.id);
      if (!course.folderId || !folderIds.has(course.folderId)) course.folderId = null;
      const at = Math.max(0, Math.min(entry.index, state.courses.length));
      state.courses.splice(at, 0, course);
      state.activeCourseId = course.id;
      return true;
    }
    if (entry.kind === "folder") {
      if (!Array.isArray(state.folders)) state.folders = [];
      if (!state.folders.some((folder) => folder.id === entry.folder.id)) {
        state.folders.push({
          id: entry.folder.id,
          name: entry.folder.name,
          collapsed: Boolean(entry.folder.collapsed),
        });
      }
      entry.courseIds.forEach((courseId) => {
        const course = findCourseById(courseId);
        if (course && !course.folderId) course.folderId = entry.folder.id;
      });
      return true;
    }
    return false;
  }

  function offerUndo(message) {
    hideUndoToast();
    pendingUndo = {
      timer: setTimeout(() => hideUndoToast(), UNDO_MS),
    };
    if (undoMsg) undoMsg.textContent = message;
    if (undoEl) undoEl.hidden = false;
  }

  function performUndo() {
    const entry = lastUndoEntry();
    if (!entry) return;
    let restored = false;
    try {
      restored = applyUndoEntry(entry);
    } catch (error) {
      restored = false;
    }
    if (!restored) return;
    undoHistory.pop();
    persistUndoHistory();
    hideUndoToast();
    paint();
  }

  function removeWithUndo(message, capture, mutate) {
    const entry = typeof capture === "function" ? capture() : null;
    mutate();
    if (entry) rememberUndo({ ...entry, message });
    paint();
    offerUndo(message);
  }

  function syncItemCount(category) {
    const count = Math.max(1, Math.min(40, Math.round(num(category.count) || category.items.length || 1)));
    category.count = String(count);
    category.items = makeItems(category, count, category.items);
  }

  function categoryActiveWeights(category, droppedIds) {
    const catWeight = Math.max(0, num(category.weight) || 0);
    const active = category.items.filter((item) => !item.exempt && !droppedIds.has(item.id));
    const equal = active.length ? catWeight / active.length : 0;
    return new Map(active.map((item) => [item.id, { courseWeight: equal }]));
  }

  function analyzeCourse(course) {
    const kept = [];
    const remaining = [];
    const dropped = [];
    const exempted = [];
    let categoryWeightSum = 0;

    course.categories.forEach((category) => {
      const mode = course.scoreMode;
      const nonExempt = category.items.filter((item) => !item.exempt);
      const scored = nonExempt
        .map((item) => ({ item, score: itemPercent(item, mode) }))
        .filter((entry) => entry.score != null);
      const dropN = Math.max(0, Math.min(scored.length, Math.round(num(category.dropLowest) || 0)));
      const droppedIds = new Set(
        scored
          .slice()
          .sort((a, b) => a.score - b.score)
          .slice(0, dropN)
          .map((entry) => entry.item.id)
      );
      const weights = categoryActiveWeights(category, droppedIds);
      if ([...weights.values()].some((entry) => entry.courseWeight > 0)) {
        categoryWeightSum += Math.max(0, num(category.weight) || 0);
      }

      category.items.forEach((item) => {
        if (item.exempt) {
          exempted.push({ category: category.name, name: item.name, id: item.id });
          return;
        }
        const score = itemPercent(item, mode);
        if (droppedIds.has(item.id)) {
          dropped.push({
            category: category.name,
            name: item.name,
            id: item.id,
            score,
            courseWeight: 0,
          });
          return;
        }
        const meta = weights.get(item.id) || { courseWeight: 0 };
        if (score == null) {
          if (meta.courseWeight > 0) {
            remaining.push({
              category: category.name,
              name: item.name,
              id: item.id,
              courseWeight: meta.courseWeight,
            });
          }
          return;
        }
        if (meta.courseWeight > 0) {
          kept.push({
            category: category.name,
            name: item.name,
            id: item.id,
            score,
            courseWeight: meta.courseWeight,
          });
        }
      });
    });

    const earned = kept.reduce((sum, row) => sum + row.score * row.courseWeight, 0);
    const doneWeight = kept.reduce((sum, row) => sum + row.courseWeight, 0);
    const remainWeight = remaining.reduce((sum, row) => sum + row.courseWeight, 0);
    const totalWeight = doneWeight + remainWeight;
    const current = doneWeight > 0 ? earned / doneWeight : null;
    const projectedIfZeroRemain = totalWeight > 0 ? earned / totalWeight : null;
    const goal = num(course.goal);

    return {
      course,
      categoryWeightSum,
      kept,
      remaining,
      dropped,
      exempted,
      earned,
      doneWeight,
      remainWeight,
      totalWeight,
      current,
      projectedIfZeroRemain,
      goal,
    };
  }

  function analyze() {
    return analyzeCourse(activeCourse());
  }

  function itemStatus(item, dropMap, mode) {
    if (item.exempt) return "Exempt";
    if (dropMap.has(item.id)) return "Dropped";
    if (itemPercent(item, mode) == null) return "Open";
    return "In";
  }

  function droppedIdsForCategory(category, mode) {
    const scored = category.items
      .filter((item) => !item.exempt)
      .map((item) => ({ item, score: itemPercent(item, mode) }))
      .filter((entry) => entry.score != null);
    const dropN = Math.max(0, Math.min(scored.length, Math.round(num(category.dropLowest) || 0)));
    return new Set(
      scored
        .slice()
        .sort((a, b) => a.score - b.score)
        .slice(0, dropN)
        .map((entry) => entry.item.id)
    );
  }

  function courseExportMeta(course) {
    const result = analyzeCourse(course);
    return {
      name: course.name || "Untitled course",
      current: result.current == null ? "" : String(Math.round(result.current * 100) / 100),
      goal: course.goal == null || course.goal === "" ? "" : String(course.goal),
      modeLabel: course.scoreMode === "points" ? "Points" : "Percent",
    };
  }

  function courseItemRowsForExport(course) {
    const rows = [];

    course.categories.forEach((category) => {
      const dropMap = droppedIdsForCategory(category, course.scoreMode);
      const weights = categoryActiveWeights(category, dropMap);
      category.items.forEach((item) => {
        const meta = weights.get(item.id);
        const percent = itemPercent(item, course.scoreMode);
        const weightValue =
          item.exempt || dropMap.has(item.id)
            ? ""
            : meta
              ? String(Math.round(meta.courseWeight * 100) / 100)
              : "";
        rows.push([
          category.name || "Untitled",
          category.weight == null || category.weight === "" ? "" : String(category.weight),
          item.name || "Untitled",
          course.scoreMode === "percent" && percent != null
            ? String(Math.round(percent * 100) / 100)
            : course.scoreMode === "percent"
              ? String(item.score || "")
              : "",
          course.scoreMode === "points" ? String(item.earned || "") : "",
          course.scoreMode === "points" ? String(item.possible || "") : "",
          weightValue,
          itemStatus(item, dropMap, course.scoreMode),
        ]);
      });
    });

    return rows;
  }

  const EXPORT_ITEM_HEADER = [
    "Category",
    "Category weight %",
    "Item",
    "Score %",
    "Earned",
    "Possible",
    "Item weight %",
    "Status",
  ];

  function xmlEscape(value) {
    return String(value ?? "")
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function excelSheetName(name, used) {
    const cleaned = String(name || "Untitled course")
      .replace(/[:\\/?*[\]]/g, " ")
      .replace(/'/g, "")
      .replace(/\s+/g, " ")
      .trim();
    const base = (cleaned || "Untitled course").slice(0, 31);
    let candidate = base;
    let n = 2;
    while (used.has(candidate.toLowerCase())) {
      const suffix = ` (${n})`;
      candidate = `${base.slice(0, Math.max(1, 31 - suffix.length))}${suffix}`;
      n += 1;
    }
    used.add(candidate.toLowerCase());
    return candidate;
  }

  function colLetter(index) {
    let n = index + 1;
    let letters = "";
    while (n > 0) {
      const rem = (n - 1) % 26;
      letters = String.fromCharCode(65 + rem) + letters;
      n = Math.floor((n - 1) / 26);
    }
    return letters;
  }

  function xlsxCell(ref, value) {
    if (value == null || value === "") return `<c r="${ref}"/>`;
    const text = String(value);
    if (/^-?\d+(\.\d+)?$/.test(text)) {
      return `<c r="${ref}"><v>${text}</v></c>`;
    }
    const space = /^\s|\s$/.test(text) ? ' xml:space="preserve"' : "";
    return `<c r="${ref}" t="inlineStr"><is><t${space}>${xmlEscape(text)}</t></is></c>`;
  }

  function xlsxRow(rowIndex, values) {
    const cells = values.map((value, col) => xlsxCell(`${colLetter(col)}${rowIndex}`, value)).join("");
    return `<row r="${rowIndex}">${cells}</row>`;
  }

  function courseSheetXml(course) {
    const meta = courseExportMeta(course);
    const rows = [
      xlsxRow(1, ["Class", meta.name]),
      xlsxRow(2, ["Current %", meta.current]),
      xlsxRow(3, ["Goal %", meta.goal]),
      xlsxRow(4, ["Score mode", meta.modeLabel]),
      xlsxRow(6, EXPORT_ITEM_HEADER),
    ];
    const items = courseItemRowsForExport(course);
    if (!items.length) rows.push(xlsxRow(7, ["No items"]));
    else items.forEach((item, index) => rows.push(xlsxRow(7 + index, item)));
    return (
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
      `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
      `<sheetViews><sheetView workbookViewId="0"><pane ySplit="6" topLeftCell="A7" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
      `<cols>` +
      `<col min="1" max="1" width="18" customWidth="1"/>` +
      `<col min="2" max="2" width="18" customWidth="1"/>` +
      `<col min="3" max="3" width="22" customWidth="1"/>` +
      `<col min="4" max="8" width="16" customWidth="1"/>` +
      `</cols>` +
      `<sheetData>${rows.join("")}</sheetData>` +
      `</worksheet>`
    );
  }

  function utf8Bytes(text) {
    return new TextEncoder().encode(text);
  }

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i += 1) {
      crc ^= bytes[i];
      for (let bit = 0; bit < 8; bit += 1) {
        crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
      }
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function zipStore(files) {
    const locals = [];
    const centrals = [];
    let offset = 0;
    const now = new Date();
    const dosTime =
      (now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2);
    const dosDate =
      ((Math.max(1980, now.getFullYear()) - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();

    files.forEach((file) => {
      const nameBytes = utf8Bytes(file.name);
      const data = typeof file.data === "string" ? utf8Bytes(file.data) : file.data;
      const crc = crc32(data);
      const local = new Uint8Array(30 + nameBytes.length);
      const localView = new DataView(local.buffer);
      localView.setUint32(0, 0x04034b50, true);
      localView.setUint16(4, 20, true);
      localView.setUint16(6, 0x0800, true);
      localView.setUint16(8, 0, true);
      localView.setUint16(10, dosTime, true);
      localView.setUint16(12, dosDate, true);
      localView.setUint32(14, crc, true);
      localView.setUint32(18, data.length, true);
      localView.setUint32(22, data.length, true);
      localView.setUint16(26, nameBytes.length, true);
      local.set(nameBytes, 30);
      locals.push(local, data);

      const central = new Uint8Array(46 + nameBytes.length);
      const centralView = new DataView(central.buffer);
      centralView.setUint32(0, 0x02014b50, true);
      centralView.setUint16(4, 20, true);
      centralView.setUint16(6, 20, true);
      centralView.setUint16(8, 0x0800, true);
      centralView.setUint16(10, 0, true);
      centralView.setUint16(12, dosTime, true);
      centralView.setUint16(14, dosDate, true);
      centralView.setUint32(16, crc, true);
      centralView.setUint32(20, data.length, true);
      centralView.setUint32(24, data.length, true);
      centralView.setUint16(28, nameBytes.length, true);
      centralView.setUint32(42, offset, true);
      central.set(nameBytes, 46);
      centrals.push(central);
      offset += local.length + data.length;
    });

    const centralSize = centrals.reduce((sum, part) => sum + part.length, 0);
    const end = new Uint8Array(22);
    const endView = new DataView(end.buffer);
    endView.setUint32(0, 0x06054b50, true);
    endView.setUint16(8, files.length, true);
    endView.setUint16(10, files.length, true);
    endView.setUint32(12, centralSize, true);
    endView.setUint32(16, offset, true);

    const out = new Uint8Array(offset + centralSize + 22);
    let cursor = 0;
    locals.forEach((part) => {
      out.set(part, cursor);
      cursor += part.length;
    });
    centrals.forEach((part) => {
      out.set(part, cursor);
      cursor += part.length;
    });
    out.set(end, cursor);
    return out;
  }

  function buildExportXlsx(courses) {
    const usedNames = new Set();
    const sheets = courses.map((course, index) => ({
      name: excelSheetName(courseExportMeta(course).name, usedNames),
      path: `xl/worksheets/sheet${index + 1}.xml`,
      xml: courseSheetXml(course),
      relId: `rId${index + 1}`,
    }));
    const styleRelId = `rId${sheets.length + 1}`;
    const workbookSheets = sheets
      .map(
        (sheet, index) =>
          `<sheet name="${xmlEscape(sheet.name)}" sheetId="${index + 1}" r:id="${sheet.relId}"/>`
      )
      .join("");
    const workbookRels = sheets
      .map(
        (sheet) =>
          `<Relationship Id="${sheet.relId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${sheets.indexOf(sheet) + 1}.xml"/>`
      )
      .join("");
    const contentOverrides = sheets
      .map(
        (sheet) =>
          `<Override PartName="/${sheet.path}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
      )
      .join("");

    return zipStore([
      {
        name: "[Content_Types].xml",
        data:
          `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
          `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
          `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
          `<Default Extension="xml" ContentType="application/xml"/>` +
          `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
          `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>` +
          contentOverrides +
          `</Types>`,
      },
      {
        name: "_rels/.rels",
        data:
          `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
          `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
          `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>` +
          `</Relationships>`,
      },
      {
        name: "xl/workbook.xml",
        data:
          `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
          `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
          `<sheets>${workbookSheets}</sheets>` +
          `</workbook>`,
      },
      {
        name: "xl/_rels/workbook.xml.rels",
        data:
          `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
          `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
          workbookRels +
          `<Relationship Id="${styleRelId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
          `</Relationships>`,
      },
      {
        name: "xl/styles.xml",
        data:
          `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
          `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
          `<fonts count="1"><font><sz val="11"/><color theme="1"/><name val="Calibri"/><family val="2"/></font></fonts>` +
          `<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>` +
          `<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>` +
          `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
          `<cellXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs>` +
          `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>` +
          `</styleSheet>`,
      },
      ...sheets.map((sheet) => ({ name: sheet.path, data: sheet.xml })),
    ]);
  }

  function slugifyName(name) {
    return String(name || "grades")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "grades";
  }

  function exportFilename(courses) {
    const stamp = new Date().toISOString().slice(0, 10);
    if (courses.length === 1) {
      return `pie-grades-${slugifyName(courses[0].name || "untitled")}-${stamp}.xlsx`;
    }
    return `pie-grades-${stamp}.xlsx`;
  }

  function downloadBlob(filename, blob) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.rel = "noopener";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function selectedExportCourses() {
    const ids = Array.from(exportList.querySelectorAll('input[type="checkbox"]:checked')).map(
      (input) => input.value
    );
    return state.courses.filter((course) => ids.includes(course.id));
  }

  function setExportNote(message) {
    if (!message) {
      exportNote.hidden = true;
      exportNote.textContent = "";
      return;
    }
    exportNote.hidden = false;
    exportNote.textContent = message;
  }

  function fillExportList() {
    exportList.replaceChildren();
    state.courses.forEach((course) => {
      const result = analyzeCourse(course);
      const label = document.createElement("label");
      label.className = "grades-export-option";
      const input = document.createElement("input");
      input.type = "checkbox";
      input.value = course.id;
      input.checked = true;
      input.setAttribute("aria-label", `Export ${course.name || "Untitled course"}`);
      const text = document.createElement("span");
      text.append(document.createTextNode(course.name || "Untitled course"));
      const meta = document.createElement("small");
      meta.textContent =
        result.current == null
          ? "No scored work yet"
          : `Current ${formatGrade(result.current)} · goal ${formatGrade(num(course.goal) || 0)}`;
      text.append(meta);
      label.append(input, text);
      exportList.append(label);
    });
    setExportNote("");
  }

  function openExportDialog() {
    fillExportList();
    if (typeof exportDialog.showModal === "function") exportDialog.showModal();
    else exportDialog.setAttribute("open", "");
  }

  function closeExportDialog() {
    if (typeof exportDialog.close === "function") exportDialog.close();
    else exportDialog.removeAttribute("open");
  }

  function whatIfPercent(entry, course) {
    const saved = course.whatIfs?.[entry.id] || {};
    if (course.scoreMode === "points") {
      const earned = num(saved.earned);
      const possible = num(saved.possible);
      if (earned == null || possible == null || possible <= 0) return null;
      return (earned / possible) * 100;
    }
    return num(saved.score);
  }

  function splitWhatIfs(remaining, course) {
    const filledRows = [];
    const blanks = [];
    let trialEarned = 0;
    let trialWeight = 0;
    remaining.forEach((row) => {
      const trial = whatIfPercent(row, course);
      if (trial == null) {
        blanks.push(row);
        return;
      }
      filledRows.push(row);
      trialEarned += trial * row.courseWeight;
      trialWeight += row.courseWeight;
    });
    return { filledRows, blanks, trialEarned, trialWeight, filled: filledRows.length };
  }

  function goalPlan(result) {
    const { earned, remainWeight, totalWeight, remaining, goal, doneWeight } = result;
    if (remainWeight <= 0 || totalWeight <= 0 || !remaining.length) {
      return {
        figure: null,
        target: null,
        mode: "empty",
        projected: null,
        preview: null,
        blanks: [],
        filled: 0,
      };
    }

    const { filledRows, blanks, trialEarned, trialWeight, filled } = splitWhatIfs(remaining, result.course);
    const blankWeight = blanks.reduce((sum, row) => sum + row.courseWeight, 0);
    const previewDenom = doneWeight + trialWeight;
    const preview = filled > 0 && previewDenom > 0 ? (earned + trialEarned) / previewDenom : null;

    if (!blanks.length) {
      return {
        figure: preview,
        target: null,
        mode: "check",
        others: filledRows,
        projected: preview,
        preview,
        filled,
        blanks,
        blankWeight: 0,
        goal,
      };
    }

    if (goal == null) {
      return {
        figure: preview,
        target: blanks[0] || null,
        mode: filled ? "preview" : "empty",
        others: filledRows,
        projected: preview,
        preview,
        filled,
        blanks,
        blankWeight,
      };
    }

    const needed = (goal * totalWeight - earned - trialEarned) / blankWeight;
    const projected = (earned + trialEarned + needed * blankWeight) / totalWeight;
    const target =
      blanks.length === 1
        ? blanks[0]
        : {
            id: "blanks",
            name: blanks.length === remaining.length ? "all remaining work" : "remaining open work",
            courseWeight: blankWeight,
          };
    return {
      figure: needed,
      target,
      mode: blanks.length === 1 ? "item" : "all",
      others: filledRows,
      projected,
      preview,
      filled,
      blanks,
      blankWeight,
      goal,
    };
  }

  function field(labelText, input) {
    const label = document.createElement("label");
    label.className = "grades-field";
    const span = document.createElement("span");
    span.textContent = labelText;
    label.append(span, input);
    return label;
  }

  function applyAttrs(input, attrs) {
    Object.entries(attrs || {}).forEach(([key, val]) => {
      if (key === "className") input.className = val;
      else input.setAttribute(key, val);
    });
  }

  function blockNumberWheel(input) {
    input.addEventListener(
      "wheel",
      (event) => {
        event.preventDefault();
      },
      { passive: false }
    );
  }

  function numberInput(value, attrs) {
    const input = document.createElement("input");
    input.type = "number";
    input.inputMode = "numeric";
    input.value = value;
    applyAttrs(input, attrs);
    blockNumberWheel(input);
    return input;
  }

  function decimalInput(value, attrs) {
    const input = document.createElement("input");
    input.type = "text";
    input.inputMode = "decimal";
    input.autocomplete = "off";
    input.spellcheck = false;
    input.value = value == null ? "" : String(value);
    applyAttrs(input, attrs);
    input.addEventListener("input", () => {
      const cleaned = sanitizeDecimalInput(input.value);
      if (cleaned === input.value) return;
      const start = input.selectionStart;
      input.value = cleaned;
      if (typeof input.setSelectionRange === "function" && typeof start === "number") {
        const pos = Math.min(start, cleaned.length);
        input.setSelectionRange(pos, pos);
      }
    });
    return input;
  }

  function textInput(value, attrs) {
    const input = document.createElement("input");
    input.type = "text";
    input.value = value;
    applyAttrs(input, attrs);
    return input;
  }

  document.addEventListener(
    "wheel",
    (event) => {
      const target = event.target;
      if (target instanceof HTMLInputElement && target.type === "number") {
        event.preventDefault();
      }
    },
    { passive: false }
  );

  function folderById(folderId) {
    return (state.folders || []).find((folder) => folder.id === folderId) || null;
  }

  function courseIsHidden(course) {
    const folder = folderById(course.folderId);
    return Boolean(folder && folder.collapsed);
  }

  function visibleCourses() {
    const active = activeCourse();
    return state.courses.filter((course) => {
      if (course.id === active.id) return true;
      if (courseIsHidden(course)) return false;
      return true;
    });
  }

  function renderFolderMenu() {
    if (!courseFolderEl) return;
    const course = activeCourse();
    courseFolderEl.replaceChildren();
    const none = document.createElement("option");
    none.value = "";
    none.textContent = "Unfiled";
    none.selected = !folderById(course.folderId);
    courseFolderEl.append(none);
    (state.folders || []).forEach((folder) => {
      const option = document.createElement("option");
      option.value = folder.id;
      option.textContent = folder.name.trim() || "Folder";
      option.selected = course.folderId === folder.id;
      courseFolderEl.append(option);
    });
    const add = document.createElement("option");
    add.value = "__new__";
    add.textContent = "New folder…";
    courseFolderEl.append(add);
  }

  function renderFolderBoard() {
    if (!folderListEl) return;
    const course = activeCourse();
    const makeCourseRow = (item) => {
      const row = document.createElement("div");
      row.className = "grades-course-row";
      row.setAttribute("aria-current", item.id === course.id ? "true" : "false");
      const open = document.createElement("button");
      open.type = "button";
      open.className = "grades-course-open";
      open.textContent = item.name.trim() || "Untitled course";
      open.addEventListener("click", () => {
        state.activeCourseId = item.id;
        paint();
      });
      const folderMenu = document.createElement("select");
      folderMenu.className = "grades-course-folder-menu";
      folderMenu.setAttribute("aria-label", `Folder for ${item.name.trim() || "Untitled course"}`);
      const none = document.createElement("option");
      none.value = "";
      none.textContent = "Unfiled";
      none.selected = !folderById(item.folderId);
      folderMenu.append(none);
      (state.folders || []).forEach((folder) => {
        const option = document.createElement("option");
        option.value = folder.id;
        option.textContent = folder.name.trim() || "Folder";
        option.selected = item.folderId === folder.id;
        folderMenu.append(option);
      });
      folderMenu.addEventListener("change", () => {
        item.folderId = folderById(folderMenu.value) ? folderMenu.value : null;
        paint();
      });
      row.append(open, folderMenu);
      return row;
    };

    folderListEl.replaceChildren();
    (state.folders || []).forEach((folder) => {
      const wrap = document.createElement("section");
      wrap.className = folder.collapsed ? "grades-folder is-hidden" : "grades-folder";
      wrap.dataset.folderId = folder.id;

      const head = document.createElement("div");
      head.className = "grades-folder-head";
      const name = textInput(folder.name, {
        "aria-label": `Folder ${folder.name || "name"}`,
        maxlength: "40",
        placeholder: "Folder name",
      });
      name.addEventListener("input", () => {
        folder.name = name.value;
        save();
        renderCourses();
        renderFolderMenu();
      });
      const members = state.courses.filter((item) => item.folderId === folder.id);
      const meta = document.createElement("span");
      meta.className = "grades-folder-meta";
      const hiddenCount = folder.collapsed
        ? members.filter((item) => item.id !== course.id).length
        : 0;
      meta.textContent = folder.collapsed
        ? `${hiddenCount} hidden`
        : `${members.length} ${members.length === 1 ? "course" : "courses"}`;
      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "details";
      toggle.textContent = folder.collapsed ? "Show" : "Hide";
      toggle.setAttribute("aria-pressed", folder.collapsed ? "true" : "false");
      toggle.setAttribute(
        "aria-label",
        folder.collapsed
          ? `Show folder ${folder.name.trim() || "Folder"}`
          : `Hide folder ${folder.name.trim() || "Folder"}`
      );
      toggle.addEventListener("click", () => {
        folder.collapsed = !folder.collapsed;
        paint();
      });
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "grade-remove";
      remove.textContent = "Remove";
      remove.addEventListener("click", () => {
        const label = folder.name.trim() || "Folder";
        removeWithUndo(
          `Removed folder “${label}”`,
          () => ({
            kind: "folder",
            folder: cloneJson(folder),
            courseIds: state.courses.filter((item) => item.folderId === folder.id).map((item) => item.id),
          }),
          () => {
            state.courses.forEach((item) => {
              if (item.folderId === folder.id) item.folderId = null;
            });
            state.folders = state.folders.filter((entry) => entry.id !== folder.id);
          }
        );
      });
      const actions = document.createElement("div");
      actions.className = "grades-folder-actions";
      actions.append(toggle, remove);
      head.append(name, meta, actions);
      wrap.append(head);

      const list = document.createElement("div");
      list.className = "grades-folder-courses";
      const shown = folder.collapsed
        ? members.filter((item) => item.id === course.id)
        : members;
      shown.forEach((item) => list.append(makeCourseRow(item)));
      if (!members.length) {
        const empty = document.createElement("p");
        empty.className = "grades-note";
        empty.textContent = "No courses in this folder yet.";
        list.append(empty);
      } else if (folder.collapsed && !shown.length) {
        const empty = document.createElement("p");
        empty.className = "grades-note";
        empty.textContent = "Hidden. Show the folder to see its courses.";
        list.append(empty);
      }
      wrap.append(list);
      folderListEl.append(wrap);
    });

    const unfiled = state.courses.filter((item) => !folderById(item.folderId));
    if (unfiled.length || !(state.folders || []).length) {
      const unfiledWrap = document.createElement("section");
      unfiledWrap.className = "grades-folder";
      const unfiledHead = document.createElement("div");
      unfiledHead.className = "grades-folder-head";
      const unfiledTitle = document.createElement("span");
      unfiledTitle.className = "grades-folder-meta";
      unfiledTitle.textContent = (state.folders || []).length ? "Unfiled" : "All courses";
      unfiledHead.append(unfiledTitle);
      unfiledWrap.append(unfiledHead);
      const unfiledList = document.createElement("div");
      unfiledList.className = "grades-folder-courses";
      unfiled.forEach((item) => unfiledList.append(makeCourseRow(item)));
      unfiledWrap.append(unfiledList);
      folderListEl.append(unfiledWrap);
    }

    renderFolderMenu();
  }

  function appendCourseOption(parent, item, course) {
    const option = document.createElement("option");
    option.value = item.id;
    option.textContent = item.name || "Untitled course";
    option.selected = item.id === course.id;
    parent.append(option);
  }

  function renderCourses() {
    const course = activeCourse();
    courseSelect.replaceChildren();
    const visible = visibleCourses();
    const visibleIds = new Set(visible.map((item) => item.id));
    (state.folders || []).forEach((folder) => {
      const members = state.courses.filter(
        (item) => item.folderId === folder.id && visibleIds.has(item.id)
      );
      if (!members.length) return;
      const group = document.createElement("optgroup");
      group.label = folder.collapsed
        ? `${folder.name.trim() || "Folder"} (hidden)`
        : folder.name.trim() || "Folder";
      members.forEach((item) => appendCourseOption(group, item, course));
      courseSelect.append(group);
    });
    const unfiled = visible.filter((item) => !folderById(item.folderId));
    if (unfiled.length) {
      if ((state.folders || []).length) {
        const group = document.createElement("optgroup");
        group.label = "Unfiled";
        unfiled.forEach((item) => appendCourseOption(group, item, course));
        courseSelect.append(group);
      } else {
        unfiled.forEach((item) => appendCourseOption(courseSelect, item, course));
      }
    }
    if (document.activeElement !== courseNameEl) {
      courseNameEl.value = course.name;
    }
    if (document.activeElement !== goalEl) {
      goalEl.value = course.goal;
    }
    courseRemove.disabled = state.courses.length <= 1;
    scoreModeBar.querySelectorAll("[data-score-mode]").forEach((button) => {
      const on = button.dataset.scoreMode === course.scoreMode;
      button.setAttribute("aria-pressed", on ? "true" : "false");
      button.setAttribute("aria-selected", on ? "true" : "false");
    });
    document.documentElement.dataset.gradeScoreMode = course.scoreMode;
    if (scoresHint) {
      scoresHint.textContent =
        course.scoreMode === "points"
          ? "Enter points earned and points possible. Category weights still use % of the course. Drop lowest and Exempt work the same way."
          : "Items share their category weight evenly. Drop lowest skips weak scores. Exempt leaves work out entirely — not a 0% and not a 100%.";
    }
  }

  function renderSetup() {
    const course = activeCourse();
    setupEl.replaceChildren();

    course.categories.forEach((category, index) => {
      const row = document.createElement("div");
      row.className = "grades-setup-row";
      row.dataset.catId = category.id;

      const type = document.createElement("select");
      type.setAttribute("aria-label", `Category ${index + 1} type`);
      PRESETS.forEach((preset) => {
        const option = document.createElement("option");
        option.value = preset.type;
        option.textContent = preset.label;
        option.selected = category.type === preset.type;
        type.append(option);
      });
      type.addEventListener("change", () => {
        const previousName = category.name;
        category.type = type.value;
        if (
          !category.name ||
          PRESETS.some((p) => p.label === category.name) ||
          category.name === "Quizzes" ||
          category.name === "Projects" ||
          category.name === "Exams"
        ) {
          category.name = presetLabel(category.type);
        }
        syncAutoItemNames(category, previousName);
        syncItemCount(category);
        paint();
      });

      const name = textInput(category.name, {
        "aria-label": `Category ${index + 1} name`,
        maxlength: "60",
        placeholder: category.type === "custom" ? "Name this category" : "Category name",
      });
      name.addEventListener("input", () => {
        const previousName = category.name;
        category.name = name.value;
        const renamed = syncAutoItemNames(category, previousName);
        save();
        const title = categoriesEl.querySelector(`[data-cat-title="${CSS.escape(category.id)}"]`);
        if (title) title.textContent = category.name || "Untitled";
        if (renamed) refreshItemNameFields(category);
        compute();
      });

      const weight = decimalInput(category.weight, {
        "aria-label": `Category ${index + 1} course percent`,
      });
      weight.addEventListener("input", () => {
        category.weight = weight.value;
        const meta = categoriesEl.querySelector(`[data-cat-id="${CSS.escape(category.id)}"] .grades-cat-meta`);
        if (meta) meta.textContent = `${formatGrade(num(category.weight) || 0)} of course · drop ${category.dropLowest || 0}`;
        save();
        compute();
        refreshItemMarks();
      });

      const count = numberInput(category.count, {
        min: "1",
        max: "40",
        step: "1",
        "aria-label": `Category ${index + 1} item count`,
      });
      count.addEventListener("change", () => {
        const next = Math.max(1, Math.min(40, Math.round(num(count.value) || category.items.length || 1)));
        const previous = category.items.length;
        count.value = String(next);
        if (next < previous) {
          const lost = previous - next;
          removeWithUndo(
            lost === 1 ? "Removed an assignment" : `Removed ${lost} assignments`,
            () => ({
              kind: "assignments",
              courseId: course.id,
              categoryId: category.id,
              items: category.items.slice(next).map((item, offset) => ({
                index: next + offset,
                item: cloneItem(item),
              })),
            }),
            () => {
              category.count = String(next);
              syncItemCount(category);
            }
          );
          return;
        }
        category.count = String(next);
        syncItemCount(category);
        paint();
      });

      const drop = numberInput(category.dropLowest, {
        min: "0",
        max: "40",
        step: "1",
        "aria-label": `Category ${index + 1} drop lowest`,
      });
      drop.addEventListener("input", () => {
        category.dropLowest = drop.value;
        save();
        compute();
        renderScorePanels();
      });

      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "grade-remove";
      remove.textContent = "Remove";
      remove.disabled = course.categories.length <= 1;
      remove.addEventListener("click", () => {
        if (course.categories.length <= 1) return;
        const label = category.name.trim() || "Untitled category";
        removeWithUndo(
          `Removed “${label}”`,
          () => ({
            kind: "category",
            courseId: course.id,
            index: course.categories.findIndex((item) => item.id === category.id),
            category: cloneJson(category),
          }),
          () => {
            course.categories = course.categories.filter((item) => item.id !== category.id);
          }
        );
      });

      row.append(
        field("Type", type),
        field("Name", name),
        field("Course %", weight),
        field("Items", count),
        field("Drop lowest", drop),
        remove
      );
      setupEl.append(row);
    });
  }

  function droppedItemIds() {
    const dropMap = new Set();
    const mode = activeCourse().scoreMode;
    activeCourse().categories.forEach((category) => {
      const scored = category.items
        .filter((item) => !item.exempt)
        .map((item) => ({ item, score: itemPercent(item, mode) }))
        .filter((entry) => entry.score != null);
      const dropN = Math.max(0, Math.min(scored.length, Math.round(num(category.dropLowest) || 0)));
      scored
        .slice()
        .sort((a, b) => a.score - b.score)
        .slice(0, dropN)
        .forEach((entry) => dropMap.add(entry.item.id));
    });
    return dropMap;
  }

  function refreshItemMarks() {
    const dropMap = droppedItemIds();
    categoriesEl.querySelectorAll(".grade-item-row").forEach((row) => {
      const id = row.dataset.itemId;
      const exemptBtn = row.querySelector("[data-exempt-toggle]");
      const tag = row.querySelector(".grade-item-tag");
      const category = activeCourse().categories.find((cat) => cat.id === row.dataset.catId);
      const item = category?.items.find((entry) => entry.id === id);
      const exempt = Boolean(item?.exempt);
      const mode = activeCourse().scoreMode;
      const score = item ? itemPercent(item, mode) : null;
      const dropped = !exempt && dropMap.has(id);
      row.classList.toggle("is-dropped", dropped);
      row.classList.toggle("is-exempt", exempt);
      row.querySelectorAll('input[data-field="score"], input[data-field="earned"], input[data-field="possible"]').forEach(
        (input) => {
          input.disabled = exempt;
        }
      );
      if (exemptBtn) {
        exemptBtn.setAttribute("aria-pressed", exempt ? "true" : "false");
        exemptBtn.textContent = exempt ? "Exempted" : "Exempt";
      }
      if (tag) {
        if (exempt) tag.textContent = "Exempt";
        else if (dropped) tag.textContent = "Dropped";
        else if (score == null) tag.textContent = "Open";
        else tag.textContent = "In";
      }
    });
  }

  function renderScorePanels() {
    const course = activeCourse();
    const dropMap = droppedItemIds();
    const openIds = new Set(
      Array.from(categoriesEl.querySelectorAll("details.grades-cat")).map((el) => ({
        id: el.dataset.catId,
        open: el.open,
      }))
    );
    const openMap = new Map(Array.from(openIds).map((entry) => [entry.id, entry.open]));

    categoriesEl.replaceChildren();
    course.categories.forEach((category) => {
      const panel = document.createElement("details");
      panel.className = "grades-cat";
      panel.dataset.catId = category.id;
      panel.open = openMap.has(category.id) ? openMap.get(category.id) : true;

      const summary = document.createElement("summary");
      const title = document.createElement("span");
      title.dataset.catTitle = category.id;
      title.textContent = category.name;
      const meta = document.createElement("span");
      meta.className = "grades-cat-meta";
      meta.textContent = `${formatGrade(num(category.weight) || 0)} of course · drop ${category.dropLowest || 0}`;
      summary.append(title, meta);

      const cols = document.createElement("div");
      cols.className = "grades-item-cols";
      cols.setAttribute("aria-hidden", "true");
      const pointsMode = course.scoreMode === "points";
      cols.classList.toggle("is-points", pointsMode);
      cols.innerHTML = pointsMode
        ? '<span>Item</span><span class="grades-item-cols-points"><span>Earned</span><span>Possible</span></span><span></span><span></span><span></span>'
        : "<span>Item</span><span>Score %</span><span></span><span></span><span></span>";

      const list = document.createElement("div");
      list.className = "grades-items";
      list.classList.toggle("is-points", pointsMode);
      list.append(cols);

      category.items.forEach((item, index) => {
        const row = document.createElement("div");
        row.className = "grade-item-row";
        row.classList.toggle("is-points", pointsMode);
        row.dataset.itemId = item.id;
        row.dataset.catId = category.id;
        if (item.exempt) row.classList.add("is-exempt");
        else if (dropMap.has(item.id)) row.classList.add("is-dropped");

        const name = textInput(item.name, {
          "aria-label": `${category.name} item ${index + 1} name`,
          maxlength: "60",
          "data-field": "name",
        });
        name.addEventListener("input", () => {
          item.name = name.value;
          save();
          compute();
        });

        const scoreFields = document.createElement("div");
        scoreFields.className = pointsMode ? "grade-points-fields" : "grade-score-field";
        scoreFields.dataset.label = pointsMode ? "Earned" : "Score %";
        if (pointsMode) scoreFields.dataset.labelEnd = "Possible";

        if (pointsMode) {
          const earned = decimalInput(item.earned, {
            placeholder: item.exempt ? "Exempt" : "Earned",
            "aria-label": `${category.name} item ${index + 1} points earned`,
            "data-field": "earned",
          });
          const possible = decimalInput(item.possible, {
            placeholder: item.exempt ? "—" : "Possible",
            "aria-label": `${category.name} item ${index + 1} points possible`,
            "data-field": "possible",
          });
          earned.disabled = item.exempt;
          possible.disabled = item.exempt;
          const syncPoints = () => {
            item.earned = earned.value;
            item.possible = possible.value;
            save();
            compute();
            refreshItemMarks();
          };
          earned.addEventListener("input", syncPoints);
          possible.addEventListener("input", syncPoints);
          scoreFields.append(earned, possible);
        } else {
          const score = decimalInput(item.score, {
            placeholder: item.exempt ? "Exempt" : "Open",
            "aria-label": `${category.name} item ${index + 1} score`,
            "data-field": "score",
          });
          score.disabled = item.exempt;
          score.addEventListener("input", () => {
            item.score = score.value;
            save();
            compute();
            refreshItemMarks();
          });
          scoreFields.append(score);
        }

        const exemptBtn = document.createElement("button");
        exemptBtn.type = "button";
        exemptBtn.className = "grade-exempt";
        exemptBtn.dataset.exemptToggle = "1";
        exemptBtn.setAttribute("aria-pressed", item.exempt ? "true" : "false");
        exemptBtn.setAttribute(
          "aria-label",
          item.exempt
            ? `Include ${item.name || "item"} in the grade again`
            : `Exempt ${item.name || "item"} so it is not a 0 or 100`
        );
        exemptBtn.textContent = item.exempt ? "Exempted" : "Exempt";
        exemptBtn.title = "Exempt leaves this out of the grade — not counted as 0% or 100%.";
        exemptBtn.addEventListener("click", () => {
          item.exempt = !item.exempt;
          save();
          compute();
          renderScorePanels();
        });

        const itemRemove = document.createElement("button");
        itemRemove.type = "button";
        itemRemove.className = "grade-remove";
        itemRemove.textContent = "Remove";
        itemRemove.disabled = category.items.length <= 1;
        itemRemove.setAttribute(
          "aria-label",
          `Remove ${item.name.trim() || "assignment"}`
        );
        itemRemove.addEventListener("click", () => {
          if (category.items.length <= 1) return;
          const label = item.name.trim() || "Untitled assignment";
          removeWithUndo(
            `Removed “${label}”`,
            () => ({
              kind: "assignment",
              courseId: course.id,
              categoryId: category.id,
              index: category.items.findIndex((entry) => entry.id === item.id),
              item: cloneItem(item),
            }),
            () => {
              category.items = category.items.filter((entry) => entry.id !== item.id);
              category.count = String(category.items.length);
            }
          );
        });

        const tag = document.createElement("span");
        tag.className = "grade-item-tag";
        if (item.exempt) tag.textContent = "Exempt";
        else if (dropMap.has(item.id)) tag.textContent = "Dropped";
        else if (itemPercent(item, course.scoreMode) == null) tag.textContent = "Open";
        else tag.textContent = "In";

        row.append(name, scoreFields, exemptBtn, itemRemove, tag);
        list.append(row);
      });

      panel.append(summary, list);
      categoriesEl.append(panel);
    });
  }

  function syncPhoneSummary() {
    if (phoneCurrentEl) phoneCurrentEl.textContent = currentEl.textContent;
    if (phoneCurrentNote) phoneCurrentNote.textContent = currentNote.textContent;
    if (phoneNeededEl) {
      phoneNeededEl.textContent = neededEl.textContent;
      phoneNeededEl.classList.toggle("is-go", neededEl.classList.contains("is-go"));
      phoneNeededEl.classList.toggle("is-hold", neededEl.classList.contains("is-hold"));
    }
    if (phoneNeededEyebrow) phoneNeededEyebrow.textContent = neededEyebrow.textContent;
  }

  function compute() {
    const result = analyze();
    const {
      current,
      doneWeight,
      remainWeight,
      goal,
      remaining,
      categoryWeightSum,
      dropped,
      exempted,
      projectedIfZeroRemain,
    } = result;
    const plan = goalPlan(result);

    if (categoryWeightSum > 0 && Math.abs(categoryWeightSum - 100) > 0.05) {
      weightNote.textContent = `Category weights add to ${formatGrade(categoryWeightSum)} of the course (usually 100%).`;
    } else if (categoryWeightSum === 0) {
      weightNote.textContent = "Add category weights so items count toward the course.";
    } else {
      weightNote.textContent = "Category weights add to 100%.";
    }

    if (current == null) {
      currentEl.textContent = "—";
      currentNote.textContent = "Set up a category and enter a score to begin.";
    } else {
      currentEl.textContent = formatGrade(current);
      const dropText = dropped.length
        ? ` Dropped ${dropped.length} low score${dropped.length === 1 ? "" : "s"}.`
        : "";
      const exemptText = exempted.length
        ? ` Exempted ${exempted.length} item${exempted.length === 1 ? "" : "s"}.`
        : "";
      const locked =
        projectedIfZeroRemain != null
          ? ` Locked in about ${formatGrade(projectedIfZeroRemain)} of the full course so far.`
          : "";
      currentNote.textContent = `Average on the ${formatGrade(doneWeight)} counted so far.${locked}${dropText}${exemptText}`;
    }

    courseFields.hidden = false;
    whatIfPanel.hidden = remainWeight <= 0;
    neededEl.classList.remove("is-go", "is-hold");
    remainingEl.replaceChildren();
    remainingEl.hidden = true;
    neededCheck.hidden = true;

    if (remainWeight <= 0) {
      neededEyebrow.textContent = "Course grade";
      neededEl.textContent = current == null ? "—" : formatGrade(current);
      if (current == null) {
        neededNote.textContent = "Nothing left open yet.";
      } else if (goal != null && current >= goal) {
        neededEl.classList.add("is-go");
        neededNote.textContent = `All scored work is in. You are at or above a ${formatGrade(goal)} goal.`;
      } else if (goal != null) {
        neededEl.classList.add("is-hold");
        neededNote.textContent = `All scored work is in, short of a ${formatGrade(goal)} goal.`;
      } else {
        neededNote.textContent = "Set a course grade you want, or try scores on open work.";
      }
      syncPhoneSummary();
      return;
    }

    const { figure, target, mode, projected, preview, blanks, filled } = plan;
    const needPlaceholder =
      (mode === "item" || mode === "all") && figure != null ? formatGrade(figure) : null;
    renderWhatIfList(remaining, result.course, {
      needPlaceholder,
      blanks: blanks || [],
    });
    if (whatIfHint) {
      whatIfHint.textContent =
        remaining.length === 1
          ? "One assignment left open — leave it blank to see what you need, or type a score to check the course grade."
          : "Try scores on open assignments. Leave blank the ones you want solved for against your course goal.";
    }

    if (mode === "empty") {
      neededEyebrow.textContent = "You need";
      neededEl.textContent = "—";
      neededNote.textContent =
        goal == null
          ? "Enter the course grade you want, or try scores on open assignments."
          : "Open assignments are listed below.";
      syncPhoneSummary();
      return;
    }

    if (mode === "preview") {
      neededEyebrow.textContent = "Your course grade would be";
      neededEl.textContent = formatGrade(figure);
      neededNote.textContent = `Using ${filled} assignment score${filled === 1 ? "" : "s"}; ${
        blanks.length
      } still blank. Set a course goal to see what those blanks need.`;
      syncPhoneSummary();
      return;
    }

    if (mode === "check") {
      neededEyebrow.textContent = "Your course grade would be";
      neededEl.textContent = figure == null ? "—" : formatGrade(figure);
      if (goal != null && figure != null && figure + 0.05 >= goal) neededEl.classList.add("is-go");
      else if (goal != null && figure != null) neededEl.classList.add("is-hold");
      neededNote.textContent = `Using your scores on all ${filled} open assignment${filled === 1 ? "" : "s"}.`;
      neededCheck.hidden = goal == null;
      if (goal != null) {
        neededCheck.textContent =
          figure != null && figure + 0.05 >= goal
            ? `That meets your ${formatGrade(goal)} course goal.`
            : `That is short of your ${formatGrade(goal)} course goal.`;
      }
      syncPhoneSummary();
      return;
    }

    neededEyebrow.textContent = `You need on ${target.name}`;
    neededEl.textContent = formatGrade(figure);
    if (figure <= 0) {
      neededEl.classList.add("is-go");
      neededNote.textContent =
        mode === "all"
          ? `You already clear a ${formatGrade(goal)} course grade even if that open work is 0.`
          : `You already clear a ${formatGrade(goal)} course grade even with a 0 on ${target.name}.`;
    } else if (figure > 100) {
      neededEl.classList.add("is-hold");
      neededNote.textContent = `You would need above 100% on ${target.name} to finish at ${formatGrade(goal)}.`;
    } else {
      neededEl.classList.add("is-go");
      neededNote.textContent =
        mode === "all"
          ? `Average this on the blank open assignment${blanks.length === 1 ? "" : "s"} to finish at ${formatGrade(goal)}.`
          : `Get this on ${target.name} to finish the course at ${formatGrade(goal)}.`;
    }
    neededCheck.hidden = false;
    if (filled > 0 && preview != null) {
      neededCheck.textContent = `With your entered assignment scores (${formatGrade(
        preview
      )} so far on counted work) and ${formatGrade(figure)} on the blank${
        blanks.length === 1 ? "" : "s"
      }, the course lands at ${formatGrade(projected)}.`;
    } else {
      neededCheck.textContent = `If you get ${formatGrade(figure)} on that, the course lands at ${formatGrade(
        projected
      )}.`;
    }
    syncPhoneSummary();
  }

  function renderWhatIfList(remaining, course, options = {}) {
    const { needPlaceholder = null, blanks = [] } = options;
    const blankIds = new Set(blanks.map((row) => row.id));
    const active = document.activeElement;
    const focusId = active?.getAttribute?.("data-what-if-id") || null;
    const focusField = active?.getAttribute?.("data-field") || null;
    whatIfList.replaceChildren();
    if (!remaining.length) {
      const empty = document.createElement("p");
      empty.className = "grades-note";
      empty.textContent = "Nothing open left to try.";
      whatIfList.append(empty);
      return;
    }
    remaining.forEach((row) => {
      const saved = course.whatIfs?.[row.id] || {};
      const isBlank = blankIds.has(row.id);
      const rowEl = document.createElement("div");
      rowEl.className = "grades-whatif-row";
      if (isBlank && needPlaceholder) rowEl.classList.add("is-solve");
      const label = document.createElement("div");
      label.className = "grades-whatif-label";
      const title = document.createElement("strong");
      title.textContent = row.name;
      const meta = document.createElement("span");
      meta.textContent =
        isBlank && needPlaceholder
          ? `${row.category} · ${formatGrade(row.courseWeight)} · solve`
          : `${row.category} · ${formatGrade(row.courseWeight)}`;
      label.append(title, meta);

      const fields = document.createElement("div");
      fields.className =
        course.scoreMode === "points" ? "grade-points-fields" : "grade-score-field";

      if (!course.whatIfs) course.whatIfs = {};
      const persist = () => {
        save();
        compute();
      };

      if (course.scoreMode === "points") {
        const earned = decimalInput(saved.earned || "", {
          placeholder: isBlank && needPlaceholder ? `Need ${needPlaceholder}` : "Earned",
          "aria-label": `What-if points earned for ${row.name}`,
          "data-field": "earned",
          "data-what-if-id": row.id,
        });
        const possible = decimalInput(saved.possible || "", {
          placeholder: "Possible",
          "aria-label": `What-if points possible for ${row.name}`,
          "data-field": "possible",
          "data-what-if-id": row.id,
        });
        const sync = () => {
          course.whatIfs[row.id] = {
            earned: earned.value,
            possible: possible.value,
            score: "",
          };
          persist();
        };
        earned.addEventListener("input", sync);
        possible.addEventListener("input", sync);
        fields.append(earned, possible);
      } else {
        const score = decimalInput(saved.score || "", {
          placeholder:
            isBlank && needPlaceholder ? `Need ${needPlaceholder}` : "What-if %",
          "aria-label": `What-if percent for ${row.name}`,
          "data-field": "score",
          "data-what-if-id": row.id,
        });
        score.addEventListener("input", () => {
          course.whatIfs[row.id] = {
            score: score.value,
            earned: "",
            possible: "",
          };
          persist();
        });
        fields.append(score);
      }

      rowEl.append(label, fields);
      whatIfList.append(rowEl);
    });

    if (focusId && focusField) {
      const again = whatIfList.querySelector(
        `[data-what-if-id="${CSS.escape(focusId)}"][data-field="${CSS.escape(focusField)}"]`
      );
      if (again) {
        again.focus();
        if (typeof again.setSelectionRange === "function") {
          const end = again.value.length;
          again.setSelectionRange(end, end);
        }
      }
    }
  }

  function paint() {
    if (painting) return;
    painting = true;
    renderCourses();
    renderFolderBoard();
    renderSetup();
    renderScorePanels();
    compute();
    syncUndoControl();
    if (save()) {
      renderCourses();
      renderFolderBoard();
      renderSetup();
      renderScorePanels();
      compute();
    }
    painting = false;
  }

  courseSelect.addEventListener("change", () => {
    state.activeCourseId = courseSelect.value;
    paint();
  });

  courseAdd.addEventListener("click", () => {
    const course = makeCourse({ name: "" });
    state.courses.push(course);
    state.activeCourseId = course.id;
    paint();
    courseNameEl.focus();
    courseNameEl.select();
  });

  function openRemoveCourseDialog() {
    if (state.courses.length <= 1) return;
    const course = activeCourse();
    if (removeCourseName) {
      removeCourseName.textContent = course.name.trim() || "Untitled course";
    }
    if (typeof removeCourseDialog.showModal === "function") {
      removeCourseDialog.showModal();
    } else {
      removeCourseDialog.setAttribute("open", "");
    }
  }

  function closeRemoveCourseDialog() {
    if (typeof removeCourseDialog.close === "function") {
      removeCourseDialog.close();
    } else {
      removeCourseDialog.removeAttribute("open");
    }
  }

  function confirmRemoveCourse() {
    if (state.courses.length <= 1) return;
    const course = activeCourse();
    const courseId = course.id;
    const label = course.name.trim() || "Untitled course";
    closeRemoveCourseDialog();
    removeWithUndo(
      `Removed “${label}”`,
      () => ({
        kind: "course",
        index: state.courses.findIndex((entry) => entry.id === courseId),
        activeCourseId: state.activeCourseId,
        course: cloneJson(course),
      }),
      () => {
        deletedCourseIds.add(courseId);
        state.courses = state.courses.filter((entry) => entry.id !== courseId);
        if (!state.courses.some((entry) => entry.id === state.activeCourseId)) {
          state.activeCourseId = state.courses[0].id;
        }
      }
    );
  }

  courseRemove.addEventListener("click", () => {
    openRemoveCourseDialog();
  });

  removeCourseConfirm.addEventListener("click", () => {
    confirmRemoveCourse();
  });

  removeCourseCancel.addEventListener("click", () => {
    closeRemoveCourseDialog();
  });

  removeCourseClose.addEventListener("click", () => {
    closeRemoveCourseDialog();
  });

  removeCourseDialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    closeRemoveCourseDialog();
  });

  undoAction.addEventListener("click", () => {
    performUndo();
  });

  if (undoLast) {
    undoLast.addEventListener("click", () => {
      performUndo();
    });
  }

  courseNameEl.addEventListener("input", () => {
    const course = activeCourse();
    course.name = courseNameEl.value;
    const option = courseSelect.selectedOptions[0];
    if (option) option.textContent = course.name.trim() || "Untitled course";
    const open = folderListEl?.querySelector(`.grades-course-row[aria-current="true"] .grades-course-open`);
    if (open) open.textContent = course.name.trim() || "Untitled course";
    const menu = folderListEl?.querySelector(
      `.grades-course-row[aria-current="true"] .grades-course-folder-menu`
    );
    if (menu) menu.setAttribute("aria-label", `Folder for ${course.name.trim() || "Untitled course"}`);
    save();
  });

  scoreModeBar.addEventListener("click", (event) => {
    const button = event.target.closest("[data-score-mode]");
    if (!button) return;
    const nextMode = button.dataset.scoreMode === "points" ? "points" : "percent";
    const course = activeCourse();
    convertCourseMode(course, nextMode);
    paint();
  });

  goalEl.addEventListener("input", () => {
    const cleaned = sanitizeDecimalInput(goalEl.value);
    if (cleaned !== goalEl.value) goalEl.value = cleaned;
    activeCourse().goal = goalEl.value;
    save();
    compute();
  });

  catAdd.addEventListener("click", () => {
    const scrollX = window.scrollX;
    const scrollY = window.scrollY;
    const category = makeCategory({
      type: "custom",
      name: "",
      weight: "10",
      count: 3,
      dropLowest: "0",
    });
    activeCourse().categories.push(category);
    paint();
    const nameInput = setupEl.querySelector(
      `.grades-setup-row[data-cat-id="${CSS.escape(category.id)}"] input[aria-label$=" name"]`
    );
    if (nameInput) {
      nameInput.focus({ preventScroll: true });
      nameInput.select();
    }
    window.scrollTo(scrollX, scrollY);
  });

  exportOpen.addEventListener("click", () => {
    openExportDialog();
  });

  exportClose.addEventListener("click", () => {
    closeExportDialog();
  });

  exportCancel.addEventListener("click", () => {
    closeExportDialog();
  });

  exportDialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    closeExportDialog();
  });

  exportAll.addEventListener("click", () => {
    exportList.querySelectorAll('input[type="checkbox"]').forEach((input) => {
      input.checked = true;
    });
    setExportNote("");
  });

  exportNone.addEventListener("click", () => {
    exportList.querySelectorAll('input[type="checkbox"]').forEach((input) => {
      input.checked = false;
    });
    setExportNote("");
  });

  if (folderAdd) {
    folderAdd.addEventListener("click", () => {
      if (!Array.isArray(state.folders)) state.folders = [];
      const folder = { id: uid(), name: "New folder", collapsed: false };
      state.folders.push(folder);
      paint();
      const input = folderListEl?.querySelector(`[data-folder-id="${CSS.escape(folder.id)}"] input`);
      if (input) {
        input.focus();
        input.select();
      }
    });
  }

  if (courseFolderEl) {
    courseFolderEl.addEventListener("change", () => {
      const course = activeCourse();
      const next = courseFolderEl.value;
      if (next === "__new__") {
        if (!Array.isArray(state.folders)) state.folders = [];
        const folder = { id: uid(), name: "New folder", collapsed: false };
        state.folders.push(folder);
        course.folderId = folder.id;
        paint();
        const input = folderListEl?.querySelector(`[data-folder-id="${CSS.escape(folder.id)}"] input`);
        if (input) {
          input.focus();
          input.select();
        }
        return;
      }
      course.folderId = folderById(next) ? next : null;
      paint();
    });
  }

  exportDownload.addEventListener("click", () => {
    const courses = selectedExportCourses();
    if (!courses.length) {
      setExportNote("Pick at least one course to export.");
      return;
    }
    downloadBlob(
      exportFilename(courses),
      new Blob([buildExportXlsx(courses)], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      })
    );
    closeExportDialog();
  });

  window.addEventListener("storage", (event) => {
    if (event.key !== STORAGE_KEY) return;
    if (mergeSavedCourses()) paint();
  });

  window.addEventListener("focus", () => {
    if (mergeSavedCourses()) paint();
  });

  paint();
})();
