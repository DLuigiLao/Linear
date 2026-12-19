/* Ordered polygon boundaries. Each [x, y] is a point in Cartesian coordinates. */
(function (lab) {
  "use strict";

  const presets = {
    house: {
      name: "Asymmetric House",
      points: [[-2.5, -1.5], [0.5, -1.5], [0.5, 0.5], [-0.5, 1.5], [-2.5, 0.5]]
    },
    square: {
      name: "Unit Square",
      points: [[0, 0], [1, 0], [1, 1], [0, 1]]
    },
    triangle: {
      name: "Right Triangle",
      points: [[0, 0], [3, 0], [0, 2]]
    },
    arrow: {
      name: "Asymmetric Arrow",
      points: [[-3, -1], [0, -1], [0, -1.6], [2, 0.3], [0, 2], [0, 0.8], [-3, 0.8]]
    },
    star: {
      name: "Star",
      points: [[0, 2.5], [-0.62, 0.85], [-2.38, 0.77], [-1, -0.32], [-1.47, -2.02],
        [0, -1.05], [1.47, -2.02], [1, -0.32], [2.38, 0.77], [0.62, 0.85]]
    }
  };

  /** Copy the coordinate pairs so edits to one polygon cannot change another. */
  function copyPoints(points) {
    return points.map(([x, y]) => [x, y]);
  }

  /** Return a fresh editable boundary in the same winding order as the preset. */
  function getPreset(key) {
    return copyPoints(presets[key].points);
  }

  /** Append a vertex between the previous last vertex and the closing edge. */
  function addPoint(points, point) {
    return [...points, [...point]];
  }

  /** Replace a single coordinate pair while preserving vertex order. */
  function updatePoint(points, index, point) {
    return points.map((current, i) => i === index ? [...point] : current);
  }

  /** Remove one vertex. Zero, one and two vertices are valid editing states. */
  function removePoint(points, index) {
    return points.filter((point, i) => i !== index);
  }

  lab.shapes = { presets, copyPoints, getPreset, addPoint, updatePoint, removePoint };
})(globalThis.ShapeLab = globalThis.ShapeLab || {});
