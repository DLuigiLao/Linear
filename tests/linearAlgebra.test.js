'use strict';

// Run directly with `node tests/linearAlgebra.test.js`. Only Node built-ins are used.
const assert = require('node:assert/strict');
const math = require('../js/linearAlgebra.js');
const I = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
let passed = 0;

/** Compare numbers, vectors or nested matrix rows with floating-point tolerance. */
function near(actual, expected, tolerance = 1e-11) {
  if (Array.isArray(expected)) {
    assert.ok(Array.isArray(actual));
    assert.equal(actual.length, expected.length);
    expected.forEach((item, i) => near(actual[i], item, tolerance));
    return;
  }
  assert.ok(Math.abs(actual - expected) <= tolerance * Math.max(1, Math.abs(expected)),
    `Expected ${expected}, received ${actual}`);
}

function test(description, check) {
  check();
  passed++;
  console.log(`  PASS  ${description}`);
}

test('Identity, custom affine cells, and namespace exports', () => {
  assert.equal(globalThis.ShapeLab.math, math);
  near(math.identity(), I);
  assert.notEqual(math.identity()[0], math.identity()[0]);
  near(math.affine(2, 3, 4, 5, 6, 7), [[2, 3, 4], [5, 6, 7], [0, 0, 1]]);
  near(math.transformPoint(math.affine(2, 3, 4, 5, 6, 7), [1, 2]), [12, 24]);
});

test('Translation moves points and leaves direction vectors unchanged', () => {
  const matrix = math.translation(-3, 4);
  near(matrix, [[1, 0, -3], [0, 1, 4], [0, 0, 1]]);
  near(math.multiplyVector(matrix, [5, 6, 1]), [2, 10, 1]);
  near(math.multiplyVector(matrix, [5, 6, 0]), [5, 6, 0]);
});

test('Scaling, rotation in degrees, and simultaneous two-axis shear', () => {
  near(math.transformPoint(math.scaling(-2, 0.5), [3, 4]), [-6, 2]);
  near(math.transformPoint(math.rotation(30), [2, 0]), [Math.sqrt(3), 1]);
  near(math.transformPoint(math.rotation(-450), [2, 3]), [3, -2]);
  near(math.transformPoint(math.shear(0.5, -2), [3, 4]), [5, -2]);
});

test('All named reflections and reflection across an arbitrary line', () => {
  const expected = {x: [2, -3], y: [-2, 3], origin: [-2, -3],
    diagonal: [3, 2], 'anti-diagonal': [-3, -2]};
  for (const [axis, point] of Object.entries(expected)) {
    const matrix = math.reflection(axis);
    near(math.transformPoint(matrix, [2, 3]), point);
    near(math.multiply(matrix, matrix), I);
    near(math.determinant(matrix), axis === 'origin' ? 1 : -1);
  }
  const angle = 30 * Math.PI / 180;
  const parallel = [Math.cos(angle), Math.sin(angle)];
  const normal = [-Math.sin(angle), Math.cos(angle)];
  const mirror = math.reflection('custom', 30);
  near(math.transformPoint(mirror, parallel), parallel);
  near(math.transformPoint(mirror, normal), normal.map(x => -x));
  near(math.reflection('custom', -45), math.reflection('anti-diagonal'));
});

test('Full 3×3 matrix and matrix-vector dot products', () => {
  const a = [[1, 2, 3], [4, 5, 6], [7, 8, 9]];
  const b = [[9, 8, 7], [6, 5, 4], [3, 2, 1]];
  near(math.multiply(a, b), [[30, 24, 18], [84, 69, 54], [138, 114, 90]]);
  near(math.multiplyVector(a, [1, -1, 2]), [5, 11, 17]);
});

test('Application order, empty stack, and associativity', () => {
  const rotation = math.rotation(90);
  const stretch = math.scaling(2, 3);
  const move = math.translation(1, -2);
  near(math.compose([]), I);
  near(math.compose([move]), move);
  near(math.transformPoint(math.compose([rotation, stretch, move]), [2, 3]), [-5, 4]);
  near(math.multiply(math.multiply(move, stretch), rotation),
    math.multiply(move, math.multiply(stretch, rotation)));
});

test('Non-commutativity changes both the matrix and an actual vertex', () => {
  const a = math.rotation(90);
  const b = math.translation(3, 0);
  const ab = math.multiply(a, b);
  const ba = math.multiply(b, a);
  assert.notDeepEqual(ab, ba);
  near(math.transformPoint(ab, [1, 0]), [0, 4]);
  near(math.transformPoint(ba, [1, 0]), [3, 1]);
});

