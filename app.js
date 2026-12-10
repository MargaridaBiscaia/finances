'use strict';
/* Finances: personal budget, plans and net worth app. Data is stored only on this device (localStorage). */

const KEY = 'financas.v1';  // storage key kept for compatibility
const $ = (s, r = document) => r.querySelector(s);
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-5);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = v => { const n = parseFloat(String(v ?? '').replace(/\s/g, '').replace(',', '.')); return isFinite(n) ? n : 0; };
const r2 = n => Math.round(n * 100) / 100;
const EUR = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' });
const EUR0 = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const fmt = n => EUR.format(n || 0);
const fmt0 = n => EUR0.format(Math.round(n || 0));
const pct = n => (isFinite(n) ? Math.round(n) : 0) + '%';
const pad = n => String(n).padStart(2, '0');
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const curYM = () => todayStr().slice(0, 7);
const ymParts = ym => ym.split('-').map(Number);
const addM = (ym, n) => { let [y, m] = ymParts(ym); m += n; y += Math.floor((m - 1) / 12); m = ((m - 1) % 12 + 12) % 12 + 1; return `${y}-${pad(m)}`; };
const diffM = (a, b) => { const [ay, am] = ymParts(a), [by, bm] = ymParts(b); return (by - ay) * 12 + (bm - am); };
const MESES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const ymLabel = ym => { const [y, m] = ymParts(ym); return `${MESES[m - 1]} ${y}`; };
const ymShort = ym => { const [y, m] = ymParts(ym); return `${MESES[m - 1].slice(0, 3)} ${y}`; };
const dateLabel = d => { const [y, m, dd] = d.split('-').map(Number); return `${dd} ${MESES[m - 1]}`; };
const KINDS = { necessidade: 'Need', desejo: 'Want', poupanca: 'Saving', receita: 'Income' };
const KINDS_PL = { necessidade: 'Needs', desejo: 'Wants', poupanca: 'Savings' };
const FREQ = { 1: 'Monthly', 2: 'Every 2 months', 3: 'Quarterly', 6: 'Every 6 months', 12: 'Yearly' };
const ACC = { ordem: 'Current account', poupanca: 'Savings', investimento: 'Investment' };

/* ---------- Estado ---------- */
const DEFAULT_CATS = [
  ['Income', [['Salary', 'receita'], ['Other income', 'receita']]],
  ['Home', [['Rent', 'necessidade'], ['Utilities', 'necessidade'], ['Internet', 'necessidade'], ['Maintenance', 'necessidade']]],
  ['Food', [['Groceries', 'necessidade'], ['Eating out', 'desejo'], ['Coffee', 'desejo']]],
  ['Transport', [['Fuel', 'necessidade'], ['Public transport', 'necessidade'], ['Car', 'necessidade']]],
  ['Health', [['Gym', 'desejo'], ['Pharmacy', 'necessidade'], ['Doctor', 'necessidade']]],
  ['Subscriptions', [['Streaming', 'desejo'], ['Phone', 'necessidade'], ['Software', 'desejo']]],
  ['Leisure', [['Going out', 'desejo'], ['Hobbies', 'desejo'], ['Shopping', 'desejo']]],
  ['Travel', [['Travel', 'desejo']]],
  ['Education', [['PhD', 'necessidade'], ['Books', 'desejo'], ['Conferences', 'necessidade']]],
  ['Savings & investing', [['Savings', 'poupanca'], ['Investing', 'poupanca']]],
];

function baseState() {
  const s = { version: 1, theme: { color: '', appName: 'Finances' }, rules: { necessidade: 50, desejo: 30, poupanca: 20 }, groups: [], categories: [], recurring: [], transactions: [], plans: [], accounts: [] };
  for (const [g, cats] of DEFAULT_CATS) {
    const gid = uid(); s.groups.push({ id: gid, name: g });
    for (const [n, k] of cats) s.categories.push({ id: uid(), groupId: gid, name: n, kind: k, budget: null });
  }
  return s;
}

function exampleState() {
  const s = baseState();
  const C = n => s.categories.find(c => c.name === n).id;
  const cur = curYM(), st = addM(cur, -11), cy = +cur.slice(0, 4), today = +todayStr().slice(8);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const between = (a, b) => r2(a + rnd() * (b - a));
  const R = (name, type, amount, cat, freq = 1, day = 1) => s.recurring.push({ id: uid(), name, type, amount, categoryId: C(cat), freq, start: st, end: null, day, skips: [] });
  R('Salary', 'income', 1450, 'Salary', 1, 1); R('Rent', 'expense', 450, 'Rent', 1, 2);
  R('Electricity, water, gas', 'expense', 65, 'Utilities', 1, 10); R('Internet', 'expense', 35, 'Internet', 1, 8);
  R('Gym', 'expense', 35, 'Gym', 1, 5); R('Netflix & Spotify', 'expense', 19, 'Streaming', 1, 15);
  R('Phone', 'expense', 15, 'Phone', 1, 12); R('Car insurance', 'expense', 240, 'Car', 12, 3);
  R('Trade Republic', 'expense', 150, 'Investing', 1, 3); R('Savings transfer', 'expense', 100, 'Savings', 1, 3);
  for (const [n, b] of [['Groceries', 260], ['Eating out', 80], ['Going out', 60], ['Shopping', 80]]) s.categories.find(c => c.name === n).budget = b;
  const T = (m, day, cat, a, b, note = '') => { if (m === cur && day > today) return; s.transactions.push({ id: uid(), type: 'expense', amount: between(a, b), categoryId: C(cat), date: `${m}-${pad(day)}`, note, planId: '' }); };
  for (let i = 0; i < 12; i++) {
    const m = addM(st, i);
    for (const d of [3, 10, 17, 24]) T(m, d, 'Groceries', 40, 72);
    T(m, 7, 'Eating out', 15, 35, 'Dinner'); T(m, 21, 'Eating out', 12, 30, 'Lunch');
    T(m, 14, 'Coffee', 18, 30, 'Coffees this month'); T(m, 12, 'Fuel', 45, 62);
    T(m, 19, 'Going out', 20, 55); if (rnd() > 0.4) T(m, 26, 'Shopping', 20, 90);
    if (rnd() > 0.7) T(m, 9, 'Books', 12, 30);
  }
  T(addM(cur, -5), 15, 'Travel', 360, 400, 'Weekend away');
  const contrib = (from, amount) => { const out = []; for (let m = from; diffM(m, cur) >= 0; m = addM(m, 1)) out.push({ id: uid(), date: `${m}-03`, amount }); return out; };
  s.plans.push({ id: uid(), name: `Summer trip ${cy + 1}`, target: 1500, start: `${cy + 1}-01`, end: `${cy + 1}-07`, initial: 0, annualReturn: 0, categoryId: C('Travel'), contributions: [] });
  s.plans.push({ id: uid(), name: 'Emergency fund', target: 6000, start: st, end: addM(cur, 12), initial: 2000, annualReturn: 0, categoryId: '', contributions: contrib(st, 100) });
  s.plans.push({ id: uid(), name: 'House deposit', target: 30000, start: addM(cur, -6), end: `${cy + 2}-06`, initial: 8000, annualReturn: 3, categoryId: '', contributions: contrib(addM(cur, -6), 150) });
  const snaps = f => { const out = []; for (let i = 0; i < 12; i++) out.push({ id: uid(), date: `${addM(st, i)}-${pad(i === 11 ? Math.min(28, today) : 28)}`, value: r2(f(i)) }); return out; };
  s.accounts.push({ id: uid(), name: 'Current account', kind: 'ordem', contributions: [], snapshots: snaps(() => between(1100, 1500)) });
  s.accounts.push({ id: uid(), name: 'Savings account', kind: 'poupanca', contributions: [], snapshots: snaps(i => 3000 + 100 * i) });
  const tr = { id: uid(), name: 'Trade Republic', kind: 'investimento', contributions: [{ id: uid(), date: `${st}-01`, amount: 3000 }], snapshots: [] };
  for (let i = 0; i < 12; i++) tr.contributions.push({ id: uid(), date: `${addM(st, i)}-03`, amount: 150 });
  tr.snapshots = snaps(i => (3000 + 150 * (i + 1)) * (1 + 0.005 * i + (rnd() - 0.5) * 0.02));
  s.accounts.push(tr);
  return s;
}

