import { heroes, traits } from './data.mjs';
import { cleanOwnedEmblems } from './emblems.mjs';
import { goal, heroById, solve } from './solver.mjs';
import { groups, matchCollabGroups, matchSections, nameFragment, normalize, parseNames } from './input.mjs';

const $ = id => document.getElementById(id);
const traitById = new Map(traits.map(trait => [trait.id, trait]));
const emblemTraits = traits.filter(trait => trait.emblem);
const collabRoster = new Set(['sona', ...groups.flat()]);
const storageKey = 'smeech-unlock-19.1';

function create(tag, className = '', content = '') {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (content) element.textContent = content;
  return element;
}

function button(label, className, action) {
  const element = create('button', className, label);
  element.type = 'button';
  element.addEventListener('click', action);
  return element;
}

function numberInRange(value, min, max, fallback) {
  return Number.isInteger(Number(value)) ? Math.min(max, Math.max(min, Number(value))) : fallback;
}

function cleanState(input = {}) {
  const hand = Object.fromEntries(Object.entries(input.hand || {})
    .filter(([id]) => heroById.has(id) && id !== 'smeech')
    .map(([id, stars]) => [id, numberInRange(stars, 1, 4, 1)]));
  const idsFrom = (values, filter) => Array.isArray(values) ? [...new Set(values)].filter(id => heroById.has(id) && filter(id)) : [];
  return {
    hand,
    collab: idsFrom(input.collab, id => id !== 'smeech'),
    open: idsFrom(input.open, id => heroById.get(id).locked && id !== 'smeech'),
    level: numberInRange(input.level, 1, 11, 9),
    extra: numberInRange(input.extra, 0, 3, 0),
    onlyOwned: input.onlyOwned === true,
    ownedEmblems: cleanOwnedEmblems(input.ownedEmblems),
    emblems: Array.isArray(input.emblems) ? input.emblems.slice(0, 8).filter(emblem => emblem && typeof emblem === 'object')
      .map(emblem => ({ hero: Object.hasOwn(hand, emblem.hero) ? emblem.hero : '', trait: traitById.get(emblem.trait)?.emblem ? emblem.trait : '' })) : [],
  };
}

let state;
try { state = cleanState(JSON.parse(localStorage.getItem(storageKey)) || {}); } catch { state = cleanState(); }
let latestResult = null;
let resultIndex = 0;
let activeWorker;
let requestId = 0;
let busy = false;
let toastTimer;
let pickerMode = 'hand';
let pickerFee = 0;

function persist() {
  try { localStorage.setItem(storageKey, JSON.stringify(state)); } catch { /* The planner also works without storage. */ }
}

function portrait(hero) {
  const initials = hero.id === 'akali_td' ? '真伤' : hero.id === 'akali_kda' ? 'KDA' : [...hero.name].slice(0, 2).join('');
  const avatar = create('span', 'unit-avatar', initials);
  avatar.setAttribute('aria-hidden', 'true');
  return avatar;
}

function announce(text) {
  clearTimeout(toastTimer);
  $('toast').textContent = text;
  $('toast').hidden = false;
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 2400);
}

function feedback(kind, text = '', error = false) {
  const line = $(`${kind}-feedback`);
  line.hidden = !text;
  line.textContent = text;
  line.classList.toggle('error', error);
}

function markIdle() {
  busy = false;
  $('solve').disabled = false;
  $('solve').textContent = '计算解锁阵容';
  $('results').setAttribute('aria-busy', 'false');
}

function showEmpty(title, description) {
  $('result-counter').hidden = true;
  $('result-note').hidden = true;
  const empty = create('div', 'empty');
  const shapes = create('div', 'hex-formation');
  shapes.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 7; i++) shapes.append(create('i'));
  empty.append(shapes, create('strong', '', title));
  if (description) empty.append(create('p', '', description));
  $('result-body').replaceChildren(empty);
}

function changed() {
  if (busy || latestResult) {
    requestId++;
    activeWorker?.terminate();
    activeWorker = null;
    latestResult = null;
    markIdle();
    showEmpty('等待重新计算');
  }
  persist();
  renderInputs();
  if ($('picker').open) renderPicker();
}