test('Determinant measures signed area scale and ignores translation', () => {
  near(math.determinant(math.affine(2, 1, 99, 5, 3, -17)), 1);
  near(math.determinant(math.scaling(-3, 2)), -6);
  near(math.determinant(math.shear(2, 3)), -5);
  near(math.determinant(math.rotation(37)), 1);
});

test('Analytical inverse of an affine map, both products, and point recovery', () => {
  const m = math.affine(2, 1, 4, 1, 1, -3);
  near(math.inverse(m), [[1, -1, -7], [-1, 2, 10], [0, 0, 1]]);
  for (const matrix of [m, math.affine(-2, 1, -3, 3, 4, 7), math.rotation(35)]) {
    const inverse = math.inverse(matrix);
    near(math.multiply(inverse, matrix), I);
    near(math.multiply(matrix, inverse), I);
    near(math.transformPoint(inverse, math.transformPoint(matrix, [-3, 2])), [-3, 2]);
  }
});

test('Singularity guard includes zero and tiny determinants of either sign', () => {
  assert.equal(math.EPSILON, 1e-9);
  assert.equal(math.inverse(math.affine(1, 2, 3, 2, 4, 5)), null);
  for (const sign of [-1, 1]) {
    assert.equal(math.inverse(math.scaling(sign * 0.99e-9, 1)), null);
    const boundary = math.scaling(sign * 1e-9, 1);
    near(math.multiply(math.inverse(boundary), boundary), I);
  }
});

test('Shoelace area for concave, reversed, translated, and incomplete polygons', () => {
  const polygon = [[0, 0], [4, 0], [4, 2], [2, 1], [0, 2]];
  near(math.area(polygon), 6);
  near(math.area([...polygon].reverse()), 6);
  near(math.area(polygon.map(([x, y]) => [x + 1e10, y - 1e10])), 6);
  for (const points of [[], [[0, 0]], [[0, 0], [1, 1]], [[0, 0], [1, 1], [2, 2]]]) {
    near(math.area(points), 0);
  }
});

test('Independent shoelace measurements verify the absolute determinant ratio', () => {
  const polygon = [[0, 0], [4, 0], [4, 2], [2, 1], [0, 2]];
  for (const matrix of [math.shear(2, 0), math.scaling(1, 0), math.rotation(70),
    math.compose([math.rotation(-30), math.scaling(-3, 2), math.translation(5, -2)])]) {
    const transformed = polygon.map(point => math.transformPoint(matrix, point));
    near(math.area(transformed) / math.area(polygon), Math.abs(math.determinant(matrix)));
  }
});

/** Verify the defining relation A·v = λv for every returned real eigendirection. */
function checkDirections(matrix, result) {
  result.vectors.forEach(([x, y], index) => {
    const lambda = result.values[index].real;
    near(Math.hypot(x, y), 1);
    near(math.multiplyVector(matrix, [x, y, 0]), [lambda * x, lambda * y, 0]);
  });
}

test('Distinct real eigenvalues with matching directions, translation ignored', () => {
  const matrix = math.affine(3, 1, 100, 0, -2, 40);
  const result = math.eigen(matrix);
  assert.equal(result.kind, 'distinct');
  near(result.values.map(value => [value.real, value.imag]), [[3, 0], [-2, 0]]);
  assert.equal(result.vectors.length, 2);
  checkDirections(matrix, result);
  const projection = math.scaling(1, 0);
  near(math.eigen(projection).values.map(value => value.real), [1, 0]);
  checkDirections(projection, math.eigen(projection));
});

test('Repeated eigenvalue with one shear direction or a whole plane of directions', () => {
  for (const [matrix, count, lambda] of [[math.shear(1, 0), 1, 1],
    [math.rotation(180), 2, -1], [math.scaling(0, 0), 2, 0],
    [math.affine(3, -1, 0, 1, 1, 0), 1, 2]]) {
    const result = math.eigen(matrix);
    assert.equal(result.kind, 'repeated');
    assert.equal(result.vectors.length, count);
    near(result.values.map(item => item.real), [lambda, lambda]);
    checkDirections(matrix, result);
  }
});