function load() {
  try { const raw = localStorage.getItem(KEY); if (raw) return normalize(JSON.parse(raw)); } catch (e) { console.error(e); }
  return baseState();
}
function normalize(s) {
  const b = baseState();
  for (const k of ['groups', 'categories', 'recurring', 'transactions', 'plans', 'accounts']) if (!Array.isArray(s[k])) s[k] = k === 'groups' || k === 'categories' ? b[k] : [];
  s.rules = Object.assign({ necessidade: 50, desejo: 30, poupanca: 20 }, s.rules || {});
  s.recurring.forEach(r => { r.skips = r.skips || []; r.freq = +r.freq || 1; });
  s.plans.forEach(p => { p.contributions = p.contributions || []; });
  s.accounts.forEach(a => { a.contributions = a.contributions || []; a.snapshots = a.snapshots || []; });
  s.theme = Object.assign({ color: '', appName: 'Finances' }, s.theme || {});
  s.version = 1; return s;
}
let S = load();
let view = 'home';
let vm = curYM();
const save = () => localStorage.setItem(KEY, JSON.stringify(S));
const commit = () => { save(); render(); };

/* ---------- Cálculos ---------- */
const cat = id => S.categories.find(c => c.id === id);
const catName = id => cat(id)?.name || 'Uncategorised';

function monthItems(m) {
  const out = S.transactions.filter(t => t.date.slice(0, 7) === m).map(t => ({ ...t, src: 't' }));
  for (const r of S.recurring) {
    if (!r.start) continue;
    const d = diffM(r.start, m);
    if (d < 0 || (r.end && diffM(m, r.end) < 0) || d % (r.freq || 1) || r.skips.includes(m)) continue;
    out.push({ id: `r:${r.id}:${m}`, rid: r.id, date: `${m}-${pad(Math.min(r.day || 1, 28))}`, type: r.type, amount: r.amount, categoryId: r.categoryId, note: r.name, src: 'r' });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date) || (a.src === 'r') - (b.src === 'r'));
}

function summary(m) {
  const items = monthItems(m);
  const s = { income: 0, necessidade: 0, desejo: 0, poupanca: 0, byCat: {}, items };
  for (const it of items) {
    if (it.type === 'income') { s.income += it.amount; continue; }
    const c = cat(it.categoryId); const k = c && c.kind !== 'receita' ? c.kind : 'desejo';
    s[k] += it.amount; s.byCat[it.categoryId] = (s.byCat[it.categoryId] || 0) + it.amount;
  }
  s.consumo = s.necessidade + s.desejo;
  s.poupado = s.income - s.consumo;           // tudo o que não foi consumido
  s.livre = s.poupado - s.poupanca;            // poupado mas ainda não transferido/investido
  s.taxa = s.income ? s.poupado / s.income * 100 : 0;
  return s;
}

function yearSummary(y) {
  const cur = curYM(), cy = +cur.slice(0, 4);
  const last = y < cy ? 12 : y > cy ? 12 : +cur.slice(5);
  let income = 0, consumo = 0, poupado = 0;
  for (let i = 1; i <= last; i++) { const s = summary(`${y}-${pad(i)}`); income += s.income; consumo += s.consumo; poupado += s.poupado; }
  return { income, consumo, poupado, months: last, future: y > cy, avg: last ? poupado / last : 0 };
}

function planCalc(p) {
  const cur = curYM();
  const saved = (p.initial || 0) + p.contributions.reduce((a, c) => a + c.amount, 0);
  const total = Math.max(1, diffM(p.start, p.end) + 1);
  const from = diffM(p.start, cur) > 0 ? cur : p.start;
  const left = diffM(cur, p.end) < 0 ? 0 : diffM(from, p.end) + 1;
  const r = (p.annualReturn || 0) / 1200;
  const grow = n => Math.pow(1 + r, n);
  const fv = monthly => r > 0 ? saved * grow(left) + monthly * (grow(left) - 1) / r : saved + monthly * left;
  let monthly = 0;
  if (left > 0 && saved < p.target) monthly = r > 0 ? Math.max(0, (p.target - saved * grow(left)) * r / (grow(left) - 1)) : (p.target - saved) / left;
  const started = diffM(p.start, cur) >= 0;
  const contribSum = p.contributions.reduce((a, c) => a + c.amount, 0);
  const pace = started ? contribSum / Math.min(total, diffM(p.start, cur) + 1) : 0;   // média mensal real desde o início
  const projected = fv(pace);
  let spent = 0;
  {
    for (let m = p.start; diffM(m, p.end) >= 0 && diffM(m, cur) >= 0; m = addM(m, 1))
      for (const it of monthItems(m)) if (it.type === 'expense' && ((p.categoryId && it.categoryId === p.categoryId) || it.planId === p.id)) spent += it.amount;
  }
  let status, cls;
  if (saved >= p.target) { status = 'Goal reached'; cls = 'pos'; }
  else if (left === 0) { status = 'Deadline passed'; cls = 'neg'; }
  else if (diffM(cur, p.start) > 0) { status = `Starts ${ymShort(p.start)}`; cls = 'mute'; }
  else if (projected >= p.target - 1) { status = 'On track'; cls = 'pos'; }
  else { status = `${fmt0(p.target - projected)} short at this pace`; cls = 'warn'; }
  return { saved, total, left, monthly, pace, projected, started, spent, status, cls, fv, progress: p.target ? Math.min(1, saved / p.target) : 0 };
}

