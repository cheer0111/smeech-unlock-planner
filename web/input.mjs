import { heroes } from './data.mjs';

export function normalize(text) {
  return text.normalize('NFKC').toLowerCase().replace(/[\u200b-\u200f\ufeff]/g, '').replace(/[’‘]/g, "'");
}

const nameIndex = new Map();
for (const hero of heroes) {
  for (const name of [hero.name, ...hero.aliases]) nameIndex.set(normalize(name), hero.id);
}

const namePattern = new RegExp(
  [...nameIndex.keys()].sort((a, b) => b.length - a.length).map(name => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'),
  'y',
);
const separators = /^[\s,、;|·。:：+\/]+/;
const unknownToken = /^[^\s,、;|·。:：+\/]+/;
const prefixStars = /^([1-4一二三四])\s*星\s*/;
const suffixStars = /^(?:\(\s*([1-4一二三四])\s*星\s*\)|([1-4一二三四])\s*星|([★⭐]{1,4}))/;
const endingStars = new RegExp(`${suffixStars.source.slice(1)}$`);
const numeral = value => ({ 一: 1, 二: 2, 三: 3, 四: 4 }[value] || Number(value));
const suffixValue = match => numeral(match[1] || match[2]) || match[3].length;

export function nameFragment(text) {
  const normalized = normalize(text.trim());
  const prefix = prefixStars.exec(normalized);
  if (prefix) return { query: normalized.slice(prefix[0].length), stars: numeral(prefix[1]) };
  const suffix = endingStars.exec(normalized);
  return suffix ? { query: normalized.slice(0, suffix.index).trimEnd(), stars: suffixValue(suffix) }
    : { query: normalized, stars: 1 };
}

export function parseNames(text) {
  const normalized = normalize(text.trim());
  const entries = new Map();
  const unknown = [];

  for (let position = 0; position < normalized.length;) {
    const rest = normalized.slice(position);
    const skip = separators.exec(rest);
    if (skip) {
      position += skip[0].length;
      continue;
    }
    const prefix = prefixStars.exec(rest);
    const nameStart = position + (prefix?.[0].length || 0);
    namePattern.lastIndex = nameStart;
    const name = namePattern.exec(normalized)?.[0];
    const following = normalized.slice(nameStart + (name?.length || 0));
    if (!name || (/[a-z]$/.test(name) && /^[a-z]/.test(following))) {
      const fragment = prefix && unknownToken.exec(normalized.slice(nameStart))?.[0];
      const failed = fragment ? prefix[0] + fragment : unknownToken.exec(rest)?.[0] || rest[0];
      unknown.push(failed.trim());
      position += failed.length;
      continue;
    }

    const suffix = prefix ? null : suffixStars.exec(following);
    const stars = prefix ? numeral(prefix[1]) : suffix ? suffixValue(suffix) : 1;
    const id = nameIndex.get(name);
    entries.set(id, Math.max(stars, entries.get(id) || 0));
    position = nameStart + name.length + (suffix?.[0].length || 0);
  }

  return { entries: Object.fromEntries(entries), unknown: [...new Set(unknown)] };
}

export function matchSections(text) {
  const sections = [...text.matchAll(/(?:^|[\n;；])\s*(本局合奏|合奏棋子|合奏|我的手牌|手牌|场上|备战席)\s*[:：]/g)];
  if (!sections.length) return null;
  const hand = [];
  const collab = [];
  sections.forEach((section, index) => {
    const block = text.slice(section.index + section[0].length, sections[index + 1]?.index ?? text.length).trim();
    (section[1].includes('合奏') ? collab : hand).push(block);
  });
  return { hand: hand.join('、'), collab: collab.join('、') };
}

// S19 19.1 base groups, with Sona's permanent trait handled by the roster.
// Cross-reference: tftnotes.com/traits/medley and tftclimb.com/en/cheatsheet/tft-collab
export const groups = [
  'taric camille ezreal senna tibbers drmundo',
  'gnar camille nasus yuumi shyvana',
  'kennen sett karthus bard evelynn twistedfate',
  'lillia karthus camille braum aurora',
  'taric kayn renata bard shyvana',
  'gnar kennen gragas amumu aurora',
  'kayn varus karthus illaoi tibbers graves',
  'elise kayn karthus malzahar jhin',
  'sett yunara qiyana braum xayah',
  'kennen gnar ezreal renata evelynn locke',
  'kayn yunara nasus senna evelynn nunu',
  'gnar yunara gragas qiyana syndra vladimir',
  'varus zoe nasus bard draven',
  'elise gnar gragas qiyana ezreal jinx',
  'katarina lux renekton ksante evelynn rell',
  'lillia illaoi renata briar mel',
  'katarina zoe gragas malzahar garen',
  'lillia sett renata draven jinx vi',
  'lillia ezreal renekton malzahar jinx zeri',
  'katarina yunara renekton draven ahri',
  'katarina taric karthus galio xayah',
  'sett zoe renata senna tibbers rell',
  'yunara zoe illaoi ksante jhin',
  'varus lux renekton braum garen',
  'sett gragas karthus briar yuumi',
  'lillia lux qiyana bard yorick',
  'elise gragas renata draven graves',
  'gnar taric illaoi malzahar ahri',
  'katarina varus illaoi senna tibbers twistedfate',
  'elise zoe nasus braum yone',
  'taric varus qiyana briar vayne missfortune',
  'lillia yunara ezreal galio garen',
  'gnar gragas renekton ksante mel',
  'kennen karthus renekton draven yone',
  'sett varus nasus malzahar aurora',
  'kennen zoe lux galio evelynn drmundo',
  'katarina lillia karthus syndra jinx nunu',
  'kayn renata renekton braum evelynn drmundo',
  'zoe camille illaoi bard xayah',
  'elise karthus qiyana ksante ahri',
].map(group => group.split(' '));

export function matchCollabGroups(ids) {
  const partners = [...new Set(ids)].filter(id => id !== 'sona');
  return groups.filter(group => partners.every(id => group.includes(id)));
}
