'use strict';

// Run directly with `node tests/game.test.js`. The rules run without a browser.
const assert = require('node:assert/strict');
const math = require('../js/linearAlgebra.js');
require('../js/shapes.js');
require('../js/game.js');
const {game, shapes} = globalThis.ShapeLab;
let passed = 0;

function test(description, check) {
  check();
  passed++;
  console.log(`  PASS  ${description}`);
}

/** Start an order and play the named cards, checking that each one is allowed. */
function play(index, names) {
  const round = game.startOrder(index);
  for (const name of names) {
    assert.ok(round.hand.includes(game.cards[name]), `${name} is in the hand`);
    assert.ok(game.canPlay(round, game.cards[name]), `${name} stays on the grid`);
    round.moves.push(game.cards[name]);
  }
  return round;
}

/** Every sequence of `length` cards, without the shortcuts that the search in game.js takes. */
function sequences(hand, length) {
  if (length === 0) return [[]];
  return sequences(hand, length - 1).flatMap(moves => hand.map(card => [...moves, card]));
}

test('Every order is served by its own recipe, on the grid, for three stars', () => {
  game.orders.forEach((order, index) => {
    const round = play(index, order.recipe);
    assert.ok(game.isServed(round), order.name);
    assert.ok(game.onGrid(round.target), order.name);
    assert.equal(round.best, order.recipe.length, order.name);
    assert.equal(game.starsFor(round), 3, order.name);
  });
});

test('No order has a shorter recipe, even if the shape could leave the grid', () => {
  game.orders.forEach((order, index) => {
    const round = game.startOrder(index);
    for (let length = 0; length < round.best; length++) {
      for (const moves of sequences(round.hand, length)) {
        assert.equal(game.isServed({...round, moves}), false, `${order.name}: ${moves.map(card => card.label)}`);
      }
    }
  });
});

test('Orders 5 and 6 use the same cards, and the wrong order misses the target', () => {
  const [turnFirst, slideFirst] = [game.orders[4], game.orders[5]];
  assert.deepEqual(turnFirst.cards, slideFirst.cards);
  assert.equal(game.isServed(play(4, slideFirst.recipe)), false);
  assert.equal(game.isServed(play(5, turnFirst.recipe)), false);
});

test('The numbers in the explanations are right', () => {
  const matrix = index => math.compose(game.orders[index].recipe.map(name => game.matrixOf(game.cards[name])));
  assert.deepEqual(matrix(0), [[1, 0, 3], [0, 1, 0], [0, 0, 1]]);
  assert.equal(math.determinant(matrix(2)), -1);
  assert.equal(math.determinant(matrix(3)), 2);
  const twice = play(3, game.orders[3].recipe);
  assert.equal(math.area(twice.points), 7.5);
  assert.equal(math.area(twice.target), 15);
  assert.ok(game.isServed(play(3, ['halfHeight', 'double'])), 'order 4 works both ways around');
  assert.notDeepEqual(matrix(4), matrix(5));
  assert.deepEqual(math.transformPoint(matrix(6), [2, 1]), [1, 1], 'order 7 leans left');
  assert.deepEqual(math.transformPoint(matrix(7), [3, 0]), [3, 0], 'order 8 keeps its corner');
});

test('Following the hints serves every order in the fewest moves', () => {
  game.orders.forEach((order, index) => {
    const round = game.startOrder(index);
    while (!game.isServed(round)) {
      round.moves.push(game.hint(round));
      assert.ok(round.moves.length <= round.best, order.name);
    }
    assert.equal(round.moves.length, round.best, order.name);
  });
});

test('A hint also works after a wrong move', () => {
  const round = play(4, ['right']);
  assert.equal(game.isServed(round), false);
  let count = 0;
  for (let next = game.hint(round); next && !game.isServed(round); next = game.hint(round)) {
    round.moves.push(next);
    assert.ok(++count < 10);
  }
  assert.ok(game.isServed(round));
});

test('Stars fall with extra moves and with a hint, but never below one', () => {
  const stars = (used, best, hinted = false) => game.starsFor({moves: Array(used).fill(null), best, hinted});
  assert.deepEqual([2, 3, 4, 5, 9].map(used => stars(used, 2)), [3, 2, 2, 1, 1]);
  assert.deepEqual([2, 3, 5].map(used => stars(used, 2, true)), [2, 1, 1]);
});

test('A move that leaves the grid is refused', () => {
  const round = play(0, ['right']);
  assert.equal(game.canPlay(round, game.cards.right), false);
  assert.equal(game.canPlay(round, game.cards.up), true);
});

test('Playing never changes the shape presets', () => {
  const before = JSON.stringify(shapes.presets);
  game.orders.forEach((order, index) => play(index, order.recipe));
  assert.equal(JSON.stringify(shapes.presets), before);
});

test('Saved stars survive missing storage and bad data', () => {
  assert.deepEqual(game.loadStars(), Array(8).fill(0));
  const read = value => {
    globalThis.localStorage = {getItem: () => value};
    try { return game.loadStars(); } finally { delete globalThis.localStorage; }
  };
  assert.deepEqual(read('[3,2,9,"3",null,-1]'), [3, 2, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(read('not json'), Array(8).fill(0));
  assert.deepEqual(read('{"0":3}'), [3, 0, 0, 0, 0, 0, 0, 0]);
});

console.log(`\n${passed} game tests passed.`);
