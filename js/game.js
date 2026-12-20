/* The Play tab: eight orders to fill, the rules of the game, and the view of the moves. */
(function (lab) {
  "use strict";

  const math = lab.math;
  const STARS_KEY = "shape-kitchen-stars";
  /** Corners must stay in the part of the plane that is visible at 100% zoom. */
  const LIMIT = [5, 4.4];

  /** A card is one transformation. It has the fields of a pipeline step, so the app animates it the same way. */
  const card = (label, icon, type, values, axis) => ({ label, icon, type, values, axis, enabled: true });
  const cards = {
    right: card("Slide 3 right", "right", "translation", [3, 0]),
    left: card("Slide 3 left", "left", "translation", [-3, 0]),
    up: card("Slide 2 up", "up", "translation", [0, 2]),
    turnLeft: card("Turn 90° left", "reset", "rotation", [90]),
    turnRight: card("Turn 90° right", "rotation", "rotation", [-90]),
    halfTurn: card("Turn 180°", "rotation", "rotation", [180]),
    flipX: card("Flip over x-axis", "flipX", "reflection", [0], "x"),
    flipY: card("Flip over y-axis", "reflection", "reflection", [0], "y"),
    double: card("Double size", "scaling", "scaling", [2, 2]),
    halfHeight: card("Half height", "halfHeight", "scaling", [1, 0.5]),
    halfWidth: card("Half width", "halfWidth", "scaling", [0.5, 1]),
    lean: card("Lean right", "shear", "shear", [1, 0])
  };

  /** Each recipe makes the green outline. A player may find another recipe that covers it too. */
  const orders = [
    { name: "Slide it over", shape: "house", cards: ["up", "right", "turnLeft"], recipe: ["right"],
      goal: "Move the house onto the green outline.",
      lesson: "A slide only changes the last column of the matrix. Here x′ = x + 3 and y′ = y." },
    { name: "Quarter turn", shape: "arrow", cards: ["turnLeft", "halfTurn", "turnRight"], recipe: ["turnRight"],
      goal: "Turn the arrow until it covers the outline.",
      lesson: "Every turn goes around the origin (0, 0). The first two columns show where one step right and one step up end up." },
    { name: "Mirror image", shape: "house", cards: ["halfTurn", "flipX", "flipY"], recipe: ["flipY"],
      goal: "The outline is a mirror image of the house. Find the right mirror line.",
      lesson: "A flip has determinant −1. The area stays the same, but the corners now go around the other way." },
    { name: "Twice as wide", shape: "house", cards: ["halfWidth", "double", "halfHeight"], recipe: ["double", "halfHeight"],
      goal: "The outline is twice as wide and just as tall. No single card does that.",
      lesson: "The determinant is 2, so the area doubles from 7.5 to 15. These two moves work in either order." },
    { name: "Which goes first?", shape: "house", cards: ["right", "turnLeft"], recipe: ["turnLeft", "right"],
      goal: "You need both cards. Which one goes first?",
      lesson: "The first move is the matrix on the right, because it reaches the shape first." },
    { name: "The other way around", shape: "house", cards: ["right", "turnLeft"], recipe: ["right", "turnLeft"],
      goal: "These are the same two cards, but the outline is in a new place.",
      lesson: "The same two matrices as in order 5, multiplied in the other order, give a different answer. AB and BA are not always equal." },
    { name: "Lean the other way", shape: "arrow", cards: ["lean", "flipX"], recipe: ["flipX", "lean", "flipX"],
      goal: "The outline leans left, but your only lean card goes right.",
      lesson: "Flip, lean, then flip again. The second flip undoes the first, and the lean ends up going left." },
    { name: "Turn around a corner", shape: "triangle", cards: ["turnRight", "right", "left"], recipe: ["left", "turnRight", "right"],
      goal: "The corner at (3, 0) has to stay in place, but turns go around the origin.",
      lesson: "Slide the corner to the origin, turn, then slide back. This turns a shape around any point you like." }
  ];

  function matrixOf({ type, values, axis }) {
    return type === "reflection" ? math.reflection(axis) : math[type](...values);
  }
  function applyCard(points, card) {
    const matrix = matrixOf(card);
    return points.map(point => math.transformPoint(matrix, point));
  }
  function onGrid(points) {
    return points.every(point => point.every((value, axis) => Math.abs(value) <= LIMIT[axis]));
  }
  /** List the corners in a fixed order, rounded, so two shapes in the same place give the same text. */
  function corners(points) {
    return points.map(point => point.map(value => Math.round(value * 1e6)).join()).sort().join(" ");
  }

  /** Breadth-first search: try every recipe with one card, then with two, and so on.
   * The first one that covers the target therefore uses the fewest moves. */
  function fewestMoves(points, target, hand) {
    const goal = corners(target), seen = new Set([corners(points)]);
    let tries = [{ points, moves: [] }];
    while (tries.length) {
      const found = tries.find(attempt => corners(attempt.points) === goal);
      if (found) return found.moves;
      const longer = [];
      for (const attempt of tries) {
        for (const next of hand) {
          const moved = applyCard(attempt.points, next), place = corners(moved);
          // A place that was reached earlier already has a recipe at least as short.
          if (seen.has(place) || !onGrid(moved)) continue;
          seen.add(place);
          longer.push({ points: moved, moves: [...attempt.moves, next] });
        }
      }
      tries = longer;
    }
    return null;
  }

  /** Set out the shape, the target and the cards for one order. */
  function startOrder(index) {
    const { shape, cards: names, recipe } = orders[index];
    const points = lab.shapes.getPreset(shape), hand = names.map(name => cards[name]);
    const target = recipe.map(name => cards[name]).reduce(applyCard, points);
    return { index, shape, points, target, hand, best: fewestMoves(points, target, hand).length, moves: [], hinted: false };
  }
  const position = ({ points, moves }) => moves.reduce(applyCard, points);
  const isServed = round => corners(position(round)) === corners(round.target);
  const canPlay = (round, next) => onGrid(applyCard(position(round), next));

  /** The next card of the shortest recipe from here, or null when the target is out of reach. */
  function hint(round) {
    const moves = fewestMoves(position(round), round.target, round.hand);
    return moves && moves[0];
  }
  /** Three stars for the fewest moves, two for one or two extra, then one. A hint costs a star. */
  function starsFor({ moves, best, hinted }) {
    const extra = moves.length - best;
    return Math.max(1, (extra === 0 ? 3 : extra <= 2 ? 2 : 1) - (hinted ? 1 : 0));
  }

  function loadStars() {
    let saved = [];
    try { saved = JSON.parse(localStorage.getItem(STARS_KEY)) || []; } catch { /* Storage may be disabled. */ }
    return orders.map((_, i) => [1, 2, 3].includes(saved[i]) ? saved[i] : 0);
  }
  function saveStars(stars) {
    try { localStorage.setItem(STARS_KEY, JSON.stringify(stars)); } catch { /* Storage may be disabled. */ }
  }

  function starsHtml(count) {
    return '<span class="stars" role="img" aria-label="' + count + ' of 3 stars">' +
      [1, 2, 3].map(n => '<i class="' + (n <= count ? "earned" : "") + '">★</i>').join("") + "</span>";
  }

  /** One button per order, with the best result so far. */
  function renderOrders(host, current, stars, onPick) {
    const focused = host.contains(document.activeElement);
    host.replaceChildren(...orders.map((order, i) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "order";
      button.title = order.name;
      button.innerHTML = "<strong>" + (i + 1) + "</strong>" + starsHtml(stars[i]);
      button.setAttribute("aria-label", "Order " + (i + 1) + ": " + order.name + ", " + stars[i] + " of 3 stars");
      if (i === current) button.setAttribute("aria-current", "true");
      button.onclick = () => onPick(i);
      return button;
    }));
    if (focused) host.children[current].focus();
  }

  function renderCards(host, hand, icon, onPress) {
    host.replaceChildren(...hand.map(next => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "move-card";
      button.innerHTML = icon(next.icon) + "<span>" + next.label + "</span>";
      button.onclick = () => onPress(next);
      return button;
    }));
  }

  /** Write M as a product. The first move is the factor on the right, next to the shape it acts on. */
  function renderEquation(host, moves) {
    const block = (label, matrix) => '<div class="factor"><span>' + label + '</span><div class="matrix-grid">' +
      matrix.flat().map(value => '<span class="matrix-cell">' + lab.inspector.format(value).replace("-", "−") + "</span>").join("") +
      "</div></div>";
    const factors = moves.map((next, i) => block((i + 1) + ". " + next.label, matrixOf(next))).reverse();
    const product = moves.length > 1 ? '<span class="sign">=</span>' + block("All together", math.compose(moves.map(matrixOf))) : "";
    host.innerHTML = '<span class="sign math-symbol">M =</span>' + factors.join("") + product;
  }

  lab.game = Object.freeze({ orders, cards, startOrder, isServed, canPlay, hint, starsFor, loadStars, saveStars,
    starsHtml, renderOrders, renderCards, renderEquation, matrixOf, position, onGrid });
})(globalThis.ShapeLab = globalThis.ShapeLab || {});
