/* Inspector and export tools for the local-file Shape Transformer. */
(function (app) {
  "use strict";

  const node = (id) => document.getElementById(id);
  let current;

  /** Compact readouts keep small nonzero determinants visible at the singularity cutoff. */
  function format(value, digits = 3) {
    if (!Number.isFinite(value)) return "out of range";
    if (value === 0) return "0";
    const magnitude = Math.abs(value);
    if (magnitude < 10 ** -digits || magnitude >= 1e6) {
      return Number(value.toPrecision(digits)).toExponential();
    }
    return String(Number(value.toFixed(digits)));
  }

  /** Round display-only coefficients, suppressing the tiny residue of common trig angles. */
  function coefficient(value) {
    if (Math.abs(value) < 1e-14) return "0.00";
    if (Math.abs(value) < 0.005 || Math.abs(value) >= 1e5) return format(value);
    return value.toFixed(2);
  }

  /** Join terms such as [[2, "a"], [−1, "b"], [3, ""]] into 2a − b + 3, leaving out zero terms. */
  function expression(terms) {
    const pieces = [];
    for (const [value, variable] of terms) {
      if (value === 0) continue;
      const sign = value < 0 ? "−" : "+", magnitude = Math.abs(value);
      const factor = variable && magnitude === 1 ? "" : format(magnitude);
      pieces.push((pieces.length ? " " + sign + " " : value < 0 ? "−" : "") + factor + variable);
    }
    return pieces.join("") || "0";
  }

  function element(tag, className, text) {
    const result = document.createElement(tag);
    if (className) result.className = className;
    if (text !== undefined) result.textContent = text;
    return result;
  }

  function writeMatrix(id, matrix) {
    const host = node(id);
    if (!matrix) {
      host.replaceChildren(element("p", "inspector-note", "No inverse exists at this determinant tolerance."));
      return;
    }
    let grid = host.firstElementChild;
    if (!grid || !grid.classList.contains("matrix-grid")) {
      grid = element("div", "matrix-grid");
      for (let i = 0; i < 9; i++) grid.append(element("span", "matrix-cell"));
      host.replaceChildren(grid);
    }
    matrix.flat().forEach((value, index) => {
      const cell = grid.children[index];
      const display = coefficient(value);
      if (cell.textContent !== display) cell.textContent = display;
      cell.title = String(value);
    });
  }

  function pair(point) {
    return "(" + point.map((v) => format(v)).join(", ") + ")";
  }

  /** Solve Av = λv for the 2 × 2 block only. Affine translations move points, not directions. */
  function describeEigen(eigen) {
    const { kind, values, vectors } = eigen;
    if (kind === "complex") {
      const value = values[0];
      return {
        lines: ["λ₁,₂ = " + format(value.real) + " ± " + format(Math.abs(value.imag)) + "i"],
        note: "The linear part has no real eigendirection."
      };
    }
    if (kind === "repeated") {
      const description = vectors.length === 2
        ? "Every direction is an eigendirection."
        : "Both roots share one eigendirection.";
      return {
        lines: ["λ₁ = λ₂ = " + format(values[0].real), "v = " + vectors.map(pair).join(", ")],
        note: description
      };
    }
    const lines = values.map((value, i) =>
      "λ" + (i === 0 ? "₁" : "₂") + " = " + format(value.real) + ", v = " + pair(vectors[i]));
    return { lines, note: "Each direction stays on its line through the origin." };
  }

  /** Substitute the chosen vertex into both row dot products M[x, y, 1]ᵀ. */
  function calculations(state) {
    const { vertexIndex: i, points, matrix, transformed } = state;
    if (!points[i]) return [];
    const operands = points[i];
    const literal = (v) => v < 0 ? "(" + format(v, 6) + ")" : format(v, 6);
    return ["x′", "y′"].map((symbol, row) => {
      const [a, b, shift] = matrix[row];
      const result = format(transformed[i][row], 6);
      const expression = literal(a) + "×" + literal(operands[0]) +
        " + " + literal(b) + "×" + literal(operands[1]) + " + " + literal(shift);
      const rounded = [a, b, shift, ...operands, transformed[i][row]]
        .some((v) => Number(format(v, 6)) !== v);
      return symbol + " = " + expression + (rounded ? " ≈ " : " = ") + result;
    });
  }

  function showVertices(state) {
    const { points, transformed, vertexIndex } = state;
    const select = node("vertex-select");
    if (select.options.length !== points.length) {
      const options = points.map((_, i) => {
        const option = element("option", "", "V" + (i + 1));
        option.value = String(i);
        return option;
      });
      select.replaceChildren(...options);
    }
    select.disabled = !points.length;
    select.value = String(vertexIndex);
    const lines = calculations(state);
    node("vertex-calculation").replaceChildren(...(lines.length
      ? lines.map((line) => element("div", "calculation-line", line))
      : [element("p", "inspector-note", "Add a vertex to see its calculation.")]));

    const body = node("coordinate-table");
    if (body.rows.length !== points.length) {
      const rows = points.map((_, i) => {
        const row = document.createElement("tr");
        const label = element("th", "", "V" + (i + 1));
        label.scope = "row";
        row.append(label, element("td"), element("td"));
        return row;
      });
      body.replaceChildren(...rows);
    }
    points.forEach((point, i) => {
      const row = body.rows[i];
      row.classList.toggle("selected-vertex", i === vertexIndex);
      [point, transformed[i]].forEach((coordinates, column) => {
        const cell = row.cells[column + 1];
        const display = pair(coordinates);
        if (cell.textContent !== display) cell.textContent = display;
      });
    });
  }

  /** Compare independently computed shoelace area with |det A| times the original area. */
  function areaCheck(state) {
    if (state.points.length < 3) return "Add at least three vertices to measure area.";
    const expected = Math.abs(state.determinant) * state.areaOriginal;
    const error = Math.abs(state.areaTransformed - expected);
    const tolerance = 1e-9 * Math.max(1, expected, state.areaTransformed);
    const equation = "|det M| × " + format(state.areaOriginal) + " = " + format(expected);
    return error <= tolerance ? equation + " · Shoelace verified" : equation + " · Numerical discrepancy";
  }

  /** Inspect the displayed animation frame using the same vertices and matrix as the canvas. */
  function render(state) {
    current = state;
    writeMatrix("composite-matrix", state.matrix);
    writeMatrix("inverse-matrix", state.inverse);
    node("determinant").textContent = format(state.determinant);
    const badge = node("orientation");
    const singular = Math.abs(state.determinant) < app.math.EPSILON;
    const status = singular ? "singular" : (state.determinant < 0 ? "flipped" : "preserved");
    badge.dataset.term = singular ? "singular" : "orientation";
    badge.classList.remove("singular", "flipped", "preserved");
    badge.classList.add("status-badge", status);
    badge.textContent = { singular: "Singular / Collapsed", flipped: "Orientation Flipped",
      preserved: "Orientation Preserved" }[status];
    node("original-area").textContent = format(state.areaOriginal);
    node("transformed-area").textContent = format(state.areaTransformed);
    node("area-check").textContent = areaCheck(state);
    node("rank").textContent = state.rank + " + " + (2 - state.rank) + " = 2";
    const eigen = describeEigen(state.eigen);
    node("eigen-result").replaceChildren(
      ...eigen.lines.map((line) => element("div", "eigen-pair", line)),
      element("p", "inspector-note", eigen.note + " Translation is excluded.")
    );
    showVertices(state);
  }

  function summaryText(state) {
    const printMatrix = (matrix) => matrix.map((row) => "[" + row.map(coefficient).join("  ") + "]").join("\n");
    const eigen = describeEigen(state.eigen);
    return [
      "Shape Kitchen — Shape Transformer",
      "Pipeline: " + (state.stepsDescription || "Identity"),
      "Animation t = " + format(state.t),
      "Composite matrix M\n" + printMatrix(state.matrix),
      "det(M) = " + format(state.determinant) + " · " + node("orientation").textContent,
      "Original area = " + format(state.areaOriginal) + " · Transformed shoelace area = " + format(state.areaTransformed),
      areaCheck(state),
      "Rank of the 2 × 2 part = " + state.rank + " · Nullity = " + (2 - state.rank),
      state.inverse ? "Inverse matrix\n" + printMatrix(state.inverse) : "Matrix is singular at the 1e−9 cutoff.",
      "Eigenvalues and eigenvectors of the linear part\n" + eigen.lines.join("\n") + "\n" + eigen.note,
      state.points.length ? "V" + (state.vertexIndex + 1) + "\n" + calculations(state).join("\n") : "",
      ...state.points.map((point, i) => "V" + (i + 1) + "   " + pair(point) + " → " + pair(state.transformed[i]))
    ].filter(Boolean).join("\n");
  }

  /** Copy with the Clipboard API or the selection-based fallback supported by local files. */
  async function copySummary() {
    if (!current) return false;
    const text = summaryText(current);
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch { /* A browser may deny clipboard access on file URLs. */ }
    const originalFocus = document.activeElement;
    const field = element("textarea");
    field.value = text;
    field.style.cssText = "position:fixed;left:-10000px;top:0;";
    document.body.append(field);
    try {
      field.select();
      return document.execCommand("copy");
    } catch {
      return false;
    } finally {
      field.remove();
      originalFocus?.focus({ preventScroll: true });
    }
  }

  /** Export the high-DPI canvas backing store, including exactly the visible plot layers. */
  function exportPng(canvas) {
    const link = element("a");
    link.download = "shape-transformer.png";
    link.href = canvas.toDataURL("image/png");
    document.body.append(link);
    link.click();
    link.remove();
  }

  app.inspector = Object.freeze({ format, expression, render, copySummary, exportPng });
})(globalThis.ShapeLab = globalThis.ShapeLab || {});