function toggleSelection(id, mode) {
  if (mode === 'hand') {
    if (Object.hasOwn(state.hand, id)) {
      delete state.hand[id];
      state.emblems = state.emblems.filter(emblem => emblem.hero !== id);
    } else state.hand[id] = 1;
  } else if (state[mode].includes(id)) state[mode] = state[mode].filter(selected => selected !== id);
  else if (mode === 'collab') {
    const ids = [...state.collab, id];
    if (!matchCollabGroups(ids).length) return showCollabError(collabConflict(ids));
    state.collab = ids;
  } else state[mode].push(id);
  if (mode === 'collab' && $('picker').open) $('collab-input').value = '';
  feedback(mode === 'open' ? 'hand' : mode);
  changed();
}

function chipsFor(mode, ids) {
  const container = $(`${mode}-chips`);
  container.hidden = !ids.length;
  container.replaceChildren(...ids.map(id => {
    const hero = heroById.get(id);
    const chip = create('span', `chip${(mode === 'collab' || (mode === 'hand' && state.collab.includes(id))) ? ' collab' : ''}`);
    chip.dataset.fee = hero.cost;
    chip.append(portrait(hero), create('span', 'chip-name', hero.name));
    if (mode === 'hand') {
      const star = button(`★${state.hand[id]}`, 'star', () => {
        state.hand[id] = state.hand[id] === 4 ? 1 : state.hand[id] + 1;
        changed();
        $(`star-${id}`)?.focus();
      });
      star.id = `star-${id}`;
      star.title = '点击更改星级';
      star.setAttribute('aria-label', `${hero.name} ${state.hand[id]} 星，点击更改`);
      chip.append(star);
    }
    const clear = button('×', 'remove', () => toggleSelection(id, mode));
    clear.setAttribute('aria-label', `移除${hero.name}`);
    chip.append(clear);
    return chip;
  }));
}

function inspectCollab(text) {
  const { entries, unknown } = parseNames(text);
  const ids = [...new Set([...state.collab, ...Object.keys(entries)])];
  return { ids, unknown, matches: matchCollabGroups(ids) };
}

function unknownNames(unknown) {
  if (unknown.includes('阿卡丽')) return '请指定 KDA阿卡丽 或 真伤阿卡丽。';
  return `未识别 ${unknown.slice(0, 7).join('、')}${unknown.length > 7 ? ' 等' : ''}。`;
}

function collabConflict(ids) {
  const names = ids.filter(id => !collabRoster.has(id)).map(id => heroById.get(id).name);
  return names.length ? `${names.join('、')}未出现在 19.1 的合奏组合表中。` : '所选棋子无法同时出现在已记录的 40 组里。';
}

function showCollabError(message = '') {
  $('collab-input').setAttribute('aria-invalid', String(Boolean(message)));
  feedback('collab', message, Boolean(message));
}

function adoptCollab(ids) {
  state.collab = ids;
  $('collab-input').value = '';
  changed();
}

function nextCollabCards(matches, chosen, query = '') {
  const appearances = new Map();
  for (const group of matches) {
    for (const id of group) {
      if (!chosen.has(id)) appearances.set(id, (appearances.get(id) || 0) + 1);
    }
  }
  if (query && !chosen.has('sona')) appearances.set('sona', matches.length);
  const split = count => Math.min(count, matches.length - count);
  return [...appearances]
    .filter(([id, count]) => query ? matchesHeroName(heroById.get(id), query) : count < matches.length)
    .sort(([a, aCount], [b, bCount]) => Number(Object.hasOwn(state.hand, b)) - Number(Object.hasOwn(state.hand, a)) ||
      split(bCount) - split(aCount) || heroById.get(a).cost - heroById.get(b).cost)
    .slice(0, 6).map(([id]) => id);
}

