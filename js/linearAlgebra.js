/**
 * Row-major 3×3 matrices act on column vectors from the left. A position
 * [x, y, 1] includes translation, while a direction [x, y, 0] ignores it.
 * The same implementation is available to local HTML scripts and Node tests.
 */
(function (root) {
  'use strict';

  const EPSILON = 1e-9;

  function checkNumbers(values) {
    if (!values.every(Number.isFinite)) {
      throw new TypeError('Each coordinate or matrix entry must be a finite number.');
    }
  }

  function checkVector(vector, size) {
    if (!Array.isArray(vector) || vector.length !== size) {
      throw new TypeError(`Expected a vector with ${size} entries.`);
    }
    checkNumbers(Array.from(vector));
  }

  function checkMatrix(matrix) {
    if (!Array.isArray(matrix) || matrix.length !== 3) {
      throw new TypeError('Expected a matrix with three rows and three columns.');
    }
    for (const row of matrix) checkVector(row, 3);
  }

  /** Construct [[a,b,tx],[c,d,ty],[0,0,1]], the general planar affine map. */
  function affine(a, b, tx, c, d, ty) {
    checkNumbers([a, b, tx, c, d, ty]);
    return [[a, b, tx], [c, d, ty], [0, 0, 1]];
  }

  /** The identity I sends every point to itself. */
  function identity() { return affine(1, 0, 0, 0, 1, 0); }

  /** Translate by (tx, ty) using the last column of the homogeneous matrix. */
  function translation(tx, ty) { return affine(1, 0, tx, 0, 1, ty); }

  /** Scale around the origin by multiplying x and y by sx and sy. */
  function scaling(sx, sy) { return affine(sx, 0, 0, 0, sy, 0); }

  /** Shear both coordinates simultaneously: x′ = x + kx·y, y′ = ky·x + y. */
  function shear(kx, ky) { return affine(1, kx, 0, ky, 1, 0); }

  /** Exact quarter turns avoid tiny spurious imaginary eigenvalues at 180°. */
  function cosineSine(degrees) {
    checkNumbers([degrees]);
    const reduced = degrees % 360;
    if (reduced % 90 === 0) {
      const quadrants = [[1, 0], [0, 1], [-1, 0], [0, -1]];
      return quadrants[(reduced / 90 + 4) % 4];
    }
    const radians = reduced * Math.PI / 180;
    return [Math.cos(radians), Math.sin(radians)];
  }

  /** Positive angles rotate counterclockwise in Cartesian (y-up) coordinates. */
  function rotation(degrees) {
    const [cos, sin] = cosineSine(degrees);
    return affine(cos, -sin, 0, sin, cos, 0);
  }

  /** A mirror line at θ through the origin has rows [cos 2θ, sin 2θ] and
   * [sin 2θ, −cos 2θ]. Point reflection in the origin negates both axes. */
  function reflection(axis, angle = 0) {
    switch (axis) {
      case 'x': return scaling(1, -1);
      case 'y': return scaling(-1, 1);
      case 'origin': return scaling(-1, -1);
      case 'diagonal': return affine(0, 1, 0, 1, 0, 0);
      case 'anti-diagonal': return affine(0, -1, 0, -1, 0, 0);
      case 'custom': {
        checkNumbers([angle]);
        const [cos, sin] = cosineSine(2 * (angle % 180));
        return affine(cos, sin, 0, sin, -cos, 0);
      }
      default: throw new RangeError('Choose a supported reflection axis or a custom angle.');
    }
  }

  /** C = AB. Each entry C[i,j] is row i of A dotted with column j of B. */
  function multiply(left, right) {
    checkMatrix(left);
    checkMatrix(right);
    return left.map(row => [0, 1, 2].map(column =>
      row[0] * right[0][column] + row[1] * right[1][column] + row[2] * right[2][column]
    ));
  }

  /** Multiply a matrix by [x, y, w]ᵀ using three row–column dot products. */
  function multiplyVector(matrix, vector) {
    checkMatrix(matrix);
    checkVector(vector, 3);
    const [x, y, w] = vector;
    return matrix.map(row => row[0] * x + row[1] * y + row[2] * w);
  }

  /** A polygon vertex has homogeneous weight 1, so the last column is added. */
  function transformPoint(matrix, point) {
    checkVector(point, 2);
    const [x, y] = multiplyVector(matrix, [point[0], point[1], 1]);
    return [x, y];
  }

  /** Compose in visible application order. [A, B, C] gives C·B·A. */
  function compose(matrices) {
    return matrices.reduce((total, next) => multiply(next, total), identity());
  }

  /** Since the bottom row is [0,0,1], det(M) = det(A) = ad − bc. */
  function determinant(matrix) {
    checkMatrix(matrix);
    const [[a, b], [c, d]] = matrix;
    return a * d - b * c;
  }

  /** The inverse maps p to A⁻¹(p − t). Return null below the singular guard. */
  function inverse(matrix) {
    const det = determinant(matrix);
    if (Math.abs(det) < EPSILON) return null;
    const [[a, b, tx], [c, d, ty]] = matrix;
    return affine(d / det, -b / det, (b * ty - d * tx) / det,
      -c / det, a / det, (c * tx - a * ty) / det);
  }

  /** Unsigned shoelace area = ½|Σ(xᵢyᵢ₊₁ − yᵢxᵢ₊₁)| for boundary-ordered
   * vertices. Using the first vertex as origin reduces cancellation after panning
   * a polygon far from (0,0). Fewer than three vertices enclose zero area. */
  function area(points) {
    for (const point of points) checkVector(point, 2);
    if (points.length < 3) return 0;
    const [ox, oy] = points[0];
    let twiceArea = 0;
    for (let i = 1; i < points.length - 1; i++) {
      const [x1, y1] = points[i];
      const [x2, y2] = points[i + 1];
      twiceArea += (x1 - ox) * (y2 - oy) - (y1 - oy) * (x2 - ox);
    }
    return Math.abs(twiceArea) / 2;
  }

  /** A perpendicular to the longer row of A − λI lies in its null space.
   * Either sign represents the same eigendirection; choose a consistent one. */
  function eigenvector(a, b, c, d, lambda) {
    const first = [a - lambda, b];
    const second = [c, d - lambda];
    const row = Math.hypot(...first) >= Math.hypot(...second) ? first : second;
    const length = Math.hypot(...row);
    const x = -row[1] / length;
    const y = row[0] / length;
    return x < 0 || (x === 0 && y < 0) ? [-x, -y] : [x, y];
  }

  /** Solve λ² − tr(A)λ + det(A) = 0 for the upper-left 2×2 block.
   * Completing the square gives λ = tr(A)/2 ± √(((a−d)/2)² + bc).
   * Scale the terms under the square root, so a small genuine rotation is
   * distinguished from a repeated root even when its squared angle is tiny. */
  function eigen(matrix) {
    checkMatrix(matrix);
    const [[a, b], [c, d]] = matrix;
    const center = a / 2 + d / 2;
    const halfDifference = a / 2 - d / 2;
    const scale = Math.max(Math.abs(halfDifference), Math.abs(b), Math.abs(c));
    const real = value => ({real: value, imag: 0});
    if (scale === 0) {
      return {kind: 'repeated', values: [real(center), real(center)], vectors: [[1, 0], [0, 1]]};
    }

    const square = (halfDifference / scale) ** 2;
    const product = (b / scale) * (c / scale);
    const discriminant = square + product;
    // Only allow roundoff relative to the terms that actually cancelled.
    const roundoff = 8 * Number.EPSILON * (square + Math.abs(product));
    if (Math.abs(discriminant) <= roundoff) {
      return {kind: 'repeated', values: [real(center), real(center)],
        vectors: [eigenvector(a, b, c, d, center)]};
    }

    const distance = scale * Math.sqrt(Math.abs(discriminant));
    if (discriminant < 0) {
      return {kind: 'complex', values: [{real: center, imag: distance},
        {real: center, imag: -distance}], vectors: []};
    }

    let larger = center + distance;
    let smaller = center - distance;
    // λ₁λ₂ = det(A) recovers a small root lost in subtraction.
    if (Math.abs(smaller) < 0.5 * Math.abs(larger)) smaller = determinant(matrix) / larger;
    else if (Math.abs(larger) < 0.5 * Math.abs(smaller)) larger = determinant(matrix) / smaller;
    return {kind: 'distinct', values: [real(larger), real(smaller)],
      vectors: [eigenvector(a, b, c, d, larger), eigenvector(a, b, c, d, smaller)]};
  }

  /** Interpolate each affine entry: M(t) = (1−t)M₀ + tM₁, 0 ≤ t ≤ 1.
   * Every original vertex then follows a straight segment between its images. */
  function interpolate(from, to, t) {
    checkMatrix(from);
    checkMatrix(to);
    checkNumbers([t]);
    if (t < 0 || t > 1) throw new RangeError('Animation progress must be between 0 and 1.');
    return from.map((row, i) => row.map((value, j) => (1 - t) * value + t * to[i][j]));
  }

  const math = Object.freeze({EPSILON, affine, identity, translation, scaling, shear,
    rotation, reflection, multiply, multiplyVector, transformPoint, compose, determinant,
    inverse, area, eigen, interpolate});
  root.ShapeLab = root.ShapeLab || {};
  root.ShapeLab.math = math;
  if (typeof module === 'object' && module.exports) module.exports = math;
})(globalThis);