test('Complex conjugates for rotation and for a translated rotation-scaling', () => {
  for (const [matrix, re, im] of [[math.rotation(90), 0, 1],
    [math.affine(3, -2, 7, 2, 3, 6), 3, 2]]) {
    const result = math.eigen(matrix);
    assert.equal(result.kind, 'complex');
    near(result.values.map(value => [value.real, value.imag]), [[re, im], [re, -im]]);
    near(result.vectors, []);
  }
});

test('Small rotations, nearby distinct roots, and unequal root magnitudes', () => {
  assert.equal(math.eigen(math.rotation(1e-8)).kind, 'complex');
  const nearby = math.eigen(math.scaling(1 + 1e-10, 1));
  assert.equal(nearby.kind, 'distinct');
  near(nearby.values.map(value => value.real), [1 + 1e-10, 1], 1e-15);
  near(math.eigen(math.scaling(1e16, 1)).values.map(value => value.real), [1e16, 1]);
  near(math.eigen(math.scaling(-1e16, -1)).values.map(value => value.real), [-1, -1e16]);
});

test('Interpolation matches endpoints, straight vertex paths, and the affine bottom row', () => {
  const start = math.translation(2, 4);
  const end = math.scaling(3, -1);
  near(math.interpolate(start, end, 0), start);
  near(math.interpolate(start, end, 1), end);
  const halfway = math.interpolate(start, end, 0.5);
  near(halfway, [[2, 0, 1], [0, 0, 2], [0, 0, 1]]);
  near(math.transformPoint(halfway, [2, 5]), [5, 2]);
});

test('Missing, nonnumeric, nonfinite, and out-of-domain inputs are rejected', () => {
  for (const invalid of ['', null, undefined, NaN, Infinity]) {
    assert.throws(() => math.translation(invalid, 1), TypeError);
    assert.throws(() => math.rotation(invalid), TypeError);
  }
  assert.throws(() => math.multiply(I, [[1, 0], [0, 1]]), TypeError);
  assert.throws(() => math.transformPoint(I, [NaN, 2]), TypeError);
  assert.throws(() => math.multiplyVector(I, [1, 2]), TypeError);
  assert.throws(() => math.area([[0, 1], [2, Infinity]]), TypeError);
  assert.throws(() => math.reflection('unknown'), RangeError);
  assert.throws(() => math.interpolate(I, I, 1.2), RangeError);
});

/** Apply the recorded operations by hand and compare with each recorded matrix. */
function replay(start, steps) {
  const rows = start.map(row => [...row]);
  for (const {type, row, source, factor, matrix} of steps) {
    if (type === 'swap') [rows[row], rows[source]] = [rows[source], rows[row]];
    if (type === 'scale') rows[row] = rows[row].map(value => value * factor);
    if (type === 'add') rows[row] = rows[row].map((value, j) => value + factor * rows[source][j]);
    near(rows, matrix, 1e-9);
  }
}

test('Gauss-Jordan elimination solves a system and records valid row operations', () => {
  // 2x + y − z = 8, −3x − y + 2z = −11, −2x + y + 2z = −3 has the solution (2, 3, −1).
  const system = [[2, 1, -1, 8], [-3, -1, 2, -11], [-2, 1, 2, -3]];
  const result = math.rowReduce(system, 3);
  assert.equal(result.kind, 'unique');
  assert.deepEqual(result.pivots, [0, 1, 2]);
  near(result.matrix, [[1, 0, 0, 2], [0, 1, 0, 3], [0, 0, 1, -1]]);
  near(result.steps.at(-1).matrix, result.matrix);
  replay(system, result.steps);
  near(system, [[2, 1, -1, 8], [-3, -1, 2, -11], [-2, 1, 2, -3]]);
});

test('Row reduction swaps past a zero pivot and leaves a reduced matrix alone', () => {
  const swapped = math.rowReduce([[0, 1, 5], [1, 0, 4]], 2);
  assert.deepEqual(swapped.steps.map(step => step.type), ['swap']);
  near(swapped.matrix, [[1, 0, 4], [0, 1, 5]]);
  assert.equal(math.rowReduce([[1, 0, 4], [0, 1, 5]], 2).steps.length, 0);
});

test('Dependent systems are classified as infinite or inconsistent', () => {
  const infinite = math.rowReduce([[1, 2, 3], [2, 4, 6]], 2);
  assert.equal(infinite.kind, 'infinite');
  assert.equal(infinite.rank, 1);
  near(infinite.matrix, [[1, 2, 3], [0, 0, 0]]);
  const none = math.rowReduce([[1, 2, 3], [2, 4, 7]], 2);
  assert.equal(none.kind, 'none');
  assert.equal(none.contradiction, 1);
  // The second column has no pivot, so the third variable still receives one.
  assert.deepEqual(math.rowReduce([[1, 2, 0, 3], [2, 4, 1, 7]], 3).pivots, [0, 2]);
});

