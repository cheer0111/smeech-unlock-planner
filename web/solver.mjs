import { heroes, traits } from './data.mjs';
import { assignEmblems, cleanOwnedEmblems } from './emblems.mjs';

export const goal = 9;
export const heroById = new Map(heroes.map(hero => [hero.id, hero]));
const traitIndex = new Map(traits.map((trait, index) => [trait.id, index]));
const thresholds = traits.map(trait => trait.threshold);
const collabIndex = traitIndex.get('collab');
const kdaIndex = traitIndex.get('kda');

const starterBoards = [
  ['kayn', 'neeko', 'olaf', 'varus', 'yunara', 'ziggs', 'annie', 'camille', 'lux'],
  ['katarina', 'kayn', 'lillia', 'neeko', 'annie', 'ekko', 'jhin', 'mel', 'yone'],
];

function makePool({ hand = {}, collab = [], emblems = [], open = [] }) {
  const collabIds = new Set(collab);
  const openIds = new Set(open);
  return heroes.filter(hero => hero.id !== 'smeech').map(hero => {
    const owned = Object.hasOwn(hand, hero.id);
    const stars = owned ? Math.min(4, Math.max(1, Number(hand[hero.id]) || 1)) : 1;
    const counted = new Set(hero.traits.map(id => traitIndex.get(id)));
    if (collabIds.has(hero.id)) counted.add(collabIndex);
    let emblemSlots = 3;
    for (const emblem of emblems) {
      const index = traitIndex.get(emblem.trait);
      if (hero.id === emblem.hero && owned && emblemSlots && traits[index]?.emblem && !counted.has(index)) {
        counted.add(index);
        emblemSlots--;
      }
    }
    const contributions = [...counted].map(index => ({ index, amount: index === kdaIndex ? stars : 1 }));
    return { ...hero, owned, stars, contributions, emblemSlots, available: owned || !hero.locked || openIds.has(hero.id) };
  });
}

function add(unit, counts) {
  let added = 0;
  for (const { index, amount } of unit.contributions) {
    const before = counts[index];
    const after = before + amount;
    counts[index] = after;
    if (before < thresholds[index] && after >= thresholds[index]) added++;
  }
  return added;
}

function remove(unit, counts) {
  for (const { index, amount } of unit.contributions) counts[index] -= amount;
}

function boardScore(board) {
  return [board.missing.length, board.gold, board.placements.length, -board.upgraded, -board.active, -board.strength, -board.used];
}

function compareScore(a, b) {
  for (let i = 0; i < a.length; i++) {
    const difference = a[i] - b[i];
    if (difference) return difference;
  }
  return 0;
}

function compareBoards(a, b) {
  return compareScore(boardScore(a), boardScore(b));
}