const accValue = (a, upto) => { let v = 0, d = ''; for (const s of a.snapshots) if ((!upto || s.date <= upto) && s.date >= d) { v = s.value; d = s.date; } return v; };
const accLastDate = a => a.snapshots.reduce((d, s) => s.date > d ? s.date : d, '');
const accInvested = (a, upto) => a.contributions.filter(c => !upto || c.date <= upto).reduce((x, c) => x + c.amount, 0);
const netWorth = upto => S.accounts.reduce((x, a) => x + accValue(a, upto), 0);

/* ---------- Componentes ---------- */
const field = (label, inner) => `<label class="f"><span>${label}</span>${inner}</label>`;
const bar = (v, max, cls = '') => `<div class="bar ${cls}${max > 0 && v > max && cls !== 'pou' ? ' over' : ''}"><i style="width:${max > 0 ? Math.min(100, v / max * 100) : 0}%"></i></div>`;
const msw = () => `<div class="msw"><button data-act="mprev" aria-label="Previous month">‹</button><span>${ymLabel(vm)}${diffM(curYM(), vm) > 0 ? '<span class="tag fut">forecast</span>' : ''}</span><button data-act="mnext" aria-label="Next month">›</button></div>`;
const amt = (it) => `<span class="${it.type === 'income' ? 'pos' : ''}">${it.type === 'income' ? '+' : '−'}${fmt(it.amount)}</span>`;

function catSelect(name, sel, { newOpt = true, none = false } = {}) {
  let h = `<select name="${name}">`;
  if (none) h += `<option value="">— none —</option>`;
  for (const g of S.groups) {
    const cs = S.categories.filter(c => c.groupId === g.id); if (!cs.length) continue;
    h += `<optgroup label="${esc(g.name)}">` + cs.map(c => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${esc(c.name)}</option>`).join('') + '</optgroup>';
  }
  if (newOpt) h += `<option value="__new">+ New category…</option>`;
  return h + '</select>';
}
const groupSelect = (name, sel) => `<select name="${name}">${S.groups.map(g => `<option value="${g.id}" ${g.id === sel ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select>`;
const kindSelect = (name, sel) => `<select name="${name}">${Object.entries(KINDS).map(([k, v]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${v}</option>`).join('')}</select>`;
const newCatFields = () => `<div class="newcat" hidden>${field('New category name', '<input name="nc_name" autocomplete="off">')}<div class="f2">${field('Group', groupSelect('nc_group'))}${field('Type', kindSelect('nc_kind', 'desejo'))}</div></div>`;
function wireNewCat(f, name = 'categoryId') {
  const s = f.elements[name], box = f.querySelector('.newcat');
  const up = () => { box.hidden = s.value !== '__new'; if (!box.hidden) f.elements.nc_name.focus(); };
  s.addEventListener('change', up); box.hidden = s.value !== '__new';
}
function resolveCat(fd, name = 'categoryId') {
  if (fd[name] !== '__new') return fd[name];
  const n = (fd.nc_name || '').trim();
  if (!n) { alert('Enter a name for the new category.'); return null; }
  const c = { id: uid(), groupId: fd.nc_group, name: n, kind: fd.nc_kind, budget: null };
  S.categories.push(c); return c.id;
}
const firstCat = type => (S.categories.find(c => type === 'income' ? c.kind === 'receita' : c.kind !== 'receita') || S.categories[0])?.id || '';
function wireTypeCat(f) {
  f.querySelectorAll('input[name=type]').forEach(r => r.addEventListener('change', () => {
    const c = cat(f.elements.categoryId.value), inc = f.elements.type.value === 'income';
    if (c && (c.kind === 'receita') !== inc) f.elements.categoryId.value = firstCat(f.elements.type.value);
  }));
}
const typeSeg = sel => `<div class="seg">${['expense', 'income'].map(v => `<label><input type="radio" name="type" value="${v}" ${sel === v ? 'checked' : ''}><span>${v === 'expense' ? 'Expense' : 'Income'}</span></label>`).join('')}</div>`;
const moneyIn = (name, v, big = false) => `<input name="${name}" inputmode="decimal" autocomplete="off" ${big ? 'class="big"' : ''} placeholder="0.00" value="${v === '' || v == null ? '' : String(v)}">`;

/* ---------- Modal ---------- */
function openModal({ title, body, submit, handlers = {}, extra = '', submitLabel = 'Save' }) {
  const m = $('#modal');
  m.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><div class="sh-h"><h2>${esc(title)}</h2><button type="button" class="x" data-close aria-label="Close">✕</button></div>
    <form id="mf" novalidate>${body}<div class="actions">${extra}${submit ? `<button class="pri" type="submit">${submitLabel}</button>` : ''}</div></form></div>`;
  m.hidden = false; document.body.classList.add('noscroll');
  const f = $('#mf');
  f.addEventListener('submit', e => { e.preventDefault(); if (!submit) return; const fd = Object.fromEntries(new FormData(f)); if (submit(fd, f) !== false) closeModal(); });
  f.addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (b && handlers[b.dataset.m]) { e.preventDefault(); handlers[b.dataset.m](b, f); } });
  return f;
}
function closeModal() { const m = $('#modal'); m.hidden = true; m.innerHTML = ''; document.body.classList.remove('noscroll'); }
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal' || e.target.closest('[data-close]')) closeModal(); });

