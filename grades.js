(function () {
  const rowsEl = document.querySelector("#grades-rows");
  const addBtn = document.querySelector("#grades-add");
  const currentEl = document.querySelector("#grades-current");
  const currentNote = document.querySelector("#grades-current-note");
  const neededEl = document.querySelector("#grades-needed");
  const neededNote = document.querySelector("#grades-needed-note");
  const finalWeightEl = document.querySelector("#grades-final-weight");
  const goalEl = document.querySelector("#grades-goal");
  const STORAGE_KEY = "pie-grades";

  let rows = [
    { id: uid(), name: "Homework", score: "92", weight: "20" },
    { id: uid(), name: "Quizzes", score: "88", weight: "15" },
    { id: uid(), name: "Midterm", score: "84", weight: "25" },
  ];
  let finalWeight = "20";
  let goal = "90";

  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (saved && Array.isArray(saved.rows) && saved.rows.length) {
      rows = saved.rows.map((row) => ({
        id: row.id || uid(),
        name: String(row.name || ""),
        score: String(row.score ?? ""),
        weight: String(row.weight ?? ""),
      }));
    }
    if (saved && saved.finalWeight != null) finalWeight = String(saved.finalWeight);
    if (saved && saved.goal != null) goal = String(saved.goal);
  } catch (error) {
    // Defaults stay in place if storage is blocked or corrupt.
  }

  finalWeightEl.value = finalWeight;
  goalEl.value = goal;

  function uid() {
    return `g-${Math.random().toString(36).slice(2, 9)}`;
  }

  function num(value) {
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  }

  function formatGrade(value) {
    if (!Number.isFinite(value)) return "—";
    const rounded = Math.round(value * 100) / 100;
    return `${rounded % 1 === 0 ? rounded.toFixed(0) : rounded.toFixed(2)}%`;
  }

  function save() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          rows,
          finalWeight: finalWeightEl.value,
          goal: goalEl.value,
        })
      );
    } catch (error) {
      // The page still works for this visit if storage is blocked.
    }
  }

  function readRows() {
    return rows
      .map((row) => ({
        name: row.name.trim(),
        score: num(row.score),
        weight: num(row.weight),
      }))
      .filter((row) => row.score !== null && row.weight !== null && row.weight > 0);
  }

  function compute() {
    const ready = readRows();
    const earned = ready.reduce((sum, row) => sum + row.score * row.weight, 0);
    const weightSum = ready.reduce((sum, row) => sum + row.weight, 0);
    const current = weightSum > 0 ? earned / weightSum : null;
    const finalW = num(finalWeightEl.value);
    const target = num(goalEl.value);

    if (current === null) {
      currentEl.textContent = "—";
      currentNote.textContent = "Add a score and a weight to begin.";
      neededEl.textContent = "—";
      neededEl.classList.remove("is-go", "is-hold");
      neededNote.textContent = "Enter scores to see what you need on the final.";
      return;
    }

    currentEl.textContent = formatGrade(current);
    currentNote.textContent =
      ready.length === 1
        ? `From 1 score totaling ${formatGrade(weightSum)} of the course so far.`
        : `From ${ready.length} scores totaling ${formatGrade(weightSum)} of the course so far.`;

    if (finalW === null || finalW <= 0 || target === null) {
      neededEl.textContent = "—";
      neededEl.classList.remove("is-go", "is-hold");
      neededNote.textContent = "Set the final weight and the overall goal.";
      return;
    }

    const courseTotal = weightSum + finalW;
    const needed = (target * courseTotal - earned) / finalW;
    neededEl.textContent = formatGrade(needed);
    neededEl.classList.remove("is-go", "is-hold");

    if (needed <= 0) {
      neededEl.classList.add("is-go");
      neededNote.textContent = `You already clear a ${formatGrade(target)} overall, even with a 0 on the final.`;
    } else if (needed > 100) {
      neededEl.classList.add("is-hold");
      neededNote.textContent = `You would need above 100% on a ${formatGrade(finalW)} final to hit ${formatGrade(target)}.`;
    } else {
      neededEl.classList.add("is-go");
      neededNote.textContent = `Score at least this on a ${formatGrade(finalW)} final to finish at ${formatGrade(target)}.`;
    }
  }

  function render() {
    rowsEl.replaceChildren();
    rows.forEach((row, index) => {
      const el = document.createElement("div");
      el.className = "grade-row";
      el.dataset.id = row.id;

      const name = document.createElement("input");
      name.type = "text";
      name.dataset.field = "name";
      name.placeholder = "Category";
      name.value = row.name;
      name.setAttribute("aria-label", `Score ${index + 1} name`);

      const score = document.createElement("input");
      score.type = "number";
      score.dataset.field = "score";
      score.inputMode = "decimal";
      score.min = "0";
      score.max = "100";
      score.step = "0.01";
      score.placeholder = "0–100";
      score.value = row.score;
      score.setAttribute("aria-label", `Score ${index + 1} percent`);

      const weight = document.createElement("input");
      weight.type = "number";
      weight.dataset.field = "weight";
      weight.inputMode = "decimal";
      weight.min = "0";
      weight.max = "100";
      weight.step = "0.01";
      weight.placeholder = "Weight";
      weight.value = row.weight;
      weight.setAttribute("aria-label", `Score ${index + 1} weight`);

      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "grade-remove";
      remove.textContent = "Remove";
      remove.setAttribute("aria-label", `Remove score ${index + 1}`);
      remove.disabled = rows.length <= 1;
      remove.addEventListener("click", () => {
        if (rows.length <= 1) return;
        rows = rows.filter((item) => item.id !== row.id);
        render();
        save();
        compute();
      });

      [name, score, weight].forEach((input) => {
        input.addEventListener("input", () => {
          row[input.dataset.field] = input.value;
          save();
          compute();
        });
      });

      el.append(name, score, weight, remove);
      rowsEl.append(el);
    });
    compute();
  }

  addBtn.addEventListener("click", () => {
    rows.push({ id: uid(), name: "", score: "", weight: "" });
    render();
    save();
    const lastName = rowsEl.querySelector(".grade-row:last-child input[data-field='name']");
    if (lastName) lastName.focus();
  });

  finalWeightEl.addEventListener("input", () => {
    save();
    compute();
  });
  goalEl.addEventListener("input", () => {
    save();
    compute();
  });

  render();
})();