/* The controls own one ordered list of saved steps and one optional live preview. */
(function (lab) {
  "use strict";
  const math = lab.math;
  const shapes = lab.shapes;
  const solver = lab.solver;
  const guide = lab.guide;
  const game = lab.game;
  const format = lab.inspector.format;
  const byId = id => document.getElementById(id);
  const paths = {
    book: "M3 4h6q2 0 3 2 1-2 3-2h6v14h-6q-2 0-3 2-1-2-3-2H3z M12 6v14",
    chevron: "m7 10 5 5 5-5", moon: "M20 15.5A9 9 0 0 1 8.5 4 9 9 0 1 0 20 15.5z",
    sun: "M12 8a4 4 0 1 0 .01 0 M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5",
    reset: "M3 4v6h6 M4 10a8 8 0 1 1 1 8",
    download: "M12 3v12m-4-4 4 4 4-4 M4 16v4h16v-4",
    house: "M3 10 14 3l7 7v10H3z", square: "M4 4h16v16H4z",
    triangle: "M4 3v17h16z", arrow: "M3 8h10V4l8 8-8 8v-4H3z",
    star: "m12 2 3 6.4 7 1-5 4.9 1.2 7-6.2-3.4-6.2 3.4 1.2-7-5-4.9 7-1z",
    customShape: "m4 5 10-2 6 10-5 7-12-4z",
    sliders: "M4 6h5m5 0h6M4 12h10m4 0h2M4 18h2m5 0h9 M9 4v4m5 2v4m-7 2v4",
    plane: "M5 3v16h16 M3 6l2-3 2 3m11 11 3 2-3 2M10 8v3m5 1v3",
    matrix: "M7 3H4v18h3m10-18h3v18h-3 M9 8h.5m5 0h.5M9 15h.5m5 0h.5",
    translation: "M12 3v18M3 12h18 M9 6l3-3 3 3m-6 12 3 3 3-3M6 9l-3 3 3 3m12-6 3 3-3 3",
    rotation: "M20 4v6h-6 M20 10a8 8 0 1 0-1 8",
    scaling: "M4 13v7h7v-7z M13 4h7v7m-1-6-7 7",
    shear: "m8 5 13 0-5 14H3z", reflection: "M12 2v3m0 3v3m0 3v3m0 3v2M3 17l5-9v9zm18 0-5-9v9z",
    plus: "M12 5v14M5 12h14", minus: "M5 12h14",
    play: "m7 4 12 8-12 8z", pause: "M6 4h4v16H6z M14 4h4v16h-4z",
    focus: "M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5 M12 9a3 3 0 1 0 .01 0",
    layers: "m3 8 9-5 9 5-9 5z M3 12l9 5 9-5M3 16l9 5 9-5",
    copy: "M8 4h11v13h-3 M4 8h11v13H4z", undo: "M4 5v6h6 M4 11l3-3a7 7 0 1 1 0 10",
    mouse: "M6 9a6 6 0 0 1 12 0v6a6 6 0 0 1-12 0z M12 5v5",
    up: "M12 19V5m-6 6 6-6 6 6", down: "M12 5v14m-6-6 6 6 6-6",
    right: "M5 12h14m-6-6 6 6-6 6", left: "M19 12H5m6 6-6-6 6-6",
    flipX: "M2 12h3m3 0h3m3 0h3m3 0h2 M17 3l-9 5h9zm0 18-9-5h9z",
    halfHeight: "M4 12h16 M12 2v7m-3-3 3 3 3-3 M12 22v-7m-3 3 3-3 3 3",
    halfWidth: "M12 4v16 M2 12h7m-3-3 3 3-3 3 M22 12h-7m3-3-3 3 3 3",
    help: "M8.6 9.2a3.4 3.4 0 1 1 5.2 2.9c-1.2.8-1.8 1.4-1.8 2.7 M12 18.6v.1", close: "m6 6 12 12M18 6 6 18",
    bulb: "M9 18h6m-5 3h4 M12 3a6 6 0 0 0-3.7 10.7c.8.7 1.2 1.4 1.2 2.3h5c0-.9.4-1.6 1.2-2.3A6 6 0 0 0 12 3z",
    delete: "M4 6h16M8 6V3h8v3M6 6l1 15h10l1-15M10 10v7m4-7v7"
  };
  /** Small, local line icons keep every control usable while the computer is offline. */
  function icon(name) {
    return '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="' + paths[name] + '"/></svg>';
  }
  document.querySelectorAll("[data-icon]").forEach(el => { el.innerHTML = icon(el.dataset.icon); });

  const specs = {
    translation: { label: "Translate", title: "Translation", defaults: [3, 2], fields: [["Horizontal shift (tₓ)", -6, 6], ["Vertical shift (tᵧ)", -6, 6]], make: math.translation,
      about: "Slides every point by the same amount." },
    rotation: { label: "Rotate", title: "Rotation", defaults: [45], fields: [["Angle (degrees)", -180, 180]], make: math.rotation,
      about: "Turns the shape around the origin (0, 0). Positive angles go counterclockwise." },
    scaling: { label: "Scale", title: "Scaling", defaults: [1.5, 1.5], fields: [["Horizontal factor (sₓ)", -3, 3], ["Vertical factor (sᵧ)", -3, 3]], make: math.scaling,
      about: "Stretches or shrinks the shape from the origin. A negative factor also flips it." },
    shear: { label: "Shear", title: "Shear", defaults: [1, 0], fields: [["Horizontal shear (kₓ)", -3, 3], ["Vertical shear (kᵧ)", -3, 3]], make: math.shear,
      about: "Leans the shape. The farther a point is from the axis, the more it slides." },
    reflection: { label: "Reflect", title: "Reflection", defaults: [45], fields: [["Line angle (degrees)", -180, 180]],
      about: "Flips the shape like a mirror. Each mirror line goes through the origin." },
    custom: { label: "Matrix", title: "Custom affine matrix", defaults: [1, 0, 0, 0, 1, 0], make: math.affine,
      about: "Type your own matrix. The first two columns are where î and ĵ land, and the third slides the shape." }
  };
  const axes = { x: "x-axis", y: "y-axis", origin: "Origin", diagonal: "y = x", "anti-diagonal": "y = −x", custom: "Custom line through origin" };
  function step(type, values = specs[type].defaults, axis = "x") {
    return { type, values: [...values], axis, enabled: true };
  }
  /** An untouched default preview, which the Solve tab may set aside. */
  function starterStep(values) {
    return { ...step("translation", values), starter: true };
  }
  const tabs = ["transform", "pipeline", "shape", "solve", "game"];
  const defaultLayers = { grid: false, basis: true, ghost: true, labels: true, eigen: false };
  const presets = {
    order: { label: "Non-commutativity", shape: "square", steps: () => [step("rotation", [90]), step("translation", [3, 1])] },
    shear: { label: "Horizontal shear", shape: "house", steps: () => [step("shear")] },
    reflect: { label: "Reflection across y = x", shape: "house", steps: () => [step("reflection", [45], "diagonal")] },
    collapse: { label: "Singular projection", shape: "house", steps: () => [step("scaling", [1, 0])] }
  };
  const THEME_KEY = "shape-transformer-theme";
  function loadTheme() {
    try { return localStorage.getItem(THEME_KEY) === "dark"; } catch { return false; }
  }
  function saveTheme(dark) {
    try { localStorage.setItem(THEME_KEY, dark ? "dark" : "light"); } catch { /* Storage may be disabled. */ }
  }
  function initialState() {
    return {
      steps: [], draft: starterStep(), editIndex: -1, tab: "transform",
      shape: "house", points: shapes.getPreset("house"), selectedVertex: 0,
      t: 1, drawMode: false, dark: loadTheme(), layers: { ...defaultLayers }, solve: null, game: null
    };
  }
  let state = initialState();
  let playback = 0;
  let toastTimer = 0;
  let stars = game.loadStars();
  const editable = () => state.draft || state.steps[state.editIndex];
  /** Play has its own shape, layers and moves, so a game never changes the user's work. */
  const board = () => state.tab === "game" ? state.game : state;
  /** The Solve tab works on top of the kept steps and any transformation being edited. */
  function stepsBeforeSolution() {
    const draft = state.draft && !(state.tab === "solve" && state.draft.starter) ? [state.draft] : [];
    return [...state.steps, ...draft].filter(s => s.enabled);
  }
  /** A solution is only previewed while its tab is open, so browsing tabs never edits the pipeline. */
  function activeSteps() {
    if (state.tab === "game") return state.game.moves;
    const preview = state.tab === "solve" && state.solve?.preview;
    return preview ? [...stepsBeforeSolution(), preview] : stepsBeforeSolution();
  }
  function matrixOf(s) {
    if (s.type === "reflection") return math.reflection(s.axis, s.values[0]);
    return specs[s.type].make(...s.values);
  }
  function describe(s) {
    if (s.inverseStep) return "Inverse matrix";
    if (s.solvedStep) return "Solved matrix";
    const params = s.type === "reflection" ? (s.axis === "custom" ? format(s.values[0]) + "°" : axes[s.axis]) :
      s.values.map(v => format(v)).join(", ") + (s.type === "rotation" ? "°" : "");
    return specs[s.type].title + " (" + params + ")";
  }
  /** At t = k/n the first k steps have been applied; a rotation sweeps its true angle. */
  function matrixAt(steps, t) {
    const position = t * steps.length;
    const done = Math.floor(position);
    const finished = steps.slice(0, done).map(matrixOf);
    if (done < steps.length) {
      const s = steps[done], u = position - done;
      finished.push(s.type === "rotation" ? math.rotation(s.values[0] * u)
        : math.interpolate(math.identity(), matrixOf(s), u));
    }
    return math.compose(finished);
  }
  function notify(message) {
    const toast = byId("announcement");
    toast.textContent = message;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.hidden = true; }, 2800);
  }
  const renderer = new lab.Renderer(byId("plane"), {
    onViewChange(percent) { byId("zoom-value").textContent = percent + "%"; },
    onPointer(point) {
      byId("pointer-position").textContent = point ? "x " + point[0].toFixed(2) + "   y " + point[1].toFixed(2) : "x —   y —";
    },
    onDragPoint: dragPoint,
    onAddPoint(point) { changePoints(shapes.addPoint(state.points, point)); }
  });

  /** Keep full precision in state. The inspector and canvas receive the same frame. */
  function frameData(steps, t) {
    const matrix = matrixAt(steps, t);
    const { points, selectedVertex } = board();
    const transformed = points.map(p => math.transformPoint(matrix, p));
    const determinant = math.determinant(matrix);
    const areaOriginal = math.area(points), areaTransformed = math.area(transformed);
    const inverse = math.inverse(matrix), eigen = math.eigen(matrix);
    const derived = [determinant, areaOriginal, areaTransformed, Math.abs(determinant) * areaOriginal,
      ...eigen.values.flatMap(v => [v.real, v.imag]), ...eigen.vectors.flat()];
    if (!derived.every(Number.isFinite)) throw new RangeError("Result exceeds numeric range.");
    return { matrix, points, transformed, determinant, rank: math.rank(matrix), inverse, eigen, areaOriginal, areaTransformed, t,
      vertexIndex: selectedVertex, stepsDescription: steps.map(describe).join(" → ") };
  }
  /** Corners move in Shape. In Solve, targets come first because a start can share their position. */
  function dragHandles() {
    const list = (kind, points, name) => points.map((point, index) => ({ kind, index, point, name: name(index + 1) }));
    if (state.tab === "shape") return list("vertex", state.points, n => "V" + n);
    if (state.tab !== "solve") return [];
    return [...list("to", state.solve.to, n => "P" + n + "′"), ...list("from", state.solve.from, n => "P" + n)];
  }
  function dragPoint({ kind, index }, point) {
    if (kind === "vertex") {
      if (moveVertex(index, point)) renderShape();
    } else {
      setPair(kind, index, point);
      solver.renderPairs(byId("pair-rows"), state.solve, updatePair);
      refreshSolution();
    }
  }
  function setFill(range) {
    const percent = 100 * (range.valueAsNumber - Number(range.min)) / (Number(range.max) - Number(range.min));
    range.style.setProperty("--fill", percent + "%");
  }
  function render() {
    const steps = activeSteps(), { shape, points, layers, drawMode, target, served, landing } = board();
    const frame = frameData(steps, state.t);
    lab.inspector.render(frame);
    renderer.draw({ ...frame, layers, drawMode, dark: state.dark, target, served: served && !landing && state.t === 1,
      pairs: state.tab === "solve" ? state.solve : null, handles: dragHandles() });
    byId("progress").value = state.t;
    setFill(byId("progress"));
    byId("progress-readout").textContent = state.t.toFixed(2);
    const total = state.t === 1 ? frame.matrix : matrixAt(steps, 1);
    const singular = Math.abs(math.determinant(total)) < math.EPSILON;
    byId("undo-matrix").disabled = singular || steps.length === 0;
    const inverseHelp = byId("inverse-help");
    if (singular) inverseHelp.textContent = "The full pipeline is singular. An inverse does not exist.";
    else if (!steps.length) inverseHelp.textContent = "Add a transformation to apply its inverse.";
    else if (steps.at(-1).inverseStep && state.t === 1) {
      // A saved inverse is a snapshot. Editing an earlier step can change its product.
      const identity = math.identity().flat();
      const residual = Math.max(...total.flat().map((entry, i) => Math.abs(entry - identity[i])));
      inverseHelp.textContent = residual < math.EPSILON ?
        "M⁻¹ · M ≈ I verified. The polygon is back at its original coordinates." :
        "The current product differs from I. Its largest entry error is " + format(residual) + ".";
    } else inverseHelp.textContent = "Append the inverse to return the polygon to its original coordinates.";
    byId("play").disabled = steps.length === 0;
    const name = shapes.presets[shape]?.name || "Custom polygon";
    byId("current-shape").textContent = name;
    const glyph = document.querySelector(".shape-glyph"), glyphName = shape === "custom" ? "customShape" : shape;
    if (glyph.dataset.icon !== glyphName) {
      glyph.dataset.icon = glyphName;
      glyph.innerHTML = icon(glyphName);
    }
    byId("vertex-count").textContent = points.length + (points.length === 1 ? " vertex" : " vertices");
    byId("pipeline-count").textContent = state.steps.length || "";
    byId("workspace-status").textContent = drawMode ? "Drawing vertices" : playback ? "Playing transformation" : "Workspace ready";
    const s = editable();
    if (s) writeEquations("point-mapping", matrixOf(s));
  }
  function writeEquations(id, m) {
    const equations = m.slice(0, 2).map(([a, b, shift], row) =>
      (row ? "y′" : "x′") + " = " + lab.inspector.expression([[a, "x"], [b, "y"], [shift, ""]]));
    const rows = equations.map(text => {
      const row = document.createElement("span");
      row.textContent = text;
      return row;
    });
    byId(id).replaceChildren(...rows);
  }
  function playbackButton(playing) {
    const button = byId("play");
    const label = playing ? "Pause animation" : "Play transformation";
    button.innerHTML = icon(playing ? "pause" : "play");
    button.title = label;
    button.setAttribute("aria-label", label);
  }
  function pause() {
    cancelAnimationFrame(playback);
    playback = 0;
    playbackButton(false);
    if (state.game?.landing) finishOrder();
  }
  function play(duration = Math.max(1800, activeSteps().length * 1200)) {
    if (!activeSteps().length) return;
    if (state.t >= 1) state.t = 0;
    const start = performance.now(), startT = state.t;
    function animate(now) {
      state.t = Math.min(1, startT + Math.max(0, now - start) / duration);
      if (state.t >= 1) pause();
      else playback = requestAnimationFrame(animate);
      render();
    }
    playbackButton(true);
    playback = requestAnimationFrame(animate);
  }
  function updateParameterValue(input, index) {
    const s = editable(), value = input.valueAsNumber;
    const previous = s.values[index];
    s.values[index] = value;
    let message = "";
    try {
      if (!Number.isFinite(value)) throw new TypeError();
      frameData(activeSteps(), 1);
      matrixOf(s);
    } catch {
      s.values[index] = previous;
      message = Number.isFinite(value) ? "This result exceeds the numeric range. Use a smaller value." : "Enter a finite number. The plot uses the last valid value.";
    }
    const slider = byId("range-" + index), number = byId("param-" + index);
    number.setAttribute("aria-invalid", String(!!message));
    const invalid = byId("parameters").querySelector('[aria-invalid="true"]');
    byId("param-error").textContent = message || (invalid ? "Correct the highlighted value." : "");
    byId("commit").disabled = !!invalid;
    if (message) return;
    pause();
    state.t = 1;
    if (input !== number) number.value = value;
    delete s.starter;
    if (s.inverseStep || s.solvedStep) {
      delete s.inverseStep;
      delete s.solvedStep;
      byId("editor-title").textContent = specs.custom.title;
    }
    if (slider) { slider.value = value; setFill(slider); }
    clearPreset();
    render();
  }
  function numericField(index, value, label) {
    const field = document.createElement("input");
    field.id = "param-" + index;
    field.type = "number";
    field.step = "any";
    field.value = value;
    field.setAttribute("aria-label", label);
    field.setAttribute("aria-describedby", "param-error");
    field.addEventListener("input", () => updateParameterValue(field, index));
    return field;
  }
  function parameterRow(s, [label, min, max], index) {
    const row = document.createElement("div");
    row.className = "parameter";
    row.innerHTML = '<div class="parameter-head"><label for="param-' + index + '">' + label + '</label></div>' +
      '<input type="range" id="range-' + index + '" min="' + min + '" max="' + max + '" step="' + (max === 180 ? 1 : 0.05) + '">' +
      '<div class="range-ends"><span>' + min + '</span><span>' + max + '</span></div>';
    row.firstElementChild.append(numericField(index, s.values[index], label));
    const slider = row.querySelector("input[type=range]");
    slider.setAttribute("aria-label", label + " slider");
    slider.value = s.values[index];
    setFill(slider);
    slider.addEventListener("input", () => updateParameterValue(slider, index));
    return row;
  }
  function renderEditor() {
    const s = editable();
    if (!s) return;
    const spec = specs[s.type], host = byId("parameters");
    byId("editor-title").textContent = s.inverseStep || s.solvedStep ? describe(s) : spec.title;
    byId("editor-about").textContent = spec.about;
    byId("edit-state").textContent = state.draft ? "Preview" : "Step " + (state.editIndex + 1);
    byId("commit-label").textContent = state.draft ? "Add to pipeline" : "Done editing";
    byId("commit").firstElementChild.innerHTML = icon(state.draft ? "plus" : "layers");
    byId("param-error").textContent = "";
    byId("commit").disabled = false;
    byId("operations").querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", String(s.type === b.dataset.type)));
    host.replaceChildren();
    if (s.type === "custom") {
      const grid = document.createElement("div");
      grid.className = "affine-cells";
      [...s.values, 0, 0, 1].forEach((value, i) => {
        const name = ["a", "b", "tx", "c", "d", "ty"][i];
        const field = numericField(i, value, name ? "Matrix " + name : "Fixed homogeneous entry");
        field.disabled = i >= 6;
        grid.append(field);
      });
      host.append(grid);
      return;
    }
    if (s.type === "reflection") {
      const caption = document.createElement("label");
      caption.className = "input-label";
      caption.htmlFor = "mirror-axis";
      caption.textContent = "Reflect across";
      const select = document.createElement("select");
      select.id = "mirror-axis";
      select.className = "field-select";
      select.setAttribute("aria-label", "Reflection across");
      Object.entries(axes).forEach(([key, label]) => select.add(new Option(label, key)));
      select.value = s.axis;
      select.onchange = () => { pause(); s.axis = select.value; state.t = 1; clearPreset(); renderEditor(); render(); };
      host.append(caption, select);
      if (s.axis !== "custom") return;
    }
    spec.fields.forEach((field, i) => host.append(parameterRow(s, field, i)));
  }

  // Keep the model in application order. Only the math library multiplies matrices.
  function keepPreview() {
    if (state.draft) {
      state.steps.push(state.draft);
      state.editIndex = state.steps.length - 1;
      state.draft = null;
    }
  }
  function showTab(name) {
    if (name === "pipeline" && state.draft) {
      if (byId("commit").disabled) { notify("Correct the highlighted transformation value first."); return; }
      keepPreview();
    }
    if (name === "transform" && !editable()) {
      if (state.steps.length) state.editIndex = state.steps.length - 1;
      else state.draft = starterStep();
    }
    // Entering or leaving Solve or Play changes which steps are on the timeline.
    const strips = ["solve", "game"];
    if (name !== state.tab && strips.some(strip => [name, state.tab].includes(strip))) { pause(); state.t = 1; }
    state.tab = name;
    document.querySelector(".control-scroll").scrollTop = 0;
    for (const t of tabs) {
      const selected = t === name;
      byId("tab-" + t).setAttribute("aria-selected", String(selected));
      byId("tab-" + t).tabIndex = selected ? 0 : -1;
      byId("panel-" + t).hidden = !selected;
    }
    if (name === "transform") renderEditor();
    if (name === "pipeline") renderStack();
    if (name === "shape") renderShape();
    if (name === "solve") openSolver();
    if (name === "game") openGame();
    renderLayers();
    byId("legend-pairs").hidden = byId("reduction").hidden = name !== "solve";
    byId("legend-target").hidden = byId("game-strip").hidden = name !== "game";
    document.querySelector(".workspace").classList.toggle("with-strip", strips.includes(name));
    byId("drag-hint").textContent = ["shape", "solve"].includes(name) ? "Drag points to move them, or the plane to pan" : "Drag to pan";
    render();
  }
  /** Forget the chosen example. Its note can stay while steps are only moved or switched off to compare. */
  function clearPreset(keepNote = false) {
    byId("preset").value = "";
    document.querySelector(".select-caption").textContent = "Educational presets";
    if (!keepNote) guide.showNote(null);
  }
  function renderStack() {
    const list = byId("step-list");
    list.replaceChildren();
    if (!state.steps.length) {
      const empty = document.createElement("li");
      empty.className = "empty-stack";
      empty.textContent = "Empty pipeline · M = I";
      list.append(empty);
    }
    state.steps.forEach((s, i) => {
      const item = document.createElement("li");
      item.className = s.enabled ? "step" : "step inactive";
      item.innerHTML = '<div class="step-row"><span class="step-index">' + String(i + 1).padStart(2, "0") +
        '</span><button type="button" class="step-name"></button><input type="checkbox"></div><div class="step-actions"></div>';
      const name = item.querySelector(".step-name"), toggle = item.querySelector("input");
      name.textContent = describe(s);
      name.title = "Edit step " + (i + 1);
      name.onclick = () => { state.editIndex = i; showTab("transform"); };
      toggle.checked = s.enabled;
      toggle.setAttribute("aria-label", "Enable step " + (i + 1));
      toggle.onchange = () => tryPipeline(() => { s.enabled = toggle.checked; }, true);
      for (const [action, label] of [["up", "Move up"], ["down", "Move down"], ["delete", "Delete"]]) {
        const button = document.createElement("button");
        button.type = "button";
        button.innerHTML = icon(action);
        button.title = label + " step " + (i + 1);
        button.setAttribute("aria-label", button.title);
        button.disabled = action === "up" && i === 0 || action === "down" && i === state.steps.length - 1;
        button.onclick = () => tryPipeline(() => {
          if (action === "delete") state.steps.splice(i, 1);
          else {
            const to = i + (action === "up" ? -1 : 1);
            [state.steps[i], state.steps[to]] = [state.steps[to], state.steps[i]];
          }
          state.editIndex = Math.min(i, state.steps.length - 1);
        }, action !== "delete");
        item.lastElementChild.append(button);
      }
      list.append(item);
    });
  }
  /** Reordering finite matrices can overflow even if their previous product was finite. */
  function tryPipeline(change, keepNote) {
    pause();
    const before = state.steps.map(s => ({ ...s })), oldEdit = state.editIndex;
    change();
    try { frameData(activeSteps(), 1); clearPreset(keepNote); } catch {
      state.steps = before;
      state.editIndex = oldEdit;
      notify("The new product exceeds the numeric range.");
    }
    state.t = 1;
    renderStack();
    render();
  }
  function applyInverse() {
    const steps = activeSteps();
    const inverse = math.inverse(matrixAt(steps, 1));
    if (!inverse || !steps.length) return;
    pause();
    // Rescale the playhead to the longer timeline so the first return frame is continuous.
    state.t *= steps.length / (steps.length + 1);
    const undo = step("custom", [...inverse[0], ...inverse[1]]);
    undo.inverseStep = true;
    state.steps.push(undo);
    clearPreset();
    renderStack();
    render();
    play();
  }
  function shapeFeedback() {
    const invalid = byId("shape-rows").querySelector('[aria-invalid="true"]');
    byId("shape-error").textContent = invalid ? "Enter a finite coordinate within numeric range. The plot uses the last valid point." :
      state.points.length < 3 ? "Add at least three vertices to enclose an area." : "";
  }
  function changePoints(points, key = "custom") {
    pause();
    state.points = points;
    state.shape = key;
    state.selectedVertex = Math.max(0, Math.min(state.selectedVertex, points.length - 1));
    clearPreset();
    renderShape();
    if (state.tab === "solve") openSolver();
    render();
  }

  /** Where V1–V3 are now. Later steps act on these positions, not on the original outline. */
  function currentVertices() {
    const matrix = math.compose(stepsBeforeSolution().map(matrixOf));
    return state.points.slice(0, 3).map(p => math.transformPoint(matrix, p));
  }
  /** Start with a quarter turn and a shift. Pairs the user has edited stay as they are. */
  function openSolver() {
    if (!state.solve?.edited) {
      const vertices = currentVertices();
      const from = vertices.length === 3 ? vertices : [[0, 0], [2, 0], [0, 2]];
      const example = math.compose([math.rotation(90), math.translation(2, 1)]);
      state.solve = { from, to: from.map(p => math.transformPoint(example, p)) };
    }
    byId("use-vertices").disabled = state.points.length < 3;
    solver.renderPairs(byId("pair-rows"), state.solve, updatePair);
    solvePairs();
  }
  /** Solve the current pairs and preview a unique solution that stays within numeric range. */
  function solvePairs() {
    const { solve } = state;
    let solution = null, message = "";
    solve.preview = null;
    try {
      solution = math.solveAffine(solve.from, solve.to);
      if (solution.map) {
        solve.preview = { ...step("custom", [...solution.map[0], ...solution.map[1]]), solvedStep: true };
        frameData(activeSteps(), 1);
      }
    } catch {
      solve.preview = solution = null;
      message = "These values exceed the numeric range. Use smaller coordinates.";
    }
    if (solution?.reduction.kind === "none") {
      message = "No matrix fits. The starting points lie on one line, and no affine map sends them to these landing points.";
    } else if (solution?.reduction.kind === "infinite") {
      message = "More than one matrix fits because the starting points lie on one line. Move one of them off the line.";
    }
    const invalid = !!byId("pair-rows").querySelector('[aria-invalid="true"]');
    byId("solve-message").textContent = invalid ? "Enter a finite number. The plot uses the last valid value." : message;
    byId("add-solution").disabled = invalid || !solve.preview;
    byId("solve-result").hidden = !solve.preview;
    if (solve.preview) writeEquations("solve-mapping", solution.map);
    const count = solution ? solution.reduction.steps.length : 0;
    byId("solve-count").textContent = count + (count === 1 ? " step" : " steps");
    if (solution) solver.renderSteps(byId("solve-steps"), solution);
    else byId("solve-steps").replaceChildren();
    solve.solution = solution;
    showStep(solve.atResult ? Infinity : solve.page || 0);
  }
  /** Stay on the same page while points move. The result stays open even if the step count changes. */
  function showStep(page) {
    const { solve } = state;
    const back = byId("step-back"), next = byId("step-next");
    const last = solve.solution ? solve.solution.reduction.steps.length + 1 : 0;
    solve.page = Math.max(0, Math.min(page, last));
    if (last) solve.atResult = solve.page === last;
    back.disabled = solve.page === 0;
    next.disabled = !solve.solution;
    next.textContent = last && solve.page === last ? "Start over" : "Next";
    if (!solve.solution) {
      byId("step-position").textContent = "";
      byId("step-view").replaceChildren();
      byId("step-reason").textContent = "Row reduction is unavailable for these values.";
      return;
    }
    byId("step-position").textContent = solve.page === 0 ? "Setup" : solve.page === last ? "Result" :
      "Step " + solve.page + " of " + (last - 1);
    byId("step-reason").textContent = solver.renderStep(byId("step-view"), solve.solution, solve.page);
  }
  function setPair(side, index, point) {
    state.solve[side] = shapes.updatePoint(state.solve[side], index, point);
    state.solve.edited = true;
  }
  function refreshSolution() {
    pause();
    state.t = 1;
    solvePairs();
    render();
  }
  function updatePair(side, index, axis, field) {
    const value = field.valueAsNumber;
    field.setAttribute("aria-invalid", String(!Number.isFinite(value)));
    if (Number.isFinite(value)) {
      const point = [...state.solve[side][index]];
      point[axis] = value;
      setPair(side, index, point);
    }
    refreshSolution();
  }
  function addSolution() {
    if (state.draft && !state.draft.starter && byId("commit").disabled) {
      notify("Correct the highlighted transformation value first.");
      return;
    }
    if (state.draft?.starter) state.draft = null;
    keepPreview();
    state.steps.push(state.solve.preview);
    state.editIndex = state.steps.length - 1;
    state.solve = null;
    clearPreset();
    showTab("pipeline");
    notify("Solved matrix added as step " + state.steps.length + ".");
  }

  /** Draw the chosen order. Display layers start off here and are kept from one order to the next. */
  function startOrder(index) {
    pause();
    const layers = state.game?.layers || { grid: false, basis: false, ghost: false, labels: false, eigen: false };
    state.game = { ...game.startOrder(index), layers, selectedVertex: 0, served: false, landing: false, note: "" };
    state.t = 1;
    game.renderCards(byId("move-cards"), state.game.hand, icon, playCard);
    renderer.recenter();
    renderGame();
    render();
  }
  /** Return to the order in progress, or begin with the first one that has no stars yet. */
  function openGame() {
    if (state.game) renderGame();
    else startOrder(Math.max(0, stars.indexOf(0)));
  }
  function renderGame() {
    const round = state.game, { name, goal, lesson } = game.orders[round.index];
    const done = round.served && !round.landing, used = round.moves.length;
    const count = number => number + (number === 1 ? " move" : " moves");
    const aim = goal + " It can be done in " + count(round.best) + ".";
    byId("order-name").textContent = name;
    byId("order-number").textContent = "Order " + (round.index + 1) + " of " + game.orders.length;
    byId("order-goal").textContent = aim;
    byId("star-total").textContent = stars.reduce((sum, count) => sum + count, 0) + " of " + 3 * stars.length + " stars";
    game.renderOrders(byId("order-list"), round.index, stars, startOrder);
    byId("game-heading").textContent = done ? "Order served!" : "Your cards";
    byId("earned-stars").innerHTML = done ? game.starsHtml(game.starsFor(round)) : "";
    byId("move-count").textContent = count(used);
    byId("hint").hidden = byId("undo-move").hidden = byId("move-cards").hidden = done;
    byId("next-order").hidden = byId("equation").hidden = !done;
    byId("hint").disabled = round.landing;
    byId("undo-move").disabled = byId("restart-order").disabled = !used || round.landing;
    byId("restart-order").textContent = done ? "Play again" : "Start over";
    byId("next-order").innerHTML = "<span>" + (round.index + 1 < game.orders.length ? 'Next<span class="order-word"> order</span>' :
      'Back to <span class="order-word">order </span>1') + "</span>";
    byId("game-strip").classList.toggle("served", done);
    const recipe = round.moves.map((card, i) => (i + 1) + ". " + card.label).join("   ");
    byId("game-note").textContent = done ? lesson : round.note || recipe || aim;
    if (done) game.renderEquation(byId("equation"), round.moves);
    [...byId("move-cards").children].forEach((button, i) => button.classList.toggle("hinted", round.hand[i] === round.hint));
  }
  /** Add a card to the recipe and animate only that move. */
  function playCard(card) {
    const round = state.game;
    if (round.served) return;
    pause();
    state.t = 1;
    round.hint = null;
    round.note = "";
    if (game.canPlay(round, card)) {
      round.moves.push(card);
      round.served = round.landing = game.isServed(round);
      state.t = (round.moves.length - 1) / round.moves.length;
      play(600 * round.moves.length);
    } else round.note = "That move would take the shape off the grid. Try another card.";
    renderGame();
    render();
  }
  /** Runs when the winning move has landed, or at once if the animation is stopped. */
  function finishOrder() {
    const round = state.game, pressed = byId("game-strip").contains(document.activeElement);
    const earned = game.starsFor(round);
    round.landing = false;
    if (earned > stars[round.index]) {
      stars[round.index] = earned;
      game.saveStars(stars);
      if (stars.every(count => count === 3)) notify("All 24 stars! Every order served perfectly.");
    }
    renderGame();
    if (pressed) byId("next-order").focus({ preventScroll: true });
  }
  function undoMove() {
    pause();
    state.game.moves.pop();
    state.game.hint = null;
    state.game.note = "";
    state.t = 1;
    renderGame();
    render();
  }
  function showHint() {
    const round = state.game;
    round.hint = game.hint(round);
    round.hinted = round.hinted || !!round.hint;
    round.note = round.hint ? "Hint: try " + round.hint.label + " next." : "The outline is out of reach from here. Undo a move.";
    renderGame();
  }
  /** Move one corner. Returns false and keeps the last valid polygon if the result is out of range. */
  function moveVertex(index, point) {
    const old = state.points;
    state.points = shapes.updatePoint(old, index, point);
    try { frameData(activeSteps(), 1); } catch {
      state.points = old;
      return false;
    }
    pause();
    state.shape = byId("shape-select").value = "custom";
    clearPreset();
    render();
    return true;
  }
  function renderShape() {
    byId("shape-select").value = state.shape;
    byId("draw-mode").checked = state.drawMode;
    updateDrawHelp();
    const rows = byId("shape-rows");
    rows.replaceChildren();
    state.points.forEach((point, i) => {
      const row = rows.insertRow();
      row.insertCell().textContent = "V" + (i + 1);
      point.forEach((v, axis) => {
        const field = document.createElement("input");
        field.type = "number"; field.step = "any"; field.value = v;
        field.setAttribute("aria-label", "V" + (i + 1) + (axis ? " y" : " x"));
        field.setAttribute("aria-describedby", "shape-error");
        field.oninput = () => {
          const p = [...state.points[i]];
          p[axis] = field.valueAsNumber;
          field.setAttribute("aria-invalid", String(!moveVertex(i, p)));
          shapeFeedback();
        };
        row.insertCell().append(field);
      });
      const remove = document.createElement("button");
      remove.type = "button"; remove.className = "remove-vertex"; remove.innerHTML = icon("delete");
      remove.setAttribute("aria-label", "Remove V" + (i + 1));
      remove.onclick = () => changePoints(shapes.removePoint(state.points, i));
      row.insertCell().append(remove);
    });
    shapeFeedback();
  }
  function renderTheme() {
    document.documentElement.dataset.theme = state.dark ? "dark" : "light";
    const b = byId("theme");
    b.innerHTML = icon(state.dark ? "sun" : "moon");
    b.title = state.dark ? "Switch to light theme" : "Switch to dark theme";
    b.setAttribute("aria-label", b.title);
    b.setAttribute("aria-pressed", String(state.dark));
  }
  function renderLayers() {
    const { layers } = board();
    document.querySelectorAll("[data-layer]").forEach(box => { box.checked = layers[box.dataset.layer]; });
    byId("legend-original").hidden = !layers.ghost;
    byId("legend-basis").hidden = !layers.basis;
    byId("legend-eigen").hidden = !layers.eigen;
  }
  function setLayerMenu(open) {
    byId("layer-menu").hidden = !open;
    byId("layer-toggle").setAttribute("aria-expanded", String(open));
  }
  function loadPreset(key) {
    const preset = presets[key];
    if (!preset) return;
    pause();
    state.steps = preset.steps(); state.editIndex = 0; state.draft = null;
    state.shape = preset.shape; state.points = shapes.getPreset(preset.shape); state.selectedVertex = 0;
    state.t = 1; state.drawMode = false;
    state.layers = { ...defaultLayers, grid: key === "shear" || key === "collapse", eigen: key === "shear" || key === "reflect" };
    document.querySelector(".select-caption").textContent = preset.label;
    document.querySelector(".inspector-scroll").scrollTop = 0;
    guide.showNote(key);
    setLayerMenu(false); renderer.recenter(); showTab("pipeline");
  }
  /** Begin where the welcome card was told to. Only the example replaces existing work. */
  function startFrom(choice) {
    if (choice === "example") loadPreset("order");
    else showTab(choice === "move" ? "transform" : choice);
    byId("tab-" + state.tab).focus();
    if (choice === "move" || choice === "example") play();
  }

  Object.entries(specs).forEach(([type, spec]) => {
    const button = document.createElement("button");
    button.type = "button"; button.className = "op"; button.dataset.type = type;
    button.innerHTML = icon(type === "custom" ? "matrix" : type) + "<span>" + spec.label + "</span>";
    button.onclick = () => {
      if (editable()?.type === type) return;
      pause();
      const selected = step(type);
      if (state.draft) state.draft = selected;
      else { selected.enabled = editable().enabled; state.steps[state.editIndex] = selected; }
      state.t = 1;
      clearPreset(); renderEditor(); render();
    };
    byId("operations").append(button);
  });
  document.querySelectorAll("[data-tab]").forEach(button => {
    button.onclick = () => showTab(button.dataset.tab);
    button.onkeydown = e => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
      e.preventDefault();
      let i = tabs.indexOf(state.tab) + (e.key === "ArrowLeft" ? -1 : 1);
      if (e.key === "Home") i = 0;
      if (e.key === "End") i = tabs.length - 1;
      showTab(tabs[(i + tabs.length) % tabs.length]); byId("tab-" + state.tab).focus();
    };
  });
  byId("commit").onclick = () => showTab("pipeline");
  byId("new-step").onclick = () => {
    pause(); state.draft = starterStep([0, 0]); state.editIndex = -1; state.t = 1;
    clearPreset(); showTab("transform");
  };
  byId("undo-matrix").onclick = applyInverse;
  byId("use-vertices").onclick = () => {
    state.solve.from = currentVertices();
    solver.renderPairs(byId("pair-rows"), state.solve, updatePair);
    refreshSolution();
  };
  byId("step-back").onclick = () => showStep(state.solve.page - 1);
  byId("step-next").onclick = () => {
    const finished = state.solve.page > state.solve.solution.reduction.steps.length;
    showStep(finished ? 0 : state.solve.page + 1);
  };
  byId("add-solution").onclick = addSolution;
  byId("hint").onclick = showHint;
  byId("undo-move").onclick = undoMove;
  byId("restart-order").onclick = () => startOrder(state.game.index);
  byId("next-order").onclick = () => startOrder((state.game.index + 1) % game.orders.length);
  Object.entries(shapes.presets).forEach(([key, s]) => byId("shape-select").add(new Option(s.name, key)));
  byId("shape-select").add(new Option("Custom polygon", "custom"));
  byId("shape-select").onchange = e => {
    const key = e.target.value;
    changePoints(key === "custom" ? [] : shapes.getPreset(key), key);
  };
  byId("add-vertex").onclick = () => changePoints(shapes.addPoint(state.points, [0, 0]));
  function updateDrawHelp() {
    byId("draw-help").textContent = state.drawMode ? "Click the graph to add a corner. Drag to pan." : "Turn this on, then click each corner in order around the shape.";
  }
  byId("draw-mode").onchange = e => {
    state.drawMode = e.target.checked;
    updateDrawHelp();
    render();
  };
  byId("preset").onchange = e => loadPreset(e.target.value);
  byId("help").onclick = () => {
    const untouched = !state.steps.length && state.shape !== "custom" && state.draft?.starter;
    guide.openWelcome(!untouched);
  };
  byId("theme").onclick = () => { state.dark = !state.dark; saveTheme(state.dark); renderTheme(); render(); };
  byId("reset").onclick = () => {
    pause(); state = initialState();
    clearPreset(); setLayerMenu(false); renderTheme(); renderShape();
    document.querySelectorAll("details").forEach(section => { section.open = false; });
    document.querySelector(".inspector-scroll").scrollTop = 0;
    renderer.recenter(); showTab("transform"); notify("Workspace reset.");
  };
  byId("progress").oninput = e => { pause(); state.t = e.target.valueAsNumber; render(); };
  byId("play").onclick = () => { if (playback) { pause(); render(); } else play(); };
  byId("zoom-out").onclick = () => renderer.zoom(1 / 1.25);
  byId("zoom-in").onclick = () => renderer.zoom(1.25);
  byId("center").onclick = () => renderer.recenter();
  byId("layer-toggle").onclick = () => setLayerMenu(byId("layer-menu").hidden);
  document.addEventListener("click", e => {
    if (!e.target.closest("#layer-toggle, #layer-menu")) setLayerMenu(false);
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && !byId("layer-menu").hidden) { setLayerMenu(false); byId("layer-toggle").focus(); }
  });
  document.querySelectorAll("[data-layer]").forEach(box => {
    box.onchange = () => { board().layers[box.dataset.layer] = box.checked; renderLayers(); render(); };
  });
  byId("vertex-select").onchange = e => { board().selectedVertex = Number(e.target.value); render(); };
  byId("export").onclick = () => { lab.inspector.exportPng(byId("plane")); };
  byId("copy-summary").onclick = async () => {
    notify(await lab.inspector.copySummary() ? "Math summary copied." : "Clipboard access is unavailable in this browser.");
  };
  renderTheme();
  renderShape();
  showTab("transform");
  guide.start(startFrom);
})(globalThis.ShapeLab);