function renderGroups() {
  const target = $('group-results');
  const text = $('collab-input').value.trim();
  const { ids, unknown, matches } = inspectCollab(text);
  const chosen = new Set(ids);
  $('clear-collab').hidden = !text && !state.collab.length;
  target.hidden = true;
  target.replaceChildren();

  if (!matches.length) return showCollabError(collabConflict(ids));
  if (unknown.length) {
    const next = unknown.length === 1 ? nextCollabCards(matches, chosen, normalize(unknown[0])) : [];
    if (!next.length) return showCollabError(unknownNames(unknown));
    showCollabError();
    const names = create('div', 'group-next');
    names.append(...next.map(id => button(heroById.get(id).name, 'button subtle compact', () => {
      adoptCollab([...ids, id]);
      $('collab-input').focus();
    })));
    target.replaceChildren(names);
    target.hidden = false;
    return;
  }

  showCollabError();
  const fullGroup = matches.length === 1 && matches[0].every(id => chosen.has(id));
  if (!ids.length || (fullGroup && !text)) return;

  const count = create('p', 'group-count', matches.length === 1 ? '唯一匹配' : `${matches.length} 组匹配`);
  count.setAttribute('role', 'status');
  const options = matches.map(group => ({ group, owned: group.filter(id => Object.hasOwn(state.hand, id)).length }));
  options.sort((a, b) => b.owned - a.owned);
  const list = create('div', 'group-list');
  list.append(...options.map(({ group, owned }) => {
    const select = button('', 'button subtle compact group', () => {
      adoptCollab(chosen.has('sona') ? ['sona', ...group] : [...group]);
      $('collab-input').focus();
    });
    const names = create('span');
    group.forEach((id, i) => {
      if (i) names.append('、');
      const name = heroById.get(id).name;
      names.append(chosen.has(id) ? create('b', '', name) : name);
    });
    select.append(names);
    if (owned) select.append(create('span', 'group-hand', `手牌 ${owned}/${group.length}`));
    return select;
  }));
  target.replaceChildren(count, list);

  const next = matches.length > 1 ? nextCollabCards(matches, chosen) : [];
  if (next.length) {
    const partners = create('div', 'group-next');
    partners.setAttribute('aria-label', '可继续选择的合奏棋子');
    partners.append(...next.map(id => {
      const name = heroById.get(id).name;
      const select = button(`＋ ${name}`, 'button subtle compact', () => {
        adoptCollab([...ids, id]);
        $('collab-input').focus();
      });
      select.setAttribute('aria-label', `确认${name}是本局合奏棋子`);
      return select;
    }));
    target.append(partners);
  }
  target.hidden = false;
}

function option(label, value) {
  const item = create('option', '', label);
  item.value = value;
  return item;
}

function renderOwnedEmblems() {
  const list = $('owned-emblem-chips');
  const owned = emblemTraits.filter(trait => state.ownedEmblems[trait.id]);
  list.hidden = !owned.length;
  list.replaceChildren(...owned.map(({ id, name }) => {
    const chip = create('span', 'chip emblem-chip');
    const remove = button('−', '', () => {
      if (--state.ownedEmblems[id] === 0) delete state.ownedEmblems[id];
      changed();
      ($(`remove-owned-emblem-${id}`) || $('owned-emblem-type')).focus();
    });
    remove.id = `remove-owned-emblem-${id}`;
    remove.setAttribute('aria-label', `减少一枚${name}纹章`);
    chip.append(create('span', '', `${name} ×${state.ownedEmblems[id]}`), remove);
    return chip;
  }));
  const id = $('owned-emblem-type').value;
  $('add-owned-emblem').disabled = !id || state.ownedEmblems[id] === Number.MAX_SAFE_INTEGER;
}

function renderEmblems(ids) {
  $('add-emblem').disabled = ids.length === 0 || state.emblems.length >= 8;
  $('emblems').hidden = !state.emblems.length;
  $('emblems').replaceChildren(...state.emblems.map((assignment, i) => {
    const row = create('div', 'emblem-row');
    const holder = create('select');
    holder.setAttribute('aria-label', `纹章 ${i + 1} 携带者`);
    holder.append(option('选择携带者', ''), ...ids.map(id => option(heroById.get(id).name, id)));
    holder.value = assignment.hero;
    holder.addEventListener('change', () => {
      assignment.hero = holder.value;
      assignment.trait = '';
      changed();
    });
    const nativeTraits = new Set(heroById.get(assignment.hero)?.traits || []);
    const otherTraits = state.emblems.filter((other, index) => index !== i && other.hero === assignment.hero && other.trait).map(other => other.trait);
    const available = emblemTraits.filter(trait => !nativeTraits.has(trait.id) && !otherTraits.includes(trait.id));
    const emblem = create('select');
    emblem.setAttribute('aria-label', `纹章 ${i + 1} 羁绊`);
    emblem.disabled = !assignment.hero || otherTraits.length >= 3;
    emblem.append(option('选择纹章', ''), ...available.map(trait => option(trait.name, trait.id)));
    emblem.value = assignment.trait;
    emblem.addEventListener('change', () => {
      assignment.trait = emblem.value;
      changed();
    });
    const remove = button('移除', 'text-button', () => {
      state.emblems.splice(i, 1);
      changed();
    });
    row.append(holder, emblem, remove);
    return row;
  }));
}

