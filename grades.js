(function () {
  const STORAGE_KEY = "pie-grades-v2";
  const LEGACY_KEY = "pie-grades";

  const PRESETS = [
    { type: "attendance", label: "Attendance" },
    { type: "homework", label: "Homework" },
    { type: "quizzes", label: "Quizzes" },
    { type: "exams", label: "Exams" },
    { type: "projects", label: "Projects" },
    { type: "custom", label: "Custom" },
  ];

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
  const goalWrap = document.querySelector("#grades-goal-wrap");
  const solveForEl = document.querySelector("#grades-solve-for");
  const assumeOtherEl = document.querySelector("#grades-assume-other");
  const assumeWrap = document.querySelector("#grades-assume-wrap");
  const neededCheck = document.querySelector("#grades-needed-check");
  const neededEyebrow = document.querySelector("#grades-needed-eyebrow");
  const goalDirectionBar = document.querySelector("#grades-goal-direction");
  const scoreModeBar = document.querySelector("#grades-score-mode");
  const scoresHint = document.querySelector("#grades-scores-hint");

  function uid() {
    return `g-${Math.random().toString(36).slice(2, 9)}`;
  }

  function num(value) {
    if (value === "" || value == null) return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }

  function formatGrade(value) {
    if (!Number.isFinite(value)) return "—";
    const rounded = Math.round(value * 100) / 100;
    return `${rounded % 1 === 0 ? rounded.toFixed(0) : rounded.toFixed(2)}%`;
  }

  function presetLabel(type) {
    return PRESETS.find((p) => p.type === type)?.label || "Custom";
  }

  function defaultItemName(type, index) {
    const labels = {
      attendance: "Day",
      homework: "HW",
      quizzes: "Quiz",
      exams: "Exam",
      projects: "Project",
      custom: "Item",
    };
    return `${labels[type] || "Item"} ${index + 1}`;
  }

  function makeItems(type, count, existing) {
    const n = Math.max(1, Math.min(40, Math.round(count) || 1));
    const prior = Array.isArray(existing) ? existing : [];
    const items = [];
    for (let i = 0; i < n; i += 1) {
      const prev = prior[i];
      items.push(
        prev
          ? {
              id: prev.id || uid(),
              name: String(prev.name || defaultItemName(type, i)),
              score: prev.score == null ? "" : String(prev.score),
              earned: prev.earned == null ? "" : String(prev.earned),
              possible: prev.possible == null ? "" : String(prev.possible),
              weightOverride:
                prev.weightOverride == null || prev.weightOverride === ""
                  ? ""
                  : String(prev.weightOverride),
              exempt: Boolean(prev.exempt),
            }
          : {
              id: uid(),
              name: defaultItemName(type, i),
              score: "",
              earned: "",
              possible: "",
              weightOverride: "",
              exempt: false,
            }
      );
    }
    return items;
  }

  function makeCategory(partial) {
    const type = partial?.type || "homework";
    const count = num(partial?.count) ?? (partial?.items?.length || 5);
    return {
      id: partial?.id || uid(),
      type,
        name: partial?.name != null ? String(partial.name) : presetLabel(type),
      weight: String(partial?.weight ?? "20"),
      dropLowest: String(partial?.dropLowest ?? "0"),
      count: String(count),
      items: makeItems(type, count, partial?.items),
    };
  }

  function makeCourse(partial) {
    return {
      id: partial?.id || uid(),
      name: partial?.name != null ? String(partial.name) : "New course",
      goal: String(partial?.goal ?? "90"),
      goalDirection: partial?.goalDirection === "item" ? "item" : "course",
      scoreMode: partial?.scoreMode === "points" ? "points" : "percent",
      solveFor: partial?.solveFor != null ? String(partial.solveFor) : "auto",
      assumeOther: partial?.assumeOther == null ? "" : String(partial.assumeOther),
      whatIfs: partial?.whatIfs && typeof partial.whatIfs === "object" ? partial.whatIfs : {},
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
                { id: uid(), name: "Exam 1", score: "", earned: "", possible: "", weightOverride: "15" },
                { id: uid(), name: "Exam 2", score: "", earned: "", possible: "", weightOverride: "20" },
                { id: uid(), name: "Final", score: "", earned: "", possible: "", weightOverride: "30" },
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
      name: "Calculus I",
      goal: "90",
      categories: [
        makeCategory({
          type: "homework",
          weight: "20",
          count: 8,
          dropLowest: "2",
          items: [
            { id: uid(), name: "HW 1", score: "95", weightOverride: "" },
            { id: uid(), name: "HW 2", score: "88", weightOverride: "" },
            { id: uid(), name: "HW 3", score: "72", weightOverride: "" },
            { id: uid(), name: "HW 4", score: "91", weightOverride: "" },
            { id: uid(), name: "HW 5", score: "86", weightOverride: "" },
            { id: uid(), name: "HW 6", score: "", weightOverride: "" },
            { id: uid(), name: "HW 7", score: "", weightOverride: "" },
            { id: uid(), name: "HW 8", score: "", weightOverride: "" },
          ],
        }),
        makeCategory({
          type: "quizzes",
          weight: "15",
          count: 4,
          dropLowest: "1",
          items: [
            { id: uid(), name: "Quiz 1", score: "90", weightOverride: "" },
            { id: uid(), name: "Quiz 2", score: "78", weightOverride: "" },
            { id: uid(), name: "Quiz 3", score: "94", weightOverride: "" },
            { id: uid(), name: "Quiz 4", score: "", weightOverride: "" },
          ],
        }),
        makeCategory({
          type: "exams",
          weight: "65",
          count: 3,
          dropLowest: "0",
          items: [
            { id: uid(), name: "Exam 1", score: "84", weightOverride: "15" },
            { id: uid(), name: "Exam 2", score: "", weightOverride: "20" },
            { id: uid(), name: "Final", score: "", weightOverride: "30" },
          ],
        }),
      ],
    });
    return { version: 2, activeCourseId: course.id, courses: [course] };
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
        items: [{ id: uid(), name: row.name || "Score", score: String(row.score ?? ""), weightOverride: String(row.weight ?? "") }],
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
          items: [{ id: uid(), name: "Final", score: "", weightOverride: String(finalW) }],
        })
      );
    }
    const course = makeCourse({
      name: "Imported course",
      goal: String(raw.goal ?? "90"),
      categories,
    });
    return { version: 2, activeCourseId: course.id, courses: [course] };
  }

  function loadState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (saved && saved.version === 2 && Array.isArray(saved.courses) && saved.courses.length) {
        return {
          version: 2,
          activeCourseId: saved.activeCourseId || saved.courses[0].id,
          courses: saved.courses.map(makeCourse),
        };
      }
    } catch (error) {
      // Fall through to legacy or defaults.
    }
    try {
      const legacy = JSON.parse(localStorage.getItem(LEGACY_KEY) || "null");
      const migrated = migrateLegacy(legacy);
      if (migrated) return migrated;
    } catch (error) {
      // Defaults stay in place.
    }
    return blankState();
  }

  let state = loadState();

  function activeCourse() {
    return state.courses.find((c) => c.id === state.activeCourseId) || state.courses[0];
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      // The page still works for this visit if storage is blocked.
    }
  }

  function syncItemCount(category) {
    const count = Math.max(1, Math.min(40, Math.round(num(category.count) || category.items.length || 1)));
    category.count = String(count);
    category.items = makeItems(category.type, count, category.items);
  }

  function categoryActiveWeights(category, droppedIds) {
    const catWeight = Math.max(0, num(category.weight) || 0);
    const active = category.items.filter((item) => !item.exempt && !droppedIds.has(item.id));
    const overrides = active.map((item) => num(item.weightOverride));
    const overrideSum = overrides.reduce((sum, value) => sum + (value != null && value > 0 ? value : 0), 0);
    const freeCount = active.filter((_, index) => overrides[index] == null || overrides[index] <= 0).length;
    const leftover = Math.max(0, catWeight - overrideSum);
    const equal = freeCount ? leftover / freeCount : 0;
    return new Map(
      active.map((item, index) => {
        const override = overrides[index];
        const courseWeight = override != null && override > 0 ? override : equal;
        return [item.id, { courseWeight, overridden: override != null && override > 0 }];
      })
    );
  }

  function analyze() {
    const course = activeCourse();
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

  function pickDefaultSolveFor(remaining) {
    if (!remaining.length) return "all";
    const finalish = remaining.find((row) => /final/i.test(row.name));
    if (finalish) return finalish.id;
    return remaining.slice().sort((a, b) => b.courseWeight - a.courseWeight)[0].id;
  }

  function resolveTarget(course, remaining) {
    let solveFor = course.solveFor || "auto";
    if (solveFor === "auto") solveFor = pickDefaultSolveFor(remaining);
    if (solveFor === "all") {
      return {
        target: {
          id: "all",
          name: "all remaining work",
          courseWeight: remaining.reduce((sum, row) => sum + row.courseWeight, 0),
        },
        others: [],
        mode: "all",
      };
    }
    if (!remaining.some((row) => row.id === solveFor)) {
      solveFor = pickDefaultSolveFor(remaining);
    }
    if (solveFor === "all") {
      return {
        target: {
          id: "all",
          name: "all remaining work",
          courseWeight: remaining.reduce((sum, row) => sum + row.courseWeight, 0),
        },
        others: [],
        mode: "all",
      };
    }
    const target = remaining.find((row) => row.id === solveFor);
    const others = remaining.filter((row) => row.id !== target.id);
    return { target, others, mode: others.length ? "item" : "all" };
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

  function goalPlan(result) {
    const { course, earned, remainWeight, totalWeight, remaining, current, goal } = result;
    if (remainWeight <= 0 || totalWeight <= 0 || !remaining.length) {
      return { figure: null, direction: course.goalDirection, target: null, otherWeight: 0, assume: null, projected: null };
    }

    const direction = course.goalDirection === "item" ? "item" : "course";

    if (direction === "item") {
      let trialEarned = 0;
      let trialWeight = 0;
      let filled = 0;
      const blanks = [];
      remaining.forEach((row) => {
        const trial = whatIfPercent(row, course);
        if (trial == null) {
          blanks.push(row);
          return;
        }
        filled += 1;
        trialEarned += trial * row.courseWeight;
        trialWeight += row.courseWeight;
      });
      const projectedDenom = result.doneWeight + trialWeight;
      const projected = projectedDenom > 0 ? (earned + trialEarned) / projectedDenom : null;
      return {
        figure: projected,
        direction,
        target: null,
        mode: "whatif",
        others: remaining,
        otherWeight: remainWeight,
        assume: null,
        projected,
        filled,
        blanks,
        trialWeight,
      };
    }

    const { target, others, mode } = resolveTarget(course, remaining);
    const otherWeight = others.reduce((sum, row) => sum + row.courseWeight, 0);
    let assume = num(course.assumeOther);
    if (assume == null) assume = current != null ? current : goal != null ? goal : 0;

    if (goal == null) {
      return {
        figure: null,
        direction,
        target,
        mode,
        others,
        otherWeight,
        assume,
        projected: null,
      };
    }

    const targetWeight = mode === "all" ? remainWeight : target.courseWeight;
    const otherPart = mode === "all" ? 0 : assume * otherWeight;
    const needed = (goal * totalWeight - earned - otherPart) / targetWeight;
    const projected = (earned + otherPart + needed * targetWeight) / totalWeight;
    return {
      figure: needed,
      direction,
      target,
      mode,
      others,
      otherWeight,
      assume,
      projected,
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

  function numberInput(value, attrs) {
    const input = document.createElement("input");
    input.type = "number";
    input.inputMode = "decimal";
    input.value = value;
    Object.entries(attrs || {}).forEach(([key, val]) => {
      if (key === "className") input.className = val;
      else input.setAttribute(key, val);
    });
    return input;
  }

  function textInput(value, attrs) {
    const input = document.createElement("input");
    input.type = "text";
    input.value = value;
    Object.entries(attrs || {}).forEach(([key, val]) => {
      if (key === "className") input.className = val;
      else input.setAttribute(key, val);
    });
    return input;
  }

  function renderCourses() {
    const course = activeCourse();
    courseSelect.replaceChildren();
    state.courses.forEach((item) => {
      const option = document.createElement("option");
      option.value = item.id;
      option.textContent = item.name || "Untitled course";
      option.selected = item.id === course.id;
      courseSelect.append(option);
    });
    if (document.activeElement !== courseNameEl) {
      courseNameEl.value = course.name;
    }
    if (document.activeElement !== goalEl) {
      goalEl.value = course.goal;
    }
    if (document.activeElement !== assumeOtherEl) {
      assumeOtherEl.value = course.assumeOther;
    }
    courseRemove.disabled = state.courses.length <= 1;
    scoreModeBar.querySelectorAll("[data-score-mode]").forEach((button) => {
      const on = button.dataset.scoreMode === course.scoreMode;
      button.setAttribute("aria-pressed", on ? "true" : "false");
      button.setAttribute("aria-selected", on ? "true" : "false");
    });
    goalDirectionBar.querySelectorAll("[data-goal-direction]").forEach((button) => {
      const on = button.dataset.goalDirection === course.goalDirection;
      button.setAttribute("aria-pressed", on ? "true" : "false");
      button.setAttribute("aria-selected", on ? "true" : "false");
    });
    document.documentElement.dataset.gradeScoreMode = course.scoreMode;
    document.documentElement.dataset.gradeGoalDirection = course.goalDirection;
    if (scoresHint) {
      scoresHint.textContent =
        course.scoreMode === "points"
          ? "Enter points earned and points possible. Category weights still use % of the course. Drop lowest and Exempt work the same way."
          : "Items share their category evenly unless you set a weight. Drop lowest skips weak scores. Exempt leaves work out entirely — not a 0% and not a 100%.";
    }
  }

  function renderSetup() {
    const course = activeCourse();
    setupEl.replaceChildren();

    course.categories.forEach((category, index) => {
      const row = document.createElement("div");
      row.className = "grades-setup-row";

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
        category.type = type.value;
        if (!category.name || PRESETS.some((p) => p.label === category.name)) {
          category.name = presetLabel(category.type);
        }
        syncItemCount(category);
        paint();
      });

      const name = textInput(category.name, {
        "aria-label": `Category ${index + 1} name`,
        maxlength: "60",
        placeholder: category.type === "custom" ? "Name this category" : "Category name",
      });
      name.addEventListener("input", () => {
        category.name = name.value;
        save();
        const title = categoriesEl.querySelector(`[data-cat-title="${category.id}"]`);
        if (title) title.textContent = category.name || "Untitled";
        compute();
      });

      const weight = numberInput(category.weight, {
        min: "0",
        max: "100",
        step: "0.01",
        "aria-label": `Category ${index + 1} course percent`,
      });
      weight.addEventListener("input", () => {
        category.weight = weight.value;
        const meta = categoriesEl.querySelector(`[data-cat-id="${category.id}"] .grades-cat-meta`);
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
        category.count = count.value;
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
        course.categories = course.categories.filter((item) => item.id !== category.id);
        paint();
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
      const scoreInput = row.querySelector('input[data-field="score"]');
      const weightInput = row.querySelector('input[data-field="weight"]');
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
      if (weightInput) weightInput.disabled = exempt;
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
      if (!exempt && weightInput && weightInput.dataset.equal === "1" && !weightInput.matches(":focus")) {
        if (!category) return;
        const weights = categoryActiveWeights(category, dropMap);
        const meta = weights.get(id);
        if (meta) {
          weightInput.placeholder = String(Math.round(meta.courseWeight * 100) / 100);
          weightInput.title = `Equal share ≈ ${formatGrade(meta.courseWeight)} of the course`;
        }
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
        ? "<span>Item</span><span>Earned</span><span>Possible</span><span>Weight % (course)</span><span></span><span></span>"
        : "<span>Item</span><span>Score %</span><span>Weight % (course)</span><span></span><span></span>";

      const list = document.createElement("div");
      list.className = "grades-items";

      const activeWeights = categoryActiveWeights(category, dropMap);
      category.items.forEach((item, index) => {
        const meta = activeWeights.get(item.id) || {
          courseWeight: 0,
          overridden: num(item.weightOverride) != null && num(item.weightOverride) > 0,
        };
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

        if (pointsMode) {
          const earned = numberInput(item.earned, {
            min: "0",
            step: "0.01",
            placeholder: item.exempt ? "Exempt" : "Earned",
            "aria-label": `${category.name} item ${index + 1} points earned`,
            "data-field": "earned",
          });
          const possible = numberInput(item.possible, {
            min: "0",
            step: "0.01",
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
          const score = numberInput(item.score, {
            min: "0",
            max: "100",
            step: "0.01",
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

        const weight = numberInput(item.weightOverride, {
          min: "0",
          max: "100",
          step: "0.01",
          placeholder:
            item.exempt || dropMap.has(item.id)
              ? "—"
              : String(Math.round(meta.courseWeight * 100) / 100),
          "aria-label": `${category.name} item ${index + 1} course weight override`,
          "data-field": "weight",
        });
        weight.disabled = item.exempt;
        weight.dataset.equal = meta.overridden ? "0" : "1";
        weight.title = item.exempt
          ? "Exempt work is left out of the course total"
          : dropMap.has(item.id)
            ? "Dropped for now — weight goes to the other items"
            : meta.overridden
              ? "Custom course weight"
              : `Equal share ≈ ${formatGrade(meta.courseWeight)} of the course`;
        weight.addEventListener("input", () => {
          item.weightOverride = weight.value;
          weight.dataset.equal = num(weight.value) != null && num(weight.value) > 0 ? "0" : "1";
          save();
          compute();
          refreshItemMarks();
        });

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

        const tag = document.createElement("span");
        tag.className = "grade-item-tag";
        if (item.exempt) tag.textContent = "Exempt";
        else if (dropMap.has(item.id)) tag.textContent = "Dropped";
        else if (itemPercent(item, course.scoreMode) == null) tag.textContent = "Open";
        else tag.textContent = "In";

        row.append(name, scoreFields, weight, exemptBtn, tag);
        list.append(row);
      });

      panel.append(summary, cols, list);
      categoriesEl.append(panel);
    });
  }

  function renderSolveFor(remaining, selected) {
    const focus = document.activeElement === solveForEl;
    const value = selected || pickDefaultSolveFor(remaining);
    solveForEl.replaceChildren();
    if (!remaining.length) {
      const empty = document.createElement("option");
      empty.value = "";
      empty.textContent = "No open items";
      solveForEl.append(empty);
      return;
    }
    remaining.forEach((row) => {
      const option = document.createElement("option");
      option.value = row.id;
      option.textContent = `${row.name} · ${formatGrade(row.courseWeight)} of course`;
      solveForEl.append(option);
    });
    if (remaining.length > 1) {
      const all = document.createElement("option");
      all.value = "all";
      all.textContent = "All remaining work (average)";
      solveForEl.append(all);
    }
    const exists = [...solveForEl.options].some((option) => option.value === value);
    solveForEl.value = exists ? value : pickDefaultSolveFor(remaining);
    if (focus) solveForEl.focus();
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

    const overrideWarnings = result.course.categories
      .map((category) => {
        const catWeight = Math.max(0, num(category.weight) || 0);
        const overrideSum = category.items.reduce((sum, item) => {
          if (item.exempt) return sum;
          const value = num(item.weightOverride);
          return sum + (value != null && value > 0 ? value : 0);
        }, 0);
        if (overrideSum > catWeight + 0.05) {
          return `${category.name} item weights (${formatGrade(overrideSum)}) exceed the category (${formatGrade(catWeight)}).`;
        }
        return null;
      })
      .filter(Boolean);

    if (overrideWarnings.length) {
      weightNote.textContent = overrideWarnings.join(" ");
    } else if (categoryWeightSum > 0 && Math.abs(categoryWeightSum - 100) > 0.05) {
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

    const selectedSolve =
      result.course.solveFor === "auto" ? pickDefaultSolveFor(remaining) : result.course.solveFor;
    renderSolveFor(remaining, selectedSolve);
    const direction = result.course.goalDirection === "item" ? "item" : "course";
    const solvingItem = solveForEl.value && solveForEl.value !== "all";
    courseFields.hidden = direction !== "course";
    whatIfPanel.hidden = direction !== "item";
    assumeWrap.hidden = direction !== "course" || !solvingItem || remaining.length <= 1;
    if (direction === "item") renderWhatIfList(remaining, result.course);
    neededEl.classList.remove("is-go", "is-hold");
    remainingEl.replaceChildren();
    neededCheck.hidden = true;

    if (remainWeight <= 0) {
      neededEyebrow.textContent = "Course grade";
      neededEl.textContent = current == null ? "—" : formatGrade(current);
      whatIfPanel.hidden = true;
      if (current == null) {
        neededNote.textContent = "Nothing left open yet.";
        remainingEl.hidden = true;
      } else if (goal != null && current >= goal) {
        neededEl.classList.add("is-go");
        neededNote.textContent = `All scored work is in. You are at or above a ${formatGrade(goal)} goal.`;
        remainingEl.hidden = true;
      } else if (goal != null) {
        neededEl.classList.add("is-hold");
        neededNote.textContent = `All scored work is in, short of a ${formatGrade(goal)} goal.`;
        remainingEl.hidden = true;
      } else {
        neededNote.textContent = "Set a course grade you want, or try scores on open work.";
        remainingEl.hidden = true;
      }
      return;
    }

    const { figure, target, mode, assume, otherWeight, projected, blanks, filled } = plan;

    if (direction === "course") {
      neededEyebrow.textContent =
        mode === "all" ? "You need on remaining work" : `You need on ${target.name}`;
      if (goal == null) {
        neededEl.textContent = "—";
        neededNote.textContent = "Enter the course grade you want.";
        remainingEl.hidden = remaining.length === 0;
        return;
      }
      neededEl.textContent = formatGrade(figure);
      if (figure <= 0) {
        neededEl.classList.add("is-go");
        neededNote.textContent =
          mode === "all"
            ? `You already clear a ${formatGrade(goal)} course grade even if remaining work is 0.`
            : `You already clear a ${formatGrade(goal)} course grade even with a 0 on ${target.name}.`;
      } else if (figure > 100) {
        neededEl.classList.add("is-hold");
        neededNote.textContent =
          mode === "all"
            ? `You would need above 100% on remaining work to finish at ${formatGrade(goal)}.`
            : `You would need above 100% on ${target.name} to finish the course at ${formatGrade(goal)}.`;
      } else {
        neededEl.classList.add("is-go");
        neededNote.textContent =
          mode === "all"
            ? `Average this on all open work to finish the course at ${formatGrade(goal)}.`
            : `Get this on ${target.name} to finish the course at ${formatGrade(goal)}.`;
      }
      neededCheck.hidden = false;
      neededCheck.textContent =
        mode === "item" && otherWeight > 0
          ? `If you get ${formatGrade(figure)} on ${target.name} and ${formatGrade(assume)} on the other open work, the course lands at ${formatGrade(projected)}.`
          : `If you get ${formatGrade(figure)} on that, the course lands at ${formatGrade(projected)}.`;
      remaining.forEach((row) => {
        const li = document.createElement("li");
        const mark = plan.target && plan.target.id === row.id ? " ← chosen item" : "";
        li.textContent = `${row.category}: ${row.name} · ${formatGrade(row.courseWeight)}${mark}`;
        remainingEl.append(li);
      });
      remainingEl.hidden = remaining.length === 0;
      return;
    }

    neededEyebrow.textContent = "Your course grade would be";
    if (figure == null || filled === 0) {
      neededEl.textContent = "—";
      neededNote.textContent = "Type what-if scores on the open items below.";
      remainingEl.hidden = true;
      return;
    }
    neededEl.textContent = formatGrade(figure);
    if (goal != null && figure + 0.05 >= goal) neededEl.classList.add("is-go");
    else if (goal != null) neededEl.classList.add("is-hold");
    neededNote.textContent =
      blanks.length === 0
        ? `Using your what-if scores on all ${filled} open item${filled === 1 ? "" : "s"}.`
        : `Using ${filled} what-if score${filled === 1 ? "" : "s"}; ${blanks.length} open item${
            blanks.length === 1 ? " is" : "s are"
          } still blank.`;
    neededCheck.hidden = goal == null;
    if (goal != null) {
      neededCheck.textContent =
        figure + 0.05 >= goal
          ? `That meets your ${formatGrade(goal)} course goal.`
          : `That is short of your ${formatGrade(goal)} course goal.`;
    }
    remainingEl.hidden = true;
  }

  function renderWhatIfList(remaining, course) {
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
      const rowEl = document.createElement("div");
      rowEl.className = "grades-whatif-row";
      const label = document.createElement("div");
      label.className = "grades-whatif-label";
      const title = document.createElement("strong");
      title.textContent = row.name;
      const meta = document.createElement("span");
      meta.textContent = `${row.category} · ${formatGrade(row.courseWeight)}`;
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
        const earned = numberInput(saved.earned || "", {
          min: "0",
          step: "0.01",
          placeholder: "Earned",
          "aria-label": `What-if points earned for ${row.name}`,
          "data-field": "earned",
          "data-what-if-id": row.id,
        });
        const possible = numberInput(saved.possible || "", {
          min: "0",
          step: "0.01",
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
        const score = numberInput(saved.score || "", {
          min: "0",
          max: "100",
          step: "0.01",
          placeholder: "What-if %",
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
        if (typeof again.setSelectionRange === "function" && again.type !== "number") {
          const end = again.value.length;
          again.setSelectionRange(end, end);
        }
      }
    }
  }

  function paint() {
    renderCourses();
    renderSetup();
    renderScorePanels();
    compute();
    save();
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

  courseRemove.addEventListener("click", () => {
    if (state.courses.length <= 1) return;
    state.courses = state.courses.filter((course) => course.id !== state.activeCourseId);
    state.activeCourseId = state.courses[0].id;
    paint();
  });

  courseNameEl.addEventListener("input", () => {
    const course = activeCourse();
    course.name = courseNameEl.value;
    const option = courseSelect.selectedOptions[0];
    if (option) option.textContent = course.name.trim() || "Untitled course";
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

  goalDirectionBar.addEventListener("click", (event) => {
    const button = event.target.closest("[data-goal-direction]");
    if (!button) return;
    activeCourse().goalDirection = button.dataset.goalDirection === "item" ? "item" : "course";
    save();
    compute();
    renderCourses();
  });

  goalEl.addEventListener("input", () => {
    activeCourse().goal = goalEl.value;
    save();
    compute();
  });

  solveForEl.addEventListener("change", () => {
    activeCourse().solveFor = solveForEl.value || "auto";
    save();
    compute();
  });

  assumeOtherEl.addEventListener("input", () => {
    activeCourse().assumeOther = assumeOtherEl.value;
    save();
    compute();
  });

  catAdd.addEventListener("click", () => {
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
      `.grades-setup-row:last-child input[aria-label="Category ${activeCourse().categories.length} name"]`
    );
    if (nameInput) {
      nameInput.focus();
      nameInput.select();
    }
  });

  paint();
})();