/* ---------- Vistas ---------- */
function vHome() {
  const s = summary(vm), R = S.rules, y = +vm.slice(0, 4), ys = yearSummary(y);
  const tgt = k => s.income * R[k] / 100;
  const ruleRow = (k, cls) => {
    const val = k === 'poupanca' ? s.poupado : s[k], t = tgt(k), d = t - val;
    const msg = k === 'poupanca'
      ? (d <= 0 ? `<span class="pos">Savings goal reached</span>` : `${fmt0(d)} to go to reach ${R[k]}%`)
      : (d >= 0 ? `You can still spend <b>${fmt0(d)}</b>` : `<span class="neg">Over by ${fmt0(-d)}</span>`);
    return `<div class="rule"><div class="hd"><b>${KINDS_PL[k]}</b><span>${fmt0(val)} of ${fmt0(t)} · ${pct(s.income ? val / s.income * 100 : 0)}/${R[k]}%</span></div>${bar(Math.max(0, val), t, cls)}<div class="mute">${msg}</div></div>`;
  };
  const budgets = S.categories.filter(c => c.budget > 0);
  const plans = S.plans.slice(0, 4);
  const nw = netWorth();
  return `${msw()}
  <div class="card hero"><h3>Saved in ${MESES[+vm.slice(5) - 1]}</h3>
    <div class="big ${s.poupado >= 0 ? 'pos' : 'neg'}">${fmt(s.poupado)}</div>
    <div class="mute">${pct(s.taxa)} of your income${s.poupanca ? ` · ${fmt0(s.poupanca)} already moved to savings/investments` : ''}</div>
    <div class="grid2"><div class="stat"><small>Income</small><b>${fmt(s.income)}</b></div><div class="stat"><small>Spending</small><b>${fmt(s.consumo)}</b></div></div>
  </div>
  <div class="card"><h3>Rule ${R.necessidade}/${R.desejo}/${R.poupanca}<button class="btn small" data-act="tab" data-v="settings" data-open="rules">Adjust</button></h3>
    ${s.income ? ruleRow('necessidade', 'nec') + ruleRow('desejo', 'des') + ruleRow('poupanca', 'pou') : '<div class="mute">No income this month. Add your salary in Settings › Recurring.</div>'}
  </div>
  ${budgets.length ? `<div class="card"><h3>Monthly budgets</h3>${budgets.map(c => { const v = s.byCat[c.id] || 0, d = c.budget - v; return `<div class="rule"><div class="hd"><b>${esc(c.name)}</b><span>${fmt0(v)} / ${fmt0(c.budget)}</span></div>${bar(v, c.budget)}<div class="mute">${d >= 0 ? `${fmt0(d)} left` : `<span class="neg">Over by ${fmt0(-d)}</span>`}</div></div>`; }).join('')}</div>` : ''}
  <div class="card"><h3>Year ${y}${ys.future ? '<span class="tag fut">forecast</span>' : ''}</h3>
    <div class="grid2"><div class="stat"><small>Saved ${ys.future ? '(forecast)' : 'so far'}</small><b class="${ys.poupado >= 0 ? 'pos' : 'neg'}">${fmt0(ys.poupado)}</b></div>
    <div class="stat"><small>Monthly average</small><b>${fmt0(ys.avg)}</b></div>
    <div class="stat"><small>Income</small><b>${fmt0(ys.income)}</b></div><div class="stat"><small>Spending</small><b>${fmt0(ys.consumo)}</b></div></div>
    <div class="sum mute">${ys.months} ${ys.months === 1 ? 'month' : 'months'} counted${ys.income ? ` · savings rate ${pct(ys.poupado / ys.income * 100)}` : ''}</div>
  </div>
  <div class="card"><h3>Plans<button class="btn small" data-act="tab" data-v="plans">See all</button></h3>
    ${plans.length ? plans.map(p => { const c = planCalc(p); return `<button class="row" data-act="plan" data-id="${p.id}"><div class="l"><div><b>${esc(p.name)}</b></div>${bar(c.saved, p.target, 'pou')}<div class="mute">${fmt0(c.saved)} of ${fmt0(p.target)} · <span class="${c.cls}">${c.status}</span></div></div><div class="r">${c.monthly ? `${fmt0(c.monthly)}<div class="mute">/month</div>` : ''}</div></button>`; }).join('') : '<div class="mute">No plans yet.</div>'}
  </div>
  <div class="card"><h3>Net worth<button class="btn small" data-act="tab" data-v="wealth">Details</button></h3><div class="big" style="font-size:28px;font-weight:700">${fmt0(nw)}</div><div class="mute">${S.accounts.length} accounts</div></div>`;
}

function vMov() {
  const s = summary(vm);
  if (!s.items.length) return `${msw()}<div class="empty">No transactions this month.<br>Tap + to add one.</div>`;
  let h = msw() + `<div class="card"><div class="grid2" style="margin:0"><div class="stat"><small>Income</small><b class="pos">${fmt(s.income)}</b></div><div class="stat"><small>Outgoing</small><b>${fmt(s.consumo + s.poupanca)}</b></div></div></div>`;
  let day = '';
  for (const it of s.items) {
    if (it.date !== day) { if (day) h += '</div>'; day = it.date; h += `<div class="day">${dateLabel(day)}</div><div class="card" style="padding:2px 14px">`; }
    h += `<button class="row" data-act="item" data-id="${it.id}"><div class="l"><div>${esc(it.note || catName(it.categoryId))}${it.src === 'r' ? '<span class="tag">recurring</span>' : ''}</div><div class="mute">${esc(catName(it.categoryId))}</div></div><div class="r">${amt(it)}</div></button>`;
  }
  return h + '</div>';
}

function vPlans() {
  let h = `<div class="note" style="margin-top:4px">A plan is a goal with an amount and a deadline (a trip, an emergency fund, a house deposit). The app works out how much to set aside each month and whether you are on track.</div>`;
  h += S.plans.map(p => {
    const c = planCalc(p);
    return `<div class="card"><button class="row" style="border:0;padding:0" data-act="plan" data-id="${p.id}"><div class="l">
      <div><b>${esc(p.name)}</b></div><div class="mute">${ymShort(p.start)} → ${ymShort(p.end)}${p.annualReturn ? ` · ${String(p.annualReturn)}%/year` : ''}</div>
      ${bar(c.saved, p.target, 'pou')}
      <div class="kv"><span>Saved</span><b>${fmt0(c.saved)} of ${fmt0(p.target)}</b></div>
      <div class="kv"><span>Needed per month</span><b>${c.monthly ? fmt0(c.monthly) : '—'}</b></div>
      ${c.spent ? `<div class="kv"><span>Already spent</span><b>${fmt0(c.spent)}</b></div>` : ''}
      <div class="kv"><span>Status</span><b class="${c.cls}">${c.status}</b></div></div></button></div>`;
  }).join('') || '<div class="empty">No plans yet.</div>';
  return h + `<button class="btn pri wide" data-act="new-plan">+ New plan</button>`;
}

function vWealth() {
  const cur = curYM(), nw = netWorth(), prev = netWorth(`${addM(cur, -1)}-31`);
  const totInv = S.accounts.filter(a => a.kind === 'investimento');
  const inv = totInv.reduce((x, a) => x + accInvested(a), 0), invV = totInv.reduce((x, a) => x + accValue(a), 0);
  let h = `<div class="card hero"><h3>Total net worth</h3><div class="big">${fmt(nw)}</div>
    <div class="mute">${nw - prev >= 0 ? '+' : '−'}${fmt0(Math.abs(nw - prev))} since the end of ${MESES[+addM(cur, -1).slice(5) - 1]}</div>
    ${totInv.length ? `<div class="grid2"><div class="stat"><small>Invested</small><b>${fmt0(inv)}</b></div><div class="stat"><small>Investment gain</small><b class="${invV - inv >= 0 ? 'pos' : 'neg'}">${fmt0(invV - inv)}${inv ? ` (${((invV - inv) / inv * 100).toFixed(1)}%)` : ''}</b></div></div>` : ''}</div>`;
  h += `<div class="card" style="padding:2px 14px">` + (S.accounts.map(a => {
    const v = accValue(a), i = accInvested(a), last = accLastDate(a);
    return `<button class="row" data-act="acc" data-id="${a.id}"><div class="l"><div><b>${esc(a.name)}</b></div><div class="mute">${ACC[a.kind]}${last ? ` · updated ${dateLabel(last)}` : ' · no value yet'}</div></div>
      <div class="r">${fmt0(v)}${a.kind === 'investimento' && i ? `<div class="${v - i >= 0 ? 'pos' : 'neg'}" style="font-size:13px">${v - i >= 0 ? '+' : '−'}${fmt0(Math.abs(v - i))}</div>` : ''}</div></button>`;
  }).join('') || '<div class="empty">No accounts yet.</div>') + '</div>';
  h += `<button class="btn pri wide" data-act="new-acc">+ New account</button>`;
  if (S.accounts.length) {
    const rows = []; for (let i = 0; i < 12; i++) { const m = addM(cur, -i); rows.push([m, netWorth(`${m}-31`)]); }
    const max = Math.max(...rows.map(r => r[1]), 1);
    h += `<div class="card"><h3>History (end of each month)</h3>${rows.map(([m, v]) => `<div class="rule" style="margin:8px 0"><div class="hd"><span style="text-transform:capitalize">${ymShort(m)}</span><b>${fmt0(v)}</b></div>${bar(v, max, 'pou')}</div>`).join('')}</div>`;
  }
  return h;
}