function renderInputs() {
  const ids = Object.keys(state.hand);
  chipsFor('hand', ids);
  chipsFor('collab', state.collab);
  chipsFor('open', state.open);
  $('hand-count').hidden = !ids.length;
  $('hand-count').textContent = `${ids.length} 种`;
  $('clear-hand').hidden = !ids.length;
  $('level').value = String(state.level);
  $('extra').value = String(state.extra);
  $('only-owned').checked = state.onlyOwned;
  const slots = Math.max(9, state.level) + state.extra;
  $('settings-summary').textContent = state.level < 9 ? `${state.level} 级 · 按升 9 后 ${slots} 人口算` : `${state.level} 级 · ${slots} 人口`;
  renderGroups();
  renderHandMatches();
  renderOwnedEmblems();
  renderEmblems(ids);
}

function keepHandCard(id, stars) {
  if (id !== 'smeech') state.hand[id] = Math.max(stars, state.hand[id] || 0);
}

function applyHand(text) {
  const { entries, unknown } = parseNames(text);
  for (const [id, stars] of Object.entries(entries)) keepHandCard(id, stars);
  if (unknown.length) feedback('hand', unknownNames(unknown), true);
  else feedback('hand', Object.hasOwn(entries, 'smeech') ? '史密奇是解锁目标。' : '');
  return unknown;
}

function acceptCollab(text) {
  const { ids, unknown, matches } = inspectCollab(text);
  if (!matches.length) {
    showCollabError(collabConflict(ids));
    return false;
  }
  if (unknown.length) {
    showCollabError(unknownNames(unknown));
    return false;
  }
  state.collab = ids;
  return true;
}

function addCollab() {
  const input = $('collab-input');
  if (!input.value.trim()) return true;
  if (!acceptCollab(input.value)) return false;
  input.value = '';
  changed();
  return true;
}

function addHand() {
  const input = $('hand-input');
  const value = input.value.trim();
  if (!value) return true;
  const sections = matchSections(value);
  if (!acceptHandCollab(sections)) return false;
  const unknown = applyHand(sections?.hand ?? value);
  input.value = unknown.join('、');
  changed();
  return !unknown.length;
}

function acceptHandCollab(sections) {
  if (!sections?.collab || acceptCollab(sections.collab)) return true;
  feedback('hand', `请核对合奏棋子。${$('collab-feedback').textContent}`, true);
  return false;
}

function matchesHeroName(hero, query) {
  return [hero.name, ...hero.aliases].some(name => normalize(name).includes(query));
}

function inspectHandDraft() {
  const text = $('hand-input').value.trim();
  const sections = matchSections(text);
  const { entries, unknown } = parseNames(sections?.hand ?? text);
  const exact = Object.entries(entries).filter(([id]) => id !== 'smeech').map(([id, stars]) => ({ id, stars }));
  const pending = unknown.at(-1);
  const { query, stars } = nameFragment(pending || '');
  const rank = hero => [hero.name, ...hero.aliases].some(name => normalize(name).startsWith(query)) ? 0 : 1;
  const suggestions = query ? heroes.filter(hero => hero.id !== 'smeech' && (entries[hero.id] || 0) < stars &&
    (matchesHeroName(hero, query) || (query === 'kda' && hero.traits.includes('kda'))))
    .sort((a, b) => rank(a) - rank(b)).slice(0, 8)
    .map(hero => ({ id: hero.id, stars, pending })) : [];
  return { sections, entries, unknown, exact, suggestions };
}