test('Three point pairs recover the affine map that produced them', () => {
  const maps = [math.identity(), math.translation(3, -2), math.rotation(37), math.shear(1.5, -0.25),
    math.reflection('custom', 20), math.scaling(1, 0), math.affine(2, -1, 4, 0.5, 3, -6)];
  const triangles = [[[0, 0], [1, 0], [0, 1]], [[-2.5, -1.5], [0.5, -1.5], [0.5, 0.5]],
    [[1000, 1000], [1001, 1000], [1000, 1001]]];
  for (const map of maps) {
    for (const from of triangles) {
      const to = from.map(point => math.transformPoint(map, point));
      const result = math.solveAffine(from, to);
      assert.equal(result.reduction.kind, 'unique');
      near(from.map(point => math.transformPoint(result.map, point)), to, 1e-9);
      near(result.map, map, 1e-6);
      replay(result.augmented, result.reduction.steps);
    }
  }
});

test('Collinear starting points have no unique affine map', () => {
  for (const offset of [0, 0.1, 1e6]) {
    const line = [0, 1, 2].map(k => [offset + 0.1 * k, offset + 0.3 * k]);
    const fits = math.solveAffine(line, [[0, 0], [1, 1], [2, 2]]);
    assert.equal(fits.reduction.kind, 'infinite');
    assert.equal(fits.map, null);
    const bends = math.solveAffine(line, [[0, 0], [1, 1], [2, 5]]);
    assert.equal(bends.reduction.kind, 'none');
    assert.equal(bends.map, null);
  }
  assert.equal(math.solveAffine([[1, 1], [1, 1], [1, 1]], [[2, 2], [2, 2], [2, 2]]).reduction.rank, 1);
});

test('Rank counts the pivots of the linear part and ignores the slide', () => {
  assert.equal(math.rank(math.identity()), 2);
  assert.equal(math.rank(math.translation(3, 2)), 2);
  assert.equal(math.rank(math.rotation(30)), 2);
  assert.equal(math.rank(math.scaling(1, 0)), 1);
  assert.equal(math.rank(math.affine(1, 2, 5, 2, 4, 6)), 1);
  assert.equal(math.rank(math.scaling(0, 0)), 0);
  // Two 45° turns between projections leave only rounding residue, not a line.
  const flat = math.scaling(1, 0), turn = math.rotation(45);
  assert.equal(math.rank(math.compose([flat, turn, turn, flat])), 0);
  for (let i = 0; i < 625; i++) {
    const [a, b, c, d] = [1, 5, 25, 125].map(place => Math.floor(i / place) % 5 - 2);
    assert.equal(math.rank(math.affine(a, b, 1, c, d, 1)), math.rowReduce([[a, b], [c, d]], 2).rank);
  }
});

test('The solver recovers 2,000 random maps and spots collinear starting points', () => {
  // A fixed seed gives the same cases on every run. Half units keep the area test exact.
  let seed = 18;
  const random = () => { seed = seed * 48271 % 2147483647; return seed / 2147483647; };
  const half = () => Math.round((random() * 10 - 5) * 2) / 2;
  const point = () => [half(), half()];
  let collinear = 0;
  for (let i = 0; i < 2000; i++) {
    const from = [point(), point(), point()];
    const map = math.affine(half(), half(), half(), half(), half(), half());
    const {map: found, reduction} = math.solveAffine(from, from.map(p => math.transformPoint(map, p)));
    if (math.area(from) === 0) {
      collinear++;
      assert.equal(reduction.kind, 'infinite');
    } else near(found, map, 1e-9);
  }
  assert.ok(collinear > 0 && collinear < 200);
});

test('Solver inputs are validated', () => {
  const points = [[0, 0], [1, 0], [0, 1]];
  assert.throws(() => math.solveAffine(points.slice(1), points), TypeError);
  assert.throws(() => math.solveAffine(points, [[0, 0], [1, NaN], [0, 1]]), TypeError);
  assert.throws(() => math.rowReduce([], 1), TypeError);
  assert.throws(() => math.rowReduce([[1, 2], [3]], 1), TypeError);
  assert.throws(() => math.rowReduce([[1, 2]], 3), RangeError);
});

console.log(`\n${passed} math tests passed.`);
