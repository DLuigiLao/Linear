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

console.log(`\n${passed} math tests passed.`);