function selectHandMatch(draft, match) {
  if (!acceptHandCollab(draft.sections)) return;
  keepHandCard(match.id, Math.max(match.stars, draft.entries[match.id] || 0));
  const remainingNames = Object.entries(draft.entries)
    .filter(([id]) => id !== match.id)
    .map(([id, stars]) => `${stars > 1 ? `${stars}星` : ''}${heroById.get(id).name}`);
  const remainingFragments = draft.unknown.filter(fragment => fragment !== match.pending);
  const input = $('hand-input');
  input.value = [...remainingNames, ...remainingFragments].join('、');
  feedback('hand');
  changed();
  input.focus();
}

function renderHandMatches(draft = inspectHandDraft()) {
  const matching = [...draft.exact, ...draft.suggestions];
  const target = $('hand-matches');
  target.hidden = !matching.length;
  target.replaceChildren(...matching.map(match => {
    const hero = heroById.get(match.id);
    const select = button('', 'picker-hero hand-match', () => selectHandMatch(draft, match));
    select.dataset.fee = hero.cost;
    select.setAttribute('aria-label', `加入${match.stars}星${hero.name}`);
    select.append(portrait(hero), create('span', '', hero.name));
    if (match.stars > 1) select.append(create('span', 'match-stars', `★${match.stars}`));
    return select;
  }));
}

function openPicker(mode) {
  let search = '';
  if (mode === 'collab' && $('collab-input').value.trim()) {
    const draft = inspectCollab($('collab-input').value);
    if (!draft.unknown.length && draft.matches.length) adoptCollab(draft.ids);
    else if (draft.unknown.length === 1) [search] = draft.unknown;
  }
  pickerMode = mode;
  pickerFee = 0;
  $('picker-title').textContent = { hand: '选手牌', collab: '选本局合奏', open: '选已解锁弈子' }[mode];
  $('picker-search').value = search;
  renderPicker();
  $('picker').showModal();
  $('picker-search').focus();
}

function renderPicker() {
  const query = normalize($('picker-search').value.trim());
  const isMatch = hero => {
    const traitNames = hero.traits.map(id => traitById.get(id).name);
    if (hero.traits.includes('kda')) traitNames.push('KDA');
    return matchesHeroName(hero, query) || traitNames.some(name => normalize(name).includes(query));
  };
  $('picker-filters').replaceChildren(...[0, 1, 2, 3, 4, 5, 7].map(fee => {
    const filter = button(fee ? `${fee} 费` : '全部', 'plan-tab', () => {
      pickerFee = fee;
      renderPicker();
      $(`fee-${fee}`)?.focus();
    });
    filter.id = `fee-${fee}`;
    filter.setAttribute('aria-pressed', String(fee === pickerFee));
    return filter;
  }));
  const eligibleCollab = pickerMode === 'collab' ? new Set(['sona', ...state.collab, ...matchCollabGroups(state.collab).flat()]) : null;
  const list = heroes.filter(hero => hero.id !== 'smeech' && (!pickerFee || hero.cost === pickerFee) &&
    (pickerMode !== 'open' || hero.locked) && (!eligibleCollab || eligibleCollab.has(hero.id)) && isMatch(hero));
  if (!list.length) return $('picker-grid').replaceChildren(create('p', 'picker-empty', '没有找到对应的棋子。'));
  $('picker-grid').replaceChildren(...list.map(hero => {
    const selected = pickerMode === 'hand' ? Object.hasOwn(state.hand, hero.id) : state[pickerMode].includes(hero.id);
    const card = button('', 'picker-hero', () => {
      toggleSelection(hero.id, pickerMode);
      $(`pick-${hero.id}`)?.focus({ preventScroll: true });
    });
    card.id = `pick-${hero.id}`;
    card.dataset.fee = hero.cost;
    card.setAttribute('aria-pressed', String(selected));
    card.setAttribute('aria-label', `${hero.name}，${hero.cost} 费`);
    card.append(portrait(hero), create('span', '', hero.name));
    if (pickerMode !== 'hand' || !hero.traits.includes('kda')) return card;

    const unit = create('div', 'picker-unit');
    const stars = create('select', 'picker-star');
    stars.id = `pick-stars-${hero.id}`;
    stars.setAttribute('aria-label', `${hero.name}的星级`);
    for (let rank = 1; rank <= 4; rank++) stars.append(option(`★ ${rank} 星`, String(rank)));
    stars.value = String(state.hand[hero.id] || 1);
    stars.addEventListener('change', () => {
      state.hand[hero.id] = Number(stars.value);
      feedback('hand');
      changed();
      $(`pick-stars-${hero.id}`)?.focus({ preventScroll: true });
    });
    unit.append(card, stars);
    return unit;
  }));
}