export function solve(input, { milliseconds = 1450, now = () => performance.now() } = {}) {
  const capacity = Math.min(14, Math.max(9, Number(input.level) || 9) + Math.max(0, Number(input.extra) || 0));
  const pool = makePool(input).filter(unit => unit.available);
  const onlyOwned = Boolean(input.onlyOwned);
  const stock = Object.entries(cleanOwnedEmblems(input.ownedEmblems)).map(([id, quantity]) => ({ id, quantity, index: traitIndex.get(id) }));
  const emblemPotential = new Int16Array(traits.length);
  for (const { index, quantity } of stock) {
    emblemPotential[index] = Math.min(thresholds[index], quantity * (index === kdaIndex ? 4 : 1));
  }
  const owned = pool.filter(unit => unit.owned).sort((a, b) => b.stars - a.stars || b.contributions.length - a.contributions.length);
  const shop = onlyOwned ? [] : pool.filter(unit => !unit.owned && (unit.contributions.length > 0 || stock.length > 0));
  shop.sort((a, b) => a.cost - b.cost || b.contributions.length - a.contributions.length);
  const byId = new Map(pool.map(unit => [unit.id, unit]));
  const picks = [];
  const counts = new Int16Array(traits.length);
  const solutions = [];
  const variants = new Map();
  let ownedBest = null;
  const started = now();
  let deadline = started + Math.min(470, milliseconds * 0.42);
  let visited = 0;
  let timedOut = false;
  const checkMask = stock.length ? 127 : 2047;

  function stop() {
    if ((++visited & checkMask) === 0 && now() >= deadline) timedOut = true;
    return timedOut;
  }

  function potentialActive(active, tally) {
    for (const { index } of stock) {
      if (tally[index] < thresholds[index] && tally[index] + emblemPotential[index] >= thresholds[index]) active++;
    }
    return active;
  }

  function capture(active, used, missing, gold, upgraded, strength, recordOwned) {
    let placements = [];
    if (active < goal && stock.length) {
      const potential = Math.min(goal, potentialActive(active, counts));
      if ((!recordOwned && potential < goal) || (recordOwned && potential < Math.min(goal, ownedBest?.active ?? 0))) return;
      if (potential > active) {
        const allocation = assignEmblems(picks, counts, stock, potential - active, stop);
        active += allocation.gain;
        placements = allocation.placements;
      }
    }

    const score = [missing, gold, placements.length, -upgraded, -active, -strength, -used];
    if (active < goal && (!recordOwned || (ownedBest && (active < ownedBest.active ||
      (active === ownedBest.active && compareScore(score, boardScore(ownedBest)) >= 0))))) return;
    if (active >= goal && !recordOwned && solutions.length >= 6 && compareScore(score, boardScore(solutions.at(-1))) >= 0) return;

    const ids = picks.map(unit => unit.id);
    const absent = picks.filter(unit => !unit.owned).map(unit => unit.id).sort();
    const boardKey = (absent.length ? absent : [...ids].sort()).join(',');
    const current = variants.get(boardKey);
    const updateOwned = recordOwned && (!ownedBest || active > ownedBest.active ||
      (active === ownedBest.active && compareScore(score, boardScore(ownedBest)) < 0));
    if (!updateOwned && current && compareScore(score, boardScore(current)) >= 0) return;

    const resultingCounts = placements.length ? counts.slice() : counts;
    for (const { index, amount } of placements) resultingCounts[index] += amount;
    const lit = traits.flatMap((trait, index) => resultingCounts[index] >= thresholds[index]
      ? [{ id: trait.id, count: resultingCounts[index] }] : []);
    const board = { ids, active, used, gold, upgraded, strength, missing: absent, lit,
      placements: placements.map(({ hero, trait }) => ({ hero, trait })) };
    if (updateOwned) ownedBest = board;
    if (active < goal) return;
    if (current) solutions.splice(solutions.indexOf(current), 1);
    variants.set(boardKey, board);
    solutions.push(board);
    solutions.sort(compareBoards);
    if (solutions.length > 6) {
      const removed = solutions.pop();
      const removedKey = (removed.missing.length ? removed.missing : [...removed.ids].sort()).join(',');
      variants.delete(removedKey);
    }
  }

  function testPreset(ids, allowed) {
    const units = ids.map(id => byId.get(id));
    if (!units.every(unit => unit && (unit.owned || allowed))) return;
    let active = 0;
    let used = 0;
    let missing = 0;
    let gold = 0;
    let upgraded = 0;
    let strength = 0;
    for (const unit of units) {
      used += unit.slots;
      if (!unit.owned) {
        missing++;
        gold += unit.cost;
      }
      if (unit.stars > 1) upgraded += unit.stars - 1;
      strength += unit.cost * unit.stars;
      active += add(unit, counts);
      picks.push(unit);
    }
    if (used <= capacity) capture(active, used, missing, gold, upgraded, strength, missing === 0);
    for (const unit of units) remove(unit, counts);
    picks.length = 0;
  }

  function visitOwned(index, used, active, upgraded, strength) {
    if (stop()) return;
    capture(active, used, 0, 0, upgraded, strength, true);
    for (let i = index; i < owned.length && !timedOut; i++) {
      const unit = owned[i];
      if (used + unit.slots > capacity) continue;
      picks.push(unit);
      const gained = add(unit, counts);
      visitOwned(i + 1, used + unit.slots, active + gained, upgraded + unit.stars - 1, strength + unit.cost * unit.stars);
      remove(unit, counts);
      picks.pop();
    }
  }

  for (const preset of starterBoards) testPreset(preset, !onlyOwned);
  visitOwned(0, 0, 0, 0, 0);
  const ownedExact = !timedOut;
  if (solutions[0]?.missing.length === 0 || onlyOwned || !shop.length) {
    return { capacity, ownedBest, ownedExact, exact: ownedExact, plans: solutions.slice(0, 3) };
  }

  // Find a valid candidate quickly when the hand is far from nine traits.
  // The exhaustive pass below proves the order whenever it finishes.
  const candidates = [...owned, ...shop];
  let frontier = [{ indices: [], counts: new Int16Array(traits.length), active: 0, used: 0, missing: 0, gold: 0, upgraded: 0, strength: 0 }];
  deadline = Math.min(started + milliseconds * 0.58, now() + 180);
  timedOut = false;
  visited = 0;
  for (let depth = 0; depth < capacity && frontier.length && !timedOut && now() < deadline; depth++) {
    const next = [];
    const seen = new Set();
    for (const parent of frontier) {
      if (timedOut) break;
      for (let index = 0; index < candidates.length; index++) {
        if (stop()) break;
        const unit = candidates[index];
        const used = parent.used + unit.slots;
        const missing = parent.missing + Number(!unit.owned);
        if (used > capacity || parent.indices.includes(index) || missing > (solutions[0]?.missing.length ?? capacity)) continue;
        const indices = [...parent.indices, index].sort((a, b) => a - b);
        const key = indices.join(',');
        if (seen.has(key)) continue;
        seen.add(key);
        const updated = parent.counts.slice();
        const active = parent.active + add(unit, updated);
        const potential = potentialActive(active, updated);
        const gold = parent.gold + (unit.owned ? 0 : unit.cost);
        const upgraded = parent.upgraded + unit.stars - 1;
        const strength = parent.strength + unit.cost * unit.stars;
        if (potential >= goal) {
          const units = indices.map(i => candidates[i]);
          for (const member of units) {
            picks.push(member);
            add(member, counts);
          }
          capture(active, used, missing, gold, upgraded, strength, false);
          for (const member of units) remove(member, counts);
          picks.length = 0;
        }
        if (used >= capacity) continue;
        let progress = 0;
        for (let i = 0; i < traits.length; i++) {
          if (updated[i] < thresholds[i]) progress += updated[i] / thresholds[i];
        }
        const priority = active * 9 + (potential - active) * 6 + progress * 3.3 - missing * 2.7 - gold * 0.16 + upgraded * 0.4;
        next.push({ indices, counts: updated, active, used, missing, gold, upgraded, strength, priority });
      }
    }
    next.sort((a, b) => b.priority - a.priority);
    frontier = next.slice(0, 96);
  }

  deadline = started + milliseconds;
  timedOut = false;
  visited = 0;
  const maximumContribution = Math.max(1, ...shop.map(unit => unit.contributions.length));

  function enoughPotential(active, remaining) {
    if (active + stock.length + remaining * maximumContribution < goal) return false;
    let oneShort = 0;
    let twoShort = 0;
    let required = goal - active;
    for (let i = 0; i < traits.length; i++) {
      const gap = thresholds[i] - counts[i];
      if (gap <= 0) continue;
      const optimisticGap = gap - emblemPotential[i];
      if (optimisticGap <= 0) required--;
      if (optimisticGap === 1) oneShort++;
      if (optimisticGap === 2) twoShort++;
    }
    if (required <= 0) return true;
    if (remaining === 1) return oneShort >= required;
    const minContributions = required + Math.max(0, required - oneShort) + Math.max(0, required - oneShort - twoShort);
    return minContributions <= remaining * maximumContribution;
  }

  function addFromShop(first, target, remaining, used, active, gold, upgraded, strength) {
    if (stop()) return;
    if (remaining === 0) {
      capture(active, used, target, gold, upgraded, strength, false);
      return;
    }
    if (!enoughPotential(active, remaining)) return;
    for (let i = first; i <= shop.length - remaining && !timedOut; i++) {
      const unit = shop[i];
      if (used + unit.slots + remaining - 1 > capacity) continue;
      const best = solutions[0];
      // Shop is sorted by unit price, so later choices cannot undo this price bound.
      if (best?.missing.length === target && gold + unit.cost * remaining > best.gold) break;
      picks.push(unit);
      const gained = add(unit, counts);
      addFromShop(i + 1, target, remaining - 1, used + unit.slots, active + gained,
        gold + unit.cost, upgraded, strength + unit.cost);
      remove(unit, counts);
      picks.pop();
    }
  }

  const ownedSuffix = Array.from({ length: owned.length + 1 }, () => new Int16Array(traits.length));
  for (let i = owned.length - 1; i >= 0; i--) {
    ownedSuffix[i].set(ownedSuffix[i + 1]);
    add(owned[i], ownedSuffix[i]);
  }

  function useHand(first, target, used, active, upgraded, strength) {
    if (stop()) return;
    if (used + target > capacity) return;
    let possible = 0;
    const suffix = ownedSuffix[first];
    for (let i = 0; i < traits.length; i++) {
      if (counts[i] + suffix[i] + emblemPotential[i] >= thresholds[i]) possible++;
    }
    if (possible + target * maximumContribution < goal) return;
    // Add as many useful owned units as possible before asking the shop to fill a gap.
    for (let i = first; i < owned.length && !timedOut; i++) {
      const unit = owned[i];
      if (used + unit.slots + target > capacity) continue;
      picks.push(unit);
      const gained = add(unit, counts);
      useHand(i + 1, target, used + unit.slots, active + gained, upgraded + unit.stars - 1, strength + unit.cost * unit.stars);
      remove(unit, counts);
      picks.pop();
    }
    if (!timedOut) addFromShop(0, target, target, used, active, 0, upgraded, strength);
  }

  let exact = false;
  for (let needed = 1; needed <= Math.min(capacity, solutions[0]?.missing.length ?? capacity); needed++) {
    useHand(0, needed, 0, 0, 0, 0);
    if (timedOut) break;
    if (solutions[0]?.missing.length === needed) {
      exact = ownedExact;
      break;
    }
  }
  if (!timedOut && !solutions.length) exact = ownedExact;

  return { capacity, ownedBest, ownedExact, exact, plans: solutions.slice(0, 3) };
}
