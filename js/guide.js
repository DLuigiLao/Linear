/* Beginner help: the welcome card, plain definitions of math terms, and a note for each example. */
(function (lab) {
  "use strict";

  const byId = id => document.getElementById(id);
  const SEEN_KEY = "shape-kitchen-welcome-seen";

  /** A title and a plain definition for each term. Buttons with a matching data-term open them. */
  const terms = {
    composite: ["Composite matrix", "One matrix that does all of your steps at once. Multiply it by any point to find where that point lands."],
    homogeneous: ["Why 3 × 3?", "Each point (x, y) is written as (x, y, 1). The extra 1 lets the last column slide the shape, which a 2 × 2 matrix cannot do."],
    determinant: ["Determinant", "How much the area grows or shrinks: 2 doubles it and 0.5 halves it. A minus sign means the shape is flipped over. Zero means it is flattened onto a line or a point."],
    orientation: ["Orientation", "Follow the corners V1, V2, V3 around the shape. If they still go around the same way, orientation is preserved. If they go around the other way, the shape is flipped like a mirror image."],
    singular: ["Singular", "The matrix flattens the shape onto a line or a point. Different points land on the same spot, so no inverse can send them back."],
    rank: ["Rank and nullity", "Rank counts the directions left after the transformation: 2 is the whole plane, 1 is a line and 0 is a point. Nullity counts the directions that are flattened to zero. Both use the top-left 2 × 2 part of M, without the slide, so they always add up to 2."],
    inverse: ["Inverse matrix", "The matrix that undoes M. It sends every point back to where it started."],
    eigen: ["Eigenvector", "An eigenvector is a direction that the matrix does not turn. An arrow along it only gets longer, shorter or reversed, and the eigenvalue is the number it is multiplied by."],
    vertex: ["Vertex", "A corner of the shape. V1 is the first corner, V2 is the next one around the edge, and so on."],
    basis: ["Basis vectors", "î is one step to the right and ĵ is one step up. The arrows show where the matrix sends them, and those two positions are the first two columns of M."],
    reduction: ["Row reduction", "Simplifying equations, written as rows of numbers, until the answer can be read off. You may swap two rows, multiply a row by a nonzero number, or add a multiple of one row to another. E₁₂ is short for swapping rows 1 and 2, E₂(3) for multiplying row 2 by 3, and E₂₁(−2) for adding −2 times row 1 to row 2."],
    pivot: ["Pivot", "The outlined number. Its row is divided so that it becomes 1, and then it is used to turn the rest of its column into 0."]
  };

  /** What to look for in each example from the Educational presets menu. */
  const notes = {
    order: "Order changes the result. Here the square turns and then slides, so V2 lands at (3, 2). Move step 2 above step 1 and V2 lands at (−1, 4).",
    shear: "The house leans, but its area stays 7.5. Points on the x-axis do not move, so the x-axis is an eigenvector direction with eigenvalue 1.",
    reflect: "The house flips across the line y = x, so each point (x, y) lands at (y, x). The area stays 7.5, and the determinant is −1 because the shape is mirrored.",
    collapse: "Every point moves straight up or down onto the x-axis, so the area becomes 0. The whole y-axis lands on (0, 0), so the nullity is 1 and no inverse can undo it."
  };

  let openButton = null;

  function hideTerm() {
    byId("term-note").hidden = true;
    openButton?.setAttribute("aria-expanded", "false");
    openButton = null;
  }

  /** Place a definition under its button, or above it when there is no room, and inside the window. */
  function showTerm(button) {
    const note = byId("term-note"), gap = 8;
    const [name, text] = terms[button.dataset.term];
    hideTerm();
    byId("term-name").textContent = name;
    byId("term-text").textContent = text;
    note.hidden = false;
    const anchor = button.getBoundingClientRect(), { width, height } = note.getBoundingClientRect();
    const below = anchor.bottom + gap;
    const top = below + height + gap <= window.innerHeight ? below : anchor.top - gap - height;
    note.style.left = Math.max(gap, Math.min(anchor.left, window.innerWidth - width - gap)) + "px";
    note.style.top = Math.max(gap, top) + "px";
    button.setAttribute("aria-expanded", "true");
    openButton = button;
  }

  /** Show the note for an example, or hide it when the key has none. */
  function showNote(key) {
    byId("example-note").hidden = !notes[key];
    byId("example-text").textContent = notes[key] || "";
  }

  /** Warn before an example replaces steps the user has made. */
  function openWelcome(replacesWork) {
    byId("welcome-warning").hidden = !replacesWork;
    byId("welcome").showModal();
  }

  function welcomeSeen() {
    try { return localStorage.getItem(SEEN_KEY) === "yes"; } catch { return false; }
  }
  function rememberWelcome() {
    try { localStorage.setItem(SEEN_KEY, "yes"); } catch { /* Storage may be disabled. */ }
  }

  /** Connect the help controls and greet first-time visitors. `onStart` receives the chosen option. */
  function start(onStart) {
    document.querySelectorAll("[data-definition]").forEach(host => {
      host.textContent = terms[host.dataset.definition][1];
    });
    document.querySelectorAll("[data-term]").forEach(button => {
      button.setAttribute("aria-expanded", "false");
      button.setAttribute("aria-controls", "term-note");
    });
    document.addEventListener("click", e => {
      const button = e.target.closest("[data-term]");
      if (button && button !== openButton) showTerm(button);
      else if (!e.target.closest("#term-note")) hideTerm();
    });
    document.addEventListener("keydown", e => {
      if (e.key !== "Escape" || !openButton) return;
      openButton.focus();
      hideTerm();
    });
    // The definition is fixed in place, so close it when its button scrolls away.
    document.addEventListener("scroll", hideTerm, true);
    window.addEventListener("resize", hideTerm);
    byId("close-note").onclick = () => showNote(null);

    const welcome = byId("welcome");
    welcome.onclose = rememberWelcome;
    welcome.onclick = e => { if (e.target === welcome) welcome.close(); };
    byId("welcome-skip").onclick = () => welcome.close();
    welcome.querySelectorAll("[data-start]").forEach(button => {
      button.onclick = () => {
        welcome.close();
        onStart(button.dataset.start);
      };
    });
    if (!welcomeSeen()) openWelcome(false);
  }

  lab.guide = Object.freeze({ start, openWelcome, showNote });
})(globalThis.ShapeLab = globalThis.ShapeLab || {});