async function copyText(text, successMessage) {
  let copied = false;
  try {
    await navigator.clipboard.writeText(text);
    copied = true;
  } catch {
    const textarea = create('textarea', 'screen-reader');
    textarea.value = text;
    document.body.append(textarea);
    textarea.select();
    try { copied = document.execCommand('copy'); } catch { /* Show the plain text fallback. */ }
    textarea.remove();
  }
  if (copied) announce(successMessage);
  else {
    $('hand-input').value = text;
    $('hand-input').focus();
    $('hand-input').select();
    renderHandMatches();
    feedback('hand', '已选中文本，可以手动复制。');
  }
}

function boardCard(id, absent) {
  const hero = heroById.get(id);
  const missing = absent.has(id);
  const card = create('div', `unit-card${missing ? ' missing' : ''}`);
  card.dataset.fee = hero.cost;
  const picture = create('div', 'unit-picture');
  picture.append(portrait(hero));
  if (state.collab.includes(id) || id === 'sona') {
    const note = create('span', 'collab-dot', '♫');
    note.title = '合奏';
    note.setAttribute('aria-label', '合奏');
    picture.append(note);
  }
  const meta = missing ? `待补 · ${hero.cost} 费` : `已有 · ${state.hand[id]} 星`;
  card.append(picture, create('span', 'unit-name', hero.name), create('span', 'unit-meta', meta));
  return card;
}