let openSection = '';
function vSettings() {
  const R = S.rules, tot = R.necessidade + R.desejo + R.poupanca;
  const op = k => openSection === k ? 'open' : '';
  return `
  <details class="card" ${op('rules')} data-sec="rules"><summary>Budget rule (percentages)</summary>
    <form data-form="rules"><div class="mute" style="margin-top:8px">How you want to split your monthly income.</div>
    <div class="f2" style="grid-template-columns:1fr 1fr 1fr">${['necessidade', 'desejo', 'poupanca'].map(k => field(KINDS_PL[k] + ' %', `<input name="${k}" inputmode="decimal" value="${R[k]}">`)).join('')}</div>
    <div class="mute">Current total: <b class="${tot === 100 ? 'pos' : 'neg'}">${tot}%</b></div>
    <button class="btn pri wide">Save rule</button></form>
  </details>
  <details class="card" ${op('cats')} data-sec="cats"><summary>Categories and budgets</summary>
    <div class="mute" style="margin-top:8px">Tap a category to rename it, change its type or set a monthly budget.</div>
    ${S.groups.map(g => `<div class="grp"><span>${esc(g.name)}</span><span><button class="btn small" data-act="edit-group" data-id="${g.id}">Edit</button> <button class="btn small" data-act="new-cat" data-id="${g.id}">+</button></span></div>
      ${S.categories.filter(c => c.groupId === g.id).map(c => `<button class="row" data-act="edit-cat" data-id="${c.id}"><div class="l"><div>${esc(c.name)}<span class="kind ${c.kind}">${KINDS[c.kind]}</span></div></div><div class="r mute">${c.budget ? fmt0(c.budget) + '/month' : ''}</div></button>`).join('')}`).join('')}
    <button class="btn wide" data-act="new-group">+ New group</button>
  </details>
  <details class="card" ${op('fixed')} data-sec="fixed"><summary>Recurring (salary, subscriptions, rent…)</summary>
    <div class="mute" style="margin-top:8px">Added automatically every period from the start month.</div>
    ${S.recurring.map(r => `<button class="row" data-act="edit-rec" data-id="${r.id}"><div class="l"><div>${esc(r.name)}</div><div class="mute">${FREQ[r.freq] || 'Every ' + r.freq + ' months'} · ${esc(catName(r.categoryId))}${r.end ? ` · until ${ymShort(r.end)}` : ''}</div></div><div class="r">${amt(r)}</div></button>`).join('') || '<div class="empty">No recurring items.</div>'}
    <button class="btn pri wide" data-act="new-rec">+ New recurring item</button>
  </details>
  <details class="card" ${op('look')} data-sec="look"><summary>Appearance</summary>
    <form data-form="look">${field('App name (shown at the top of Home)', `<input name="appName" value="${esc(S.theme.appName)}">`)}
    <div class="f"><span>Main colour</span><div class="swatches">${COLORS.map(c => `<label><input type="radio" name="color" value="${c}" ${(S.theme.color || COLORS[0]) === c ? 'checked' : ''}><i style="background:${c}"></i></label>`).join('')}
    <label class="custom"><input type="color" name="custom" value="${S.theme.color || COLORS[0]}"><i>+</i></label></div></div>
    <button class="btn pri wide">Save appearance</button></form>
  </details>
  <details class="card" ${op('data')} data-sec="data"><summary>Data and backup</summary>
    <div class="note">Your data is stored only on this device. To move it between phone and computer, or to keep a backup, export here and import on the other device.</div>
    <div class="btns"><button class="btn" data-act="export">Export</button><button class="btn" data-act="import">Import</button>
    <button class="btn" data-act="example">Load sample data</button><button class="btn danger" data-act="reset">Delete everything</button></div>
    <input type="file" id="importFile" accept="application/json,.json" hidden>
  </details>
  <div class="mute" style="text-align:center;margin-top:16px">Finances · version 1</div>`;
}

