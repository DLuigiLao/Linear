/* View for the Solve tab: three point pairs, a row reduction stepper, and the full list of steps. */
(function (lab) {
  "use strict";

  const COLUMNS = ["x", "y", "1", "x′", "y′"];

  function element(tag, className, text) {
    const result = document.createElement(tag);
    if (className) result.className = className;
    if (text !== undefined) result.textContent = text;
    return result;
  }

  /** Show short decimals as typed and simple ratios such as 1/3 as fractions. Sentences need a true minus sign. */
  function readable(value) {
    const near = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));
    const decimal = lab.inspector.format(value).replace(/-/g, "−");
    if (value !== 0 && Math.abs(value) < 1e-6) return decimal;
    if (near(value, Number(value.toFixed(2)))) return decimal;
    for (let denominator = 3; denominator < 100; denominator++) {
      const numerator = Math.round(Math.abs(value) * denominator);
      if (numerator < 1000 && near(Math.abs(value), numerator / denominator)) {
        return (value < 0 ? "−" : "") + numerator + "/" + denominator;
      }
    }
    return decimal;
  }

  /** Write one elementary row operation in the usual textbook notation. */
  function operationText({ type, row, source, factor }) {
    const target = "R" + (row + 1);
    if (type === "swap") return target + " ↔ R" + (source + 1);
    const size = readable(Math.abs(factor));
    const multiplier = size === "1" ? "" : size.includes("/") ? "(" + size + ")" : size;
    if (type === "scale") return target + " → " + (factor < 0 ? "−" : "") + multiplier + target;
    return target + " → " + target + (factor < 0 ? " − " : " + ") + multiplier + "R" + (source + 1);
  }

  /** The same operation in the notation used in class: E₁₂ swaps rows 1 and 2, E₂(c) multiplies
   * row 2 by c, and E₂₁(c) adds c times row 1 to row 2. */
  function classNotation({ type, row, source, factor }) {
    const rows = type === "scale" ? [row] : [row, source];
    return "E" + rows.map(index => "₁₂₃"[index]).join("") + (type === "swap" ? "" : "(" + readable(factor) + ")");
  }

  /** Say what one operation does and why, using the matrix it was applied to. */
  function reasonText({ type, row, source, factor, column }, before) {
    const name = ["x", "y", "third"][column];
    if (type === "swap") {
      return "Swap rows " + (row + 1) + " and " + (source + 1) + " so the largest available " + name +
        " entry becomes the pivot.";
    }
    if (type === "scale") return "Divide row " + (row + 1) + " by " + readable(before[row][column]) + " so its pivot becomes 1.";
    const size = readable(Math.abs(factor));
    const multiple = (size === "1" ? "" : size + " × ") + "row " + (source + 1);
    return (factor < 0 ? "Subtract " + multiple + " from" : "Add " + multiple + " to") + " row " + (row + 1) +
      " so its " + name + " entry becomes 0.";
  }

  /** The bar separates the coefficients [x y 1] from the two right-hand columns. */
  function augmentedMatrix(rows, { changed = [], pivot = null, headings = false } = {}) {
    const scroller = element("div", "augmented-scroll");
    const grid = element("div", "matrix-grid augmented" + (headings ? " with-headings" : ""));
    if (headings) COLUMNS.forEach(name => grid.append(element("span", "matrix-heading", name)));
    rows.forEach((row, i) => row.forEach((value, j) => {
      const cell = element("span", "matrix-cell", readable(value));
      cell.title = String(value);
      cell.classList.toggle("augmented-bar", j === 3);
      cell.classList.toggle("changed", changed.includes(i));
      cell.classList.toggle("pivot", !!pivot && pivot[0] === i && pivot[1] === j);
      grid.append(cell);
    }));
    scroller.append(grid);
    return scroller;
  }

  const changedRows = step => step.type === "swap" ? [step.row, step.source] : [step.row];

  function block(className, title, ...children) {
    const result = element("div", "step-block " + className);
    result.append(element("span", "eyelabel", title), ...children);
    return result;
  }
  function arrow(text, notation) {
    const result = element("div", "step-arrow");
    result.append(element("strong", "", text));
    if (notation) result.append(element("small", "", notation));
    result.append(element("span", "", "⟶"));
    return result;
  }

  /** The first unknown row as ordinary equations, such as 2a − b + tₓ = 5. */
  function equations(augmented) {
    const list = element("div", "step-equations");
    augmented.forEach(([x, y, one, image]) => list.append(element("span", "",
      lab.inspector.expression([[x, "a"], [y, "b"], [one, "tₓ"]]) + " = " + readable(image))));
    return list;
  }

  /** Page 0 sets up the system, pages 1…n show one operation each, and the last page reads the answer. */
  function renderStep(view, solution, page) {
    const { augmented, reduction, map } = solution;
    const { steps, matrix } = reduction;
    if (page === 0) {
      view.replaceChildren(block("step-before", "Three points, three equations", equations(augmented)), arrow("as rows"),
        block("", "Augmented matrix", augmentedMatrix(augmented, { headings: true })));
      return "Each point gives one row. The x′ column solves for a, b and tₓ, and the y′ column solves for c, d and tᵧ.";
    }
    if (page <= steps.length) {
      const step = steps[page - 1];
      const before = page === 1 ? augmented : steps[page - 2].matrix;
      const pivotRow = step.type === "add" ? step.source : step.row;
      const source = step.type === "swap" ? step.source : pivotRow;
      view.replaceChildren(
        block("step-before", "Before", augmentedMatrix(before, { pivot: [source, step.column], headings: true })),
        arrow(operationText(step), classNotation(step)),
        block("", "After", augmentedMatrix(step.matrix, { changed: changedRows(step), pivot: [pivotRow, step.column], headings: true })));
      return reasonText(step, before);
    }
    const reduced = block(map ? "step-before" : "", "Reduced matrix", augmentedMatrix(matrix, { headings: true }));
    if (!map) {
      view.replaceChildren(reduced);
      return conclusion(solution);
    }
    const answer = element("div", "matrix-grid step-answer");
    map.flat().forEach(value => answer.append(element("span", "matrix-cell", readable(value))));
    view.replaceChildren(reduced, arrow("columns → rows"), block("", "Matrix M", answer));
    return conclusion(solution);
  }

  function conclusion({ reduction, map }) {
    const { kind, rank, contradiction, matrix } = reduction;
    if (kind === "unique") {
      const [[a, b, tx], [c, d, ty]] = map;
      // Nonbreaking spaces keep each name beside its value.
      const list = entries => entries.map(([name, value]) => name + "\u00a0=\u00a0" + readable(value)).join(", ");
      return "The left block is now I. Read down the x′ column for " + list([["a", a], ["b", b], ["tₓ", tx]]) +
        ", and down the y′ column for " + list([["c", c], ["d", d], ["tᵧ", ty]]) + ".";
    }
    if (kind === "none") {
      const value = matrix[contradiction].slice(3).find(entry => entry !== 0);
      return "R" + (contradiction + 1) + " now says 0 = " + readable(value) + ", so the system has no solution.";
    }
    return "Only " + rank + " of the 3 rows " + (rank === 1 ? "has" : "have") +
      " a pivot, so a free variable remains and the system has infinitely many solutions.";
  }

  /** List the starting system, each operation with its result, and the reading of the last matrix. */
  function renderSteps(host, solution) {
    const { augmented, reduction } = solution;
    const add = (title, rows, changed, notation = "") => {
      const item = element("li", "row-step"), heading = element("div", "row-operation");
      heading.append(element("span", "", title), element("small", "", notation));
      item.append(heading, augmentedMatrix(rows, { changed }));
      host.append(item);
    };
    host.replaceChildren();
    add("Start: [" + COLUMNS.slice(0, 3).join("  ") + " | " + COLUMNS.slice(3).join("  ") + "]", augmented);
    reduction.steps.forEach(step => add(operationText(step), step.matrix, changedRows(step), classNotation(step)));
    host.append(element("li", "row-conclusion", conclusion(solution)));
  }

  /** Build one row of four coordinates per pair. `onInput` returns whether the value was accepted. */
  function renderPairs(body, { from, to }, onInput) {
    body.replaceChildren(...from.map((_, i) => {
      const row = document.createElement("tr");
      const name = element("th", "", "P" + (i + 1));
      name.scope = "row";
      row.append(name);
      [["from", from[i], "starts at"], ["to", to[i], "lands at"]].forEach(([side, point, verb]) => {
        point.forEach((value, axis) => {
          const field = element("input");
          field.type = "number";
          field.step = "any";
          field.value = Number(value.toFixed(3));
          field.title = String(value);
          field.setAttribute("aria-label", "P" + (i + 1) + " " + verb + " " + (axis ? "y" : "x"));
          field.setAttribute("aria-describedby", "solve-message");
          field.oninput = () => {
            field.title = field.value;
            onInput(side, i, axis, field);
          };
          const cell = element("td");
          cell.append(field);
          row.append(cell);
        });
      });
      return row;
    }));
  }

  lab.solver = Object.freeze({ renderPairs, renderStep, renderSteps });
})(globalThis.ShapeLab = globalThis.ShapeLab || {});