function showResults() {
  const result = latestResult;
  const hasPlan = result.plans.length > 0;
  const board = result.plans[resultIndex] || result.ownedBest;
  if (!board) {
    showEmpty('暂无阵容', '加入手牌后再计算解锁方案。');
    return;
  }
  const counter = $('result-counter');
  counter.hidden = false;
  counter.textContent = `${board.active} / ${goal} 羁绊`;
  const body = $('result-body');
  body.replaceChildren();

  if (result.plans.length > 1) {
    const choices = create('div', 'plan-options');
    choices.append(...result.plans.map((plan, index) => {
      const label = index === 0 ? '推荐' : `备选 ${index} · 补 ${plan.missing.length} 张`;
      const element = button(label, 'plan-tab', () => { resultIndex = index; showResults(); $(`plan-${index}`)?.focus(); });
      element.id = `plan-${index}`;
      element.setAttribute('aria-pressed', String(index === resultIndex));
      return element;
    }));
    body.append(choices);
  }

  const banner = create('div', `result-banner${hasPlan && !board.missing.length && state.level >= 9 ? ' ready' : ''}`);
  banner.setAttribute('role', 'status');
  let title;
  let detail;
  if (!hasPlan) {
    title = `已有棋子能开 ${board.active} 种羁绊`;
    detail = `离解锁还差 ${Math.max(0, goal - board.active)} 种。`;
  } else if (board.missing.length) {
    title = `${state.level < 9 ? '升 9 后补' : '补'} ${board.missing.length} 张 · ${board.gold} 金币`;
    const names = board.missing.map(id => `${heroById.get(id).name}（${heroById.get(id).cost} 费）`).join('、');
    detail = names;
  } else {
    title = state.level < 9 ? '升 9 后可用现有手牌解锁' : '现有手牌可解锁';
    detail = '按名单上阵。解锁后刷新商店，在最右栏购买史密奇。';
  }
  if (!hasPlan && state.level < 9) detail += ' 阵容按升到 9 级计算。';
  banner.append(create('strong', '', title), create('p', '', detail));
  body.append(banner);

  if (board.ids.length) {
    const absent = new Set(board.missing);
    const section = create('div', 'result-section');
    section.append(create('h3', '', `上阵名单 · ${board.used}/${result.capacity} 人口`));
    const boardGrid = create('div', 'board-grid');
    const ordered = [...board.ids].sort((a, b) => Number(absent.has(b)) - Number(absent.has(a)) || heroById.get(b).cost - heroById.get(a).cost);
    boardGrid.append(...ordered.map(id => boardCard(id, absent)));
    section.append(boardGrid);
    body.append(section);
  }

  if (board.placements.length) {
    const section = create('div', 'result-section');
    const assignments = create('ul', 'trait-chips emblem-assignments');
    assignments.id = 'emblem-assignments';
    assignments.append(...board.placements.map(({ hero, trait }) =>
      create('li', 'trait-chip', `${traitById.get(trait).name} → ${heroById.get(hero).name}`)));
    section.append(create('h3', '', '纹章分配'), assignments);
    body.append(section);
  }

  if (board.lit.length) {
    const section = create('div', 'result-section');
    const chips = create('div', 'trait-chips');
    chips.append(...[...board.lit].sort((a, b) => Number(b.id === 'collab') - Number(a.id === 'collab')).map(item => {
      const trait = traitById.get(item.id);
      const chip = create('span', `trait-chip${item.id === 'collab' ? ' collab' : ''}`);
      chip.append(create('b', '', `${item.count}${item.id === 'kda' ? '星' : ''}`), document.createTextNode(trait.name));
      return chip;
    }));
    section.append(create('h3', '', '已激活羁绊'), chips);
    body.append(section);
  }

  if (board.ids.length) {
    const actions = create('div', 'plan-actions');
    const nouns = ids => ids.map(id => heroById.get(id).name).join('、');
    actions.append(button('复制上阵名单', 'button subtle compact', () => copyText(nouns(board.ids), '已复制上阵名单')));
    if (board.missing.length) actions.append(button('复制待补棋子', 'text-button', () => copyText(nouns(board.missing), '已复制待补棋子')));
    body.append(actions);
  }
  if (board.missing.length && result.ownedBest) body.append(create('p', 'best-owned', `只用手牌${result.ownedExact ? '最多' : '已找到'} ${result.ownedBest.active} 种羁绊。`));
  const note = $('result-note');
  note.hidden = result.exact || (state.onlyOwned && result.ownedExact);
  note.textContent = '已展示计算时限内找到的方案。';
}

function run() {
  if (!addHand() || !addCollab()) return;
  const matches = matchCollabGroups(state.collab);
  if (!matches.length) {
    showCollabError(collabConflict(state.collab));
    $('collab-input').focus();
    return;
  }
  if (!Object.keys(state.hand).length) {
    feedback('hand', '先加入至少一名你已有的弈子。', true);
    $('hand-input').focus();
    return;
  }
  const incomplete = state.emblems.some(emblem => !emblem.hero || !emblem.trait);
  const perHolder = new Map();
  const repeated = state.emblems.some(emblem => {
    const used = perHolder.get(emblem.hero) || new Set(heroById.get(emblem.hero)?.traits || []);
    const assignedCount = used.size - (heroById.get(emblem.hero)?.traits.length ?? 0);
    if (used.has(emblem.trait) || assignedCount >= 3) return true;
    used.add(emblem.trait);
    perHolder.set(emblem.hero, used);
    return false;
  });
  if (incomplete || repeated) {
    $('settings').open = true;
    announce('请补全或移除未设好的纹章。同一棋子最多携带 3 个不同纹章。');
    return;
  }

  if (matches.length === 1 && matches[0].some(id => !state.collab.includes(id))) {
    adoptCollab(state.collab.includes('sona') ? ['sona', ...matches[0]] : [...matches[0]]);
  }

  busy = true;
  const task = ++requestId;
  const payload = JSON.parse(JSON.stringify(state));
  $('solve').disabled = true;
  $('solve').textContent = '计算中…';
  $('results').setAttribute('aria-busy', 'true');
  showEmpty('正在计算');
  activeWorker?.terminate();

  function finish(result) {
    if (task !== requestId) return;
    activeWorker?.terminate();
    activeWorker = null;
    latestResult = result;
    resultIndex = 0;
    markIdle();
    showResults();
    if (window.matchMedia('(max-width: 870px)').matches) $('results').scrollIntoView({ block: 'start' });
  }

  function fallback() {
    if (task !== requestId) return;
    activeWorker?.terminate();
    activeWorker = null;
    setTimeout(() => {
      if (task !== requestId) return;
      try { finish(solve(payload, { milliseconds: 850 })); }
      catch { markIdle(); showEmpty('计算失败', '请检查输入再试一次。'); }
    }, 0);
  }

  try {
    activeWorker = new Worker(new URL('./worker.mjs', import.meta.url), { type: 'module' });
    activeWorker.addEventListener('message', ({ data }) => data.result ? finish(data.result) : fallback(), { once: true });
    activeWorker.addEventListener('error', event => { event.preventDefault(); fallback(); }, { once: true });
    activeWorker.postMessage(payload);
  } catch { fallback(); }
}