/* ---------- Formulários ---------- */
function openTx(id) {
  const t = id ? S.transactions.find(x => x.id === id) : null;
  const d = t || { type: 'expense', amount: '', categoryId: firstCat('expense'), date: vm === curYM() ? todayStr() : `${vm}-01`, note: '', planId: '' };
  const body = typeSeg(d.type) + field('Amount (€)', moneyIn('amount', d.amount, true)) + field('Category', catSelect('categoryId', d.categoryId)) + newCatFields()
    + `<div class="f2">${field('Date', `<input type="date" name="date" value="${d.date}">`)}${field('Note', `<input name="note" value="${esc(d.note)}" placeholder="optional">`)}</div>`
    + (S.plans.length ? field('Link to a plan (optional)', `<select name="planId"><option value="">— none —</option>${S.plans.map(p => `<option value="${p.id}" ${p.id === d.planId ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>`) : '');
  const f = openModal({
    title: t ? 'Edit transaction' : 'New transaction', body,
    extra: t ? '<button type="button" class="danger" data-m="del">Apagar</button>' : '',
    handlers: { del() { if (confirm('Delete this transaction?')) { S.transactions = S.transactions.filter(x => x !== t); closeModal(); commit(); } } },
    submit(fd) {
      const amount = num(fd.amount);
      if (amount <= 0) { alert('Enter an amount greater than zero.'); return false; }
      if (!fd.date) { alert('Enter the date.'); return false; }
      const categoryId = resolveCat(fd); if (!categoryId) return false;
      const o = { type: fd.type, amount: r2(amount), categoryId, date: fd.date, note: (fd.note || '').trim(), planId: fd.planId || '' };
      if (t) Object.assign(t, o); else S.transactions.push({ id: uid(), ...o });
      vm = fd.date.slice(0, 7); commit();
    }
  });
  wireNewCat(f); wireTypeCat(f);
  if (!t) setTimeout(() => f.elements.amount.focus(), 60);
}

function openRec(id, month) {
  const r = id ? S.recurring.find(x => x.id === id) : null;
  const d = r || { name: '', type: 'expense', amount: '', categoryId: firstCat('expense'), freq: 1, start: curYM(), end: '', day: 1, skips: [] };
  const body = typeSeg(d.type) + field('Name', `<input name="name" value="${esc(d.name)}" placeholder="e.g. Gym">`) + field('Amount (€)', moneyIn('amount', d.amount))
    + field('Category', catSelect('categoryId', d.categoryId)) + newCatFields()
    + `<div class="f2">${field('Frequency', `<select name="freq">${Object.entries(FREQ).map(([k, v]) => `<option value="${k}" ${+k === d.freq ? 'selected' : ''}>${v}</option>`).join('')}</select>`)}${field('Day of month', `<input name="day" inputmode="numeric" value="${d.day}">`)}</div>`
    + `<div class="f2">${field('Starts', `<input type="month" name="start" value="${d.start}">`)}${field('Ends (optional)', `<input type="month" name="end" value="${d.end || ''}">`)}</div>`
    + (r && r.skips.length ? `<div class="mute">Skipped months: ${r.skips.map(ymShort).join(', ')} <button type="button" class="btn small" data-m="unskip">Restore</button></div>` : '');
  const f = openModal({
    title: r ? 'Edit recurring item' : 'New recurring item', body,
    extra: (r && month ? `<button type="button" data-m="skip">Skip ${ymShort(month)}</button>` : '') + (r ? '<button type="button" class="danger" data-m="del">Apagar</button>' : ''),
    handlers: {
      skip() { r.skips.push(month); closeModal(); commit(); },
      unskip(b) { r.skips = []; b.parentElement.remove(); save(); render(); },
      del() { if (confirm('Delete this recurring item? It will disappear from every month, past ones included. To stop it from now on only, set an end month instead.')) { S.recurring = S.recurring.filter(x => x !== r); closeModal(); commit(); } }
    },
    submit(fd) {
      const amount = num(fd.amount);
      if (!fd.name.trim()) { alert('Give the recurring item a name.'); return false; }
      if (amount <= 0) { alert('Enter an amount greater than zero.'); return false; }
      if (!fd.start) { alert('Enter the start month.'); return false; }
      if (fd.end && diffM(fd.start, fd.end) < 0) { alert('The end month must be after the start month.'); return false; }
      const categoryId = resolveCat(fd); if (!categoryId) return false;
      const o = { name: fd.name.trim(), type: fd.type, amount: r2(amount), categoryId, freq: +fd.freq, day: Math.min(31, Math.max(1, Math.round(num(fd.day)) || 1)), start: fd.start, end: fd.end || null };
      if (r) Object.assign(r, o); else S.recurring.push({ id: uid(), skips: [], ...o });
      commit();
    }
  });
  wireNewCat(f); wireTypeCat(f);
}

function openPlanEdit(id) {
  const p = id ? S.plans.find(x => x.id === id) : null;
  const cy = +curYM().slice(0, 4);
  const d = p || { name: '', target: '', start: curYM(), end: `${cy + 1}-06`, initial: '', annualReturn: '', categoryId: '' };
  const body = field('Name', `<input name="name" value="${esc(d.name)}" placeholder="e.g. Summer trip, House deposit">`)
    + `<div class="f2">${field('Target amount (€)', moneyIn('target', d.target))}${field('Already have (€)', moneyIn('initial', d.initial))}</div>`
    + `<div class="f2">${field('Start saving in', `<input type="month" name="start" value="${d.start}">`)}${field('Need the money by', `<input type="month" name="end" value="${d.end}">`)}</div>`
    + field('Expected yearly return (%)', `<input name="annualReturn" inputmode="decimal" placeholder="0 if the money is not invested" value="${d.annualReturn === '' ? '' : String(d.annualReturn)}">`)
    + field('Linked spending category (optional)', catSelect('categoryId', d.categoryId, { newOpt: false, none: true }))
    + `<div class="mute">With a linked category (e.g. Travel), the app shows how much of the plan has already been spent.</div>`;
  openModal({
    title: p ? 'Edit plan' : 'New plan', body,
    extra: p ? '<button type="button" class="danger" data-m="del">Apagar</button>' : '',
    handlers: { del() { if (confirm('Delete this plan and its contributions?')) { S.plans = S.plans.filter(x => x !== p); S.transactions.forEach(t => { if (t.planId === p.id) t.planId = ''; }); closeModal(); commit(); } } },
    submit(fd) {
      const target = num(fd.target);
      if (!fd.name.trim()) { alert('Give the plan a name.'); return false; }
      if (target <= 0) { alert('Enter the target amount.'); return false; }
      if (!fd.start || !fd.end || diffM(fd.start, fd.end) < 0) { alert('Check the dates: the deadline must be after the start.'); return false; }
      const o = { name: fd.name.trim(), target: r2(target), initial: r2(num(fd.initial)), start: fd.start, end: fd.end, annualReturn: num(fd.annualReturn), categoryId: fd.categoryId || '' };
      if (p) Object.assign(p, o); else S.plans.push({ id: uid(), contributions: [], ...o });
      commit();
    }
  });
}

function openPlan(id) {
  const p = S.plans.find(x => x.id === id); if (!p) return;
  const c = planCalc(p);
  const sim = m => { const v = c.fv(m); return `With <b>${fmt0(m)}</b>/month you reach <b>${fmt0(v)}</b> by ${ymShort(p.end)}: <b class="${v >= p.target ? 'pos' : 'neg'}">${v >= p.target ? `${fmt0(v - p.target)} to spare` : `${fmt0(p.target - v)} short`}</b>.`; };
  const body = `${bar(c.saved, p.target, 'pou')}
    <div class="kv"><span>Saved</span><b>${fmt(c.saved)}</b></div><div class="kv"><span>Target</span><b>${fmt(p.target)}</b></div>
    <div class="kv"><span>Deadline</span><b>${ymLabel(p.end)} (${c.left} ${c.left === 1 ? 'month' : 'months'})</b></div>
    <div class="kv"><span>Needed per month</span><b>${c.monthly ? fmt(c.monthly) : '—'}</b></div>
    ${c.started && c.left && c.saved < p.target ? `<div class="kv"><span>Current pace</span><b>${fmt0(c.pace)}/month</b></div><div class="kv"><span>At this pace you reach</span><b>${fmt0(c.projected)}</b></div>` : ''}
    ${c.spent ? `<div class="kv"><span>Already spent</span><b>${fmt(c.spent)}</b></div><div class="kv"><span>Available</span><b>${fmt(c.saved - c.spent)}</b></div>` : ''}
    <div class="kv"><span>Status</span><b class="${c.cls}">${c.status}</b></div>
    ${p.annualReturn ? `<div class="mute">Figures assume a ${p.annualReturn}% yearly return. This is an estimate, not a guarantee.</div>` : ''}
    ${c.left ? `<div class="card"><h3>Simulate</h3>${field('How much I can set aside per month (€)', moneyIn('sim', Math.ceil(c.monthly)))}<div id="simOut">${sim(Math.ceil(c.monthly))}</div></div>` : ''}
    <div class="card"><h3>Contributions</h3>
      <div class="f2">${field('Amount (€)', moneyIn('c_amount', ''))}${field('Date', `<input type="date" name="c_date" value="${todayStr()}">`)}</div>
      <button type="button" class="btn pri wide" data-m="add">+ Add contribution</button>
      ${p.initial ? `<div class="kv" style="margin-top:8px"><span>Starting amount</span><b>${fmt(p.initial)}</b></div>` : ''}
      ${[...p.contributions].sort((a, b) => b.date.localeCompare(a.date)).map(x => `<div class="kv"><span>${dateLabel(x.date)} ${x.date.slice(0, 4)}</span><span><b style="color:var(--ink)">${fmt(x.amount)}</b> <button type="button" class="btn small danger" data-m="rm" data-id="${x.id}">✕</button></span></div>`).join('')}
    </div>`;
  const f = openModal({
    title: p.name, body, extra: '<button type="button" data-m="edit">Edit plan</button>',
    handlers: {
      edit() { openPlanEdit(p.id); },
      add(b, f) { const a = num(f.elements.c_amount.value); if (a === 0) { alert('Enter an amount (negative to withdraw).'); return; } p.contributions.push({ id: uid(), date: f.elements.c_date.value || todayStr(), amount: r2(a) }); save(); render(); openPlan(p.id); },
      rm(b) { p.contributions = p.contributions.filter(x => x.id !== b.dataset.id); save(); render(); openPlan(p.id); }
    }
  });
  if (f.elements.sim) f.elements.sim.addEventListener('input', e => { $('#simOut').innerHTML = sim(num(e.target.value)); });
}

function openAccEdit(id) {
  const a = id ? S.accounts.find(x => x.id === id) : null;
  const d = a || { name: '', kind: 'investimento' };
  const body = field('Name', `<input name="name" value="${esc(d.name)}" placeholder="e.g. Trade Republic">`)
    + field('Type', `<select name="kind">${Object.entries(ACC).map(([k, v]) => `<option value="${k}" ${k === d.kind ? 'selected' : ''}>${v}</option>`).join('')}</select>`)
    + (a ? '' : `<div class="f2">${field('Current value (€)', moneyIn('value', ''))}${field('Total invested so far (€)', moneyIn('invested', ''))}</div><div class="mute">Total invested only matters for investment accounts (it is used to compute the gain).</div>`);
  openModal({
    title: a ? 'Edit account' : 'New account', body,
    extra: a ? '<button type="button" class="danger" data-m="del">Apagar</button>' : '',
    handlers: { del() { if (confirm('Delete this account and its history?')) { S.accounts = S.accounts.filter(x => x !== a); closeModal(); commit(); } } },
    submit(fd) {
      if (!fd.name.trim()) { alert('Give the account a name.'); return false; }
      if (a) Object.assign(a, { name: fd.name.trim(), kind: fd.kind });
      else {
        const n = { id: uid(), name: fd.name.trim(), kind: fd.kind, snapshots: [], contributions: [] };
        if (fd.value !== '') n.snapshots.push({ id: uid(), date: todayStr(), value: r2(num(fd.value)) });
        if (num(fd.invested)) n.contributions.push({ id: uid(), date: todayStr(), amount: r2(num(fd.invested)) });
        S.accounts.push(n);
      }
      commit();
    }
  });
}

function openAcc(id) {
  const a = S.accounts.find(x => x.id === id); if (!a) return;
  const v = accValue(a), i = accInvested(a), isInv = a.kind === 'investimento';
  const hist = [...a.snapshots.map(s => ({ ...s, k: 's' })), ...a.contributions.map(c => ({ ...c, k: 'c' }))].sort((x, y) => y.date.localeCompare(x.date));
  const body = `<div class="kv"><span>Current value</span><b>${fmt(v)}</b></div>
    ${isInv ? `<div class="kv"><span>Total invested</span><b>${fmt(i)}</b></div><div class="kv"><span>Gain</span><b class="${v - i >= 0 ? 'pos' : 'neg'}">${fmt(v - i)}${i ? ` (${((v - i) / i * 100).toFixed(1)}%)` : ''}</b></div>` : ''}
    <div class="card"><h3>Update</h3>
      <div class="f2">${field("Today's value (€)", moneyIn('s_value', ''))}${field('Date', `<input type="date" name="s_date" value="${todayStr()}">`)}</div>
      <button type="button" class="btn pri wide" data-m="snap">Update value</button>
      ${isInv ? `<div class="f2" style="margin-top:10px">${field('Money I put in (€)', moneyIn('c_amount', ''))}${field('Date', `<input type="date" name="c_date" value="${todayStr()}">`)}</div>
      <button type="button" class="btn wide" data-m="contrib">+ Add money invested</button>` : ''}
    </div>
    <div class="card"><h3>History</h3>${hist.map(x => `<div class="kv"><span>${dateLabel(x.date)} ${x.date.slice(0, 4)} · ${x.k === 's' ? 'value' : 'invested'}</span><span><b style="color:var(--ink)">${fmt(x.k === 's' ? x.value : x.amount)}</b> <button type="button" class="btn small danger" data-m="rm" data-id="${x.id}" data-k="${x.k}">✕</button></span></div>`).join('') || '<div class="mute">No entries.</div>'}</div>`;
  openModal({
    title: a.name, body, extra: '<button type="button" data-m="edit">Edit account</button>',
    handlers: {
      edit() { openAccEdit(a.id); },
      snap(b, f) { if (f.elements.s_value.value.trim() === '') { alert('Enter the value.'); return; } a.snapshots.push({ id: uid(), date: f.elements.s_date.value || todayStr(), value: r2(num(f.elements.s_value.value)) }); save(); render(); openAcc(a.id); },
      contrib(b, f) { const x = num(f.elements.c_amount.value); if (!x) { alert('Enter the amount.'); return; } a.contributions.push({ id: uid(), date: f.elements.c_date.value || todayStr(), amount: r2(x) }); save(); render(); openAcc(a.id); },
      rm(b) { const k = b.dataset.k === 's' ? 'snapshots' : 'contributions'; a[k] = a[k].filter(x => x.id !== b.dataset.id); save(); render(); openAcc(a.id); }
    }
  });
}

function openCat(id, groupId) {
  const c = id ? cat(id) : null;
  const d = c || { name: '', groupId, kind: 'desejo', budget: null };
  const body = field('Name', `<input name="name" value="${esc(d.name)}">`)
    + `<div class="f2">${field('Group', groupSelect('groupId', d.groupId))}${field('Type', kindSelect('kind', d.kind))}</div>`
    + field('Monthly budget (€, optional)', moneyIn('budget', d.budget || ''))
    + `<div class="mute">The type decides which part of the budget rule this category counts towards.</div>`;
  openModal({
    title: c ? 'Edit category' : 'New category', body,
    extra: c ? '<button type="button" class="danger" data-m="del">Apagar</button>' : '',
    handlers: {
      del() {
        const used = S.transactions.some(t => t.categoryId === c.id) || S.recurring.some(r => r.categoryId === c.id);
        if (used) { alert('This category has transactions or recurring items. Move them to another category before deleting it.'); return; }
        if (confirm('Delete this category?')) { S.categories = S.categories.filter(x => x !== c); S.plans.forEach(p => { if (p.categoryId === c.id) p.categoryId = ''; }); closeModal(); commit(); }
      }
    },
    submit(fd) {
      if (!fd.name.trim()) { alert('Give the category a name.'); return false; }
      const o = { name: fd.name.trim(), groupId: fd.groupId, kind: fd.kind, budget: num(fd.budget) > 0 ? r2(num(fd.budget)) : null };
      if (c) Object.assign(c, o); else S.categories.push({ id: uid(), ...o });
      openSection = 'cats'; commit();
    }
  });
}

function openGroup(id) {
  const g = id ? S.groups.find(x => x.id === id) : null;
  openModal({
    title: g ? 'Edit group' : 'New group', body: field('Name', `<input name="name" value="${esc(g?.name || '')}">`),
    extra: g ? '<button type="button" class="danger" data-m="del">Apagar</button>' : '',
    handlers: {
      del() {
        if (S.categories.some(c => c.groupId === g.id)) { alert('This group still has categories. Move or delete them first.'); return; }
        S.groups = S.groups.filter(x => x !== g); closeModal(); openSection = 'cats'; commit();
      }
    },
    submit(fd) {
      if (!fd.name.trim()) { alert('Give the group a name.'); return false; }
      if (g) g.name = fd.name.trim(); else S.groups.push({ id: uid(), name: fd.name.trim() });
      openSection = 'cats'; commit();
    }
  });
}

/* ---------- Dados ---------- */
async function exportData() {
  const name = `finances-${todayStr()}.json`;
  const blob = new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' });
  const file = new File([blob], name, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
function importData(file) {
  const rd = new FileReader();
  rd.onload = () => {
    try {
      const d = JSON.parse(rd.result);
      if (!d || !Array.isArray(d.categories)) throw new Error('formato');
      if (!confirm('Replace all current data with the data in this file?')) return;
      S = normalize(d); vm = curYM(); commit(); alert('Data imported.');
    } catch (e) { alert('This file does not look like an export from this app.'); }
  };
  rd.readAsText(file);
}

/* ---------- Render e eventos ---------- */
const COLORS = ['#0f766e', '#2563eb', '#7c3aed', '#db2777', '#dc2626', '#ea580c', '#ca8a04', '#16a34a', '#334155'];
function applyTheme() {
  const c = S.theme.color, st = document.documentElement.style;
  if (c) { st.setProperty('--pri', c); st.setProperty('--pri-soft', c + '26'); st.setProperty('--k-pou', c); } else ['--pri', '--pri-soft', '--k-pou'].forEach(k => st.removeProperty(k));
  document.querySelector('meta[name=theme-color]').content = c || '#0f766e';
}
const TITLES = { home: 'Finances', mov: 'Transactions', plans: 'Plans', wealth: 'Net worth', settings: 'Settings' };
function render() {
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.v === view));
  applyTheme();
  $('#title').textContent = view === 'home' ? (S.theme.appName || TITLES.home) : TITLES[view];
  $('#fab').hidden = !(view === 'home' || view === 'mov');
  $('#main').innerHTML = { home: vHome, mov: vMov, plans: vPlans, wealth: vWealth, settings: vSettings }[view]();
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b || b.closest('#modal')) return;
  const id = b.dataset.id;
  switch (b.dataset.act) {
    case 'tab': view = b.dataset.v; if (b.dataset.open) openSection = b.dataset.open; render(); window.scrollTo(0, 0); break;
    case 'mprev': vm = addM(vm, -1); render(); break;
    case 'mnext': vm = addM(vm, 1); render(); break;
    case 'new-tx': openTx(); break;
    case 'item': if (id.startsWith('r:')) { const [, rid, m] = id.split(':'); openRec(rid, m); } else openTx(id); break;
    case 'plan': openPlan(id); break;
    case 'new-plan': openPlanEdit(); break;
    case 'acc': openAcc(id); break;
    case 'new-acc': openAccEdit(); break;
    case 'edit-cat': openSection = 'cats'; openCat(id); break;
    case 'new-cat': openSection = 'cats'; openCat(null, id); break;
    case 'edit-group': openGroup(id); break;
    case 'new-group': openGroup(); break;
    case 'edit-rec': openSection = 'fixed'; openRec(id); break;
    case 'new-rec': openSection = 'fixed'; openRec(); break;
    case 'export': exportData(); break;
    case 'import': $('#importFile').click(); break;
    case 'example': if (confirm('Replace your current data with sample data?')) { S = exampleState(); vm = curYM(); openSection = ''; commit(); view = 'home'; render(); } break;
    case 'reset': if (confirm('Delete all data? This cannot be undone. Export first if you want to keep a copy.')) { S = baseState(); vm = curYM(); commit(); } break;
  }
});
document.addEventListener('input', e => { if (e.target.name === 'custom') { const r = e.target.form.querySelectorAll('input[name=color]'); r.forEach(x => x.checked = false); e.target.form.elements.color.value = ''; } });
document.addEventListener('change', e => { if (e.target.id === 'importFile' && e.target.files[0]) importData(e.target.files[0]); });
document.addEventListener('toggle', e => { if (e.target.matches?.('details[data-sec]') && e.target.open) openSection = e.target.dataset.sec; }, true);
document.addEventListener('submit', e => {
  const f = e.target;
  if (f.dataset.form === 'look') {
    e.preventDefault();
    const picked = f.elements.color.value || f.elements.custom.value;
    S.theme = { appName: f.elements.appName.value.trim() || 'Finances', color: picked === COLORS[0] ? '' : picked };
    openSection = 'look'; commit(); return;
  }
  if (f.dataset.form !== 'rules') return; e.preventDefault();
  const v = Object.fromEntries(['necessidade', 'desejo', 'poupanca'].map(k => [k, num(f.elements[k].value)]));
  const tot = v.necessidade + v.desejo + v.poupanca;
  if (Math.abs(tot - 100) > 0.01 && !confirm(`The percentages add up to ${tot}%, not 100%. Save anyway?`)) return;
  S.rules = v; openSection = 'rules'; commit();
});

render();
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
