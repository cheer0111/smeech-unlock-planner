import { traits } from './data.mjs';

export function cleanOwnedEmblems(input) {
  return Object.fromEntries(traits.flatMap(trait => {
    const quantity = input?.[trait.id];
    return trait.emblem && Number.isSafeInteger(quantity) && quantity > 0 ? [[trait.id, quantity]] : [];
  }));
}

export function assignEmblems(picks, counts, stock, target, stop) {
  const slots = picks.map(unit => unit.emblemSlots);
  const opportunities = [];
  for (const { index, id, quantity } of stock) {
    const gap = traits[index].threshold - counts[index];
    if (gap <= 0) continue;
    const carriers = picks.flatMap((unit, holder) =>
      slots[holder] && !unit.contributions.some(entry => entry.index === index)
        ? [{ holder, amount: id === 'kda' ? unit.stars : 1 }] : []);
    carriers.sort((a, b) => b.amount - a.amount || slots[b.holder] - slots[a.holder]);

    let potential = 0;
    const limit = Math.min(quantity, carriers.length, gap);
    for (let i = 0; i < limit; i++) {
      potential += carriers[i].amount;
      if (potential >= gap) {
        opportunities.push({ index, id, gap, limit, carriers, minimum: i + 1 });
        break;
      }
    }
  }
  opportunities.sort((a, b) => a.minimum - b.minimum || a.carriers.length - b.carriers.length);

  const placements = [];
  let best;
  let minimumPieces;
  let interrupted = false;

  function chooseTraits(first, remaining) {
    if (remaining === 0) {
      if (!best || placements.length < best.length) best = placements.slice();
      return;
    }
    if (best && placements.length + remaining >= best.length) return;
    for (let i = first; i <= opportunities.length - remaining; i++) {
      const opportunity = opportunities[i];
      equip(opportunity, 0, opportunity.gap, opportunity.limit, i + 1, remaining - 1);
      if (interrupted || best?.length === minimumPieces) return;
    }
  }

  function equip(opportunity, first, gap, limit, nextTrait, remaining) {
    if (gap <= 0) {
      chooseTraits(nextTrait, remaining);
      return;
    }
    if (limit === 0 || (best && placements.length + 1 + remaining >= best.length)) return;
    interrupted = stop();
    if (interrupted) return;
    for (let i = first; i < opportunity.carriers.length; i++) {
      const { holder, amount } = opportunity.carriers[i];
      if (amount * limit < gap) break;
      if (!slots[holder]) continue;
      slots[holder]--;
      placements.push({ hero: picks[holder].id, trait: opportunity.id, index: opportunity.index, amount });
      equip(opportunity, i + 1, gap - amount, limit - 1, nextTrait, remaining);
      placements.pop();
      slots[holder]++;
      if (interrupted || best?.length === minimumPieces) return;
    }
  }

  // Try to reach the requested trait count first, then keep the strongest partial result.
  for (let gain = Math.min(target, opportunities.length); gain > 0; gain--) {
    minimumPieces = opportunities.slice(0, gain).reduce((sum, opportunity) => sum + opportunity.minimum, 0);
    chooseTraits(0, gain);
    if (best || interrupted) return { gain: best ? gain : 0, placements: best ?? [] };
  }
  return { gain: 0, placements: [] };
}