$('planner').addEventListener('submit', event => { event.preventDefault(); run(); });
$('add-hand').addEventListener('click', addHand);
$('add-collab').addEventListener('click', addCollab);
$('collab-input').addEventListener('input', event => { if (!event.isComposing) renderGroups(); });
$('collab-input').addEventListener('compositionend', renderGroups);
$('collab-input').addEventListener('keydown', event => {
  if (event.key === 'Enter' && !event.isComposing) { event.preventDefault(); addCollab(); }
});
function updateHandDraft() {
  const draft = inspectHandDraft();
  const noMatch = draft.unknown.length && !draft.suggestions.length;
  feedback('hand', noMatch ? unknownNames(draft.unknown) : '', Boolean(noMatch));
  renderHandMatches(draft);
}
$('hand-input').addEventListener('input', event => { if (!event.isComposing) updateHandDraft(); });
$('hand-input').addEventListener('compositionend', updateHandDraft);
$('hand-input').addEventListener('keydown', event => {
  if (event.key !== 'Enter' || event.isComposing) return;
  if (event.ctrlKey || event.metaKey) {
    event.preventDefault();
    $('planner').requestSubmit();
  } else if (!event.shiftKey && $('hand-input').value.trim()) {
    const draft = inspectHandDraft();
    if (!draft.unknown.length) {
      event.preventDefault();
      addHand();
    } else if (draft.unknown.length === 1 && draft.suggestions.length === 1) {
      event.preventDefault();
      selectHandMatch(draft, draft.suggestions[0]);
    }
  }
});
$('clear-hand').addEventListener('click', () => {
  state.hand = {};
  state.emblems = [];
  $('hand-input').value = '';
  feedback('hand');
  changed();
});
$('clear-collab').addEventListener('click', () => {
  adoptCollab([]);
});
$('level').addEventListener('change', event => { state.level = Number(event.target.value); changed(); });
$('extra').addEventListener('change', event => { state.extra = Number(event.target.value); changed(); });
$('only-owned').addEventListener('change', event => { state.onlyOwned = event.target.checked; changed(); });
$('owned-emblem-type').append(...emblemTraits.map(trait => option(trait.name, trait.id)));
$('owned-emblem-type').addEventListener('change', renderOwnedEmblems);
$('add-owned-emblem').addEventListener('click', () => {
  const id = $('owned-emblem-type').value;
  state.ownedEmblems[id] = (state.ownedEmblems[id] || 0) + 1;
  changed();
});
$('add-emblem').addEventListener('click', () => { state.emblems.push({ hero: '', trait: '' }); changed(); });
$('picker-search').addEventListener('input', renderPicker);
$('close-picker').addEventListener('click', () => $('picker').close());
for (const element of document.querySelectorAll('[data-picker]')) element.addEventListener('click', () => openPicker(element.dataset.picker));
$('example').addEventListener('click', () => {
  state = cleanState({ level: 9, collab: groups[0], hand: { kayn: 1, neeko: 1, varus: 1, yunara: 1, ziggs: 1, annie: 1, lux: 1, taric: 1, ezreal: 1 } });
  $('hand-input').value = '';
  $('collab-input').value = '';
  feedback('collab');
  feedback('hand');
  changed();
  run();
});

renderInputs();
