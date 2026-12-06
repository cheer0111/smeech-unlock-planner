import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanOwnedEmblems } from '../web/emblems.mjs';
import { solve } from '../web/solver.mjs';

const hand = { lillia: 1, neeko: 1, olaf: 1, ziggs: 1, jax: 1, ezreal: 1, ekko: 1, mel: 1 };

test('owned inventory accepts only supported emblem IDs and positive whole quantities', () => {
  assert.deepEqual(cleanOwnedEmblems({ jazz: 2, kda: 1, collab: 1, bodyguard: -1, slayer: 1.5, frontman: '2', unknown: 3 }), { jazz: 2, kda: 1 });
  assert.deepEqual(cleanOwnedEmblems(), {});
});

test('a spare K/DA emblem turns eight active traits into nine', () => {
  const baseline = solve({ hand, onlyOwned: true });
  assert.equal(baseline.ownedBest.active, 8);
  assert.deepEqual(baseline.plans, []);

  const [plan] = solve({ hand, onlyOwned: true, ownedEmblems: { kda: 1 } }).plans;
  assert.equal(plan.active, 9);
  assert.deepEqual(plan.missing, []);
  assert.equal(plan.placements.length, 1);
  assert.equal(plan.placements[0].trait, 'kda');
  assert.ok(!['lillia', 'neeko'].includes(plan.placements[0].hero));
  assert.equal(plan.lit.find(trait => trait.id === 'kda').count, 3);
});

test('K/DA uses the star level of a carrier and saves unneeded emblems', () => {
  const result = solve({ hand: { olaf: 3, lillia: 1 }, onlyOwned: true, ownedEmblems: { kda: 1 } });
  assert.deepEqual(result.ownedBest.placements, [{ hero: 'olaf', trait: 'kda' }]);
  assert.deepEqual(result.ownedBest.lit.find(trait => trait.id === 'kda'), { id: 'kda', count: 4 });

  const [plan] = solve({ hand: { ...hand, lillia: 2 }, onlyOwned: true, ownedEmblems: { kda: 1 } }).plans;
  assert.equal(plan.active, 9);
  assert.deepEqual(plan.placements, []);
});

test('copies of an emblem require separate carriers without that trait', () => {
  const options = { onlyOwned: true, ownedEmblems: { jazz: 2, kda: 1 } };
  const native = solve({ ...options, hand: { lillia: 2 } }).ownedBest;
  assert.equal(native.active, 0);
  assert.deepEqual(native.placements, []);

  const twoCarriers = solve({ ...options, hand: { olaf: 1, jax: 1 } }).ownedBest;
  assert.deepEqual(twoCarriers.lit, [{ id: 'jazz', count: 2 }]);
  assert.deepEqual(new Set(twoCarriers.placements.map(placement => placement.hero)), new Set(['olaf', 'jax']));
});

test('existing emblems count toward traits and reserve item slots', () => {
  const existing = solve({ hand: { olaf: 1, jax: 1 }, onlyOwned: true,
    emblems: [{ hero: 'olaf', trait: 'jazz' }], ownedEmblems: { jazz: 1 } }).ownedBest;
  assert.deepEqual(existing.placements, [{ hero: 'jax', trait: 'jazz' }]);
  assert.deepEqual(existing.lit, [{ id: 'jazz', count: 2 }]);

  const full = solve({ hand: { olaf: 3, lillia: 2, jax: 1 }, onlyOwned: true,
    emblems: ['jazz', 'arcanist', 'bodyguard'].map(trait => ({ hero: 'olaf', trait })),
    ownedEmblems: { kda: 1 } }).ownedBest;
  assert.deepEqual(full.placements, [{ hero: 'jax', trait: 'kda' }]);
});

test('assignment reserves a shared slot for the trait with only one viable wearer', () => {
  const fixed = ['olaf', 'jax', 'lillia'].flatMap(hero => ['jazz', 'arcanist'].map(trait => ({ hero, trait })));
  fixed.push({ hero: 'lillia', trait: 'slayer' });
  const result = solve({ hand: { olaf: 3, lillia: 1, jax: 1 }, onlyOwned: true,
    emblems: fixed, ownedEmblems: { heartsteel: 1, kda: 1 } }).ownedBest;
  assert.equal(result.active, 5);
  assert.deepEqual(result.placements, [{ hero: 'jax', trait: 'heartsteel' }, { hero: 'olaf', trait: 'kda' }]);
});

test('the shop search keeps boards that reach nine only with an owned emblem', () => {
  const { mel, ...withoutMel } = hand;
  const result = solve({ hand: withoutMel, ownedEmblems: { kda: 1 } });
  const [plan] = result.plans;
  assert.equal(plan.active, 9);
  assert.equal(result.exact, true);
  assert.deepEqual(plan.missing, ['mel']);
  assert.equal(plan.gold, 4);
  assert.equal(plan.placements[0].trait, 'kda');
});
