'use strict';
/* Piggle: app pessoal de orçamento, planos e património. Dados guardados só neste dispositivo (localStorage). */

const KEY = 'financas.v1';
const $ = (s, r = document) => r.querySelector(s);
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-5);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = v => { const n = parseFloat(String(v ?? '').replace(/\s/g, '').replace(',', '.')); return isFinite(n) ? n : 0; };
const r2 = n => Math.round(n * 100) / 100;
const EUR = new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' });
const EUR0 = new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const fmt = n => EUR.format(n || 0);
const fmt0 = n => EUR0.format(Math.round(n || 0));
const pct = n => (isFinite(n) ? Math.round(n) : 0) + '%';
const pad = n => String(n).padStart(2, '0');
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const curYM = () => todayStr().slice(0, 7);
const ymParts = ym => ym.split('-').map(Number);
const addM = (ym, n) => { let [y, m] = ymParts(ym); m += n; y += Math.floor((m - 1) / 12); m = ((m - 1) % 12 + 12) % 12 + 1; return `${y}-${pad(m)}`; };
const diffM = (a, b) => { const [ay, am] = ymParts(a), [by, bm] = ymParts(b); return (by - ay) * 12 + (bm - am); };
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const ymLabel = ym => { const [y, m] = ymParts(ym); return `${MESES[m - 1]} ${y}`; };
const ymShort = ym => { const [y, m] = ymParts(ym); return `${MESES[m - 1].slice(0, 3)} ${y}`; };
const dateLabel = d => { const [y, m, dd] = d.split('-').map(Number); return `${dd} de ${MESES[m - 1]}`; };
const KINDS = { necessidade: 'Essencial', desejo: 'Extra', poupanca: 'Poupança', receita: 'Ganho' };
const KIND_COLORS = { necessidade: '#153462', desejo: '#b2ae5c', poupanca: '#4fa095' };
const STATUS_COLORS = { pos: '#1e8a6f', neg: '#c0502f', warn: '#8a7f1f' };
const OLD_DEFAULTS = ['#2563eb', '#d97706', '#0f766e', '#15803d', '#c2410c', '#b45309'];
const STATUS_LABELS = { pos: 'Positivo', neg: 'Negativo', warn: 'Aviso' };
const KINDS_PL = { necessidade: 'Essenciais', desejo: 'Extras', poupanca: 'Poupança' };
const FREQ = { 1: 'Mensal', 2: 'Bimestral', 3: 'Trimestral', 6: 'Semestral', 12: 'Anual' };
const ACC = { ordem: 'Conta à ordem', cartao: 'Cartão refeição', poupanca: 'Poupança', investimento: 'Investimento' };

/* ---------- Estado ---------- */
const DEFAULT_CATS = [
  ['Rendimentos', [['Salário', 'receita'], ['Outros rendimentos', 'receita']]],
  ['Casa', [['Renda', 'necessidade'], ['Luz/água/gás', 'necessidade'], ['Internet', 'necessidade'], ['Manutenção', 'necessidade']]],
  ['Alimentação', [['Compras', 'necessidade'], ['Café', 'desejo']]],
  ['Transporte', [['Combustível', 'necessidade'], ['Transportes públicos', 'necessidade'], ['Carro', 'necessidade']]],
  ['Saúde e bem-estar', [['Ginásio', 'desejo'], ['Farmácia', 'necessidade'], ['Consultas', 'necessidade']]],
  ['Subscrições', [['Streaming', 'desejo'], ['Telemóvel', 'necessidade'], ['Software', 'desejo']]],
  ['Lazer', [['Go out', 'desejo'], ['Hobbies', 'desejo']]],
  ['Viagens', [['Viagens', 'desejo']]],
  ['Educação', [['Doutoramento', 'necessidade'], ['Livros', 'desejo'], ['Conferências', 'necessidade']]],
  ['Poupança e investimento', [['Poupança', 'poupanca'], ['Investimento', 'poupanca']]],
];

function baseState() {
  const s = { version: 1, migrated: 3, joint: { partner: 'André', entries: [], settlements: [] }, pendingDups: [], extratoMonths: {}, trips: [], aliases: {}, customGroups: [], defaultAccount: '', forecast: { occ: null }, theme: { color: '', appName: 'Piggle', kinds: {}, status: {}, palette: 'mar', custom: [] }, rules: { necessidade: 50, desejo: 30, poupanca: 20 }, groups: [], categories: [], recurring: [], transactions: [], plans: [], accounts: [] };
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
  const R = (name, type, amount, cat, freq = 1, day = 1, variable = false, start = st) => { const r = { id: uid(), name, type, amount, categoryId: C(cat), freq, start, end: null, day, skips: [], variable, actuals: {} }; s.recurring.push(r); return r; };
  const sal = R('Salário', 'income', 1300, 'Salário', 1, 1, true); R('Renda', 'expense', 450, 'Renda', 1, 2);
  const sa = R('Subsídio de alimentação', 'income', 130, 'Salário', 1, 1, true);
  const luz = R('Luz, água e gás', 'expense', 65, 'Luz/água/gás', 1, 10, true);
  for (let i = 0; i < 11; i++) { const m = addM(st, i); sal.actuals[m] = between(1280, 1330); sa.actuals[m] = r2(6 * Math.round(between(18, 22))); luz.actuals[m] = between(45, 85); }
  let jul = st; while (jul.slice(5) !== '07') jul = addM(jul, 1);
  R('Subsídio de férias', 'income', 1300, 'Salário', 12, 20, false, jul); R('Internet', 'expense', 35, 'Internet', 1, 8);
  R('Ginásio', 'expense', 35, 'Ginásio', 1, 5); R('Netflix e Spotify', 'expense', 19, 'Streaming', 1, 15);
  R('Telemóvel', 'expense', 15, 'Telemóvel', 1, 12); R('Seguro do carro', 'expense', 240, 'Carro', 12, 3);
  R('Trade Republic', 'expense', 150, 'Investimento', 1, 3); R('Transferência poupança', 'expense', 100, 'Poupança', 1, 3);
  for (const [n, b] of [['Compras', 260], ['Go out', 140]]) s.categories.find(c => c.name === n).budget = b;
  const T = (m, day, cat, a, b, note = '') => { if (m === cur && day > today) return; s.transactions.push({ id: uid(), type: 'expense', amount: between(a, b), categoryId: C(cat), date: `${m}-${pad(day)}`, note, planId: '' }); };
  for (let i = 0; i < 12; i++) {
    const m = addM(st, i);
    for (const d of [3, 10, 17, 24]) T(m, d, 'Compras', 40, 72);
    T(m, 7, 'Go out', 15, 35, 'Jantar'); T(m, 21, 'Go out', 12, 30, 'Almoço');
    T(m, 14, 'Café', 18, 30, 'Cafés do mês'); T(m, 12, 'Combustível', 45, 62);
    T(m, 19, 'Go out', 20, 55, 'Saída com amigos'); if (rnd() > 0.4) T(m, 26, 'Hobbies', 15, 60);
    if (rnd() > 0.7) T(m, 9, 'Livros', 12, 30);
  }
  T(addM(cur, -5), 15, 'Viagens', 360, 400, 'Fim de semana fora');
  const contrib = (from, amount) => { const out = []; for (let m = from; diffM(m, cur) >= 0; m = addM(m, 1)) out.push({ id: uid(), date: `${m}-03`, amount }); return out; };
  s.plans.push({ id: uid(), kind: 'spend', name: `Viagem à China`, target: 2000, start: `${cy + 1}-01`, end: `${cy + 1}-12`, initial: 0, annualReturn: 0, categoryId: C('Viagens'), contributions: [] });
  s.plans.push({ id: uid(), kind: 'save', name: 'Fundo de emergência', target: 6000, start: st, end: addM(cur, 12), initial: 2000, annualReturn: 0, categoryId: '', contributions: contrib(st, 100) });
  s.plans.push({ id: uid(), kind: 'save', name: 'Entrada da casa', target: 30000, start: addM(cur, -6), end: `${cy + 2}-06`, initial: 8000, annualReturn: 3, categoryId: '', contributions: contrib(addM(cur, -6), 150) });
  const snaps = f => { const out = []; for (let i = 0; i < 12; i++) out.push({ id: uid(), date: `${addM(st, i)}-${pad(i === 11 ? Math.min(28, today) : 28)}`, value: r2(f(i)) }); return out; };
  s.accounts.push({ id: uid(), name: 'Conta à ordem', kind: 'ordem', contributions: [], snapshots: snaps(() => between(1100, 1500)) });
  s.accounts.push({ id: uid(), name: 'Conta poupança', kind: 'poupanca', contributions: [], snapshots: snaps(i => 3000 + 100 * i) });
  const tr = { id: uid(), name: 'Trade Republic', kind: 'investimento', contributions: [{ id: uid(), date: `${st}-01`, amount: 3000 }], snapshots: [] };
  for (let i = 0; i < 12; i++) tr.contributions.push({ id: uid(), date: `${addM(st, i)}-03`, amount: 150 });
  tr.snapshots = snaps(i => (3000 + 150 * (i + 1)) * (1 + 0.005 * i + (rnd() - 0.5) * 0.02));
  s.accounts.push(tr);
  return s;
}

function load() {
  try { const raw = localStorage.getItem(KEY); if (raw) return normalize(JSON.parse(raw)); } catch (e) { console.error(e); }
  return normalize(baseState());
}
// Nomes antigos (versão inglesa e primeira versão PT) → nomes atuais. Categorias que ficam com o mesmo nome são fundidas.
const RENAME_GROUPS = { 'Income': 'Rendimentos', 'Home': 'Casa', 'Food': 'Alimentação', 'Transport': 'Transporte', 'Health': 'Saúde e bem-estar', 'Subscriptions': 'Subscrições', 'Leisure': 'Lazer', 'Travel': 'Viagens', 'Education': 'Educação', 'Savings & investing': 'Poupança e investimento' };
const RENAME_CATS = { 'Salary': 'Salário', 'Other income': 'Outros rendimentos', 'Rent': 'Renda', 'Utilities': 'Luz/água/gás', 'Maintenance': 'Manutenção',
  'Groceries': 'Compras', 'Supermercado': 'Compras', 'Eating out': 'Go out', 'Refeições fora': 'Go out', 'Going out': 'Go out', 'Saídas': 'Go out', 'Coffee': 'Café',
  'Fuel': 'Combustível', 'Public transport': 'Transportes públicos', 'Car': 'Carro', 'Gym': 'Ginásio', 'Pharmacy': 'Farmácia', 'Doctor': 'Consultas', 'Phone': 'Telemóvel',
  'Shopping': 'Compras pessoais', 'Travel': 'Viagens', 'PhD': 'Doutoramento', 'Books': 'Livros', 'Conferences': 'Conferências', 'Savings': 'Poupança', 'Investing': 'Investimento' };
function migrateNames(s) {
  if ((s.migrated || 0) >= 1) return;
  s.groups.forEach(g => { if (RENAME_GROUPS[g.name]) g.name = RENAME_GROUPS[g.name]; });
  s.categories.forEach(c => { if (RENAME_CATS[c.name]) c.name = RENAME_CATS[c.name]; });
  const goOut = s.categories.find(c => c.name === 'Go out'), food = s.groups.find(g => g.name === 'Alimentação');
  if (goOut && food) goOut.groupId = food.id;
  const keep = {};
  for (const c of [...s.categories]) {
    const k = c.name.toLowerCase(), first = keep[k];
    if (!first) { keep[k] = c; continue; }
    const swap = x => { if (x.categoryId === c.id) x.categoryId = first.id; };
    s.transactions.forEach(swap); s.recurring.forEach(swap); s.plans.forEach(swap);
    if (c.budget) first.budget = (first.budget || 0) + c.budget;
    s.categories = s.categories.filter(x => x !== c);
  }
  s.migrated = 1;
}
const travelGroup = s => s.groups.find(g => g.name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').startsWith('viag'));
// Cada viagem passa a ser uma categoria dentro do grupo Viagens.
function migrate3(s) {
  if ((s.migrated || 0) >= 3) return;
  let g = travelGroup(s);
  if (s.trips.length && !g) { g = { id: uid(), name: 'Viagens' }; s.groups.push(g); }
  for (const t of s.trips) {
    let c = s.categories.find(x => x.groupId === g.id && x.name.toLowerCase() === t.name.toLowerCase());
    if (!c) { c = { id: uid(), groupId: g.id, name: t.name, kind: 'desejo', budget: null }; s.categories.push(c); }
    s.transactions.forEach(x => { if (x.tripId === t.id) { x.categoryId = c.id; x.tripId = ''; } });
    s.plans.forEach(p => { if (p.tripId === t.id) { p.categoryId = c.id; p.tripId = ''; } });
  }
  s.trips = []; s.migrated = 3;
}
function migrate2(s) {
  if ((s.migrated || 0) >= 2) return;
  const goOut = s.categories.find(c => c.name === 'Go out'), lazer = s.groups.find(g => g.name === 'Lazer');
  if (goOut && lazer) goOut.groupId = lazer.id;
  for (const c of s.categories.filter(c => c.name === 'Compras pessoais')) {
    const used = s.transactions.some(t => t.categoryId === c.id) || s.recurring.some(r => r.categoryId === c.id);
    if (!used) s.categories = s.categories.filter(x => x !== c);
  }
  s.plans.forEach(p => { p.kind = p.kind || 'save'; });
  s.migrated = 2;
}

function normalize(s) {
  const b = baseState();
  for (const k of ['groups', 'categories', 'recurring', 'transactions', 'plans', 'accounts']) if (!Array.isArray(s[k])) s[k] = k === 'groups' || k === 'categories' ? b[k] : [];
  s.rules = Object.assign({ necessidade: 50, desejo: 30, poupanca: 20 }, s.rules || {});
  s.recurring.forEach(r => { r.skips = r.skips || []; r.freq = +r.freq || 1; r.actuals = r.actuals || {}; r.variable = !!r.variable; r.offMonths = r.offMonths || []; r.split = +r.split || 1; });
  s.theme = Object.assign({ color: '', appName: 'Piggle' }, s.theme || {});
  // Só se guardam cores escolhidas pela pessoa; as predefinidas vêm do CSS (e mudam com o modo escuro).
  const keep = (o, def) => Object.fromEntries(Object.entries(o || {}).filter(([k, v]) => v && !OLD_DEFAULTS.includes(v.toLowerCase()) && v.toLowerCase() !== def[k]));
  s.theme.kinds = keep(s.theme.kinds, KIND_COLORS); s.theme.status = keep(s.theme.status, STATUS_COLORS);
  s.theme.palette = s.theme.palette || 'mar'; s.theme.custom = s.theme.custom || [];
  if (s.theme.color && OLD_DEFAULTS.includes(s.theme.color.toLowerCase())) s.theme.color = '';
  s.plans.forEach(p => { p.contributions = p.contributions || []; });
  s.accounts.forEach(a => { a.contributions = a.contributions || []; a.snapshots = a.snapshots || []; });
  migrateNames(s); migrate2(s);
  s.forecast = Object.assign({ occ: null }, s.forecast || {});
  s.trips = s.trips || []; s.aliases = s.aliases || {}; s.customGroups = s.customGroups || [];
  migrate3(s);
  s.joint = Object.assign({ partner: 'André', entries: [], settlements: [] }, s.joint || {}); s.pendingDups = s.pendingDups || []; s.extratoMonths = s.extratoMonths || {};
  if (!s.startMonth) s.startMonth = dataStart(s);
  s.version = 1; return s;
}
let S = load();
let view = 'home';
let vm = curYM();
const MEMO = new Map();
const save = () => { MEMO.clear(); localStorage.setItem(KEY, JSON.stringify(S)); };
const commit = () => { save(); render(); cloudSoon(); };

/* ---------- Cálculos ---------- */
const cat = id => S.categories.find(c => c.id === id);
const catName = id => cat(id)?.name || 'Sem categoria';

// Estimativa de um fixo variável: média dos últimos 3 valores confirmados antes do mês m (ou o valor base).
// Juros de uma conta: saldo no fim do mês anterior × taxa anual / 12, menos a retenção de IRS.
const interestEst = (a, m) => {
  if (!a || !a.rate) return 0;
  const rNet = a.rate / 100 / 12 * (1 - (a.tax ?? 28) / 100), ahead = diffM(curYM(), m);
  // Meses futuros: o saldo de hoje cresce com os juros de cada mês até lá (ficam na conta a render).
  if (ahead > 0) return r2(accValue(a) * Math.pow(1 + rNet, ahead) * rNet);
  const end = `${addM(m, -1)}-31`, base = a.snapshots.some(x => x.date <= end) ? accValue(a, end) : accValue(a);
  return r2(base * rNet);
};
function estimate(r, m) {
  if (r.interestOf) return interestEst(S.accounts.find(a => a.id === r.interestOf), m);
  const prev = Object.keys(r.actuals).filter(k => k < m).sort().slice(-3);
  return prev.length ? r2(prev.reduce((a, k) => a + r.actuals[k], 0) / prev.length) : r.amount;
}

function monthItems(m) {
  const out = S.transactions.filter(t => t.date.slice(0, 7) === m).map(t => ({ ...t, src: 't' }));
  for (const r of S.recurring) {
    if (!r.start) continue;
    const d = diffM(r.start, m);
    if (d < 0 || (r.end && diffM(m, r.end) < 0) || d % (r.freq || 1) || r.skips.includes(m) || r.offMonths.includes(+m.slice(5))) continue;
    const real = r.actuals[m], pending = r.variable && real == null;
    if (r.joint && r.type === 'expense') {
      const tot = r2(pending ? estimate(r, m) : (real ?? r.amount)), me = r.joint.paidBy === 'me';
      out.push({ id: `r:${r.id}:${m}`, rid: r.id, date: `${m}-${pad(Math.min(r.day || 1, 28))}`, type: 'expense', amount: r2(tot * r.joint.share), total: tot, split: 1, categoryId: r.categoryId, note: r.name, accountId: me ? (r.accountId || '') : '__none', acctAmount: me ? tot : 0, toAccountId: '', src: 'r', pending, future: diffM(curYM(), m) > 0, joint: true, paidBy: r.joint.paidBy, share: r.joint.share });
      continue;
    }
    out.push({ id: `r:${r.id}:${m}`, rid: r.id, date: `${m}-${pad(Math.min(r.day || 1, 28))}`, type: r.type, amount: r2((pending ? estimate(r, m) : (real ?? r.amount)) / (r.split || 1)), split: r.split || 1, categoryId: r.categoryId, note: r.name, accountId: r.accountId || '', toAccountId: r.toAccountId || '', src: 'r', pending, future: diffM(curYM(), m) > 0 });
  }
  // Conjunto: a tua parte conta como gasto; a conta só mexe se pagaste tu (pelo valor total).
  for (const e of S.joint.entries) if (e.date.slice(0, 7) === m)
    out.push({ id: `c:${e.id}`, jid: e.id, at: e.at, date: e.date, type: 'expense', amount: r2(e.total * e.share), total: e.total, categoryId: e.categoryId, note: e.desc, accountId: e.paidBy === 'me' ? (e.accountId || '') : '__none', acctAmount: e.paidBy === 'me' ? e.total : 0, src: 'c', joint: true, paidBy: e.paidBy });
  for (const st of S.joint.settlements) if (st.date.slice(0, 7) === m)
    out.push({ id: `cs:${st.id}`, sid: st.id, at: st.at, date: st.date, type: 'settle', amount: st.amount, dir: st.from === 'partner' ? 1 : -1, accountId: st.accountId || '', note: st.from === 'partner' ? `Acerto: ${S.joint.partner} pagou-te` : `Acerto: pagaste a ${S.joint.partner}`, src: 'cs' });
  return out.sort((a, b) => b.date.localeCompare(a.date) || (a.src === 'r') - (b.src === 'r'));
}

function summary(m) {
  const items = monthItems(m);
  const s = { income: 0, necessidade: 0, desejo: 0, poupanca: 0, byCat: {}, items };
  for (const it of items) {
    if (it.type === 'transfer' || it.type === 'settle') continue;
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

// Média mensal dos gastos ocasionais (movimentos que não são fixos, sem poupança) nos últimos 12 meses completos com dados.
function occAverage() {
  const cur = curYM(); let tot = 0, n = 0;
  for (let i = 1; i <= 12; i++) {
    const m = addM(cur, -i), items = monthItems(m);
    if (!items.some(it => it.src === 't' || it.src === 'c')) continue;
    n++; tot += items.filter(it => (it.src === 't' || it.src === 'c') && it.type === 'expense' && cat(it.categoryId)?.kind !== 'poupanca').reduce((a, it) => a + it.amount, 0);
  }
  return { avg: n ? tot / n : 0, months: n };
}
const occForecast = () => S.forecast.occ != null ? S.forecast.occ : occAverage().avg;
// Impacto de um gasto planeado na poupança prevista do ano em que acontece.
// Sugestão para compensar um gasto planeado: cortes nos gastos ocasionais (não fixos), começando pelos Extras.
// Usa a média mensal de cada categoria nos meses já registados. Limites: Extras até 30%, Essenciais até 10%.
function compensation(p) {
  const cur = curYM(), months = Math.max(1, diffM(cur, p.end) + 1), cost = Math.max(0, p.target - planCalc(p).spent - planCalc(p).saved);
  if (!cost || diffM(cur, p.end) < 0) return null;
  const need = cost / months, tg = travelGroup(S), hist = [];
  for (let m = firstYM(); diffM(m, cur) >= 0; m = addM(m, 1)) hist.push(m);
  const nH = Math.max(1, hist.filter(m => monthItems(m).some(i => i.src === 't' || i.src === 'c')).length), by = {};
  for (const m of hist) for (const it of monthItems(m)) {
    if ((it.src !== 't' && it.src !== 'c') || it.type !== 'expense') continue;
    const c = cat(it.categoryId); if (!c || c.kind === 'poupanca' || (tg && c.groupId === tg.id) || S.recurring.some(r => r.type === 'expense' && r.categoryId === c.id)) continue;
    by[c.id] = (by[c.id] || 0) + it.amount;
  }
  const cands = Object.entries(by).map(([id, v]) => ({ c: cat(id), avg: v / nH })).filter(x => x.avg >= 10)
    .sort((a, b) => (a.c.kind === 'desejo' ? 0 : 1) - (b.c.kind === 'desejo' ? 0 : 1) || b.avg - a.avg);
  let left = need; const cuts = [];
  for (const x of cands) {
    if (left <= 0.5) break;
    const cap = x.c.kind === 'desejo' ? 0.3 : 0.1, cut = Math.min(left, x.avg * cap);
    const pc = Math.max(5, Math.ceil(cut / x.avg * 100 / 5) * 5), eur = x.avg * pc / 100;
    cuts.push({ c: x.c, avg: x.avg, pc, eur }); left -= eur;
  }
  return { need, months, cost, cuts, left: Math.max(0, left), nH };
}
function planImpact(p) {
  const y = +p.end.slice(0, 4), was = p.off;
  p.off = false; MEMO.clear(); const withP = yearForecast(y).poupado;
  p.off = true; MEMO.clear(); const without = yearForecast(y).poupado;
  p.off = was; MEMO.clear();
  return { y, withP, without, cost: without - withP };
}
const impactLine = p => {
  if (diffM(curYM(), p.end) < 0) return '';
  const im = planImpact(p);
  if (im.cost <= 0) return `<div class="mute">Já está todo gasto: não muda a previsão de ${im.y}.</div>`;
  const pc = im.without > 0 ? ` (−${pct(im.cost / im.without * 100)})` : '';
  return `<div class="impact ${p.off ? 'off' : ''}">${p.off ? `Está fora da previsão (só a pensar). Se avançares, a poupança prevista de ${im.y} passa de <b>${fmt0(im.without)}</b> para <b>${fmt0(im.withP)}</b>${pc}.` : `Poupança prevista de ${im.y}: <b>${fmt0(im.without)}</b> sem este gasto → <b>${fmt0(im.withP)}</b> com ele${pc}.`}</div>`;
};
function plannedIn(m) {
  const cur = curYM(); if (diffM(cur, m) < 0) return [];
  return S.plans.filter(p => p.kind === 'spend' && !p.off && p.end === m).map(p => ({ p, amount: Math.max(0, p.target - planCalc(p).spent) })).filter(x => x.amount > 0);
}
// Previsão de um mês: meses passados = real; mês atual = real + o que falta dos ocasionais; meses futuros = fixos + média de ocasionais + gastos planeados.
function monthForecast(m) {
  const cur = curYM(), d = diffM(cur, m), s = summary(m);
  const occReal = s.items.filter(it => (it.src === 't' || it.src === 'c') && it.type === 'expense' && cat(it.categoryId)?.kind !== 'poupanca').reduce((a, it) => a + it.amount, 0);
  const occ = d < 0 ? 0 : Math.max(0, occForecast() - occReal);
  const planned = plannedIn(m), plannedTot = planned.reduce((a, x) => a + x.amount, 0);
  const gastos = s.consumo + occ;
  return { m, real: d < 0, current: d === 0, income: s.income, gastos, occ, planned, plannedTot, poupado: s.income - gastos - plannedTot };
}
function yearForecast(y) {
  const months = []; for (let i = 1; i <= 12; i++) months.push(monthForecast(`${y}-${pad(i)}`));
  const sum = k => months.reduce((a, x) => a + x[k], 0);
  return { months, income: sum('income'), gastos: sum('gastos'), planned: sum('plannedTot'), poupado: sum('poupado') };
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
      for (const it of monthItems(m)) if (it.type === 'expense' && ((p.categoryId && it.categoryId === p.categoryId) || it.planId === p.id || (p.tripId && it.tripId === p.tripId))) spent += it.amount;
  }
  let status, cls;
  if (saved >= p.target) { status = 'Objetivo atingido'; cls = 'pos'; }
  else if (left === 0) { status = 'Prazo terminado'; cls = 'neg'; }
  else if (diffM(cur, p.start) > 0) { status = `Começa em ${ymShort(p.start)}`; cls = 'mute'; }
  else if (projected >= p.target - 1) { status = 'Em dia'; cls = 'pos'; }
  else { status = `A este ritmo faltam ${fmt0(p.target - projected)}`; cls = 'warn'; }
  return { saved, total, left, monthly, pace, projected, started, spent, status, cls, fv, progress: p.target ? Math.min(1, saved / p.target) : 0 };
}

// Conta predefinida para movimentos sem conta escolhida.
const defAcc = () => (S.accounts.find(a => a.id === S.defaultAccount) || S.accounts.find(a => a.kind === 'ordem') || S.accounts[0])?.id || '';
function dataStart(s) { return [...s.transactions.map(t => t.date.slice(0, 7)), ...s.recurring.map(r => r.start)].sort()[0] || curYM(); }
// Mês a partir do qual há dados; não se navega para antes dele.
const firstYM = () => S.startMonth || dataStart(S);
const clampYM = m => diffM(firstYM(), m) < 0 ? firstYM() : m;
// Entradas e saídas de uma conta com data em ]from, to].
function accFlows(a, from, to, fromAt = 0) {
  const def = defAcc(); let v = 0, inv = 0;
  for (let m = from ? from.slice(0, 7) : firstYM(); diffM(m, to.slice(0, 7)) >= 0; m = addM(m, 1))
    for (const it of monthItems(m)) {
      if (it.date > to || (from && it.date < from) || (from && it.date === from && !(it.at && it.at > fromAt))) continue;
      const acc = it.accountId || def;
      if (it.type === 'settle') { if (acc === a.id) v += it.dir * it.amount; continue; }
      if (it.type === 'income') { if (acc === a.id) v += it.amount; continue; }
      if (acc === a.id) v -= (it.acctAmount ?? it.amount);
      if (it.toAccountId === a.id) { v += it.amount; inv += it.amount; }
    }
  return { v, inv };
}
// Saldo = último valor registado à mão + movimentos desde essa data.
const accValue = (a, upto) => { const lim = upto && upto < todayStr() ? upto : todayStr(), key = a.id + '|' + lim; if (MEMO.has(key)) return MEMO.get(key); MEMO.set(key, 0); let v = 0, d = '', at = 0; for (const s of a.snapshots) if (s.date <= lim && s.date >= d) { v = s.value; d = s.date; at = s.at || 0; } const res = r2(v + accFlows(a, d, lim, at).v); MEMO.set(key, res); return res; };
const accLastDate = a => a.snapshots.reduce((d, s) => s.date > d ? s.date : d, '');
const accInvested = (a, upto) => { const lim = upto && upto < todayStr() ? upto : todayStr(); return a.contributions.filter(c => c.date <= lim).reduce((x, c) => x + c.amount, 0) + accFlows(a, '', lim).inv; };
const netWorth = upto => S.accounts.reduce((x, a) => x + accValue(a, upto), 0);

/* ---------- Componentes ---------- */
// Datas sempre no formato português (dd/mm/aaaa), independentemente da língua do browser.
const fmtDate = v => { if (!v) return '—'; const [y, m, d] = v.split('-').map(Number); return `${pad(d)}/${pad(m)}/${y}`; };
const dateIn = (name, v) => `<span class="dpick"><span class="dlabel">${fmtDate(v)}</span><input type="date" name="${name}" value="${v || ''}" aria-label="Data"></span>`;
const monthIn = (name, v, opt = false) => {
  const cy = +curYM().slice(0, 4), [y, m] = v ? ymParts(v) : [cy, 0];
  const years = []; for (let i = cy - 5; i <= cy + 10; i++) years.push(i); if (!years.includes(y)) years.push(y);
  return `<span class="mpick"><select class="mm">${opt ? `<option value="" ${!v ? 'selected' : ''}>—</option>` : ''}${MESES.map((n, i) => `<option value="${i + 1}" ${m === i + 1 ? 'selected' : ''}>${n[0].toUpperCase() + n.slice(1)}</option>`).join('')}</select><select class="my">${years.sort((a, b) => a - b).map(x => `<option ${x === y ? 'selected' : ''}>${x}</option>`).join('')}</select><input type="hidden" name="${name}" value="${v || ''}"></span>`;
};
document.addEventListener('input', e => { const i = e.target; if (i.matches?.('.dpick input')) i.previousElementSibling.textContent = fmtDate(i.value); }, true);
document.addEventListener('change', e => {
  const i = e.target; if (i.matches?.('.dpick input')) i.previousElementSibling.textContent = fmtDate(i.value);
  const box = i.closest?.('.mpick'); if (box) { const mm = box.querySelector('.mm').value, yy = box.querySelector('.my').value; box.querySelector('input[type=hidden]').value = mm ? `${yy}-${pad(+mm)}` : ''; }
}, true);
document.addEventListener('click', e => { const i = e.target; if (i.matches?.('.dpick input') && i.showPicker) { try { i.showPicker(); } catch (err) { } } });

const field = (label, inner) => `<label class="f"><span>${label}</span>${inner}</label>`;
const bar = (v, max, cls = '') => `<div class="bar ${cls}${max > 0 && v > max && cls !== 'pou' ? ' over' : ''}"><i style="width:${max > 0 ? Math.min(100, v / max * 100) : 0}%"></i></div>`;
// Seletor de mês: setas mudam o ano; os meses ficam em bolinhas para saltar diretamente.
// Seletor de mês compacto: ‹ Mês Ano ▾ ›. Ao tocar no nome abre um calendário (ano + grelha de 12 meses).
let pickOpen = false, pickYear = null;
const msw = () => {
  const [y] = ymParts(vm), cur = curYM(), py = pickYear ?? y;
  const head = `<div class="mbar"><button data-act="mprev" aria-label="Mês anterior" ${vm <= firstYM() ? 'disabled' : ''}>‹</button>
    <button class="mlabel" data-act="mpick" aria-expanded="${pickOpen}"><span>${ymLabel(vm)}</span>${diffM(cur, vm) > 0 ? '<span class="tag fut">previsão</span>' : ''}<span class="caret">${pickOpen ? '▴' : '▾'}</span></button>
    <button data-act="mnext" aria-label="Mês seguinte">›</button></div>`;
  if (!pickOpen) return `<div class="msel">${head}</div>`;
  return `<div class="msel open">${head}<div class="mcal"><div class="ycal"><button data-act="pyprev" aria-label="Ano anterior" ${py <= +firstYM().slice(0, 4) ? 'disabled' : ''}>‹</button><b>${py}</b><button data-act="pynext" aria-label="Ano seguinte">›</button></div>
    <div class="mgrid">${MESES.map((n, i) => { const ym = `${py}-${pad(i + 1)}`; return `<button data-act="setm" data-m="${ym}" ${ym < firstYM() ? 'disabled' : ''} class="${ym === vm ? 'on' : ''} ${ym === cur ? 'now' : ''} ${diffM(cur, ym) > 0 ? 'futm' : ''}">${n.slice(0, 3)}</button>`; }).join('')}</div>
    ${vm !== cur ? `<button class="btn small" data-act="setm" data-m="${cur}" style="margin-top:8px">Ir para o mês atual</button>` : ''}</div></div>`;
};
const amt = (it) => `<span class="${it.type === 'income' ? 'pos' : ''}">${it.type === 'income' ? '+' : '−'}${fmt(it.amount)}</span>`;

function catSelect(name, sel, { newOpt = true, none = false } = {}) {
  let h = `<select name="${name}">`;
  if (none) h += `<option value="">— nenhuma —</option>`;
  for (const g of S.groups) {
    const cs = S.categories.filter(c => c.groupId === g.id); if (!cs.length) continue;
    h += `<optgroup label="${esc(g.name)}">` + cs.map(c => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${esc(c.name)}</option>`).join('') + '</optgroup>';
  }
  if (newOpt) h += `<option value="__new">+ Nova categoria…</option>`;
  return h + '</select>';
}
const groupSelect = (name, sel) => `<select name="${name}">${S.groups.map(g => `<option value="${g.id}" ${g.id === sel ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select>`;
const kindSelect = (name, sel) => `<select name="${name}">${Object.entries(KINDS).map(([k, v]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${v}</option>`).join('')}</select>`;
const newCatFields = () => `<div class="newcat" hidden>${field('Nome da nova categoria', '<input name="nc_name" autocomplete="off">')}<div class="f2">${field('Grupo', groupSelect('nc_group'))}${field('Tipo', kindSelect('nc_kind', 'desejo'))}</div></div>`;
function wireNewCat(f, name = 'categoryId') {
  const s = f.elements[name], box = f.querySelector('.newcat');
  const up = () => { box.hidden = s.value !== '__new'; if (!box.hidden) f.elements.nc_name.focus(); };
  s.addEventListener('change', up); box.hidden = s.value !== '__new';
}
function resolveCat(fd, name = 'categoryId') {
  if (fd[name] !== '__new') return fd[name];
  const n = (fd.nc_name || '').trim();
  if (!n) { alert('Escreve o nome da nova categoria.'); return null; }
  const c = { id: uid(), groupId: fd.nc_group, name: n, kind: fd.nc_kind, budget: null };
  S.categories.push(c); return c.id;
}
const firstCat = type => (S.categories.find(c => type === 'income' ? c.kind === 'receita' : c.kind !== 'receita') || S.categories[0])?.id || '';
function wireTypeCat(f) {
  f.querySelectorAll('input[name=type]').forEach(r => r.addEventListener('change', () => {
    if (f.elements.type.value === 'transfer') return;
    const c = cat(f.elements.categoryId.value), inc = f.elements.type.value === 'income';
    if (c && (c.kind === 'receita') !== inc) f.elements.categoryId.value = firstCat(f.elements.type.value);
  }));
}
const SPLITS = [[1, '1'], [2, '2'], [3, '3'], [4, '4']];
const splitSeg = sel => `<div class="f"><span>Dividir</span><div class="seg" style="margin:0">${SPLITS.map(([v, l]) => `<label><input type="radio" name="split" value="${v}" ${+sel === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div><div class="mute splitHint"></div></div>`;
function wireSplit(f, totalName = 'amount', label = 'A tua parte') {
  const up = () => { const n = +f.elements.split.value || 1, t = num(f.elements[totalName].value); f.querySelector('.splitHint').innerHTML = n > 1 && t ? `Total ${fmt(t)} → ${label.toLowerCase()}: <b>${fmt(t / n)}</b>` : ''; };
  f.querySelectorAll('input[name=split]').forEach(r => r.addEventListener('change', () => { localStorage.setItem('piggle.split', f.elements.split.value); up(); }));
  f.elements[totalName].addEventListener('input', up); up();
}
const lastSplit = () => +localStorage.getItem('piggle.split') || 1;
function tripSelect(sel) {
  return `<select name="tripId"><option value="">— nenhuma —</option>${S.trips.map(t => `<option value="${t.id}" ${t.id === sel ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}<option value="__new">+ Nova viagem…</option></select>`;
}
function wireTrip(f) {
  const sel = f.elements.tripId, box = f.querySelector('.newtrip'); if (!sel) return;
  sel.addEventListener('change', () => { box.hidden = sel.value !== '__new'; if (!box.hidden) f.elements.nt_name.focus(); });
}
function resolveTrip(fd) {
  if (fd.tripId !== '__new') return fd.tripId || '';
  const n = (fd.nt_name || '').trim(); if (!n) { alert('Escreve o nome da viagem.'); return null; }
  const t = { id: uid(), name: n }; S.trips.push(t); return t.id;
}
function accSelect(name, sel, optional = false) {
  return `<select name="${name}">${optional ? '<option value="">— nenhuma —</option>' : ''}${S.accounts.map(a => `<option value="${a.id}" ${a.id === sel ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select>`;
}
const accFields = d => S.accounts.length ? `<div class="f2 accrow">${field('<span class="accl">Conta</span>', accSelect('accountId', d.accountId || defAcc()))}<div class="tobox">${field('Para a conta', accSelect('toAccountId', d.toAccountId || '', true))}</div></div>` : '';
function wireAcc(f) {
  if (!f.elements.accountId) return;
  const up = () => {
    const ty = f.elements.type?.value, inc = ty === 'income', c = cat(f.elements.categoryId?.value);
    f.querySelector('.accl').textContent = inc ? 'Entra na conta' : 'Sai da conta';
    f.querySelector('.tobox').hidden = ty !== 'transfer' && (inc || !(c && c.kind === 'poupanca'));
    f.querySelectorAll('.notransfer').forEach(e => e.hidden = ty === 'transfer');
  };
  f.addEventListener('change', up); up();
}
const accPick = (fd) => ({ accountId: fd.accountId || '', toAccountId: fd.type !== 'income' && cat(fd.categoryId)?.kind === 'poupanca' ? (fd.toAccountId || '') : '' });
const typeSeg = (sel, transfer = false) => `<div class="seg">${[['expense', 'Despesa'], ['income', 'Ganho'], ...(transfer && S.accounts.length > 1 ? [['transfer', 'Transferência']] : [])].map(([v, l]) => `<label><input type="radio" name="type" value="${v}" ${sel === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>`;
const moneyIn = (name, v, big = false) => `<input name="${name}" inputmode="decimal" autocomplete="off" ${big ? 'class="big"' : ''} placeholder="0,00" value="${v === '' || v == null ? '' : String(v).replace('.', ',')}">`;

/* ---------- Modal ---------- */
function openModal({ title, body, submit, handlers = {}, extra = '', submitLabel = 'Guardar' }) {
  const m = $('#modal');
  const canDel = handlers.del && extra.includes('data-m="del"');
  extra = extra.replace(/<button[^>]*data-m="del"[^>]*>[^<]*<\/button>/g, '');   // apagar só no caixote do lixo, em cima
  m.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><div class="sh-h"><h2>${esc(title)}</h2><span class="sh-b">${canDel ? '<button type="button" class="x del" data-m="del" aria-label="Apagar" title="Apagar"><svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg></button>' : ''}<button type="button" class="x" data-close aria-label="Fechar">✕</button></span></div>
    <form id="mf" novalidate>${body}<div class="actions">${extra}${submit ? `<button class="pri" type="submit">${submitLabel}</button>` : ''}</div></form></div>`;
  m.hidden = false; document.body.classList.add('noscroll');
  const f = $('#mf');
  f.addEventListener('submit', e => { e.preventDefault(); if (!submit) return; const fd = Object.fromEntries(new FormData(f)); if (submit(fd, f) !== false) closeModal(); });
  m.querySelector('.sheet').addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (b && handlers[b.dataset.m]) { e.preventDefault(); handlers[b.dataset.m](b, f); } });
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
      ? (d <= 0 ? `<span class="pos">Objetivo de poupança atingido</span>` : `Faltam ${fmt0(d)} para os ${R[k]}%`)
      : (d >= 0 ? `Ainda podes gastar <b>${fmt0(d)}</b>` : `<span class="neg">Excedeste ${fmt0(-d)}</span>`);
    return `<div class="rule"><div class="hd"><b>${KINDS_PL[k]}</b><span>${fmt0(val)} de ${fmt0(t)} · ${pct(s.income ? val / s.income * 100 : 0)}/${R[k]}%</span></div>${bar(Math.max(0, val), t, cls)}<div class="mute">${msg}</div></div>`;
  };
  const cats = S.categories.filter(c => c.kind !== 'receita' && c.kind !== 'poupanca' && ((s.byCat[c.id] || 0) > 0 || c.budget > 0)).sort((a, b) => (s.byCat[b.id] || 0) - (s.byCat[a.id] || 0));
  const plans = S.plans.slice(0, 4);
  const nw = netWorth();
  const pend = diffM(vm, curYM()) >= 0 ? s.items.filter(it => it.pending) : [];
  return `${msw()}
  <div class="card hero"><h3>Poupado em ${MESES[+vm.slice(5) - 1]}</h3>
    <div class="big ${s.poupado >= 0 ? 'pos' : 'neg'}">${fmt(s.poupado)}</div>
    <div class="mute">${pct(s.taxa)} do que ganhaste${s.poupanca ? ` · ${fmt0(s.poupanca)} já transferidos/investidos` : ''}</div>
    <div class="grid2"><div class="stat"><small>Ganho</small><b>${fmt(s.income)}</b></div><div class="stat"><small>Gastos</small><b>${fmt(s.consumo)}</b></div></div>
  </div>
  ${(() => { const pm = addM(curYM(), -1), day = +todayStr().slice(8); return day <= 7 && vm === curYM() && !S.extratoMonths[pm] && diffM(firstYM(), pm) >= 0 ? `<div class="card remind"><b>Novo mês!</b> Cola o extrato de ${MESES[+pm.slice(5) - 1]}, confirma os fixos e acerta contas com ${esc(partner())}.<button class="btn pri wide" data-act="extrato">Abrir Extrato</button></div>` : ''; })()}
  ${S.pendingDups.length || pend.length ? `<div class="card"><h3 style="font-weight:700;color:var(--warn)">Por confirmar</h3>
  ${S.pendingDups.length ? `<div class="sec-h" style="font-size:15px;margin:6px 0 2px">Possíveis repetidos (${S.pendingDups.length})</div><div class="mute">Cada par mostra o movimento novo do extrato e o que já estava registado. Escolhe o que fica.</div>${S.pendingDups.map(dupCard).join('')}` : ''}
  ${pend.length ? `<div class="sec-h" style="font-size:15px;margin:12px 0 2px">Fixos com valor estimado (${pend.length})</div>` : ''}${!pend.length ? '' : `<div class="mute">Se o valor estimado estiver certo, carrega em ✓. Se não, toca no nome e escreve o real.</div>`}${pend.map(it => `<div class="pendrow"><button class="row" data-act="item" data-id="${it.id}"><div class="l"><div>${esc(it.note)}</div><div class="mute sub">${esc(catName(it.categoryId))}</div></div><div class="r">${amt(it)}<div class="rtag"><span class="tag fut">estimado</span></div></div></button><button class="btn small pri okbtn" data-act="qconfirm" data-id="${it.id}" aria-label="Confirmar ${esc(it.note)}">✓</button></div>`).join('')}
  ${pend.length > 1 ? `<button class="btn wide" data-act="qconfirm-all" data-m="${vm}">✓ Confirmar todos</button>` : ''}</div>` : ''}
  <div class="card"><h3>Regra ${R.necessidade}/${R.desejo}/${R.poupanca}<button class="btn small" data-act="tab" data-v="settings" data-open="rules">Ajustar</button></h3>
    ${s.income ? ruleRow('necessidade', 'nec') + ruleRow('desejo', 'des') + ruleRow('poupanca', 'pou') : '<div class="mute">Ainda não há ganhos neste mês. Adiciona o teu salário em Definições › Despesas fixas.</div>'}
  </div>
  ${cats.length ? `<div class="card"><h3>Gastos por categoria</h3><div class="mute">Tudo o que gastaste este mês, do maior para o menor. As categorias com limite mensal mostram quanto ainda podes gastar.</div>${cats.map(c => { const v = s.byCat[c.id] || 0;
    if (!c.budget) return `<div class="kv"><span>${esc(c.name)}<span class="kind ${c.kind}">${KINDS[c.kind]}</span></span><b>${fmt0(v)}</b></div>`;
    const d = c.budget - v; return `<div class="rule"><div class="hd"><b>${esc(c.name)}</b><span>${fmt0(v)} de ${fmt0(c.budget)}</span></div>${bar(v, c.budget)}<div class="mute">${d >= 0 ? `Ainda podes gastar ${fmt0(d)}` : `<span class="neg">Passaste ${fmt0(-d)} do limite</span>`}</div></div>`; }).join('')}</div>` : ''}
  <div class="card"><h3>Ano ${y}${ys.future ? '<span class="tag fut">previsão</span>' : ''}</h3>
    <div class="grid2"><div class="stat"><small>Poupado ${ys.future ? 'previsto' : 'até agora'}</small><b class="${ys.poupado >= 0 ? 'pos' : 'neg'}">${fmt0(ys.poupado)}</b></div>
    <div class="stat"><small>Média por mês</small><b>${fmt0(ys.avg)}</b></div>
    <div class="stat"><small>Ganho</small><b>${fmt0(ys.income)}</b></div><div class="stat"><small>Gastos</small><b>${fmt0(ys.consumo)}</b></div></div>
    <div class="sum mute">${ys.months} ${ys.months === 1 ? 'mês' : 'meses'} contabilizados${ys.income ? ` · taxa de poupança ${pct(ys.poupado / ys.income * 100)}` : ''}</div>
    ${(() => { const yf = yearForecast(y); return `<button class="row" data-act="annual" data-y="${y}" style="border-top:1px solid var(--line);margin-top:8px"><div class="l"><div>Previsão para o ano todo</div><div class="mute">fixos + média dos ocasionais${yf.planned ? ` + ${fmt0(yf.planned)} planeados` : ''}</div></div><div class="r ${yf.poupado >= 0 ? 'pos' : 'neg'}">${fmt0(yf.poupado)} ›</div></button>`; })()}
  </div>
  <div class="card"><h3>Plan<button class="btn small" data-act="tab" data-v="plans">Ver todos</button></h3>
    ${plans.length ? plans.map(p => { const c = planCalc(p); return `<button class="row" data-act="plan" data-id="${p.id}"><div class="l"><div><b>${esc(p.name)}</b></div>${bar(c.saved, p.target, 'pou')}<div class="mute">${p.kind === 'spend' ? `Gasto planeado · ${fmt0(p.target)} em ${ymShort(p.end)}` : `${fmt0(c.saved)} de ${fmt0(p.target)} · <span class="${c.cls}">${c.status}</span>`}</div></div><div class="r">${c.monthly ? `${fmt0(c.monthly)}<div class="mute">/mês</div>` : ''}</div></button>`; }).join('') : '<div class="mute">Ainda não tens goals.</div>'}
  </div>
  <div class="card"><h3>Total<button class="btn small" data-act="tab" data-v="wealth">Detalhe</button></h3><div class="big" style="font-size:28px;font-weight:700">${fmt0(nw)}</div><div class="mute">${S.accounts.length} contas</div></div>`;
}

let movMode = 'mes';
function vMov() {
  const seg = `<div class="seg">${[['mes', 'Por mês'], ['trips', 'Viagens']].map(([v, l]) => `<label><input type="radio" name="mmode" value="${v}" ${movMode === v ? 'checked' : ''} data-act="mmode"><span>${l}</span></label>`).join('')}</div>`;
  return vMovMonth();
}
const tripItems = id => S.transactions.filter(t => t.tripId === id && t.type === 'expense');
function vTrips() {
  let h = `<div class="mute" style="margin:0 4px 6px">Uma viagem junta gastos de várias categorias e meses.</div>`;
  const rows = S.trips.map(t => { const its = tripItems(t.id); const tot = its.reduce((a, x) => a + x.amount, 0); const ds = its.map(x => x.date).sort(); return { t, its, tot, from: ds[0], to: ds.at(-1) }; }).sort((a, b) => (b.to || '').localeCompare(a.to || ''));
  h += rows.map(r => `<button class="card row" style="padding:14px 16px" data-act="trip" data-id="${r.t.id}"><div class="l"><div><b>${esc(r.t.name)}</b></div><div class="mute">${r.its.length} ${r.its.length === 1 ? 'gasto' : 'gastos'}${r.from ? ` · ${ymShort(r.from.slice(0, 7))}${r.to.slice(0, 7) !== r.from.slice(0, 7) ? ` → ${ymShort(r.to.slice(0, 7))}` : ''}` : ''}</div></div><div class="r">${fmt(r.tot)}</div></button>`).join('') || '<div class="empty">Ainda não tens viagens.</div>';
  return h + `<button class="btn wide" data-act="new-trip">+ Nova viagem</button>`;
}
function openCatDetail(id) {
  const c = cat(id); if (!c) return;
  const its = S.transactions.filter(t => t.categoryId === id && t.type === 'expense').sort((a, b) => b.date.localeCompare(a.date)), tot = its.reduce((a, x) => a + x.amount, 0);
  const byMonth = {}; for (const x of its) { const m = x.date.slice(0, 7); byMonth[m] = (byMonth[m] || 0) + x.amount; }
  openModal({ title: c.name, body: `<div class="gbig">${fmt(tot)}</div><div class="mute">a tua parte${its.some(x => x.split > 1) ? `, de ${fmt(its.reduce((a, x) => a + (x.total ?? x.amount), 0))} no total` : ''}</div>
    ${Object.keys(byMonth).length > 1 ? `<div class="card"><h3>Por mês</h3>${Object.entries(byMonth).sort().map(([m, v]) => `<div class="kv"><span style="text-transform:capitalize">${ymLabel(m)}</span><b>${fmt(v)}</b></div>`).join('')}</div>` : ''}
    <div class="card"><h3>Gastos</h3>${its.map(x => `<div class="kv"><span>${dateLabel(x.date)} · ${esc(x.note || c.name)}</span><b>${fmt(x.amount)}</b></div>`).join('') || '<div class="mute">Sem gastos.</div>'}</div>`,
    extra: `<button type="button" data-m="edit">Editar categoria</button>`, handlers: { edit() { openCat(id); } } });
}
function openTrip(id) {
  const t = S.trips.find(x => x.id === id); if (!t) return;
  const its = tripItems(t.id).sort((a, b) => b.date.localeCompare(a.date)), tot = its.reduce((a, x) => a + x.amount, 0);
  const byCat = {}, byMonth = {};
  for (const x of its) { byCat[x.categoryId] = (byCat[x.categoryId] || 0) + x.amount; const m = x.date.slice(0, 7); byMonth[m] = (byMonth[m] || 0) + x.amount; }
  const body = `<div class="gbig">${fmt(tot)}</div><div class="mute">a tua parte${its.some(x => x.split > 1) ? `, de ${fmt(its.reduce((a, x) => a + (x.total ?? x.amount), 0))} no total` : ''}</div>
    <div class="card"><h3>Por categoria</h3>${Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([c, v]) => `<div class="kv"><span>${esc(catName(c))}</span><b>${fmt(v)}</b></div>`).join('') || '<div class="mute">Sem gastos.</div>'}</div>
    ${Object.keys(byMonth).length > 1 ? `<div class="card"><h3>Por mês</h3>${Object.entries(byMonth).sort().map(([m, v]) => `<div class="kv"><span style="text-transform:capitalize">${ymLabel(m)}</span><b>${fmt(v)}</b></div>`).join('')}</div>` : ''}
    <div class="card"><h3>Gastos</h3>${its.map(x => `<div class="kv"><span>${dateLabel(x.date)} · ${esc(x.note || catName(x.categoryId))}</span><b>${fmt(x.amount)}</b></div>`).join('') || '<div class="mute">Sem gastos.</div>'}</div>
    ${field('Nome da viagem', `<input name="name" value="${esc(t.name)}">`)}`;
  openModal({
    title: t.name, body, submitLabel: 'Guardar nome',
    extra: '<button type="button" class="danger" data-m="del">Apagar viagem</button>',
    handlers: { del() { if (confirm('Apagar a viagem? Os gastos ficam, só deixam de estar agrupados.')) { S.trips = S.trips.filter(x => x !== t); S.transactions.forEach(x => { if (x.tripId === t.id) x.tripId = ''; }); S.plans.forEach(p => { if (p.tripId === t.id) p.tripId = ''; }); closeModal(); commit(); } } },
    submit(fd) { if (!fd.name.trim()) { alert('Dá um nome à viagem.'); return false; } t.name = fd.name.trim(); commit(); }
  });
}
/* ---------- Adicionar vários (colar uma lista) ---------- */
const norm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
// Palavras conhecidas → nome de categoria (usadas só quando a app ainda não aprendeu nada para essa palavra).
const SYN = {
  casa: 'Renda', renda: 'Renda', luz: 'Luz/água/gás', agua: 'Luz/água/gás', gas: 'Luz/água/gás', eletricidade: 'Luz/água/gás', edp: 'Luz/água/gás',
  meo: 'Internet', nos: 'Internet', internet: 'Internet',
  gasolina: ['Combustível', 'Gasolina'], gasoleo: ['Combustível', 'Gasolina'], combustivel: ['Combustível', 'Gasolina'], galp: ['Combustível', 'Gasolina'], bp: ['Combustível', 'Gasolina'], repsol: ['Combustível', 'Gasolina'], prio: ['Combustível', 'Gasolina'], cepsa: ['Combustível', 'Gasolina'], via: ['Portagens'], verde: ['Portagens'],
  continente: ['Compras', 'Supermercado'], pingo: ['Compras', 'Supermercado'], auchan: ['Compras', 'Supermercado'], intermarche: ['Compras', 'Supermercado'], solinca: ['Ginásio'], fitness: ['Ginásio'], anthropic: ['Claude', 'Software'], vodafone: ['Vodafone', 'Internet'], lidl: 'Compras', aldi: 'Compras', mercadona: 'Compras', minipreco: 'Compras',  chinoca: 'Compras', supermercado: 'Compras', compras: 'Compras',
  jantar: 'Go out', almoco: 'Go out', restaurante: 'Go out', saida: 'Go out', bar: 'Go out', copos: 'Go out',
  cafe: 'Café', farmacia: 'Farmácia', ginasio: 'Ginásio', propinas: 'Doutoramento', livro: 'Livros', livros: 'Livros',
  alojamento: 'Viagens', hotel: 'Viagens', airbnb: 'Viagens', voo: 'Viagens', voos: 'Viagens', booking: 'Viagens', viagem: 'Viagens',
};
// Lojas e serviços comuns em Portugal → nomes de categoria possíveis (usa a primeira que existir).
const GO = ['Go out', 'Refeições fora', 'Restaurantes'], SUP = ['Compras', 'Supermercado'], FUEL = ['Gasolina', 'Combustível'];
Object.assign(SYN, {
  mercadona: SUP, lidl: SUP, aldi: SUP, minipreco: SUP, intermarche: SUP, spar: SUP, froiz: SUP, recheio: SUP, makro: SUP, celeiro: SUP, continente: SUP, pingo: SUP, auchan: SUP,
  galp: FUEL, repsol: FUEL, cepsa: FUEL, prio: FUEL, bp: FUEL, shell: FUEL, alves: FUEL,
  via: ['Portagens'], brisa: ['Portagens'], ascendi: ['Portagens'], portagem: ['Portagens'], estacionamento: ['Portagens', 'Carro'], parque: ['Portagens', 'Carro'],
  uber: ['Transportes públicos', 'Transporte'], bolt: ['Transportes públicos', 'Transporte'], cp: ['Transportes públicos'], comboios: ['Transportes públicos'], metro: ['Transportes públicos'], smtuc: ['Transportes públicos'], carris: ['Transportes públicos'], flixbus: ['Transportes públicos', 'Viagem'],
  glovo: GO, eats: GO, mcdonalds: GO, burger: GO, pizza: GO, sushi: GO, restaurante: GO, tasca: GO, cervejaria: GO, pastelaria: ['Café', ...GO], padaria: ['Café', ...SUP], cafe: ['Café', ...GO], starbucks: ['Café', ...GO], telepizza: GO, moinho: GO,
  farmacia: ['Farmácia'], wells: ['Farmácia'], clinica: ['Consultas'], hospital: ['Consultas'], cuf: ['Consultas'], luz: ['Luz/água/gás'],
  netflix: ['Streaming', 'Subscrições'], spotify: ['Streaming', 'Subscrições'], hbo: ['Streaming'], disney: ['Streaming'], apple: ['Software', 'Subscrições'], google: ['Software', 'Subscrições'], icloud: ['Software'],
  ryanair: ['Viagem', 'Viagens'], easyjet: ['Viagem', 'Viagens'], tap: ['Viagem', 'Viagens'], vueling: ['Viagem', 'Viagens'], booking: ['Viagem', 'Viagens'], airbnb: ['Viagem', 'Viagens'], hotel: ['Viagem', 'Viagens'],
  vodafone: ['Vodafone', 'Internet'], meo: ['Internet', 'Vodafone'], nos: ['Internet', 'Vodafone'], nowo: ['Internet'], digi: ['Internet'],
  comissao: ['Comissões', 'Outros'], selo: ['Comissões', 'Outros'],
});
const catByName = n => [].concat(n).map(x => S.categories.find(c => norm(c.name) === norm(x))).find(Boolean);
function parseLines(text, sepSums) {
  const out = [];
  for (const raw of text.split(/\n/)) {
    let line = raw.trim(); if (!line) continue;
    let date = null;
    const dm = line.match(/^(\d{1,2})[\/.-](\d{1,2})(?:[\/.-](\d{2,4}))?\s+/);
    if (dm) { const y = dm[3] ? (dm[3].length === 2 ? '20' + dm[3] : dm[3]) : null; date = { d: +dm[1], m: +dm[2], y }; line = line.slice(dm[0].length); }
    const first = line.search(/\d/);
    if (first < 0) continue;
    const name = line.slice(0, first).replace(/[:\-–=]+\s*$/, '').trim() || 'Sem nome';
    const nums = (line.slice(first).match(/\d+(?:[.,]\d{1,2})?/g) || []).map(v => num(v)).filter(v => v > 0);
    if (!nums.length) continue;
    if (sepSums) nums.forEach(v => out.push({ name, total: v, date }));
    else out.push({ name, total: r2(nums.reduce((a, v) => a + v, 0)), date, parts: nums.length });
  }
  return out;
}
// Decide o destino de uma linha: confirmar um fixo, ou uma categoria (e viagem).
function guessDest(name, m) {
  const n = norm(name), words = n.split(' ');
  const recs = S.recurring.filter(r => r.type === 'expense' && r.start <= m && (!r.end || r.end >= m) && !r.offMonths.includes(+m.slice(5)));
  const tg = travelGroup(S), trip = tg && S.categories.find(c => c.groupId === tg.id && words.some(w => w.length >= 3 && norm(c.name).split(' ').some(x => x.startsWith(w))));
  const learned = S.aliases[n] || S.aliases[words[0]];
  if (learned) {
    if (learned.dest.startsWith('rec:') && S.recurring.some(r => 'rec:' + r.id === learned.dest)) return { dest: learned.dest, tripId: learned.tripId || trip?.id || '' };
    if (learned.dest.startsWith('cat:') && cat(learned.dest.slice(4))) return { dest: learned.dest, tripId: learned.tripId || trip?.id || '' };
  }
  const rec = recs.find(r => { const rn = norm(r.name); return rn === n || words.some(w => w.length >= 3 && rn.split(' ').includes(w)); });
  if (rec && !trip) return { dest: 'rec:' + rec.id, tripId: '' };
  if (trip) return { dest: 'cat:' + trip.id, tripId: '' };
  let c = null;
  for (const w of words) { if (SYN[w] && catByName(SYN[w])) { c = catByName(SYN[w]); break; } }
  if (!c) c = S.categories.find(x => x.kind !== 'receita' && words.some(w => w.length >= 3 && norm(x.name).split(' ').includes(w)));
  if (c) {
    const inCat = recs.filter(r => r.categoryId === c.id);
    if (inCat.length === 1) return { dest: 'rec:' + inCat[0].id, tripId: '' };
    return { dest: 'cat:' + c.id, tripId: '' };
  }
  return { dest: '', tripId: '' };
}
function destSelect(i, sel, m) {
  const recs = S.recurring.filter(r => r.type === 'expense');
  let h = `<select name="dest${i}"><option value="">— escolhe —</option>`;
  if (recs.length) h += `<optgroup label="Confirmar valor de um fixo">${recs.map(r => `<option value="rec:${r.id}" ${sel === 'rec:' + r.id ? 'selected' : ''}>Fixo: ${esc(r.name)}</option>`).join('')}</optgroup>`;
  for (const g of S.groups) {
    const cs = S.categories.filter(c => c.groupId === g.id && c.kind !== 'receita'); if (!cs.length) continue;
    h += `<optgroup label="${esc(g.name)}">${cs.map(c => `<option value="cat:${c.id}" ${sel === 'cat:' + c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</optgroup>`;
  }
  return h + '</select>';
}
function openBulk() {
  const defDate = vm === curYM() ? todayStr() : `${vm}-15`;
  const body = `<div class="mute">Cola uma lista, uma coisa por linha. Ex.: <i>jantar douro 63+75</i>, <i>gasolina 65,37</i>, <i>Casa 800</i>. Se a linha começar por uma data (15/11), é usada essa data.</div>
    ${field('Lista', '<textarea name="text" rows="8" placeholder="continente 78+14+45\ngas 54,27\nvodafone 44,48"></textarea>')}
    <div class="f2">${field('Data dos movimentos', dateIn('date', defDate))}<label class="f"><span>Somas (63+75)</span><select name="sep"><option value="1">Um movimento por valor</option><option value="0">Juntar num só</option></select></label></div>
    ${splitSeg(lastSplit())}
    ${S.accounts.length ? field('Conta de onde sai o dinheiro', accSelect('bulkAcc', defAcc())) : ''}
    <button type="button" class="btn pri wide" data-m="read">Ler lista</button>
    <div id="bulkPrev"></div>`;
  let rows = [];
  const f = openModal({
    title: 'Lista', body, submitLabel: 'Adicionar todos',
    handlers: {
      read(b, f) {
        const date = f.elements.date.value || defDate, m = date.slice(0, 7);
        rows = parseLines(f.elements.text.value, f.elements.sep.value === '1').map(r => {
          const d = r.date ? `${r.date.y || date.slice(0, 4)}-${pad(r.date.m)}-${pad(r.date.d)}` : date;
          return { ...r, date: d, ...guessDest(r.name, d.slice(0, 7)) };
        });
        const split = +f.elements.split.value || 1;
        $('#bulkPrev').innerHTML = rows.length ? `<div class="sec-h" style="margin-top:14px">Confirma antes de adicionar</div>` + rows.map((r, i) => `
          <div class="card bulkrow"><label class="bk"><input type="checkbox" name="on${i}" checked><b>${esc(r.name)}</b> <span class="mute">${dateLabel(r.date)}</span></label>
            <div class="f2"><label class="f"><span>Total (€)</span>${moneyIn('v' + i, r.total)}</label><label class="f"><span>Dividir</span><select name="sp${i}">${SPLITS.map(([v, l]) => `<option value="${v}" ${v === split ? 'selected' : ''}>${l}</option>`).join('')}</select></label></div>
            ${field('Onde fica', destSelect(i, r.dest, r.date.slice(0, 7)))}
          </div>`).join('') : '<div class="empty">Não encontrei linhas com valores.</div>';
      }
    },
    submit(fd) {
      if (!rows.length) { alert('Primeiro carrega em "Ler lista".'); return false; }
      const missing = rows.findIndex((r, i) => fd['on' + i] && !fd['dest' + i]);
      if (missing >= 0) { alert(`Escolhe onde fica "${rows[missing].name}".`); return false; }
      let nTx = 0, nRec = 0;
      rows.forEach((r, i) => {
        if (!fd['on' + i]) return;
        const total = r2(num(fd['v' + i])), split = +fd['sp' + i] || 1, dest = fd['dest' + i], tripId = fd['tr' + i] || '';
        if (!(total > 0)) return;
        if (dest.startsWith('rec:')) {
          const rec = S.recurring.find(x => 'rec:' + x.id === dest), m = r.date.slice(0, 7);
          rec.actuals[m] = r2(total / split * (rec.split || 1)); rec.skips = rec.skips.filter(x => x !== m); nRec++;
        } else {
          S.transactions.push({ id: uid(), type: 'expense', accountId: fd.bulkAcc || '', toAccountId: '', total, split, amount: r2(total / split), categoryId: dest.slice(4), date: r.date, note: r.name.charAt(0).toUpperCase() + r.name.slice(1), planId: '', tripId }); nTx++;
        }
        const key = norm(r.name);
        S.aliases[key] = { dest, tripId };
        const w0 = key.split(' ')[0]; if (w0 && w0.length >= 3 && !tripId) S.aliases[w0] = { dest, tripId: '' };
      });
      vm = rows[0].date.slice(0, 7); commit();
      alert(`Adicionados ${nTx} movimentos${nRec ? ` e confirmados ${nRec} valores de fixos` : ''}.`);
    }
  });
  f.querySelectorAll('input[name=split]').forEach(r => r.addEventListener('change', () => localStorage.setItem('piggle.split', r.value)));
}

/* ---------- Extrato: colar o extrato do banco (ou uma lista) ---------- */
const PT_MON = { jan: 1, fev: 2, mar: 3, abr: 4, mai: 5, jun: 6, jul: 7, ago: 8, set: 9, out: 10, nov: 11, dez: 12 };
// Data no início de uma linha de extrato: 2026-12-10, 10-12-2026, 10/12/2026, 10.12.26 ou "10 dez 2026".
const STMT_DATE = /^(?:(\d{4})-(\d{2})-(\d{2})|(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})|(\d{1,2})\s+(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-zç]*\.?(?:\s+(\d{4}))?)(?=\s|$)/i;
function readStmtDate(s) {
  const m = s.match(STMT_DATE); if (!m) return null;
  let y, mo, d;
  if (m[1]) { y = +m[1]; mo = +m[2]; d = +m[3]; }
  else if (m[4]) { d = +m[4]; mo = +m[5]; y = m[6].length === 2 ? 2000 + +m[6] : +m[6]; }
  else { d = +m[7]; mo = PT_MON[m[8].toLowerCase().slice(0, 3)]; y = m[9] ? +m[9] : +curYM().slice(0, 4); }
  if (!(mo >= 1 && mo <= 12 && d >= 1 && d <= 31)) return null;
  return { iso: `${y}-${pad(mo)}-${pad(d)}`, len: m[0].length };
}
// Valores em formato português: -1.234,56 € / 45,30 / +1 520,39
const AMT_RE = /(^|\s)([-−+]?)\s?(\d{1,3}(?:[. ]\d{3})+,\d{2}|\d+,\d{2}|\d+\.\d{2})(?=\s|€|$)/g;
const eurNum = v => parseFloat(v.replace(/[. ](?=\d{3}(?:\D|$))/g, '').replace(',', '.'));
// Descrição mais legível: tira palavras técnicas do banco e números de cartão, e põe em maiúsculas/minúsculas.
const BANK_WORDS = /\b(compra|compras|pagamento|pag|trf|transf|transferencia|transferência|dd|deb|debito|débito|credito|crédito|mov|movimento|tpa|ref|eur|saldo|montante|data|valor)\b\.?/gi;
function cleanDesc(t) {
  const c = t.replace(/€/g, ' ').replace(BANK_WORDS, ' ').replace(/\b\d{4,}\b/g, ' ').replace(/[*#]+/g, ' ').replace(/\s+/g, ' ').trim();
  return c.toLowerCase().replace(/(^|\s)(\p{L})/gu, (m, sp, ch) => sp + ch.toUpperCase());
}
const isStatement = text => text.split(/\n/).some(l => readStmtDate(l.trim()));
function parseStatement(text) {
  const recs = []; let cur = null;
  for (const raw of text.split(/\n/)) {
    const l = raw.replace(/\t/g, ' ').trim(); if (!l) continue;
    const d = readStmtDate(l);
    if (d) { cur = { date: d.iso, text: l.slice(d.len) }; recs.push(cur); } else if (cur) cur.text += ' ' + l;
  }
  const out = [];
  recs.forEach((r, idx) => {
    let t = ' ' + r.text.replace(/\s(?:\d{4}-\d{2}-\d{2}|\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4})(?=\s|$)/g, ' ') + ' ';
    const amts = [];
    t = t.replace(AMT_RE, (all, sp, sign, val) => { amts.push((/[-−]/.test(sign) ? -1 : 1) * eurNum(val)); return ' '; });
    if (!amts.length) return;
    const value = amts[0], saldo = amts.length > 1 ? amts[amts.length - 1] : null;
    const desc = cleanDesc(t);
    out.push({ date: r.date, desc: desc || 'Movimento', total: r2(Math.abs(value)), type: value < 0 ? 'expense' : 'income', saldo, order: idx });
  });
  return out;
}
/* Extrato do Santander (cópia do PDF): descrições "dd-mm dd-mm TEXTO" seguidas e os valores (montante saldo) à parte.
   A ordem certa dos valores reconstrói-se pelo saldo: saldo = saldo anterior + montante. */
const isSantander = text => (text.match(/(^|\s)\d{2}-\d{2}\s+\d{2}-\d{2}\s/g) || []).length >= 2;
const PAIR_END = /(-?\d{1,3}(?:\.\d{3})*,\d{2})\s+(-?\d{1,3}(?:\.\d{3})*,\d{2})\s*$/;
const CITIES = ['coimbra', 'lisboa', 'porto', 'braga', 'faro', 'aveiro', 'leiria', 'setubal', 'viseu', 'funchal', 'amadora', 'sintra', 'cascais', 'oeiras', 'almada', 'matosinhos', 'gaia', 'guimaraes', 'evora', 'loures', 'odivelas', 'maia', 'gondomar', 'barreiro', 'seixal', 'figueira', 'condeixa', 'mealhada', 'cantanhede', 'portugal', 'pt', 'ireland', 'irlanda', 'dublin', 'luxembourg', 'madrid', 'barcelona'];
function nmClean(x) {
  let s = ' ' + x + ' ';
  s = s.replace(/[-,]\s*-?[A-Z]?\d{5,}[A-Z0-9]*/gi, ' ').replace(/\bNIF\s*\d+/gi, ' ').replace(/\b(LDA|S\.?A)\b\.?/gi, ' ')
    .replace(/[*]/g, ' ').replace(/\b[A-Z]\d{3,}\b/gi, ' ').replace(/\b\d{4,}\b/g, ' ').replace(/[,;]+/g, ' ').replace(/\s-\s|\s-|-\s/g, ' ');
  let w = s.replace(/\s+/g, ' ').trim().split(' ').filter((t, i, a) => t && t.toLowerCase() !== (a[i - 1] || '').toLowerCase());
  const nc = w.filter(t => !CITIES.includes(norm(t))); if (nc.length) w = nc;
  return w.join(' ').toLowerCase().replace(/(^|\s)(\p{L})/gu, (m, sp, ch) => sp + ch.toUpperCase());
}
function cleanSant(raw) {
  const r = raw.replace(/\s+/g, ' ').trim(); let m;
  if ((m = r.match(/^TRF[^/]*?\bP\/\s*(.+)$/i))) return 'Transf. para ' + nmClean(m[1]);
  if ((m = r.match(/^TRF.*?\bDE\s+(.+)$/i))) return 'Transf. de ' + nmClean(m[1]);
  if ((m = r.match(/^D[ÉE]BITO DIRETO[- ]*(.+)$/i))) return nmClean(m[1]);
  if ((m = r.match(/^PAG(?:AMENTO)?\.? SERVI[CÇ]OS.*?\b(\d{5})-/i))) return 'Pag. serviços ' + m[1];
  if (/^COMISS/i.test(r)) return 'Comissão bancária';
  if (/^IMP\.?\s*SELO/i.test(r)) return 'Imposto do selo';
  if ((m = r.match(/^REFOR[CÇ]O\s+(\w+)/i))) return 'Reforço ' + m[1].toUpperCase();
  if ((m = r.match(/^COMPRA(?: ESTRANG)?\s*\*?\d*\s*(.+)$/i))) return nmClean(m[1]);
  return nmClean(r);
}
function parseSantander(text) {
  const cy = +curYM().slice(0, 4), cm = +curYM().slice(5), recs = [], pairs = [];
  for (const line of text.split(/\n/)) {
    const starts = [...line.matchAll(/(?:^|\s)(\d{2})-(\d{2})\s+\d{2}-\d{2}\s+/g)];
    if (!starts.length) { const pm = line.match(/^\s*(-?\d{1,3}(?:\.\d{3})*,\d{2})\s+(-?\d{1,3}(?:\.\d{3})*,\d{2})\s*$/); if (pm) pairs.push({ amount: eurNum(pm[1]), saldo: eurNum(pm[2]), anchor: null }); continue; }
    starts.forEach((m, k) => {
      const s = m.index + m[0].length, e = k + 1 < starts.length ? starts[k + 1].index : line.length;
      let desc = line.slice(s, e); const pm = desc.match(PAIR_END);
      if (pm) { pairs.push({ amount: eurNum(pm[1]), saldo: eurNum(pm[2]), anchor: recs.length }); desc = desc.slice(0, pm.index); }
      const d = +m[1], mo = +m[2];
      recs.push({ date: `${mo > cm ? cy - 1 : cy}-${pad(mo)}-${pad(d)}`, raw: desc.trim() });
    });
  }
  if (!pairs.length) return [];
  // Ordem cronológica pelos saldos
  const near = (a, b) => Math.abs(a - b) < 0.005;
  let chain = [pairs.find(p => !pairs.some(q => q !== p && near(q.saldo, p.saldo - p.amount))) || pairs[0]];
  const used = new Set(chain);
  while (chain.length < pairs.length) { const cur = chain.at(-1), nx = pairs.find(q => !used.has(q) && near(q.saldo - q.amount, cur.saldo)); if (!nx) break; chain.push(nx); used.add(nx); }
  if (chain.length < pairs.length) chain = pairs;
  // Alinhar valores com descrições: desfasamento mais frequente entre os valores que vinham na ponta de uma linha
  const votes = {}; chain.forEach((p, i) => { if (p.anchor != null) votes[i - p.anchor] = (votes[i - p.anchor] || 0) + 1; });
  const best = Object.entries(votes).sort((a, b) => b[1] - a[1])[0];
  const off = best ? +best[0] : Math.max(0, chain.length - recs.length);
  return chain.map((p, i) => {
    const rec = recs[i - off];
    return { date: rec ? rec.date : (recs[0]?.date || todayStr()), desc: rec ? cleanSant(rec.raw) : 'Sem descrição (confirma no banco)', total: r2(Math.abs(p.amount)), type: p.amount < 0 ? 'expense' : 'income', saldo: p.saldo, order: chain.length - i };
  });
}
// Linhas tipo Keep (sem data): "continente 78+14+45" → um movimento por valor.
function parseKeep(text, date) {
  return parseLines(text, true).map(r => ({ date: r.date ? `${r.date.y || date.slice(0, 4)}-${pad(r.date.m)}-${pad(r.date.d)}` : date, desc: r.name.charAt(0).toUpperCase() + r.name.slice(1), total: r.total, type: 'expense', saldo: null }));
}
// Destino sugerido: fixo (para confirmar o valor) ou categoria. Também para ganhos.
function guessRow(desc, type, m) {
  const n = norm(desc), words = n.split(' ').filter(w => w.length >= 3 && !/^\d+$/.test(w));
  const learned = S.aliases[n] || words.map(w => S.aliases[w]).find(Boolean);
  if (learned && (learned.dest === 'xfer' || learned.dest === 'settle')) return { dest: learned.dest, scope: 'pessoal', acc2: learned.acc2 || '' };
  const pn = norm(partner()).split(' ')[0];
  if (pn && /^transf/.test(n) && words.includes(pn)) return { dest: 'settle', scope: 'pessoal' };
  if (learned && ((learned.dest.startsWith('rec:') && S.recurring.some(r => 'rec:' + r.id === learned.dest)) || (learned.dest.startsWith('cat:') && cat(learned.dest.slice(4)))))
    return { dest: learned.dest, scope: learned.scope || 'pessoal' };
  if (type === 'income') {
    const recs = S.recurring.filter(r => r.type === 'income' && r.start <= m && (!r.end || r.end >= m));
    const rec = recs.find(r => words.some(w => norm(r.name).split(' ').includes(w)));
    if (rec) return { dest: 'rec:' + rec.id, scope: 'pessoal' };
    const c = S.categories.find(x => x.kind === 'receita' && words.some(w => norm(x.name).split(' ').includes(w)));
    return { dest: c ? 'cat:' + c.id : '', scope: 'pessoal' };
  }
  const g = guessDest(desc, m);
  return { dest: g.dest, scope: 'pessoal' };
}
// Se a categoria escolhida tem um fixo com este valor nesse mês, a linha é esse fixo (confirma-o em vez de duplicar).
function preferRec(dest, total, type, date) {
  if (!dest.startsWith('cat:')) return dest;
  const m = date.slice(0, 7), it = monthItems(m).find(i => i.src === 'r' && i.type === type && i.categoryId === dest.slice(4) && Math.abs((i.total ?? r2(i.amount * (i.split || 1))) - total) < 0.01);
  return it ? 'rec:' + it.rid : dest;
}
function destOptions(type, sel) {
  const recs = S.recurring.filter(r => r.type === type);
  let h = `<option value="">— escolhe a categoria —</option><optgroup label="Sem ser ganho nem gasto">${S.accounts.length > 1 ? `<option value="xfer" ${sel === 'xfer' ? 'selected' : ''}>⇄ Transferência entre as minhas contas</option>` : ''}<option value="settle" ${sel === 'settle' ? 'selected' : ''}>⇄ Acerto de contas com ${esc(partner())}</option></optgroup>`;
  if (recs.length) h += `<optgroup label="É um fixo (confirma o valor do mês)">${recs.map(r => `<option value="rec:${r.id}" ${sel === 'rec:' + r.id ? 'selected' : ''}>Fixo: ${esc(r.name)}</option>`).join('')}</optgroup>`;
  for (const g of S.groups) {
    const cs = S.categories.filter(c => c.groupId === g.id && (type === 'income' ? c.kind === 'receita' : c.kind !== 'receita')); if (!cs.length) continue;
    h += `<optgroup label="${esc(g.name)}">${cs.map(c => `<option value="cat:${c.id}" ${sel === 'cat:' + c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</optgroup>`;
  }
  return h;
}
// Procura um movimento já registado parecido: mesmo tipo e valor, até 3 dias de diferença (fixos: no mesmo mês).
function findDup(o) {
  const days = (a, b) => Math.abs((new Date(a) - new Date(b)) / 864e5);
  const m = o.date.slice(0, 7);
  for (const k of [addM(m, -1), m, addM(m, 1)]) {
    for (const it of monthItems(k)) {
      if (it.type !== o.type || (it.pending && it.src === 'r')) continue;
      const tot = it.total ?? r2(it.amount * (it.split || 1));
      if (Math.abs(tot - o.total) > 0.01) continue;
      if (it.src === 'r' ? k !== m : (k !== m && days(it.date, o.date) > 3)) continue;
      return { src: it.src, id: it.src === 't' ? it.id : it.src === 'c' ? it.jid : it.src === 'cs' ? it.sid : it.rid, month: k, date: it.date, total: tot, label: it.note || catName(it.categoryId) };
    }
  }
  return null;
}
// Antes de guardar algo novo à mão: se parecer repetido, vai para "Por confirmar" em vez de entrar logo.
function holdIfDup(kind, obj, type, total) {
  const dup = findDup({ type, total, date: obj.date });
  if (!dup) return false;
  S.pendingDups.push({ id: uid(), kind, obj, ex: dup });
  alert(`Parece repetido de "${dup.label}" (${fmtDate(dup.date)}, ${fmt(dup.total)}). Ficou em "Por confirmar" na Home para decidires.`);
  return true;
}
function addEntity(kind, obj) { if (kind === 'joint') S.joint.entries.push(obj); else if (kind === 'settle') S.joint.settlements.push(obj); else S.transactions.push(obj); }
// Palavras que não identificam uma loja: não se aprendem sozinhas (só a descrição completa).
const LEARN_STOP = ['compra', 'pagamento', 'trf', 'transf', 'transferencia', 'debito', 'credito', 'mbway', 'para', 'servicos', 'imposto', 'comissao', 'bancaria', 'reforco', 'movimento', 'descricao', 'confirma', 'banco', 'lisboa', 'porto', 'coimbra', 'braga', 'faro', 'aveiro', 'leiria', 'setubal'];
function openExtrato(opts = {}) {
  const joint = !!opts.joint, defDate = vm === curYM() ? todayStr() : `${vm}-15`;
  let paidBy = 'me';
  const body = (joint ? `<div class="seg" id="xpaid"><label><input type="radio" name="paidBy" value="me" checked><span>Paguei eu</span></label><label><input type="radio" name="paidBy" value="partner"><span>Pagou ${esc(partner())}</span></label></div>` : '') + `<div class="mute">Cola o extrato do banco (cada movimento com data, descrição e valor) ou uma lista tipo Keep (<i>continente 78+14</i>). Depois confirma linha a linha.</div>
    ${field('Extrato ou lista', '<textarea name="text" rows="7" placeholder="10-12-2026  COMPRA CONTINENTE  -45,30  1.651,42\n09-12-2026  TRF ACCENTURE  1.520,39  1.696,72"></textarea>')}
    <div class="f2">${S.accounts.length ? `<div class="xaccbox">${field(joint ? 'A tua conta (se pagaste tu)' : 'Conta do extrato', accSelect('xacc', defAcc()))}</div>` : ''}${field('Data (para listas sem data)', dateIn('xdate', defDate))}</div>
    <button type="button" class="btn pri wide" data-m="read">Ler</button><div id="xprev"></div>`;
  let rows = [], saldoInfo = null;
  const P = () => S.joint.partner || 'André';
  const rowHTML = (r, i) => {
    const pctMode = r.split === 'pct';
    return `<div class="card xrow ${r.on ? '' : 'off'}" data-i="${i}">
      <div class="xhead"><input class="xdesc" data-f="desc" value="${esc(r.desc)}"><button type="button" class="x" data-x="rm" title="Apagar esta linha" aria-label="Apagar esta linha">✕</button></div>
      <div class="xgrid"><span class="dpick"><span class="dlabel">${fmtDate(r.date)}</span><input type="date" data-f="date" value="${r.date}"></span>
        <input data-f="total" inputmode="decimal" value="${String(r.total).replace('.', ',')}" class="xval">
        <div class="seg mini"><label><input type="radio" name="ty${i}" data-f="type" value="expense" ${r.type === 'expense' ? 'checked' : ''}><span>Despesa</span></label><label><input type="radio" name="ty${i}" data-f="type" value="income" ${r.type === 'income' ? 'checked' : ''}><span>Ganho</span></label></div></div>
      <select data-f="dest" class="xdest">${destOptions(r.type, r.dest)}</select>
      ${r.dest === 'xfer' ? `<div class="chips"><span class="mute">${r.type === 'expense' ? 'Vai para' : 'Vem de'}</span><select data-f="acc2" class="xdest" style="flex:1">${S.accounts.map(a => `<option value="${a.id}" ${a.id === r.acc2 ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></div>` : ''}
      ${r.dest === 'settle' ? `<div class="mute" style="margin-top:6px">${r.type === 'expense' ? `Pagaste a ${esc(partner())}` : `${esc(partner())} pagou-te`}: vai para o Conjunto como acerto.</div>` : ''}
      ${r.dest === 'xfer' || r.dest === 'settle' ? '' : r.type === 'expense' && r.dest.startsWith('rec:') && S.recurring.find(x => 'rec:' + x.id === r.dest)?.joint ? `<div class="mute" style="margin-top:6px">Fixo do Conjunto: confirma o total; a tua parte é ${pct(S.recurring.find(x => 'rec:' + x.id === r.dest).joint.share * 100)}.</div>` : r.type === 'expense' && r.dest.startsWith('rec:') ? `<div class="chips"><span class="mute">Dividir</span>${[1, 2, 3, 4].map(n => `<button type="button" data-x="split" data-v="${n}" class="${r.split === n ? 'on' : ''}">${n}</button>`).join('')}</div><div class="mute hint">Confirma a tua parte no fixo.</div>` : ''}
      ${r.type === 'expense' && !r.dest.startsWith('rec:') && r.dest !== 'xfer' && r.dest !== 'settle' ? `${paidBy === 'partner' ? '' : `<div class="seg mini" style="margin-top:8px"><label><input type="radio" name="sc${i}" data-f="scope" value="pessoal" ${r.scope === 'pessoal' ? 'checked' : ''}><span>Pessoal</span></label><label><input type="radio" name="sc${i}" data-f="scope" value="conjunto" ${r.scope === 'conjunto' ? 'checked' : ''}><span>Conjunto</span></label></div>`}
        ${r.scope === 'pessoal' && paidBy !== 'partner' ? `<div class="chips"><span class="mute">Dividir</span>${[1, 2, 3, 4].map(n => `<button type="button" data-x="split" data-v="${n}" class="${r.split === n ? 'on' : ''}">${n}</button>`).join('')}<button type="button" data-x="split" data-v="pct" class="${pctMode ? 'on' : ''}">%</button>${pctMode ? `<input data-f="pct" inputmode="decimal" value="${r.pct}" class="xpct">` : ''}</div>${pctMode ? '<div class="mute hint">% é a tua parte</div>' : ''}`
        : `<div class="chips"><span class="mute">A tua parte</span><button type="button" data-x="share" data-v="50" class="${!r.shareCustom ? 'on' : ''}">50%</button><button type="button" data-x="share" data-v="pct" class="${r.shareCustom ? 'on' : ''}">%</button>${r.shareCustom ? `<input data-f="share" inputmode="decimal" value="${r.share}" class="xpct">` : ''}</div><div class="mute hint">${r.shareCustom ? '% é a tua parte · ' : ''}Vai para o Conjunto.</div>`}` : ''}
      <div class="xfoot">${r.dup ? `<span class="warn">Parece repetido: ${esc(r.dup.label)} ${fmtDate(r.dup.date)} ${fmt(r.dup.total)}. Vai para "Por confirmar".</span>` : ''}<button type="button" class="btn small" data-x="cut">Dividir linha</button></div></div>`;
  };
  const draw = () => {
    const box = $('#xprev'); if (!box) return;
    const live = rows.map((r, i) => [r, i]).filter(([r]) => r.on), gone = rows.map((r, i) => [r, i]).filter(([r]) => !r.on);
    // Resumo do que vai acontecer ao carregar em Adicionar
    const k = { tx: 0, joint: 0, fixo: 0, xfer: 0, settle: 0, dup: 0, falta: 0 };
    for (const [r] of live) {
      if (!r.dest) k.falta++;
      else if (r.dest.startsWith('rec:')) k.fixo++;
      else if (r.dup) k.dup++;
      else if (r.dest === 'xfer') k.xfer++;
      else if (r.dest === 'settle') k.settle++;
      else if (r.type === 'expense' && (r.scope === 'conjunto' || paidBy === 'partner')) k.joint++;
      else k.tx++;
    }
    const pl = (n, a, b) => `${n} ${n === 1 ? a : b}`;
    const resumo = [k.tx && pl(k.tx, 'movimento', 'movimentos'), k.joint && `${k.joint} no Conjunto`, k.fixo && pl(k.fixo, 'fixo confirmado', 'fixos confirmados'), k.xfer && pl(k.xfer, 'transferência', 'transferências'), k.settle && pl(k.settle, 'acerto', 'acertos'), k.dup && `${k.dup} para "Por confirmar" (${k.dup === 1 ? 'parece repetido' : 'parecem repetidos'})`].filter(Boolean);
    box.innerHTML = rows.length ? `<div class="sec-h" style="margin-top:14px">${live.length} movimentos · confirma antes de adicionar</div>
      ${saldoInfo && paidBy === 'me' ? `<label class="bk" style="margin:6px 0"><input type="checkbox" id="xsaldo" checked><span>Atualizar o saldo da conta para <b>${fmt(saldoInfo.value)}</b> (${fmtDate(saldoInfo.date)})</span></label>` : ''}
      <div class="mute">Toca em ✕ para apagar uma linha; vai para "Apagados", no fim, e podes repô-la.</div>${live.map(([r, i]) => rowHTML(r, i)).join('')}
      ${gone.length ? `<div class="sec-h" style="margin-top:14px">Apagados (${gone.length})</div>${gone.map(([r, i]) => `<div class="xgone"><span>${esc(r.desc)} · ${fmtDate(r.date)} · ${fmt(num(r.total))}</span><button type="button" class="btn small" data-x="restore" data-i="${i}">↺ Repor</button></div>`).join('')}` : ''}
      <div class="card xsum"><b>Ao carregar em Adicionar:</b><div>${resumo.join(' · ') || 'nada para adicionar'}</div>${k.falta ? `<div class="warn">Falta escolher a categoria de ${k.falta} ${k.falta === 1 ? 'linha' : 'linhas'}.</div>` : ''}</div>` : '<div class="empty">Não encontrei movimentos com valores.</div>';
  };

  const dupType = r => r.dest === 'xfer' ? 'transfer' : r.dest === 'settle' ? 'settle' : r.type;
  const refreshDup = r => { r.dup = r.dest.startsWith('rec:') ? null : findDup({ type: dupType(r), total: num(r.total), date: r.date }); };
  const f = openModal({
    title: 'Extrato', body, submitLabel: 'Adicionar',
    handlers: {
      read(b, f) {
        const text = f.elements.text.value, date = f.elements.xdate.value || defDate;
        const stmt = isSantander(text) || isStatement(text), parsed = isSantander(text) ? parseSantander(text) : isStatement(text) ? parseStatement(text) : parseKeep(text, date);
        const withSaldo = parsed.filter(r => r.saldo != null);
        saldoInfo = withSaldo.length ? withSaldo.reduce((a, r) => (r.date > a.date || (r.date === a.date && r.order < a.order)) ? r : a) : null;
        if (saldoInfo) saldoInfo = { value: saldoInfo.saldo, date: saldoInfo.date };
        const split1 = lastSplit();
        rows = parsed.filter(r => r.date.slice(0, 7) >= firstYM()).map(r => ({ id: uid(), on: true, date: r.date, desc: r.desc, total: r.total, type: r.type, ...guessRow(r.desc, r.type, r.date.slice(0, 7)), ...(joint ? { scope: 'conjunto' } : {}), split: stmt ? 1 : split1, pct: 50, share: 50 }));
        rows.forEach(r => { r.dest = preferRec(r.dest, num(r.total), r.type, r.date); });
        rows.forEach(r => { const rec = r.dest.startsWith('rec:') && S.recurring.find(x => 'rec:' + x.id === r.dest); if (rec && !rec.joint) r.split = rec.split || 1; });
        rows.forEach(refreshDup);
        draw();
      }
    },
    submit(fd) {
      if (!rows.length) { alert('Primeiro carrega em "Ler".'); return false; }
      const miss = rows.find(r => r.on && (!r.dest || (r.dest === 'xfer' && (!r.acc2 || r.acc2 === (fd.xacc || defAcc())))));
      if (miss && miss.dest === 'xfer') { alert(`Escolhe a outra conta da transferência "${miss.desc}".`); return false; }
      if (miss) { alert(`Escolhe a categoria de "${miss.desc}".`); return false; }
      const acc = fd.xacc || defAcc(); let nAdd = 0, nRec = 0, nDup = 0, nJoint = 0;
      for (const r of rows) {
        if (!r.on) continue;
        const total = r2(num(r.total)); if (!(total > 0)) continue;
        const m = r.date.slice(0, 7), key = norm(r.desc);
        S.aliases[key] = { dest: r.dest, scope: r.scope, acc2: r.acc2 || '' };
        const w0 = key.split(' ').find(w => w.length >= 4 && !/^\d+$/.test(w) && !LEARN_STOP.includes(w));
        if (w0) S.aliases[w0] = { dest: r.dest, scope: r.scope, acc2: r.acc2 || '' };
        if (r.dest.startsWith('rec:')) {
          const rec = S.recurring.find(x => 'rec:' + x.id === r.dest);
          const mine = r.split === 'pct' ? total * num(r.pct) / 100 : total / (+r.split || 1);
          if (rec) { rec.actuals[m] = rec.joint ? total : r2(mine * (rec.split || 1)); rec.skips = rec.skips.filter(x => x !== m); nRec++; }
          continue;
        }
        let kind, obj;
        if (r.dest === 'xfer') {
          const other = r.acc2 || ''; if (!other || other === acc) continue;
          kind = 'tx'; obj = { id: uid(), at: Date.now(), type: 'transfer', total, split: 1, amount: total, categoryId: '', date: r.date, note: r.desc, planId: '', tripId: '', accountId: r.type === 'expense' ? acc : other, toAccountId: r.type === 'expense' ? other : acc };
        } else if (r.dest === 'settle') {
          kind = 'settle'; obj = { id: uid(), at: Date.now(), amount: total, from: r.type === 'expense' ? 'me' : 'partner', date: r.date, accountId: acc, note: r.desc };
        } else if (r.type === 'expense' && (r.scope === 'conjunto' || paidBy === 'partner')) {
          kind = 'joint'; obj = { id: uid(), at: Date.now(), date: r.date, desc: r.desc, total, categoryId: r.dest.slice(4), paidBy, share: Math.min(100, Math.max(0, num(r.share))) / 100, accountId: paidBy === 'me' ? acc : '' };
        } else {
          const pc = r.split === 'pct' ? Math.min(100, Math.max(0, num(r.pct))) : null, sp = r.split === 'pct' ? 1 : (+r.split || 1);
          kind = 'tx'; obj = { id: uid(), at: Date.now(), type: r.type, total, split: sp, pct: pc, amount: r2(pc != null ? total * pc / 100 : total / sp), categoryId: r.dest.slice(4), date: r.date, note: r.desc, planId: '', tripId: '', accountId: acc, toAccountId: '' };
        }
        const dup = findDup({ type: dupType(r), total, date: r.date });
        if (dup) { S.pendingDups.push({ id: uid(), kind, obj, ex: dup }); nDup++; }
        else { addEntity(kind, obj); kind === 'joint' ? nJoint++ : nAdd++; }
        S.extratoMonths[m] = true;
      }
      if (paidBy === 'me' && saldoInfo && document.getElementById('xsaldo')?.checked) {
        const a = S.accounts.find(x => x.id === acc);
        if (a) { const est = accValue(a, saldoInfo.date); a.snapshots.push({ id: uid(), at: Date.now() + 1, date: saldoInfo.date, value: r2(saldoInfo.value), diff: a.snapshots.length ? r2(saldoInfo.value - est) : null }); }
      }
      vm = rows.find(r => r.on)?.date.slice(0, 7) || vm; commit();
      alert(`Adicionados ${nAdd} movimentos${nJoint ? `, ${nJoint} no Conjunto` : ''}${nRec ? `, confirmados ${nRec} fixos` : ''}${nDup ? `. ${nDup} parecem repetidos: vê em "Por confirmar" na Home` : ''}.`);
    }
  });
  const box = f.querySelector('#xprev');
  if (joint) f.querySelectorAll('input[name=paidBy]').forEach(x => x.addEventListener('change', () => { paidBy = f.elements.paidBy.value; const ab = f.querySelector('.xaccbox'); if (ab) ab.hidden = paidBy !== 'me'; draw(); }));
  const rowOf = e => { const el = e.target.closest('.xrow'); return el ? rows[+el.dataset.i] : null; };
  box.addEventListener('input', e => {
    const r = rowOf(e), fld = e.target.dataset.f; if (!r || !fld) return;
    if (fld === 'desc') r.desc = e.target.value;
    else if (fld === 'pct') r.pct = e.target.value;
    else if (fld === 'share') r.share = e.target.value;
    else if (fld === 'total') {
      r.total = e.target.value;
      if (r.grp) { const sib = rows.filter(x => x.grp === r.grp && x !== r); if (sib.length === 1) { sib[0].total = r2(r.grpTotal - num(r.total)); const el = box.querySelector(`.xrow[data-i="${rows.indexOf(sib[0])}"] .xval`); if (el) el.value = String(sib[0].total).replace('.', ','); } }
    }
  });
  box.addEventListener('change', e => {
    const r = rowOf(e), fld = e.target.dataset.f; if (!r || !fld) return;
    if (fld === 'on') { r.on = e.target.checked; draw(); }
    else if (fld === 'date') { r.date = e.target.value; refreshDup(r); draw(); }
    else if (fld === 'type') { r.type = e.target.value; r.dest = guessRow(r.desc, r.type, r.date.slice(0, 7)).dest; refreshDup(r); draw(); }
    else if (fld === 'dest') { r.dest = preferRec(e.target.value, num(r.total), r.type, r.date); { const k = norm(r.desc); rows.forEach(x => { if (x !== r && !x.dest && norm(x.desc) === k && x.type === r.type) { x.dest = preferRec(e.target.value, num(x.total), x.type, x.date); x.acc2 = r.acc2; } }); } { const rec = r.dest.startsWith('rec:') && S.recurring.find(x => 'rec:' + x.id === r.dest); if (rec && !rec.joint) r.split = rec.split || 1; } if (r.dest === 'xfer' && !r.acc2) r.acc2 = (S.accounts.find(a => a.id !== (f.elements.xacc?.value || defAcc())) || {}).id || ''; refreshDup(r); draw(); }
    else if (fld === 'acc2') { r.acc2 = e.target.value; }
    else if (fld === 'scope') { r.scope = e.target.value; draw(); }
    else if (fld === 'total') refreshDup(r);
  });
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-x]'); if (!b) return; e.preventDefault();
    const r = rowOf(e), i = rows.indexOf(r);
    if (b.dataset.x === 'restore') { rows[+b.dataset.i].on = true; draw(); return; }
    if (b.dataset.x === 'rm') r.on = false;
    else if (b.dataset.x === 'split') { r.split = b.dataset.v === 'pct' ? 'pct' : +b.dataset.v; if (r.split !== 'pct') localStorage.setItem('piggle.split', r.split); }
    else if (b.dataset.x === 'share') { if (b.dataset.v === 'pct') r.shareCustom = true; else { r.shareCustom = false; r.share = 50; } }
    else if (b.dataset.x === 'cut') {
      const tot = num(r.total), half = r2(tot / 2), g = r.grp || uid();
      r.grp = g; r.grpTotal = r.grpTotal || tot; r.total = r2(tot - half);
      rows.splice(i + 1, 0, { ...r, id: uid(), total: half, grp: g, dup: null });
      rows.filter(x => x.grp === g).forEach(x => { x.grpTotal = rows.filter(y => y.grp === g).reduce((a, y) => a + num(y.total), 0); });
    }
    draw();
  });
}
/* Pares de possíveis repetidos (ficam em "Por confirmar" na Home). */
function resolveDup(id, how) {
  const d = S.pendingDups.find(x => x.id === id); if (!d) return;
  if (how === 'new' || how === 'both') {
    if (how === 'new') {
      if (d.ex.src === 't') S.transactions = S.transactions.filter(t => t.id !== d.ex.id);
      if (d.ex.src === 'c') S.joint.entries = S.joint.entries.filter(t => t.id !== d.ex.id);
      if (d.ex.src === 'cs') S.joint.settlements = S.joint.settlements.filter(t => t.id !== d.ex.id);
    }
    addEntity(d.kind, d.obj);
  }
  if (how === 'fixo') { const rec = S.recurring.find(r => r.id === d.ex.id); if (rec) rec.actuals[d.ex.month] = d.obj.total; }
  S.pendingDups = S.pendingDups.filter(x => x !== d); commit();
}
const dupCard = d => `<div class="duppair"><div class="dupline"><span class="tag fut">novo</span> ${fmtDate(d.obj.date)} · ${esc(d.obj.note || d.obj.desc)} <b>${fmt(d.obj.total ?? d.obj.amount)}</b>${d.kind === 'joint' ? ' <span class="tag">conjunto</span>' : ''}</div>
  <div class="dupline"><span class="tag">já registado</span> ${fmtDate(d.ex.date)} · ${esc(d.ex.label)} <b>${fmt(d.ex.total)}</b>${d.ex.src === 'r' ? ' <span class="tag">fixo</span>' : ''}</div>
  <div class="dupbtns"><button class="btn small" data-act="dup" data-how="old" data-id="${d.id}">Ficar só com o registado</button><button class="btn small" data-act="dup" data-how="both" data-id="${d.id}">Manter os dois</button>
  ${d.ex.src === 'r' ? `<button class="btn small" data-act="dup" data-how="fixo" data-id="${d.id}">Usar valor no fixo</button>` : `<button class="btn small" data-act="dup" data-how="new" data-id="${d.id}">Trocar pelo novo</button>`}</div></div>`;

/* ---------- Conjunto (partilhado com o André) ---------- */
let jointMode = 'mes';
const partner = () => S.joint.partner || 'André';
// Positivo: o parceiro deve-te. Inclui todos os gastos e acertos até à data.
// Fixos do Conjunto (renda, água…) de um mês, no mesmo formato dos gastos em conjunto.
function jointFixed(m) {
  return monthItems(m).filter(it => it.src === 'r' && it.joint).map(it => ({ id: it.id, rid: it.rid, month: m, date: it.date, desc: it.note, total: it.total, share: it.share, paidBy: it.paidBy, categoryId: it.categoryId, fixed: true, pending: it.pending }));
}
const jointMonth = m => [...S.joint.entries.filter(e => e.date.startsWith(m)), ...jointFixed(m)].sort((a, b) => b.date.localeCompare(a.date));
function jointOwed(upto) {
  let o = 0;
  for (const e of S.joint.entries) if (!upto || e.date <= upto) o += e.paidBy === 'me' ? e.total * (1 - e.share) : -e.total * e.share;
  const lim = upto || todayStr();
  for (let m = firstYM(); diffM(m, lim.slice(0, 7)) >= 0; m = addM(m, 1))
    for (const e of jointFixed(m)) if (!e.pending && e.date <= lim) o += e.paidBy === 'me' ? e.total * (1 - e.share) : -e.total * e.share;
  for (const s of S.joint.settlements) if (!upto || s.date <= upto) o += s.from === 'partner' ? -s.amount : s.amount;
  return r2(o);
}
function jointTotals(list) {
  const t = { all: 0, me: 0, him: 0, myShare: 0, hisShare: 0 };
  for (const e of list) { t.all += e.total; t[e.paidBy === 'me' ? 'me' : 'him'] += e.total; t.myShare += e.total * e.share; t.hisShare += e.total * (1 - e.share); }
  return t;
}
function vJoint() {
  const P = partner();
  let h = `<div class="seg">${[['mes', 'Mês'], ['ano', 'Ano']].map(([v, l]) => `<label><input type="radio" name="jmode" value="${v}" ${jointMode === v ? 'checked' : ''} data-act="jmode"><span>${l}</span></label>`).join('')}</div>`;
  if (jointMode === 'ano') {
    const y = +vm.slice(0, 4), list = MESES.flatMap((_, i) => jointMonth(`${y}-${pad(i + 1)}`)), t = jointTotals(list);
    h += `<div class="msel"><div class="mbar"><button data-act="jyprev" ${y <= +firstYM().slice(0, 4) ? 'disabled' : ''}>‹</button><span class="mlabel" style="cursor:default">${y}</span><button data-act="jynext">›</button></div></div>
      <div class="card hero"><h3>Gastos em conjunto em ${y}</h3><div class="big">${fmt0(t.all)}</div>
      <div class="grid2"><div class="stat"><small>Pagaste tu</small><b>${fmt0(t.me)}</b></div><div class="stat"><small>Pagou ${esc(P)}</small><b>${fmt0(t.him)}</b></div>
      <div class="stat"><small>A tua parte</small><b>${fmt0(t.myShare)}</b></div><div class="stat"><small>Parte de ${esc(P)}</small><b>${fmt0(t.hisShare)}</b></div></div></div>`;
    h += `<div class="card"><h3>Mês a mês</h3>${MESES.map((n, i) => { const m = `${y}-${pad(i + 1)}`, tt = jointTotals(list.filter(e => e.date.startsWith(m))); return tt.all ? `<div class="kv"><span style="text-transform:capitalize">${n.slice(0, 3)}<div class="mute">tu ${fmt0(tt.me)} · ${esc(P)} ${fmt0(tt.him)}</div></span><b>${fmt0(tt.all)}</b></div>` : ''; }).join('') || '<div class="mute">Sem gastos.</div>'}</div>`;
    const byC = {}; for (const e of list) byC[e.categoryId] = (byC[e.categoryId] || 0) + e.total;
    h += `<div class="card"><h3>Por categoria</h3>${Object.entries(byC).sort((a, b) => b[1] - a[1]).map(([c, v]) => `<div class="kv"><span>${esc(catName(c))} <span class="mute">${pct(v / (t.all || 1) * 100)}</span></span><b>${fmt0(v)}</b></div>`).join('') || '<div class="mute">Sem gastos.</div>'}</div>`;
    return h;
  }
  const list = jointMonth(vm), t = jointTotals(list);
  const sets = S.joint.settlements.filter(s => s.date.startsWith(vm));
  const upto = vm === curYM() ? null : `${vm}-31`, owed = jointOwed(upto);
  h += msw() + `<div class="card hero"><h3>Este mês em conjunto</h3><div class="big">${fmt(t.all)}</div>
    <div class="grid2"><div class="stat"><small>Pagaste tu</small><b>${fmt(t.me)}</b></div><div class="stat"><small>Pagou ${esc(P)}</small><b>${fmt(t.him)}</b></div>
    <div class="stat"><small>A tua parte</small><b>${fmt(t.myShare)}</b></div><div class="stat"><small>Parte de ${esc(P)}</small><b>${fmt(t.hisShare)}</b></div></div></div>
    <div class="card"><h3>Contas entre os dois</h3><div class="owe ${owed > 0 ? 'pos' : owed < 0 ? 'neg' : ''}">${Math.abs(owed) < 0.01 ? 'Contas certas' : owed > 0 ? `${esc(P)} deve-te ${fmt(owed)}` : `Deves ${fmt(-owed)} a ${esc(P)}`}</div>
    <div class="mute">${sets.length ? `Acertado em ${fmtDate(sets.at(-1).date)}: ${sets.at(-1).from === 'partner' ? `${esc(P)} pagou` : `pagaste`} ${fmt(sets.at(-1).amount)}. ` : ''}Conta tudo desde o início, incluindo acertos já feitos.</div>
    ${Math.abs(owed) >= 0.01 ? `<button class="btn pri wide" data-act="settle">Acertar contas</button>` : ''}</div>`;
  h += list.length || sets.length ? `<div class="card" style="padding:2px 14px">${list.map(e => `<button class="row" data-act="${e.fixed ? 'item' : 'joint'}" data-id="${e.id}"><div class="l"><div>${esc(e.desc || catName(e.categoryId))}</div><div class="mute sub">${fmtDate(e.date)} · ${esc(catName(e.categoryId))} · ${e.paidBy === 'me' ? 'pagaste tu' : `pagou ${esc(P)}`}</div></div><div class="r">${fmt(e.total)}<div class="mute" style="font-weight:500">a tua parte ${fmt(e.total * e.share)}</div><div class="rtag">${e.fixed ? `<span class="tag ${e.pending ? 'fut' : ''}">${e.pending ? 'fixo por confirmar' : 'fixo'}</span>` : ''}</div></div></button>`).join('')}
    ${sets.map(s => `<button class="row" data-act="settle-edit" data-id="${s.id}"><div class="l"><div>${s.from === 'partner' ? `${esc(P)} pagou ${fmt(s.amount)}` : `Pagaste ${fmt(s.amount)} a ${esc(P)}`}</div><div class="mute sub">${fmtDate(s.date)} · contas acertadas</div></div><div class="r">⇄ ${fmt(s.amount)}<div class="rtag"><span class="tag">acerto</span></div></div></button>`).join('')}</div>` : '<div class="empty">Sem gastos em conjunto neste mês.</div>';
  h += `<div class="mute" style="text-align:center;margin-top:10px">${cloudFooter()}</div>`;
  return h;
}
// "A tua parte": [50%] [%] — com % aparece a caixa para escreveres a percentagem.
const shareChips = (name, pctVal) => { const custom = Math.abs(pctVal - 50) > 0.001; return `<div class="chips sharechips"><span class="mute">A tua parte</span><button type="button" data-sc="50" class="${custom ? '' : 'on'}">50%</button><button type="button" data-sc="pct" class="${custom ? 'on' : ''}">%</button><span class="scbox" ${custom ? '' : 'hidden'}><input name="${name}" inputmode="decimal" value="${Math.round(pctVal * 10) / 10}" class="xpct"></span></div><div class="mute hint schint" ${custom ? '' : 'hidden'}>% é a tua parte</div>`; };
function wireShareChips(f) {
  f.querySelectorAll('.sharechips').forEach(box => box.addEventListener('click', e => {
    const b = e.target.closest('[data-sc]'); if (!b) return; e.preventDefault();
    box.querySelectorAll('[data-sc]').forEach(x => x.classList.toggle('on', x === b));
    const sb = box.querySelector('.scbox'), inp = sb.querySelector('input'), hint = box.nextElementSibling?.classList.contains('schint') ? box.nextElementSibling : null;
    if (b.dataset.sc === '50') { sb.hidden = true; inp.value = 50; if (hint) hint.hidden = true; } else { sb.hidden = false; if (hint) hint.hidden = false; inp.focus(); inp.select(); }
  }));
}
function openJoint(id) {
  const e = id ? S.joint.entries.find(x => x.id === id) : null, P = partner();
  const d = e || { date: vm === curYM() ? todayStr() : `${vm}-15`, desc: '', total: '', categoryId: firstCat('expense'), paidBy: 'me', share: 0.5, accountId: defAcc() };
  const body = `<div class="seg">${[['me', 'Paguei eu'], ['partner', `Pagou ${esc(P)}`]].map(([v, l]) => `<label><input type="radio" name="paidBy" value="${v}" ${d.paidBy === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
    ${field('Valor total (€)', moneyIn('total', d.total, true))}
    <div class="f">${shareChips('share', d.share * 100)}</div>
    ${field('Categoria', catSelect('categoryId', d.categoryId, { newOpt: false }))}
    <div class="f2">${field('Data', dateIn('date', d.date))}${field('Descrição', `<input name="desc" value="${esc(d.desc)}" placeholder="ex.: Continente">`)}</div>
    ${S.accounts.length ? `<div class="accme">${field('Sai da tua conta', accSelect('accountId', d.accountId || defAcc()))}</div>` : ''}`;
  const f = openModal({
    title: e ? 'Gasto em conjunto' : 'Novo gasto em conjunto', body,
    extra: e ? '<button type="button" class="danger" data-m="del">Apagar</button>' : '<button type="button" data-m="list">Extrato / lista</button>',
    handlers: { list() { openExtrato({ joint: true }); }, sh(b, f) { f.elements.share.value = b.dataset.v; }, del() { if (confirm('Apagar este gasto em conjunto?')) { S.joint.entries = S.joint.entries.filter(x => x !== e); closeModal(); commit(); } } },
    submit(fd) {
      const total = num(fd.total); if (!(total > 0)) { alert('Indica o valor.'); return false; }
      if (!fd.date || fd.date.slice(0, 7) < firstYM()) { alert('Verifica a data.'); return false; }
      const o = { date: fd.date, desc: (fd.desc || '').trim(), total: r2(total), categoryId: fd.categoryId, paidBy: fd.paidBy, share: Math.min(100, Math.max(0, num(fd.share))) / 100, accountId: fd.paidBy === 'me' ? (fd.accountId || defAcc()) : '' };
      if (e) Object.assign(e, o); else { const n = { id: uid(), at: Date.now(), ...o }; if (!holdIfDup('joint', n, 'expense', n.total)) S.joint.entries.push(n); }
      vm = fd.date.slice(0, 7); commit();
    }
  });
  wireShareChips(f);
  const up = () => { const a = f.querySelector('.accme'); if (a) a.hidden = f.elements.paidBy.value !== 'me'; };
  f.addEventListener('change', up); up();
}
function openSettle(id) {
  const s = id ? S.joint.settlements.find(x => x.id === id) : null, P = partner(), owed = jointOwed();
  const d = s || { amount: Math.abs(owed), from: owed > 0 ? 'partner' : 'me', date: todayStr(), accountId: defAcc() };
  const body = `<div class="seg">${[['partner', `${esc(P)} pagou-me`], ['me', `Paguei a ${esc(P)}`]].map(([v, l]) => `<label><input type="radio" name="from" value="${v}" ${d.from === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
    ${field('Valor (€)', moneyIn('amount', r2(d.amount), true))}
    <div class="f2">${field('Data', dateIn('date', d.date))}${S.accounts.length ? field('Conta', accSelect('accountId', d.accountId || defAcc())) : ''}</div>
    <div class="mute">O acerto mexe no saldo da tua conta, mas não conta como ganho nem gasto.</div>`;
  openModal({
    title: s ? 'Acerto de contas' : 'Acertar contas', body,
    extra: s ? '<button type="button" class="danger" data-m="del">Apagar</button>' : '',
    handlers: { del() { if (confirm('Apagar este acerto?')) { S.joint.settlements = S.joint.settlements.filter(x => x !== s); closeModal(); commit(); } } },
    submit(fd) {
      const amount = num(fd.amount); if (!(amount > 0)) { alert('Indica o valor.'); return false; }
      const o = { amount: r2(amount), from: fd.from, date: fd.date || todayStr(), accountId: fd.accountId || defAcc() };
      if (s) Object.assign(s, o); else { const n = { id: uid(), at: Date.now(), ...o }; if (!holdIfDup('settle', n, 'settle', n.amount)) S.joint.settlements.push(n); }
      commit();
    }
  });
}
// Lembrete mensal: ficheiro de calendário (.ics) que repete no dia 1 de cada mês.
function downloadReminder() {
  const nx = addM(curYM(), 1).replace('-', '');
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Piggle//PT', 'BEGIN:VEVENT', 'UID:piggle-mensal-' + nx, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`, `DTSTART;VALUE=DATE:${nx}01`, 'RRULE:FREQ=MONTHLY;BYMONTHDAY=1', 'SUMMARY:Piggle: extrato e contas do mês', 'DESCRIPTION:Colar o extrato do Santander no Piggle\\, confirmar os fixos e acertar contas com o André.', 'BEGIN:VALARM', 'TRIGGER:PT10H', 'ACTION:DISPLAY', 'DESCRIPTION:Piggle', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const blob = new Blob([ics], { type: 'text/calendar' }), a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = 'piggle-lembrete.ics'; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

// Mudar a categoria com um toque: lista de categorias por grupo; a app aprende para a próxima.
function openCatPicker(ref) {
  const [kind, id] = [ref.slice(0, 1), ref.slice(2)];
  const obj = kind === 't' ? S.transactions.find(x => x.id === id) : S.joint.entries.find(x => x.id === id); if (!obj) return;
  const inc = obj.type === 'income';
  const body = `<div class="mute">${esc(obj.note || obj.desc || '')} · ${fmt(obj.total ?? obj.amount)}</div>` + S.groups.map(g => {
    const cs = S.categories.filter(c => c.groupId === g.id && (inc ? c.kind === 'receita' : c.kind !== 'receita')); if (!cs.length) return '';
    return `<div class="grp" style="font-size:14px">${esc(g.name)}</div><div class="chips wrap">${cs.map(c => `<button type="button" data-m="pick" data-v="${c.id}" class="${c.id === obj.categoryId ? 'on' : ''}">${esc(c.name)}</button>`).join('')}</div>`;
  }).join('');
  openModal({ title: 'Categoria', body, handlers: { pick(b) {
    obj.categoryId = b.dataset.v;
    const key = norm(obj.note || obj.desc || ''); if (key) S.aliases[key] = { dest: 'cat:' + b.dataset.v, scope: kind === 'c' ? 'conjunto' : 'pessoal' };
    closeModal(); commit();
  } } });
}
function vMovMonth() {
  const s = summary(vm);
  if (!s.items.length) return `${msw()}<div class="empty">Sem movimentos neste mês.<br>Usa o botão + para adicionar.</div>`;
  let h = msw() + `<div class="card"><div class="grid2" style="margin:0"><div class="stat"><small>Ganho</small><b class="pos">${fmt(s.income)}</b></div><div class="stat"><small>Saídas</small><b>${fmt(s.consumo + s.poupanca)}</b></div></div></div>`;
  let day = '';
  for (const it of s.items) {
    if (it.date !== day) { if (day) h += '</div>'; day = it.date; h += `<div class="day">${dateLabel(day)}</div><div class="card" style="padding:2px 14px">`; }
    if (it.src === 'c') { h += `<button class="row" data-act="joint" data-id="${it.jid}"><div class="l"><div>${esc(it.note || catName(it.categoryId))}</div><div class="mute sub"><span class="catchip" data-act="catpick" data-id="c:${it.jid}">${esc(catName(it.categoryId))} ▾</span> · ${it.paidBy === 'me' ? 'pagaste tu' : `pagou ${esc(partner())}`}</div></div><div class="r">${amt(it)}<div class="mute" style="font-weight:500">a tua parte de ${fmt(it.total)}</div><div class="rtag"><span class="tag">conjunto</span></div></div></button>`; continue; }
    if (it.src === 'cs') { h += `<button class="row" data-act="settle-edit" data-id="${it.sid}"><div class="l"><div>${esc(it.note)}</div><div class="mute sub">não conta como ganho nem gasto</div></div><div class="r">⇄ ${fmt(it.amount)}<div class="rtag"><span class="tag">acerto</span></div></div></button>`; continue; }
    if (it.type === 'transfer') { const an = id => S.accounts.find(a => a.id === id)?.name || '?'; h += `<button class="row" data-act="item" data-id="${it.id}"><div class="l"><div>${esc(it.note || 'Transferência')}</div><div class="mute sub">${esc(an(it.accountId || defAcc()))} → ${esc(an(it.toAccountId))}</div></div><div class="r">⇄ ${fmt(it.amount)}<div class="rtag"><span class="tag">transferência</span></div></div></button>`; continue; }
    h += `<button class="row" data-act="item" data-id="${it.id}"><div class="l"><div>${esc(it.note || catName(it.categoryId))}</div><div class="mute sub">${it.src === 't' && it.type !== 'transfer' ? `<span class="catchip" data-act="catpick" data-id="t:${it.id}">${esc(catName(it.categoryId))} ▾</span>` : esc(catName(it.categoryId))}${it.tripId ? ` · ${esc(S.trips.find(x => x.id === it.tripId)?.name || '')}` : ''}</div></div><div class="r">${amt(it)}${it.joint && it.src === 'r' ? `<div class="mute" style="font-weight:500">conjunto · a tua parte de ${fmt(it.total)}</div>` : it.pct != null && it.pct < 100 ? `<div class="mute" style="font-weight:500">${String(it.pct).replace('.', ',')}% de ${fmt(it.total)}</div>` : it.split > 1 ? `<div class="mute" style="font-weight:500">/${it.split} de ${fmt(it.total ?? it.amount * it.split)}</div>` : ''}<div class="rtag">${it.src === 'r' ? (it.pending ? `<span class="tag fut">${it.future ? 'previsão' : 'por confirmar'}</span>` : '<span class="tag">fixo</span>') : ''}</div></div></button>`;
  }
  return h + '</div>';
}

const goalLink = p => p.tripId ? (S.trips.find(t => t.id === p.tripId)?.name || '') : catName(p.categoryId);
const KIND_TAG = k => k === 'spend' ? '<span class="tag gspend">Gasto planeado</span>' : '<span class="tag">Save</span>';
function goalCard(p) {
  const c = planCalc(p);
  if (p.kind === 'spend') {
    const left = Math.max(0, p.target - c.spent);
    return `<div class="card goal spend"><button class="row" style="border:0;padding:0" data-act="plan" data-id="${p.id}"><div class="l">
      <div><b>${esc(p.name)}</b></div><div class="sub">${KIND_TAG('spend')}${p.off ? '<span class="tag fut">só a pensar</span>' : ''}</div>
      <div class="gbig">${fmt0(p.target)} <span class="mute">em ${ymLabel(p.end)}</span></div>
      ${impactLine(p)}
      <div class="mute">${c.left ? `daqui a ${c.left} ${c.left === 1 ? 'mês' : 'meses'} · entra na previsão de ${p.end.slice(0, 4)}` : 'mês do gasto já passou'}</div>
      ${p.categoryId || p.tripId ? `${bar(c.spent, p.target, 'des')}<div class="kv"><span>Já gasto em ${esc(goalLink(p))}</span><b>${fmt0(c.spent)} de ${fmt0(p.target)}</b></div>` : ''}
      ${c.left && left ? `<div class="kv"><span>Para teres o dinheiro pronto</span><b>${fmt0(c.monthly)}/mês</b></div>` : ''}
      ${c.saved ? `<div class="kv"><span>Já posto de parte</span><b>${fmt0(c.saved)}</b></div>` : ''}
    </div></button></div>`;
  }
  return `<div class="card goal"><button class="row" style="border:0;padding:0" data-act="plan" data-id="${p.id}"><div class="l">
    <div><b>${esc(p.name)}</b></div><div class="sub">${KIND_TAG('save')}</div>
    <div class="mute">${ymShort(p.start)} → ${ymShort(p.end)}${p.annualReturn ? ` · ${String(p.annualReturn).replace('.', ',')}%/ano` : ''}</div>
    ${bar(c.saved, p.target, 'pou')}
    <div class="kv"><span>Juntado</span><b>${fmt0(c.saved)} de ${fmt0(p.target)}</b></div>
    <div class="kv"><span>Precisas por mês</span><b>${c.monthly ? fmt0(c.monthly) : '—'}</b></div>
    <div class="kv"><span>Estado</span><b class="${c.cls}">${c.status}</b></div></div></button></div>`;
}
function vPlans() {
  const save = S.plans.filter(p => p.kind !== 'spend'), spend = S.plans.filter(p => p.kind === 'spend').sort((a, b) => a.end.localeCompare(b.end));
  let h = '';
  h += `<div class="sec-h">Gastos planeados</div><div class="mute" style="margin:0 4px">Despesas grandes com data (viagens, portátil, seguro anual). Entram logo na previsão do ano em Resumo › Ano.</div>`;
  h += spend.map(goalCard).join('') || '<div class="empty">Nenhum gasto planeado.</div>';
  h += `<button class="btn wide" data-act="new-plan" data-kind="spend">+ New plan · gasto planeado</button>`;
  h += `<div class="sec-h" style="margin-top:22px">Save</div><div class="mute" style="margin:0 4px">Valores que queres ter de parte (fundo de emergência, entrada da casa).</div>`;
  h += save.map(goalCard).join('') || '<div class="empty">Nenhum plano de poupança.</div>';
  return h + `<button class="btn wide" data-act="new-plan" data-kind="save">+ New plan · save</button>`;
}
const estOf = fd => { const e = { transp: num(fd.e_transp), nights: num(fd.e_nights), night: num(fd.e_night), days: num(fd.e_days), day: num(fd.e_day), other: num(fd.e_other), split: +fd.e_split || 1 }; return e.transp || e.nights * e.night || e.days * e.day || e.other ? e : null; };
const estTotal = f => { const e = estOf(Object.fromEntries(new FormData(f))); return e ? r2((e.transp + e.nights * e.night + e.days * e.day + e.other) / e.split) : 0; };
function openPlanEdit(id, kind) {
  const p = id ? S.plans.find(x => x.id === id) : null;
  const cy = +curYM().slice(0, 4);
  const d = p || { kind: kind || 'save', name: '', target: '', start: curYM(), end: kind === 'spend' ? `${cy + 1}-12` : `${cy + 1}-06`, initial: '', annualReturn: '', categoryId: '' };
  const L = (save, spend) => `<span data-save="${esc(save)}" data-spend="${esc(spend)}"></span>`;
  const lab = (save, spend, inner) => `<label class="f"><span>${L(save, spend)}</span>${inner}</label>`;
  const body = `<div class="seg">${[['save', 'Save'], ['spend', 'Gasto planeado']].map(([v, l]) => `<label><input type="radio" name="kind" value="${v}" ${d.kind === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
    <div class="mute">${L('Para juntar um valor e o manter de parte (fundo de emergência, entrada da casa).', 'Para uma despesa grande com data. O valor entra como gasto previsto nesse mês e muda a previsão do ano.')}</div>
    ${field('Nome', `<input name="name" value="${esc(d.name)}" data-save-ph="ex.: Fundo de emergência" data-spend-ph="ex.: Viagem à China">`)}
    <div class="f2">${lab('Quanto queres juntar (€)', 'Quanto vai custar (€)', moneyIn('target', d.target))}${lab('Até quando', 'Mês do gasto', monthIn('end', d.end))}</div>
    <div class="only-spend">${field('Categoria onde vais registar os gastos', catSelect('categoryId', d.categoryId, { newOpt: false, none: true }))}
      <details class="esthelp" ${d.est ? 'open' : ''}><summary>Não sabes quanto custa? Ajuda a calcular</summary>
        <div class="f2">${field('Voos / transporte (€)', moneyIn('e_transp', d.est?.transp || ''))}${field('Outros (€)', moneyIn('e_other', d.est?.other || ''))}</div>
        <div class="f2">${field('Noites', `<input name="e_nights" inputmode="numeric" value="${d.est?.nights || ''}">`)}${field('€ por noite', moneyIn('e_night', d.est?.night || ''))}</div>
        <div class="f2">${field('Dias', `<input name="e_days" inputmode="numeric" value="${d.est?.days || ''}">`)}${field('€ por dia (comida, passeios)', moneyIn('e_day', d.est?.day || ''))}</div>
        <label class="f"><span>Dividir por</span><select name="e_split">${[1, 2, 3, 4].map(n => `<option ${(d.est?.split || lastSplit()) === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <div class="esttot mute"></div><button type="button" class="btn wide" data-m="useest">Usar este valor</button>
        <div class="mute">Põe valores por cima. Quando tiveres voos ou alojamento reservados, atualiza.</div></details>
      <div class="mute">Para uma viagem, escolhe a categoria dessa viagem (ex.: China). O que gastares nessa categoria é descontado do valor previsto, sem contar duas vezes.</div>
      <div class="sec-h" style="margin-top:14px">Pôr dinheiro de parte (opcional)</div></div>
    <div class="f2">${lab('Começar a juntar em', 'Começar a pôr de parte em', monthIn('start', d.start))}${lab('Já tenho (€)', 'Já tenho de parte (€)', moneyIn('initial', d.initial))}</div>
    <div class="only-save">${field('Rentabilidade anual estimada (%)', `<input name="annualReturn" inputmode="decimal" placeholder="0 se for dinheiro parado" value="${d.annualReturn === '' ? '' : String(d.annualReturn).replace('.', ',')}">`)}</div>`;
  const f = openModal({
    title: p ? 'Editar plan' : 'New plan', body,
    extra: p ? '<button type="button" class="danger" data-m="del">Apagar</button>' : '',
    handlers: { useest(b, f) { const t = estTotal(f); if (!t) { alert('Preenche pelo menos um valor.'); return; } f.elements.target.value = String(t).replace('.', ','); f.elements.target.dispatchEvent(new Event('input')); }, del() { if (confirm('Apagar este plan e as suas entradas?')) { S.plans = S.plans.filter(x => x !== p); S.transactions.forEach(t => { if (t.planId === p.id) t.planId = ''; }); closeModal(); commit(); } } },
    submit(fd) {
      const target = num(fd.target), kind = fd.kind || 'save', start = fd.start || curYM();
      if (!fd.name.trim()) { alert('Dá um nome ao plan.'); return false; }
      if (target <= 0) { alert(kind === 'spend' ? 'Indica quanto vai custar.' : 'Indica quanto queres juntar.'); return false; }
      if (!fd.end) { alert(kind === 'spend' ? 'Indica o mês do gasto.' : 'Indica até quando.'); return false; }
      if (diffM(start, fd.end) < 0) { alert('O início tem de ser antes do mês final.'); return false; }
      const est = kind === 'spend' ? estOf(fd) : null;
      const o = { est, kind, name: fd.name.trim(), target: r2(target), initial: r2(num(fd.initial)), start, end: fd.end, annualReturn: kind === 'spend' ? 0 : num(fd.annualReturn), categoryId: kind === 'spend' ? (fd.categoryId || '') : '', tripId: kind === 'spend' ? (fd.tripId || '') : '' };
      if (p) Object.assign(p, o); else S.plans.push({ id: uid(), contributions: [], ...o });
      commit();
    }
  });
  const sync = () => {
    const k = f.elements.kind.value;
    f.querySelectorAll('[data-save]').forEach(e => { e.textContent = e.dataset[k]; });
    f.querySelectorAll('.only-spend').forEach(e => e.hidden = k !== 'spend');
    f.querySelectorAll('.only-save').forEach(e => e.hidden = k !== 'save');
    f.elements.name.placeholder = f.elements.name.dataset[k + 'Ph'];
  };
  const upEst = () => { const t = estTotal(f), e = estOf(Object.fromEntries(new FormData(f))); f.querySelector('.esttot').innerHTML = t ? (e.split > 1 ? `Total ${fmt(t * e.split)} ÷ ${e.split} → a tua parte: <b>${fmt(t)}</b>` : `Total: <b>${fmt(t)}</b>`) : ''; };
  f.querySelector('.esthelp').addEventListener('input', upEst); f.querySelector('.esthelp').addEventListener('change', upEst); upEst();
  f.querySelectorAll('input[name=kind]').forEach(r => r.addEventListener('change', sync)); sync();
}
function openPlan(id) {
  const p = S.plans.find(x => x.id === id); if (!p) return;
  const c = planCalc(p), spend = p.kind === 'spend';
  const sim = m => { const v = c.fv(m); return `Com <b>${fmt0(m)}</b>/mês chegas a <b>${fmt0(v)}</b> em ${ymShort(p.end)}: <b class="${v >= p.target ? 'pos' : 'neg'}">${v >= p.target ? `sobram ${fmt0(v - p.target)}` : `faltam ${fmt0(p.target - v)}`}</b>.`; };
  const entries = `<div class="card"><h3>${spend ? 'Dinheiro posto de parte' : 'Entradas no plan'}</h3>
      ${spend ? `<div class="mute">Opcional. Regista aqui o que vais guardando para este gasto.</div>` : ''}
      <div class="f2">${field('Valor (€)', moneyIn('c_amount', ''))}${field('Data', dateIn('c_date', todayStr()))}</div>
      <button type="button" class="btn pri wide" data-m="add">+ Registar entrada</button>
      ${p.initial ? `<div class="kv" style="margin-top:8px"><span>Valor inicial</span><b>${fmt(p.initial)}</b></div>` : ''}
      ${[...p.contributions].sort((a, b) => b.date.localeCompare(a.date)).map(x => `<div class="kv"><span>${dateLabel(x.date)} ${x.date.slice(0, 4)}</span><span><b style="color:var(--ink)">${fmt(x.amount)}</b> <button type="button" class="btn small danger" data-m="rm" data-id="${x.id}">✕</button></span></div>`).join('')}
    </div>`;
  const body = spend ? `${KIND_TAG('spend')}
    <div class="gbig" style="margin-top:8px">${fmt(p.target)}</div><div class="mute">em ${ymLabel(p.end)}${c.left ? ` · daqui a ${c.left} ${c.left === 1 ? 'mês' : 'meses'}` : ''}</div>
    ${impactLine(p)}
    ${(() => { const k = compensation(p); if (!k) return ''; return `<div class="card"><h3>Como compensar</h3>
      <div class="mute">Para este gasto não tirar nada à tua poupança, precisas de gastar menos <b>${fmt0(k.need)}/mês</b> durante ${k.months} ${k.months === 1 ? 'mês' : 'meses'}. Uma forma de lá chegar, com base no que gastas em média (${k.nH} ${k.nH === 1 ? 'mês' : 'meses'} registados):</div>
      ${k.cuts.map(x => `<div class="kv"><span>${esc(x.c.name)} <span class="kind ${x.c.kind}">${KINDS[x.c.kind]}</span><div class="mute">média ${fmt0(x.avg)}/mês</div></span><b>−${x.pc}% <span class="mute" style="font-weight:500">(−${fmt0(x.eur)}/mês)</span></b></div>`).join('') || '<div class="mute">Ainda não há gastos ocasionais suficientes para sugerir cortes.</div>'}
      ${k.left > 1 ? `<div class="mute">Mesmo com estes cortes faltam cerca de ${fmt0(k.left)}/mês. O resto sai da tua poupança.</div>` : k.cuts.length ? '<div class="mute pos">Com estes cortes, a viagem fica paga sem mexer na poupança.</div>' : ''}
      <div class="mute">É só uma sugestão: os Extras até −30% e os Essenciais até −10%. Fixos (renda, propinas…) não entram.</div></div>`; })()}
    <label class="bk" style="margin:8px 0"><input type="checkbox" data-m="toggleoff" ${p.off ? '' : 'checked'}><span>Contar na previsão do ano (desliga para "só a pensar")</span></label>
    ${p.est ? `<div class="mute">Estimativa: ${[p.est.transp ? `transporte ${fmt0(p.est.transp)}` : '', p.est.nights ? `${p.est.nights} noites × ${fmt0(p.est.night)}` : '', p.est.days ? `${p.est.days} dias × ${fmt0(p.est.day)}` : '', p.est.other ? `outros ${fmt0(p.est.other)}` : ''].filter(Boolean).join(' + ')}${p.est.split > 1 ? ` ÷ ${p.est.split}` : ''}</div>` : ''}
    <div class="note">Este valor entra como gasto previsto em ${ymLabel(p.end)} e reduz a poupança prevista de ${p.end.slice(0, 4)}. <button type="button" class="btn small" data-m="annual">Ver previsão de ${p.end.slice(0, 4)}</button></div>
    ${p.categoryId || p.tripId ? `<div class="card"><h3>Gastos em ${esc(goalLink(p))}</h3>${bar(c.spent, p.target, 'des')}<div class="kv"><span>Já gasto</span><b>${fmt(c.spent)}</b></div><div class="kv"><span>Ainda disponível</span><b class="${p.target - c.spent >= 0 ? 'pos' : 'neg'}">${fmt(p.target - c.spent)}</b></div></div>` : '<div class="mute" style="margin-top:8px">Sem categoria associada: os gastos reais não são descontados. Associa uma em Editar plan.</div>'}
    ${c.left ? `<div class="kv"><span>Para teres o dinheiro pronto</span><b>${fmt(c.monthly)}/mês</b></div>` : ''}
    <div class="kv"><span>Já posto de parte</span><b>${fmt(c.saved)}</b></div>
    ${entries}`
  : `${KIND_TAG('save')}${bar(c.saved, p.target, 'pou')}
    <div class="kv"><span>Juntado</span><b>${fmt(c.saved)}</b></div><div class="kv"><span>Objetivo</span><b>${fmt(p.target)}</b></div>
    <div class="kv"><span>Prazo</span><b>${ymLabel(p.end)} (${c.left} ${c.left === 1 ? 'mês' : 'meses'})</b></div>
    <div class="kv"><span>Precisas por mês</span><b>${c.monthly ? fmt(c.monthly) : '—'}</b></div>
    ${c.started && c.left && c.saved < p.target ? `<div class="kv"><span>Ritmo atual</span><b>${fmt0(c.pace)}/mês</b></div><div class="kv"><span>A este ritmo chegas a</span><b>${fmt0(c.projected)}</b></div>` : ''}
    <div class="kv"><span>Estado</span><b class="${c.cls}">${c.status}</b></div>
    ${p.annualReturn ? `<div class="mute">Cálculos assumem ${String(p.annualReturn).replace('.', ',')}% de rentabilidade anual. É uma estimativa, não uma garantia.</div>` : ''}
    ${c.left ? `<div class="card"><h3>Simular</h3>${field('Quanto consigo pôr de parte por mês (€)', moneyIn('sim', Math.ceil(c.monthly)))}<div id="simOut">${sim(Math.ceil(c.monthly))}</div></div>` : ''}
    ${entries}`;
  const f = openModal({
    title: p.name, body, extra: '<button type="button" data-m="edit">Editar plan</button>',
    handlers: {
      edit() { openPlanEdit(p.id); },
      toggleoff(b) { p.off = !b.checked; save(); render(); openPlan(p.id); },
      annual() { closeModal(); fy = +p.end.slice(0, 4); wealthMode = 'ano'; view = 'wealth'; render(); window.scrollTo(0, 0); },
      add(b, f) { const a = num(f.elements.c_amount.value); if (a === 0) { alert('Indica um valor (negativo para retirar).'); return; } p.contributions.push({ id: uid(), date: f.elements.c_date.value || todayStr(), amount: r2(a) }); save(); render(); openPlan(p.id); },
      rm(b) { p.contributions = p.contributions.filter(x => x.id !== b.dataset.id); save(); render(); openPlan(p.id); }
    }
  });
  if (f.elements.sim) f.elements.sim.addEventListener('input', e => { $('#simOut').innerHTML = sim(num(e.target.value)); });
}

let wealthMode = 'mes', fy = +curYM().slice(0, 4);
function vWealth() {
  const seg = `<div class="seg">${[['mes', 'Mês'], ['ano', 'Ano'], ['contas', 'Contas']].map(([v, l]) => `<label><input type="radio" name="wmode" value="${v}" ${wealthMode === v ? 'checked' : ''} data-act="wmode"><span>${l}</span></label>`).join('')}</div>`;
  if (wealthMode === 'ano') return seg + vAnnual();
  if (wealthMode === 'contas') return seg + vMonthly();
  return seg + msw() + vSummaries([vm].filter(m => diffM(m, curYM()) >= 0 && diffM(firstYM(), m) >= 0));
}
/* ---------- Resumo (Mês e Ano) ---------- */
let rPeriod = 'mes', evoKey = '';
const PERIODS = [['mes', 'Mês'], ['tri', 'Trimestre'], ['ano', 'Ano'], ['sempre', 'Sempre']];
function periodMonths() {
  const [y, m] = ymParts(vm), cur = curYM(); let ms = [];
  if (rPeriod === 'mes') ms = [vm];
  else if (rPeriod === 'tri') { const q0 = Math.floor((m - 1) / 3) * 3 + 1; ms = [0, 1, 2].map(i => `${y}-${pad(q0 + i)}`); }
  else if (rPeriod === 'ano') ms = Array.from({ length: 12 }, (_, i) => `${y}-${pad(i + 1)}`);
  else for (let k = firstYM(); diffM(k, cur) >= 0; k = addM(k, 1)) ms.push(k);
  const f0 = firstYM();
  return ms.filter(k => diffM(k, cur) >= 0 && diffM(f0, k) >= 0);
}
function periodLabel() {
  const [y, m] = ymParts(vm);
  return { mes: ymLabel(vm), tri: `${Math.floor((m - 1) / 3) + 1}º trimestre de ${y}`, ano: String(y), sempre: `Desde ${ymLabel(firstYM())}` }[rPeriod];
}
// Um membro de agrupamento: cat:<id>, grp:<id>, rec:<id> ou trip:<id>.
const memberHit = (it, k) => { const [t, id] = k.split(':'); return t === 'cat' ? it.categoryId === id : t === 'grp' ? cat(it.categoryId)?.groupId === id : t === 'rec' ? it.rid === id : t === 'trip' ? it.tripId === id : false; };
const memberName = k => { const [t, id] = k.split(':'); return t === 'cat' ? catName(id) : t === 'grp' ? `Grupo ${S.groups.find(g => g.id === id)?.name || '?'}` : t === 'rec' ? `Fixo ${S.recurring.find(r => r.id === id)?.name || '?'}` : `Viagem ${S.trips.find(x => x.id === id)?.name || '?'}`; };
const sumOf = list => list.reduce((a, it) => a + it.amount, 0);
const rowKV = (label, v, n, extra = '') => `<div class="kv"><span>${label}${extra}</span><b>${fmt0(v)}${n > 1 ? `<span class="mute" style="font-weight:500"> · ${fmt0(v / n)}/mês</span>` : ''}</b></div>`;
function vSummaries(ms, yearMode = false) {
  const n = ms.length;
  let h = '';
  if (false) h += `<div class="seg">${PERIODS.map(([v, l]) => `<label><input type="radio" name="rper" value="${v}" ${rPeriod === v ? 'checked' : ''} data-act="rper"><span>${l}</span></label>`).join('')}</div>`;
  if (false) h += rPeriod === 'sempre' ? `<div class="msw"><span style="margin:auto">${periodLabel()}</span></div>` : `<div class="msw"><button data-act="rprev" aria-label="Anterior">‹</button><span>${periodLabel()}</span><button data-act="rnext" aria-label="Seguinte">›</button></div>`;
  if (!n) return h + `<div class="empty">${yearMode ? 'Ainda não há dados deste ano.' : 'Não há dados neste mês. Para meses futuros, vê o separador Ano.'}</div>`;
  const items = ms.flatMap(m => monthItems(m)), inc = items.filter(i => i.type === 'income'), exp = items.filter(i => i.type === 'expense' && cat(i.categoryId)?.kind !== 'poupanca');
  const totInc = sumOf(inc), totExp = sumOf(exp);
  h += yearMode ? `<div class="sec-h" style="margin-top:18px">O que já aconteceu em ${fy}</div><div class="mute" style="margin:0 4px">${n} ${n === 1 ? 'mês' : 'meses'} com dados · os valores por mês são médias</div>` : '';
  // 1. Ganhos
  const salCat = S.categories.filter(c => c.kind === 'receita' && norm(c.name).startsWith('salario')).map(c => c.id);
  const sal = inc.filter(i => salCat.includes(i.categoryId)), other = inc.filter(i => !salCat.includes(i.categoryId));
  const byNote = list => { const o = {}; for (const i of list) o[i.note || catName(i.categoryId)] = (o[i.note || catName(i.categoryId)] || 0) + i.amount; return Object.entries(o).sort((a, b) => b[1] - a[1]); };
  const byCatL = list => { const o = {}; for (const i of list) o[i.categoryId] = (o[i.categoryId] || 0) + i.amount; return Object.entries(o).sort((a, b) => b[1] - a[1]); };
  h += `<div class="card"><h3>Ganhos</h3>${rowKV('<b style="color:var(--ink)">Salário total</b>', sumOf(sal), n)}${byNote(sal).map(([k, v]) => rowKV(`&nbsp;&nbsp;${esc(k)}`, v, n)).join('')}
    ${other.length ? rowKV('<b style="color:var(--ink)">Outros ganhos</b>', sumOf(other), n) + byNote(other).map(([k, v]) => rowKV(`&nbsp;&nbsp;${esc(k)}`, v, n)).join('') : ''}
    <div class="kv" style="border-top:1px solid var(--line);margin-top:6px;padding-top:8px"><span>Total</span><b>${fmt0(totInc)}</b></div></div>`;
  // 2. Gastos por grupo
  const byGroup = {}; for (const i of exp) { const g = cat(i.categoryId)?.groupId || '?'; (byGroup[g] = byGroup[g] || []).push(i); }
  const groups = Object.entries(byGroup).map(([g, l]) => [g, l, sumOf(l)]).sort((a, b) => b[2] - a[2]), gmax = Math.max(1, ...groups.map(g => g[2]));
  h += `<div class="card"><h3>Gastos por grupo</h3><div class="mute">A barra e a percentagem mostram o peso de cada grupo no total gasto. Toca num grupo para ver as categorias.</div>${groups.map(([g, l, v]) => `<details class="gsum"><summary><span>${esc(S.groups.find(x => x.id === g)?.name || 'Sem grupo')} <span class="mute" style="font-weight:500">${pct(v / (totExp || 1) * 100)}</span></span><b>${fmt0(v)}${n > 1 ? `<span class="mute" style="font-weight:500"> · ${fmt0(v / n)}/mês</span>` : ''}</b>${bar(v, totExp || 1, 'des')}</summary>${byCatL(l).map(([c, x]) => rowKV(`&nbsp;&nbsp;${esc(catName(c))}`, x, n)).join('')}</details>`).join('') || '<div class="mute">Sem gastos.</div>'}
    <div class="kv" style="border-top:1px solid var(--line);margin-top:6px;padding-top:8px"><span>Total gasto</span><b>${fmt0(totExp)}</b></div></div>`;
  // 3. Fixos e ocasionais
  const fx = sumOf(exp.filter(i => i.src === 'r')), oc = sumOf(exp.filter(i => i.src !== 'r'));
  h += `<div class="card"><h3>Fixos e ocasionais</h3>${rowKV('Fixos (já comprometidos)', fx, n, totInc ? ` <span class="mute">${pct(fx / totInc * 100)} do ganho</span>` : '')}${bar(fx, totExp || 1, 'nec')}
    ${rowKV('Ocasionais', oc, n, totInc ? ` <span class="mute">${pct(oc / totInc * 100)} do ganho</span>` : '')}${bar(oc, totExp || 1, 'des')}
    <div class="mute">Depois dos fixos, sobram ${fmt0((totInc - fx) / n)} por mês para tudo o resto.</div></div>`;
  // 4. Por conta
  if (S.accounts.length) {
    const def = defAcc();
    h += `<div class="card"><h3>Por conta</h3>${S.accounts.map(a => {
      const its = items.filter(i => (i.accountId || def) === a.id || i.toAccountId === a.id);
      const ins = sumOf(its.filter(i => i.type === 'income' || i.toAccountId === a.id || (i.type === 'settle' && i.dir > 0))), outs = its.filter(i => i.type !== 'income' && i.type !== 'settle' && (i.accountId || def) === a.id).reduce((x, i) => x + (i.acctAmount ?? i.amount), 0) + sumOf(its.filter(i => i.type === 'settle' && i.dir < 0));
      return its.length ? `<div class="kv"><span>${esc(a.name)}</span><b><span class="pos">+${fmt0(ins)}</span> <span class="neg">−${fmt0(outs)}</span></b></div>` : '';
    }).join('') || '<div class="mute">Sem movimentos.</div>'}</div>`;
  }
  // 5. Partilhado
  const sh = exp.filter(i => (i.split || 1) > 1 || i.joint || (i.pct != null && i.pct < 100));
  if (sh.length) {
    const full = sh.reduce((a, i) => a + (i.total ?? i.amount * i.split), 0);
    h += `<div class="card"><h3>Partilhado</h3><div class="kv"><span>${sh.length} gastos divididos</span><b>${fmt0(full)} no total</b></div><div class="kv"><span>A tua parte</span><b>${fmt0(sumOf(sh))}</b></div>
      <div class="mute">${pct(sumOf(sh) / (totExp || 1) * 100)} dos teus gastos são partilhados.</div>${byCatL(sh).slice(0, 6).map(([c, x]) => rowKV(`&nbsp;&nbsp;${esc(catName(c))}`, x, 1)).join('')}</div>`;
  }
  // Viagens: cada categoria do grupo Viagens é uma viagem (total desde sempre e neste período)
  const tg = travelGroup(S);
  if (tg) {
    const trips = S.categories.filter(c => c.groupId === tg.id).map(c => { const all = S.transactions.filter(t => t.categoryId === c.id && t.type === 'expense'), inP = all.filter(t => ms.includes(t.date.slice(0, 7))); return { c, all: sumOf(all), inP: sumOf(inP), n: all.length }; }).filter(r => r.n).sort((a, b) => b.all - a.all);
    h += `<div class="card"><h3>Viagens</h3><div class="mute">Cada categoria do grupo ${esc(tg.name)} é uma viagem. Total de sempre.</div>${trips.map(r => `<button class="row" data-act="catdetail" data-id="${r.c.id}"><div class="l"><div>${esc(r.c.name)}</div>${r.inP && r.inP !== r.all ? `<div class="mute">${fmt0(r.inP)} neste período</div>` : ''}</div><div class="r">${fmt0(r.all)} ›</div></button>`).join('') || '<div class="mute">Ainda sem gastos em viagens.</div>'}
      <button class="btn wide" data-act="new-cat" data-id="${tg.id}">+ Nova viagem</button></div>`;
  }
  // 7. Os teus agrupamentos
  h += `<div class="sec-h" style="margin-top:18px">Os teus agrupamentos</div>`;
  h += S.customGroups.map(g => {
    const its = items.filter(i => g.members.some(k => memberHit(i, k))), gi = sumOf(its.filter(i => i.type === 'income')), ge = sumOf(its.filter(i => i.type === 'expense'));
    return `<div class="card"><h3>${esc(g.name)}<button class="btn small" data-act="edit-cgroup" data-id="${g.id}">Editar</button></h3>
      ${gi ? rowKV('Ganho', gi, n) : ''}${ge ? rowKV('Gasto', ge, n) : ''}${!gi && !ge ? '<div class="mute">Nada neste período.</div>' : ''}
      ${g.members.map(k => { const v = sumOf(its.filter(i => memberHit(i, k))); return v ? rowKV(`&nbsp;&nbsp;${esc(memberName(k))}`, v, n) : ''; }).join('')}</div>`;
  }).join('') || '<div class="mute" style="margin:0 4px">Junta categorias, grupos, fixos ou viagens num só total. Ex.: "Salário total", "Carro" (Gasolina + Portagens).</div>';
  h += `<button class="btn wide" data-act="new-cgroup">+ Criar agrupamento</button>`;
  // 6. Evolução
  const opts = [['', '— escolhe —'], ...S.customGroups.map(g => ['cg:' + g.id, `★ ${g.name}`]), ...S.groups.map(g => ['grp:' + g.id, `Grupo: ${g.name}`]), ...S.categories.map(c => ['cat:' + c.id, c.name])];
  h += `<div class="card"><h3>Evolução mês a mês</h3><select class="evo" data-act="evo" style="width:100%;padding:10px;border-radius:10px;border:1px solid var(--line);background:var(--card);color:var(--ink);font-size:16px">${opts.map(([v, l]) => `<option value="${v}" ${v === evoKey ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  if (evoKey) {
    const end = diffM(ms.at(-1), curYM()) >= 0 ? ms.at(-1) : curYM(), rows = [];
    const keys = evoKey.startsWith('cg:') ? (S.customGroups.find(g => 'cg:' + g.id === evoKey)?.members || []) : [evoKey];
    for (let i = 11; i >= 0; i--) { const m = addM(end, -i); if (diffM(firstYM(), m) < 0) continue; rows.push([m, sumOf(monthItems(m).filter(it => keys.some(k => memberHit(it, k)) && (it.type === 'income' || cat(it.categoryId)?.kind !== 'poupanca' || keys.length)))]); }
    const used = rows.filter(r => r[1] > 0), avg = used.length ? sumOf(used.map(r => ({ amount: r[1] }))) / used.length : 0, mx = Math.max(1, ...rows.map(r => r[1]));
    h += `<div class="mute" style="margin:8px 0">Média nos meses com valores: <b>${fmt0(avg)}</b></div>${rows.map(([m, v]) => `<div class="rule" style="margin:6px 0"><div class="hd"><span style="text-transform:capitalize">${ymShort(m)}</span><b>${fmt0(v)}</b></div>${bar(v, mx, 'pou')}</div>`).join('')}`;
  }
  return h + '</div>';
}
function openCGroup(id) {
  const g = id ? S.customGroups.find(x => x.id === id) : null, sel = new Set(g?.members || []);
  const box = (k, label) => `<label class="bk" style="margin:4px 0"><input type="checkbox" name="mem" value="${k}" ${sel.has(k) ? 'checked' : ''}><span>${esc(label)}</span></label>`;
  const body = field('Nome', `<input name="name" value="${esc(g?.name || '')}" placeholder="ex.: Salário total, Carro, Casa">`)
    + `<div class="mute">Escolhe o que entra neste agrupamento.</div>`
    + S.groups.map(gr => `<div class="grp">${esc(gr.name)}</div>${box('grp:' + gr.id, `Grupo inteiro: ${gr.name}`)}${S.categories.filter(c => c.groupId === gr.id).map(c => box('cat:' + c.id, c.name)).join('')}`).join('')
    + (S.recurring.length ? `<div class="grp">Fixos</div>${S.recurring.map(r => box('rec:' + r.id, r.name)).join('')}` : '')
    + (S.trips.length ? `<div class="grp">Viagens</div>${S.trips.map(t => box('trip:' + t.id, t.name)).join('')}` : '');
  openModal({
    title: g ? 'Editar agrupamento' : 'Novo agrupamento', body,
    extra: g ? '<button type="button" class="danger" data-m="del">Apagar</button>' : '',
    handlers: { del() { if (confirm('Apagar este agrupamento? Os movimentos não são afetados.')) { S.customGroups = S.customGroups.filter(x => x !== g); if (evoKey === 'cg:' + g.id) evoKey = ''; closeModal(); commit(); } } },
    submit(fd, f) {
      const members = [...f.querySelectorAll('input[name=mem]:checked')].map(x => x.value);
      if (!fd.name.trim()) { alert('Dá um nome ao agrupamento.'); return false; }
      if (!members.length) { alert('Escolhe pelo menos uma coisa.'); return false; }
      if (g) Object.assign(g, { name: fd.name.trim(), members }); else S.customGroups.push({ id: uid(), name: fd.name.trim(), members });
      commit();
    }
  });
}

function vAnnual() {
  const yf = yearForecast(fy), oa = occAverage(), cur = curYM();
  const noPlan = yf.poupado + yf.planned;
  const cy = +cur.slice(0, 4);
  const yrs = fy === cy ? [cy - 1, cy, cy + 1] : fy < cy ? [fy, fy + 1, fy + 2] : [fy - 2, fy - 1, fy].map(x => x < cy - 1 ? x : x);
  let h = `<div class="msel"><div class="mbar"><button data-act="yprev" aria-label="Ano anterior" ${fy <= +firstYM().slice(0, 4) ? 'disabled' : ''}>‹</button><span class="mlabel" style="cursor:default">${fy}${fy !== cy ? `<span class="tag ${fy > cy ? 'fut' : ''}">${fy > cy ? 'previsão' : 'passado'}</span>` : ''}</span><button data-act="ynext" aria-label="Ano seguinte">›</button></div></div>
  <div class="card hero"><h3>Poupança prevista em ${fy}</h3><div class="big ${yf.poupado >= 0 ? 'pos' : 'neg'}">${fmt0(yf.poupado)}</div>
    <div class="mute">${yf.income ? `${pct(yf.poupado / yf.income * 100)} do que vais ganhar` : ''}${yf.planned ? ` · sem os gastos planeados seriam ${fmt0(noPlan)}` : ''}</div>
    <div class="grid2"><div class="stat"><small>Ganho previsto</small><b>${fmt0(yf.income)}</b></div><div class="stat"><small>Gastos previstos</small><b>${fmt0(yf.gastos)}</b></div>
    <div class="stat"><small>Gastos planeados</small><b>${fmt0(yf.planned)}</b></div><div class="stat"><small>Por mês, em média</small><b>${fmt0(yf.poupado / 12)}</b></div></div></div>`;
  h += `<div class="card"><h3>Mês a mês</h3>${yf.months.map(x => `<div class="kv" style="align-items:center"><span style="text-transform:capitalize;color:var(--ink)">${MESES[+x.m.slice(5) - 1].slice(0, 3)}${x.real ? '' : `<span class="tag ${x.current ? '' : 'fut'}">${x.current ? 'atual' : 'previsão'}</span>`}<div class="mute" style="text-transform:none">ganho ${fmt0(x.income)} · gastos ${fmt0(x.gastos + x.plannedTot)}${x.plannedTot ? ` (inclui ${fmt0(x.plannedTot)} planeados)` : ''}</div></span><b class="${x.poupado >= 0 ? 'pos' : 'neg'}">${fmt0(x.poupado)}</b></div>`).join('')}</div>`;
  h += `<div class="card"><h3>Como é feita a previsão</h3><div class="mute">Meses passados: valores reais. Meses seguintes: os fixos (os que variam entram com a estimativa), mais os gastos ocasionais médios, mais os gastos planeados (Plan).</div>
    <form data-form="occ">${field(`Gastos ocasionais por mês (média real: ${fmt0(oa.avg)}, de ${oa.months} ${oa.months === 1 ? 'mês' : 'meses'})`, moneyIn('occ', S.forecast.occ != null ? S.forecast.occ : Math.round(oa.avg)))}
    <div class="btns"><button class="btn pri">Usar este valor</button>${S.forecast.occ != null ? '<button type="button" class="btn" data-act="occ-reset">Voltar à média real</button>' : ''}</div></form></div>`;
  const sp = S.plans.filter(p => p.kind === 'spend' && p.end.startsWith(fy + '-') && diffM(curYM(), p.end) >= 0).sort((a, b) => a.end.localeCompare(b.end));
  if (sp.length) {
    const scen = on => { const keep = sp.map(p => p.off); sp.forEach(p => { p.off = !on(p); }); MEMO.clear(); const v = yearForecast(fy).poupado; sp.forEach((p, i) => { p.off = keep[i]; }); MEMO.clear(); return v; };
    const all = scen(() => true), none = scen(() => false);
    h += `<div class="card"><h3>Gastos planeados em ${fy}</h3><div class="mute">Liga e desliga cada um para veres cenários. Os desligados ficam guardados, só não entram na previsão.</div>
      ${sp.map(p => { const amt = Math.max(0, p.target - planCalc(p).spent); return `<div class="prow"><label class="sw"><input type="checkbox" data-act="plan-toggle" data-id="${p.id}" ${p.off ? '' : 'checked'}><span></span></label><button class="lnk" data-act="plan" data-id="${p.id}"><b>${esc(p.name)}</b><span class="mute"> · ${MESES[+p.end.slice(5) - 1].slice(0, 3)}</span></button><b class="${p.off ? 'mute' : 'neg'}">−${fmt0(amt)}</b></div>`; }).join('')}
      <div class="kv" style="border-top:1px solid var(--line);margin-top:6px;padding-top:8px"><span>Poupança com os ligados</span><b class="${yf.poupado >= 0 ? 'pos' : 'neg'}">${fmt0(yf.poupado)}</b></div>
      <div class="kv"><span>Se fizeres todos</span><b>${fmt0(all)}</b></div><div class="kv"><span>Sem nenhum</span><b>${fmt0(none)}</b></div>
      <div class="mute">Objetivo da Budget rule (${S.rules.poupanca}% do ganho): ${fmt0(yf.income * S.rules.poupanca / 100)}.</div></div>`;
  }
  h += vSummaries(Array.from({ length: 12 }, (_, i) => `${fy}-${pad(i + 1)}`).filter(m => diffM(m, curYM()) >= 0 && diffM(firstYM(), m) >= 0), true);
  return h;
}
function vMonthly() {
  const cur = curYM(), isCur = vm === cur, upto = isCur ? null : `${vm}-31`, fut = diffM(cur, vm) > 0;
  const nw = netWorth(upto), prevM = addM(vm, -1), prev = netWorth(`${prevM}-31`);
  const totInv = S.accounts.filter(a => a.kind === 'investimento');
  const inv = totInv.reduce((x, a) => x + accInvested(a, upto), 0), invV = totInv.reduce((x, a) => x + accValue(a, upto), 0);
  let h = msw(true) + (fut ? `<div class="note">Ainda não há valores para meses futuros. Para veres o que se prevê, usa o separador Ano.</div>` : '') + `<div class="card hero"><h3>Total ${isCur ? 'hoje' : `no fim de ${MESES[+vm.slice(5) - 1]} ${vm.slice(0, 4)}`}</h3><div class="big">${fmt(nw)}</div>
    <div class="mute">${nw - prev >= 0 ? '+' : '−'}${fmt0(Math.abs(nw - prev))} desde o fim de ${MESES[+prevM.slice(5) - 1]}</div>
    ${inv ? `<div class="grid2"><div class="stat"><small>Investido</small><b>${fmt0(inv)}</b></div><div class="stat"><small>Ganho dos investimentos</small><b class="${invV - inv >= 0 ? 'pos' : 'neg'}">${fmt0(invV - inv)}${inv ? ` (${((invV - inv) / inv * 100).toFixed(1).replace('.', ',')}%)` : ''}</b></div></div>` : ''}</div>`;
  h += `<div class="card" style="padding:2px 14px">` + (S.accounts.map(a => {
    const v = accValue(a, upto), i = accInvested(a, upto), last = accLastDate(a);
    return `<button class="row" data-act="acc" data-id="${a.id}"><div class="l"><div><b>${esc(a.name)}</b></div><div class="mute">${ACC[a.kind]}${last ? ` · atualizado a ${dateLabel(last)}` : ' · toca para pôr o saldo'}</div></div>
      <div class="r">${fmt0(v)}${a.kind === 'investimento' && i ? `<div class="${v - i >= 0 ? 'pos' : 'neg'}" style="font-size:13px">${v - i >= 0 ? '+' : '−'}${fmt0(Math.abs(v - i))}</div>` : ''}</div></button>`;
  }).join('') || '<div class="empty">Ainda não tens contas.</div>') + '</div>';
  h += `<button class="btn pri wide" data-act="new-acc">+ Nova conta</button>`;
  if (S.accounts.length) {
    const end = fut ? cur : vm, rows = []; for (let i = 0; i < 12; i++) { const m = addM(end, -i); rows.push([m, netWorth(`${m}-31`)]); }
    const max = Math.max(...rows.map(r => r[1]), 1);
    h += `<div class="card"><h3>Evolução (fim de cada mês)</h3>${rows.map(([m, v]) => `<div class="rule" style="margin:8px 0"><div class="hd"><span style="text-transform:capitalize">${ymShort(m)}</span><b>${fmt0(v)}</b></div>${bar(v, max, 'pou')}</div>`).join('')}</div>`;
  }
  return h;
}

let openSection = '';
function vSettings() {
  const R = S.rules, tot = R.necessidade + R.desejo + R.poupanca;
  const op = k => openSection === k ? 'open' : '';
  return `
  <details class="card" ${op('rules')} data-sec="rules"><summary>Budget rule</summary>
    <form data-form="rules"><div class="mute" style="margin-top:8px">Como queres dividir o que recebes por mês.</div>
    <div class="f2" style="grid-template-columns:1fr 1fr 1fr">${['necessidade', 'desejo', 'poupanca'].map(k => field(KINDS_PL[k] + ' %', `<input name="${k}" inputmode="decimal" value="${R[k]}">`)).join('')}</div>
    <div class="mute">Soma atual: <b class="${tot === 100 ? 'pos' : 'neg'}">${tot}%</b></div>
    <button class="btn pri wide">Guardar regra</button></form>
  </details>
  <details class="card" ${op('cats')} data-sec="cats"><summary>Categorias e limites</summary>
    <div class="mute" style="margin-top:8px">Toca numa categoria para mudar o nome, o tipo ou definir um limite mensal.</div>
    ${S.groups.map(g => `<div class="grp"><span>${esc(g.name)}</span><span><button class="btn small" data-act="edit-group" data-id="${g.id}">Editar</button> <button class="btn small" data-act="new-cat" data-id="${g.id}">+</button></span></div>
      ${S.categories.filter(c => c.groupId === g.id).map(c => `<button class="row" data-act="edit-cat" data-id="${c.id}"><div class="l"><div>${esc(c.name)}<span class="kind ${c.kind}">${KINDS[c.kind]}</span></div></div><div class="r mute">${c.budget ? fmt0(c.budget) + '/mês' : ''}</div></button>`).join('')}`).join('')}
    <button class="btn wide" data-act="new-group">+ Novo grupo</button>
  </details>
  <details class="card" ${op('fixed')} data-sec="fixed"><summary>Despesas fixas</summary>
    <div class="mute" style="margin-top:8px">Entram automaticamente em cada mês, a partir do mês de início.</div>
    ${S.recurring.map(r => `<button class="row" data-act="edit-rec" data-id="${r.id}"><div class="l"><div>${esc(r.name)}</div><div class="mute">${FREQ[r.freq] || r.freq + ' meses'}${r.variable ? ' · varia' : ''} · ${esc(catName(r.categoryId))}${r.end ? ` · até ${ymShort(r.end)}` : ''}</div></div><div class="r">${amt(r)}</div></button>`).join('') || '<div class="empty">Sem fixos.</div>'}
    <button class="btn pri wide" data-act="new-rec">+ Novo fixo</button>
  </details>
  <details class="card" ${op('look')} data-sec="look"><summary>Cores</summary>
    <div class="f"><span>Modo</span><div class="seg">${[['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Escuro']].map(([v, l]) => `<label><input type="radio" name="tmode" value="${v}" ${(S.theme.mode || 'auto') === v ? 'checked' : ''} data-act="tmode"><span>${l}</span></label>`).join('')}</div>
      <div class="mute" style="margin-top:6px">Automático segue o modo do telemóvel.</div></div>
    <div class="f"><span>Paleta</span><div class="pals">${[...PALETTES.map(p => ({ id: p.id, name: p.name, v: isDark() ? p.dark : p.light, own: false })), ...S.theme.custom.map(x => ({ id: x.id, name: x.name, v: customVars(x.c), own: true }))].map(p => `
      <div class="pal ${S.theme.palette === p.id ? 'on' : ''}"><button type="button" data-act="palette" data-id="${p.id}"><span class="strip">${swatchStrip(p.v)}</span><span class="pn">${esc(p.name)}</span></button>${p.own ? `<button type="button" class="btn small" data-act="edit-palette" data-id="${p.id}">Editar</button>` : ''}</div>`).join('')}</div>
      <button type="button" class="btn wide" data-act="new-palette">+ Criar paleta</button>
      <div class="mute" style="margin-top:6px">As paletas prontas têm versão clara e escura, conforme o modo acima. Escolher uma paleta limpa os ajustes finos abaixo.</div></div>
    <form data-form="look"><div class="sec-h" style="margin:14px 0 0">Ajustes finos</div>${field('Nome no topo da Home', `<input name="appName" value="${esc(S.theme.appName)}">`)}
    <div class="f"><span>Cor principal</span><div class="swatches"><label title="Da paleta"><input type="radio" name="color" value="" ${!S.theme.color ? 'checked' : ''}><i style="background:${paletteVars().pri}"></i></label>${COLORS.map(c => `<label><input type="radio" name="color" value="${c}" ${S.theme.color === c ? 'checked' : ''}><i style="background:${c}"></i></label>`).join('')}
    <label class="custom"><input type="color" name="custom" value="${hexOf(S.theme.color || paletteVars().pri)}"><i>+</i></label></div></div>
    <div class="f"><span>Cores da regra</span><div class="f2" style="grid-template-columns:1fr 1fr 1fr">${['necessidade', 'desejo', 'poupanca'].map(k => `<label class="f" style="margin:0"><span>${KINDS_PL[k]}</span><input type="color" name="k_${k}" value="${hexOf(S.theme.kinds[k] || paletteVars()[{ necessidade: 'k-nec', desejo: 'k-des', poupanca: 'k-pou' }[k]])}" style="height:44px;padding:4px"></label>`).join('')}</div></div>
    <div class="f"><span>Cores dos números</span><div class="f2" style="grid-template-columns:1fr 1fr 1fr">${Object.keys(STATUS_COLORS).map(k => `<label class="f" style="margin:0"><span class="${k}">${STATUS_LABELS[k]}</span><input type="color" name="s_${k}" value="${hexOf(S.theme.status[k] || paletteVars()[k])}" style="height:44px;padding:4px"></label>`).join('')}</div>
    <div class="mute">Positivo: poupado, ganhos, objetivo atingido. Negativo: excessos e valores abaixo de zero. Aviso: planos atrasados.</div></div>
    <button class="btn pri wide">Guardar aparência</button> <button type="button" class="btn wide" data-act="reset-look">Limpar ajustes finos</button></form>
  </details>
  ${cloudSection()}
  <details class="card" ${op('data')} data-sec="data"><summary>Dados e cópia de segurança</summary>
    <form data-form="start" style="margin-top:8px">${field('Os dados começam em', monthIn('startMonth', firstYM()))}<button class="btn wide" style="margin-top:0">Guardar início</button></form>
    <div class="mute">Não se pode andar para meses antes deste. Movimentos anteriores deixam de contar.</div>
    <div class="note">Os dados ficam guardados apenas neste dispositivo. Para passar do telemóvel para o computador (ou fazer cópia de segurança), exporta aqui e importa no outro lado.</div>
    <div class="btns grid2b"><button class="btn" data-act="export">Exportar</button><button class="btn" data-act="import">Importar</button>
    <button class="btn" data-act="example">Carregar exemplo</button><button class="btn danger" data-act="reset">Apagar tudo</button></div>
    <input type="file" id="importFile" accept="application/json,.json" hidden>
  </details>
  <div class="mute" style="text-align:center;margin-top:16px">Piggle · versão 74</div>`;
}

/* ---------- Formulários ---------- */
function openTx(id) {
  const t = id ? S.transactions.find(x => x.id === id) : null;
  const d = t || { type: 'expense', amount: '', categoryId: firstCat('expense'), date: vm === curYM() ? todayStr() : `${vm}-01`, note: '', planId: '', tripId: '', split: lastSplit() };
  const body = typeSeg(d.type, true) + field('Valor total (€)', moneyIn('amount', t ? (t.total ?? t.amount) : '', true)) + `<div class="notransfer"><div class="onlyexpense">${splitSeg(d.split || 1)}</div>${field('Categoria', catSelect('categoryId', d.categoryId || firstCat('expense')))}${newCatFields()}</div>`
    + accFields(d) + `<div class="mute notransfer-hint" hidden>Uma transferência só muda o saldo das duas contas. Não conta como ganho nem como gasto.</div>`
    + `<div class="f2">${field('Data', dateIn('date', d.date))}${field('Nota', `<input name="note" value="${esc(d.note)}" placeholder="opcional">`)}</div>`
    + (S.plans.length ? '<div class="notransfer onlyexpense">' + field('Associar a um plan (opcional)', `<select name="planId"><option value="">— nenhum —</option>${S.plans.map(p => `<option value="${p.id}" ${p.id === d.planId ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>`) + '</div>' : '');
  const f = openModal({
    title: t ? 'Editar movimento' : 'Novo movimento', body,
    extra: t ? '<button type="button" class="danger" data-m="del">Apagar</button>' : '<button type="button" data-m="bulk">Extrato</button>',
    handlers: { bulk() { openExtrato(); }, del() { if (confirm('Apagar este movimento?')) { S.transactions = S.transactions.filter(x => x !== t); closeModal(); commit(); } } },
    submit(fd) {
      const amount = num(fd.amount);
      if (amount <= 0) { alert('Indica um valor maior que zero.'); return false; }
      if (!fd.date) { alert('Indica a data.'); return false; }
      if (fd.date.slice(0, 7) < firstYM()) { alert(`Os dados começam em ${ymLabel(firstYM())}. Escolhe uma data a partir daí (ou muda o início em Definições › Dados).`); return false; }
      if (fd.type === 'transfer') {
        if (!fd.toAccountId || fd.toAccountId === fd.accountId) { alert('Escolhe duas contas diferentes.'); return false; }
        const o = { type: 'transfer', total: r2(amount), split: 1, amount: r2(amount), categoryId: '', date: fd.date, note: (fd.note || '').trim(), planId: '', tripId: '', accountId: fd.accountId, toAccountId: fd.toAccountId };
        if (t) Object.assign(t, o); else { const n = { id: uid(), at: Date.now(), ...o }; if (!holdIfDup('tx', n, n.type, n.total ?? n.amount)) S.transactions.push(n); }
        vm = fd.date.slice(0, 7); commit(); return;
      }
      const tripId = '';
      const categoryId = resolveCat(fd); if (!categoryId) return false;
      const split = fd.type === 'income' ? 1 : (+fd.split || 1);
      const o = { type: fd.type, total: r2(amount), split, amount: r2(amount / split), categoryId, date: fd.date, note: (fd.note || '').trim(), planId: fd.planId || '', tripId, ...accPick({ ...fd, categoryId }) };
      if (t) Object.assign(t, o); else { const n = { id: uid(), at: Date.now(), ...o }; if (!holdIfDup('tx', n, n.type, n.total ?? n.amount)) S.transactions.push(n); }
      vm = fd.date.slice(0, 7); commit();
    }
  });
  wireNewCat(f); wireTypeCat(f); wireSplit(f); wireAcc(f);
  const hint = () => {
    const ty = f.elements.type.value;
    f.querySelector('.notransfer-hint').hidden = ty !== 'transfer';
    f.querySelectorAll('.onlyexpense').forEach(e => e.hidden = ty !== 'expense');
    const row = f.querySelector('.accrow'); if (row) row.classList.toggle('single', f.querySelector('.tobox').hidden);
    if (ty === 'transfer' && f.elements.toAccountId && !f.elements.toAccountId.value) { const o = S.accounts.find(a => a.id !== f.elements.accountId.value); if (o) f.elements.toAccountId.value = o.id; }
  };
  f.addEventListener('change', hint); hint();
  f.closest('.sheet').classList.add('tall');
  if (!t) setTimeout(() => f.elements.amount.focus(), 60);
}

function openRec(id, month) {
  const r = id ? S.recurring.find(x => x.id === id) : null;
  const d = r || { name: '', type: 'expense', amount: '', categoryId: firstCat('expense'), freq: 1, start: curYM(), end: '', day: 1, skips: [], variable: false };
  const body = typeSeg(d.type) + field('Nome', `<input name="name" value="${esc(d.name)}" placeholder="ex.: Ginásio">`)
    + `<div class="seg">${[['0', 'Valor sempre igual'], ['1', 'Valor varia']].map(([v, l]) => `<label><input type="radio" name="variable" value="${v}" ${(d.variable ? '1' : '0') === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
    <div class="mute">"Valor varia" serve para salário, subsídio de alimentação, luz, água… A app estima o valor e pede-te para confirmares o real em cada mês.</div>`
    + field('Valor total (€) — no caso de variar, é a estimativa inicial', moneyIn('amount', d.amount))
    + `<div class="onlyexp"><div class="seg">${[['me', 'Só meu'], ['joint', `Conjunto com ${esc(partner())}`]].map(([v, l]) => `<label><input type="radio" name="jscope" value="${v}" ${(d.joint ? 'joint' : 'me') === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
      <div class="jbox"><div class="seg">${[['me', 'Pago eu'], ['partner', `Paga ${esc(partner())}`]].map(([v, l]) => `<label><input type="radio" name="jpaid" value="${v}" ${(d.joint?.paidBy || 'me') === v ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
      ${shareChips('jshare', d.joint ? d.joint.share * 100 : 50)}
      <div class="mute">O valor acima é o total da conta. Só a tua parte conta como gasto teu; o resto entra nas contas com ${esc(partner())}.</div></div></div>
    <div class="nojoint">${splitSeg(d.split || 1)}</div>`
    + field('Categoria', catSelect('categoryId', d.categoryId)) + newCatFields()
    + `<div class="f2">${field('Frequência', `<select name="freq">${Object.entries(FREQ).map(([k, v]) => `<option value="${k}" ${+k === d.freq ? 'selected' : ''}>${v}</option>`).join('')}</select>`)}${field('Dia do mês', `<input name="day" inputmode="numeric" value="${d.day}">`)}</div>`
    + accFields(d) + `<div class="f2">${field('Começa em', monthIn('start', d.start))}${field('Termina em (opcional)', monthIn('end', d.end || '', true))}</div>`
    + `<div class="f"><span>Meses em que não há (todos os anos)</span><div class="offm">${MESES.map((n, k) => `<label><input type="checkbox" name="off" value="${k + 1}" ${(d.offMonths || []).includes(k + 1) ? 'checked' : ''}><span>${n.slice(0, 3)}</span></label>`).join('')}</div><div class="mute">Ex.: propinas que não se pagam no verão.</div></div>`
    + (r && r.skips.length ? `<div class="mute">Meses saltados: ${r.skips.map(ymShort).join(', ')} <button type="button" class="btn small" data-m="unskip">Repor</button></div>` : '');
  const f = openModal({
    title: r ? 'Editar fixo' : 'Novo fixo', body,
    extra: r ? '<button type="button" data-m="del"></button>' : '',
    handlers: {
      jsh(b, f) { f.elements.jshare.value = b.dataset.v; },
      unskip(b) { r.skips = []; b.parentElement.remove(); save(); render(); },
      ...(r ? { del: month ? () => skipMonth(r, month) : () => { if (confirm('Apagar este fixo? Deixa de aparecer em todos os meses, incluindo os passados. Para o terminar só a partir de agora, define antes a data de fim.')) { S.recurring = S.recurring.filter(x => x !== r); closeModal(); commit(); } } } : {})
    },
    submit(fd) {
      const amount = num(fd.amount);
      if (!fd.name.trim()) { alert('Dá um nome ao fixo.'); return false; }
      if (amount <= 0) { alert('Indica um valor maior que zero.'); return false; }
      if (!fd.start) { alert('Indica o mês de início.'); return false; }
      if (fd.end && diffM(fd.start, fd.end) < 0) { alert('O fim tem de ser depois do início.'); return false; }
      const categoryId = resolveCat(fd); if (!categoryId) return false;
      const jt = fd.type === 'expense' && fd.jscope === 'joint' ? { paidBy: fd.jpaid || 'me', share: Math.min(100, Math.max(0, num(fd.jshare))) / 100 } : null;
      const o = { joint: jt, ...accPick({ ...fd, categoryId: fd.categoryId }), split: jt ? 1 : (+fd.split || 1), offMonths: [...f.querySelectorAll('input[name=off]:checked')].map(x => +x.value), name: fd.name.trim(), type: fd.type, amount: r2(amount), categoryId, freq: +fd.freq, day: Math.min(31, Math.max(1, Math.round(num(fd.day)) || 1)), start: fd.start, end: fd.end || null, variable: fd.variable === '1' };
      if (r) Object.assign(r, o); else S.recurring.push({ id: uid(), skips: [], actuals: {}, ...o });
      commit();
    }
  });
  wireShareChips(f);
  const upJ = () => { const exp = f.elements.type.value === 'expense', jo = exp && f.elements.jscope?.value === 'joint'; f.querySelector('.onlyexp').hidden = !exp; f.querySelector('.jbox').hidden = !jo; f.querySelector('.nojoint').hidden = jo; };
  f.addEventListener('change', upJ); upJ();
  wireAcc(f);
  wireSplit(f);
  wireNewCat(f); wireTypeCat(f);
}

// Apagar um fixo num só mês: os outros meses ficam. O fixo todo apaga-se em Definições › Despesas fixas.
function skipMonth(r, m) {
  if (!confirm(`Apagar ${r.name} de ${ymLabel(m)}? Os outros meses ficam. Para apagar o fixo todo, vai a Definições › Despesas fixas.`)) return;
  if (!r.skips.includes(m)) r.skips.push(m); delete r.actuals[m]; closeModal(); commit();
}
function openConfirm(r, m) {
  const real = r.actuals[m], est = estimate(r, m);
  const body = `<div class="mute">${ymLabel(m)} · ${esc(catName(r.categoryId))}</div>
    ${field(real == null ? `Valor ${r.split > 1 || r.joint ? 'total ' : ''}real (estimativa: ${fmt(est)})` : `Valor ${r.split > 1 || r.joint ? 'total ' : ''}real`, moneyIn('amount', real ?? est, true))}
    ${r.split > 1 || r.joint ? `<div class="mute" id="cshare"></div>` : ''}
    ${real != null ? `<div class="mute">Confirmado. A estimativa para este mês era ${fmt(est)}.</div>` : ''}`;
  const f = openModal({
    title: r.name, body, submitLabel: 'Confirmar',
    extra: `<button type="button" data-m="del"></button><button type="button" data-m="edit">Editar fixo</button>${real != null ? '<button type="button" data-m="undo">Usar estimativa</button>' : ''}`,
    handlers: {
      edit() { openRec(r.id, m); },
      del() { skipMonth(r, m); },
      undo() { delete r.actuals[m]; closeModal(); commit(); }
    },
    submit(fd) { const a = num(fd.amount); if (a < 0) { alert('O valor não pode ser negativo.'); return false; } r.actuals[m] = r2(a); commit(); }
  });
  if (r.split > 1 || r.joint) { const up = () => { $('#cshare').innerHTML = r.joint ? `Total da conta. A tua parte (${pct(r.joint.share * 100)}) é <b>${fmt(num(f.elements.amount.value) * r.joint.share)}</b>; ${r.joint.paidBy === 'me' ? `${esc(partner())} fica a dever-te o resto` : `deves a tua parte a ${esc(partner())}`}.` : `Dividido por ${r.split}: a tua parte é <b>${fmt(num(f.elements.amount.value) / r.split)}</b>`; }; f.elements.amount.addEventListener('input', up); up(); }
  setTimeout(() => { f.elements.amount.focus(); f.elements.amount.select(); }, 60);
}



// Cria, retoma ou termina o fixo de juros de uma conta.
function syncInterest(a) {
  let r = S.recurring.find(x => x.interestOf === a.id);
  if (a.rate > 0) {
    if (!r) {
      let c = S.categories.find(x => x.name === 'Juros');
      if (!c) { const g = S.groups.find(x => x.name === 'Rendimentos') || S.groups[0]; c = { id: uid(), groupId: g.id, name: 'Juros', kind: 'receita', budget: null }; S.categories.push(c); }
      r = { id: uid(), interestOf: a.id, name: `Juros ${a.name}`, type: 'income', amount: 0, categoryId: c.id, freq: 1, start: curYM(), end: null, day: 28, skips: [], variable: true, actuals: {}, offMonths: [], split: 1, accountId: a.id, toAccountId: '' };
      S.recurring.push(r);
    } else { r.end = null; r.name = `Juros ${a.name}`; }
  } else if (r) {
    if (Object.keys(r.actuals).length) r.end = addM(curYM(), -1); else S.recurring = S.recurring.filter(x => x !== r);
  }
}
function openAccEdit(id) {
  const a = id ? S.accounts.find(x => x.id === id) : null;
  const d = a || { name: '', kind: 'investimento' };
  const body = field('Nome', `<input name="name" value="${esc(d.name)}" placeholder="ex.: Trade Republic">`)
    + field('Tipo', `<select name="kind">${Object.entries(ACC).map(([k, v]) => `<option value="${k}" ${k === d.kind ? 'selected' : ''}>${v}</option>`).join('')}</select>`)
    + `<div class="f2">${field('Juros: taxa anual (%)', `<input name="rate" inputmode="decimal" placeholder="ex.: 2,5" value="${d.rate ? String(d.rate).replace('.', ',') : ''}">`)}${field('Retenção de IRS (%)', `<input name="tax" inputmode="decimal" value="${String(d.tax ?? 28).replace('.', ',')}">`)}</div>
      <div class="mute">Se a conta paga juros, a app cria um ganho mensal "Juros" nesta conta, estimado pelo saldo × taxa / 12, já sem a retenção. No fim de cada mês confirmas o valor real.</div>`
    + `<label class="bk" style="margin:10px 0"><input type="checkbox" name="isDef" value="1" ${a && defAcc() === a.id ? 'checked' : ''}><span>Conta predefinida para movimentos</span></label>`
    + (a ? '' : `<div class="f2">${field('Saldo de hoje (€)', moneyIn('value', ''))}<div class="only-inv">${field('Total que já lá meteste (€)', moneyIn('invested', ''))}</div></div><div class="mute only-inv">Para contas de investimento: quanto meteste ao todo, para a app calcular se estás a ganhar ou a perder.</div>`);
  const f2 = openModal({
    title: a ? 'Editar conta' : 'Nova conta', body,
    extra: a ? '<button type="button" class="danger" data-m="del">Apagar</button>' : '',
    handlers: { del() { if (confirm('Apagar esta conta e o seu histórico?')) { S.accounts = S.accounts.filter(x => x !== a); closeModal(); commit(); } } },
    submit(fd) {
      if (!fd.name.trim()) { alert('Dá um nome à conta.'); return false; }
      const rate = num(fd.rate), tax = fd.tax === '' ? 28 : num(fd.tax);
      if (a) Object.assign(a, { name: fd.name.trim(), kind: fd.kind, rate, tax });
      if (fd.isDef) S.defaultAccount = a ? a.id : '__new'; else if (a && S.defaultAccount === a.id) S.defaultAccount = '';
      else {
        const n = { id: uid(), name: fd.name.trim(), kind: fd.kind, rate, tax, snapshots: [], contributions: [] };
        if (fd.value !== '') n.snapshots.push({ id: uid(), date: todayStr(), value: r2(num(fd.value)) });
        if (num(fd.invested)) n.contributions.push({ id: uid(), date: todayStr(), amount: r2(num(fd.invested)) });
        S.accounts.push(n); if (S.defaultAccount === '__new') S.defaultAccount = n.id;
        syncInterest(n);
      }
      if (a) syncInterest(a);
      commit();
    }
  });
  const syncKind = () => f2.querySelectorAll('.only-inv').forEach(e => e.hidden = f2.elements.kind.value !== 'investimento');
  f2.elements.kind.addEventListener('change', syncKind); syncKind();
}

function openAcc(id) {
  const a = S.accounts.find(x => x.id === id); if (!a) return;
  const v = accValue(a), i = accInvested(a), isInv = a.kind === 'investimento';
  const hist = [...a.snapshots.map(s => ({ ...s, k: 's' })), ...a.contributions.map(c => ({ ...c, k: 'c' }))].sort((x, y) => y.date.localeCompare(x.date));
  const last = accLastDate(a), mv = [];
  for (let m = curYM(), k = 0; k < 3; k++, m = addM(m, -1)) for (const it of monthItems(m)) if (it.date <= todayStr() && ((it.accountId || defAcc()) === a.id || it.toAccountId === a.id)) mv.push(it);
  const body = `<div class="kv"><span>Saldo estimado</span><b>${fmt(v)}</b></div>
    <div class="mute">${last ? `Último valor que registaste: ${fmt(a.snapshots.filter(x => x.date === last).at(-1).value)} a ${dateLabel(last)}. O saldo soma os movimentos desde essa data.` : 'Ainda não registaste o saldo desta conta. Escreve o valor de hoje em "Atualizar" e, a partir daí, a app vai somando os movimentos.'}${defAcc() === a.id ? ' <b>Conta predefinida.</b>' : ''}</div>
    ${a.rate ? `<div class="kv"><span>Juros (${String(a.rate).replace('.', ',')}%/ano, IRS ${String(a.tax ?? 28).replace('.', ',')}%)</span><b class="pos">≈ ${fmt(interestEst(a, addM(curYM(), 1)))}/mês</b></div>` : ''}
    ${isInv && i ? `<div class="kv"><span>Total investido</span><b>${fmt(i)}</b></div><div class="kv"><span>Ganho</span><b class="${v - i >= 0 ? 'pos' : 'neg'}">${fmt(v - i)}${i ? ` (${((v - i) / i * 100).toFixed(1).replace('.', ',')}%)` : ''}</b></div>` : ''}
    <div class="card"><h3>Acertar saldo</h3>
      <div class="mute">Vê o saldo no banco e escreve-o aqui. A app estima ${fmt(v)} para hoje.</div><div class="recon mute"></div>
      <div class="f2">${field('Valor de hoje (€)', moneyIn('s_value', ''))}${field('Data', dateIn('s_date', todayStr()))}</div>
      <button type="button" class="btn pri wide" data-m="snap">Guardar saldo</button>
      ${isInv ? `<div class="f2" style="margin-top:10px">${field('Dinheiro que meti (€)', moneyIn('c_amount', ''))}${field('Data', dateIn('c_date', todayStr()))}</div>
      <button type="button" class="btn wide" data-m="contrib">+ Registar investimento</button>` : ''}
    </div>
    ${mv.length ? `<div class="card"><h3>Movimentos recentes</h3>${mv.sort((x, y) => y.date.localeCompare(x.date)).slice(0, 15).map(it => `<div class="kv"><span>${dateLabel(it.date)} · ${esc(it.note || catName(it.categoryId))}</span><b class="${it.type === 'income' || it.toAccountId === a.id ? 'pos' : ''}">${it.type === 'income' || it.toAccountId === a.id ? '+' : '−'}${fmt(it.amount)}</b></div>`).join('')}</div>` : ''}
    <div class="card"><h3>Valores registados</h3><div class="mute">Quando registas o saldo real, a app mostra a diferença face ao que estimava. Uma diferença grande quer dizer que falta registar (ou está repetido) algum movimento.</div>${hist.map(x => `<div class="kv"><span>${dateLabel(x.date)} ${x.date.slice(0, 4)} · ${x.k === 's' ? 'valor' : 'investido'}${x.k === 's' && x.diff != null ? ` <span class="${Math.abs(x.diff) < 1 ? 'pos' : 'warn'}">(${Math.abs(x.diff) < 1 ? 'bateu certo' : `diferença ${x.diff > 0 ? '+' : '−'}${fmt(Math.abs(x.diff))}`})</span>` : ''}</span><span><b style="color:var(--ink)">${fmt(x.k === 's' ? x.value : x.amount)}</b> <button type="button" class="btn small danger" data-m="rm" data-id="${x.id}" data-k="${x.k}">✕</button></span></div>`).join('') || '<div class="mute">Sem registos.</div>'}</div>`;
  const fA = openModal({
    title: a.name, body, extra: '<button type="button" data-m="edit">Editar conta</button>',
    handlers: {
      edit() { openAccEdit(a.id); },
      snap(b, f) { if (f.elements.s_value.value.trim() === '') { alert('Indica o valor.'); return; } const date = f.elements.s_date.value || todayStr(), value = r2(num(f.elements.s_value.value)), had = a.snapshots.length > 0, est = accValue(a, date); a.snapshots.push({ id: uid(), at: Date.now(), date, value, diff: had ? r2(value - est) : null }); save(); render(); openAcc(a.id); },
      contrib(b, f) { const x = num(f.elements.c_amount.value); if (!x) { alert('Indica o valor.'); return; } a.contributions.push({ id: uid(), date: f.elements.c_date.value || todayStr(), amount: r2(x) }); save(); render(); openAcc(a.id); },
      rm(b) { const k = b.dataset.k === 's' ? 'snapshots' : 'contributions'; a[k] = a[k].filter(x => x.id !== b.dataset.id); save(); render(); openAcc(a.id); }
    }
  });
  fA.elements.s_value.addEventListener('input', e => { const x = num(e.target.value), d = r2(x - v); fA.querySelector('.recon').innerHTML = e.target.value.trim() ? (Math.abs(d) < 1 ? '<span class="pos">Bate certo com a app.</span>' : `Diferença de <b class="warn">${d > 0 ? '+' : '−'}${fmt(Math.abs(d))}</b> face ao que a app estima.`) : ''; });
}

function openCat(id, groupId) {
  const c = id ? cat(id) : null;
  const d = c || { name: '', groupId, kind: 'desejo', budget: null };
  const body = field('Nome', `<input name="name" value="${esc(d.name)}">`)
    + `<div class="f2">${field('Grupo', groupSelect('groupId', d.groupId))}${field('Tipo', kindSelect('kind', d.kind))}</div>`
    + field('Limite mensal (€, opcional)', moneyIn('budget', d.budget || ''))
    + `<div class="mute">O tipo decide em que parte da regra de percentagens a categoria conta.</div>`;
  openModal({
    title: c ? 'Editar categoria' : 'Nova categoria', body,
    extra: c ? '<button type="button" class="danger" data-m="del">Apagar</button>' : '',
    handlers: {
      del() {
        const used = S.transactions.some(t => t.categoryId === c.id) || S.recurring.some(r => r.categoryId === c.id);
        if (used) { alert('Esta categoria tem movimentos ou fixos. Muda-os para outra categoria antes de a apagar.'); return; }
        if (confirm('Apagar esta categoria?')) { S.categories = S.categories.filter(x => x !== c); S.plans.forEach(p => { if (p.categoryId === c.id) p.categoryId = ''; }); closeModal(); commit(); }
      }
    },
    submit(fd) {
      if (!fd.name.trim()) { alert('Dá um nome à categoria.'); return false; }
      const o = { name: fd.name.trim(), groupId: fd.groupId, kind: fd.kind, budget: num(fd.budget) > 0 ? r2(num(fd.budget)) : null };
      if (c) Object.assign(c, o); else S.categories.push({ id: uid(), ...o });
      openSection = 'cats'; commit();
    }
  });
}

function openGroup(id) {
  const g = id ? S.groups.find(x => x.id === id) : null;
  openModal({
    title: g ? 'Editar grupo' : 'Novo grupo', body: field('Nome', `<input name="name" value="${esc(g?.name || '')}">`),
    extra: g ? '<button type="button" class="danger" data-m="del">Apagar</button>' : '',
    handlers: {
      del() {
        if (S.categories.some(c => c.groupId === g.id)) { alert('O grupo ainda tem categorias. Move-as ou apaga-as primeiro.'); return; }
        S.groups = S.groups.filter(x => x !== g); closeModal(); openSection = 'cats'; commit();
      }
    },
    submit(fd) {
      if (!fd.name.trim()) { alert('Dá um nome ao grupo.'); return false; }
      if (g) g.name = fd.name.trim(); else S.groups.push({ id: uid(), name: fd.name.trim() });
      openSection = 'cats'; commit();
    }
  });
}

/* ---------- Dados ---------- */
async function exportData() {
  const name = `piggle-${todayStr()}.json`;
  const blob = new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' });
  const file = new File([blob], name, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
// Ficheiro "para juntar": acrescenta movimentos, fixos e viagens sem apagar nada.
// As categorias são procuradas pelo id, depois pelo nome; se não existirem, são criadas.
function mergeData(d) {
  const n = { tx: 0, rec: 0, trips: 0, cats: 0 };
  const catFor = ref => {
    let c = S.categories.find(x => x.id === ref.id) || S.categories.find(x => x.name.toLowerCase() === (ref.name || '').toLowerCase());
    if (!c) {
      let g = S.groups.find(x => x.name.toLowerCase() === (ref.group || '').toLowerCase());
      if (!g) { g = { id: uid(), name: ref.group || 'Outros' }; S.groups.push(g); }
      c = { id: ref.id || uid(), groupId: g.id, name: ref.name, kind: ref.kind || 'desejo', budget: null }; S.categories.push(c); n.cats++;
    }
    return c.id;
  };
  const tripFor = name => {
    if (!name) return '';
    let t = S.trips.find(x => x.name.toLowerCase() === name.toLowerCase());
    if (!t) { t = { id: uid(), name }; S.trips.push(t); n.trips++; }
    return t.id;
  };
  let nAcc = 0, nUpd = 0;
  for (const a of d.accounts || []) if (!S.accounts.some(x => x.name.toLowerCase() === a.name.toLowerCase())) { S.accounts.push({ id: uid(), name: a.name, kind: a.kind || 'ordem', snapshots: [], contributions: [] }); nAcc++; }
  const accFor = name => name ? (S.accounts.find(x => x.name.toLowerCase() === name.toLowerCase())?.id || '') : '';
  if (d.defaultAccountName) S.defaultAccount = accFor(d.defaultAccountName) || S.defaultAccount;
  for (const u of d.recurringUpdates || []) { const r = S.recurring.find(x => x.id === u.id); if (r) { const { accountName, ...set } = u.set; Object.assign(r, set); if (accountName) r.accountId = accFor(accountName); nUpd++; } }
  const txs = (d.transactions || []).filter(t => !S.transactions.some(x => x.id === t.id));
  const recs = (d.recurring || []).filter(r => !S.recurring.some(x => x.id === r.id));
  if (!txs.length && !recs.length && !nAcc && !nUpd) { alert('Estes dados já estavam na app. Nada a acrescentar.'); return; }
  if (!confirm(`Juntar ${txs.length} movimentos, ${recs.length} fixos${nAcc ? ` e ${nAcc} contas` : ''}${nUpd ? `, e atualizar ${nUpd} fixos` : ''}? Nada é apagado.`)) { S = load(); return; }
  for (const t of txs) { const { cat: ref, trip, accountName, ...rest } = t; S.transactions.push({ planId: '', note: '', ...rest, categoryId: catFor(ref), tripId: tripFor(trip), accountId: accFor(accountName) }); n.tx++; }
  for (const r of recs) { const { cat: ref, accountName, ...rest } = r; S.recurring.push({ skips: [], actuals: {}, offMonths: [], freq: 1, split: 1, ...rest, categoryId: catFor(ref), accountId: accFor(accountName) }); n.rec++; }
  commit();
  alert(`Juntado: ${n.tx} movimentos, ${n.rec} fixos${nAcc ? `, ${nAcc} contas` : ''}${nUpd ? `, ${nUpd} fixos atualizados` : ''}${n.trips ? `, ${n.trips} viagens novas` : ''}${n.cats ? `, ${n.cats} categorias novas` : ''}.`);
}
function importData(file) {
  const rd = new FileReader();
  rd.onload = () => {
    try {
      const d = JSON.parse(rd.result);
      if (d && d.piggleMerge) return mergeData(d);
      if (!d || !Array.isArray(d.categories)) throw new Error('formato');
      if (!confirm('Substituir todos os dados atuais pelos do ficheiro?')) return;
      S = normalize(d); vm = curYM(); cloudForget(); commit(); alert('Dados importados.');
    } catch (e) { alert('Não consegui ler este ficheiro. Confirma que é um ficheiro .json exportado do Piggle ou enviado pelo Claude.'); }
  };
  rd.readAsText(file);
}

/* ---------- Render e eventos ---------- */
const COLORS = ['#4fa095', '#153462', '#2a64b5', '#069e7d', '#8a8f3c', '#ec4899', '#7c3aed', '#dc2626', '#ea580c'];
const PALETTES = [
  { id: 'mar', name: 'Mar',
    light: { bg: '#F4F5F2', card: '#FFFFFF', ink: '#153462', mute: '#5F6B66', line: '#E2E6E1', pri: '#4FA095', 'pri-soft': '#D3E8E1', 'on-pri': '#FFFFFF', pos: '#1E8A6F', neg: '#C0502F', warn: '#8A7F1F', 'k-nec': '#153462', 'k-des': '#B2AE5C', 'k-pou': '#4FA095', hero: '#153462', 'hero-ink': '#F6F6C9' },
    dark: { bg: '#131414', card: '#1E2020', ink: '#ECEEEA', mute: '#A9B3AE', line: '#2E3232', pri: '#4FA095', 'pri-soft': '#1D3A37', 'on-pri': '#0E2347', pos: '#7ED3B5', neg: '#F09A7C', warn: '#E3DD8A', 'k-nec': '#8FB3E8', 'k-des': '#D4D38F', 'k-pou': '#4FA095', hero: '#4FA095', 'hero-ink': '#0E2347' } },
  { id: 'sol', name: 'Sol e oceano',
    light: { bg: '#EDE8DC', card: '#F8F5EE', ink: '#0E4E6B', mute: '#5E7478', line: '#DCD5C4', pri: '#1F6E86', 'pri-soft': '#D6E6EA', 'on-pri': '#FFFFFF', pos: '#1F7A6A', neg: '#B4532A', warn: '#A8730C', 'k-nec': '#0E4E6B', 'k-des': '#E8A818', 'k-pou': '#7FB3BC', hero: '#0E4E6B', 'hero-ink': '#F1DDB4' },
    dark: { bg: '#141413', card: '#1F1E1C', ink: '#F1E9D8', mute: '#B5AE9F', line: '#33312D', pri: '#EFC36E', 'pri-soft': '#3A3423', 'on-pri': '#0B3247', pos: '#9ED9C6', neg: '#F2A07E', warn: '#EFC36E', 'k-nec': '#A9C4C6', 'k-des': '#E8A818', 'k-pou': '#7FB3BC', hero: '#E8A818', 'hero-ink': '#0B3247' } },
  { id: 'terra', name: 'Terra',
    light: { bg: '#E7E1D4', card: '#F4F0E7', ink: '#0F3F43', mute: '#5F6B66', line: '#D6CFBF', pri: '#0F5257', 'pri-soft': '#D2E3DF', 'on-pri': '#FFFFFF', pos: '#2E7D6E', neg: '#8A2E1B', warn: '#B5703F', 'k-nec': '#0F5257', 'k-des': '#D9B25E', 'k-pou': '#6AB0A8', hero: '#0F5257', 'hero-ink': '#E6E9DF' },
    dark: { bg: '#141413', card: '#1F1E1C', ink: '#E6E9DF', mute: '#B9C2BC', line: '#33312D', pri: '#D9B25E', 'pri-soft': '#38331F', 'on-pri': '#0B2B2E', pos: '#9FD3C7', neg: '#E58A6B', warn: '#D9B25E', 'k-nec': '#C5DCD7', 'k-des': '#D9B25E', 'k-pou': '#6AB0A8', hero: '#6AB0A8', 'hero-ink': '#0B2B2E' } },
  { id: 'piggle', name: 'Piggle rosa',
    light: { bg: '#F7F5F3', card: '#FFFFFF', ink: '#4A2330', mute: '#8A6B72', line: '#EDE6E3', pri: '#E0628C', 'pri-soft': '#FBE1EA', 'on-pri': '#FFFFFF', pos: '#2E8B6A', neg: '#C0392B', warn: '#B7791F', 'k-nec': '#4A2330', 'k-des': '#F2A194', 'k-pou': '#E0628C', hero: '#F7B2A3', 'hero-ink': '#4A2330' },
    dark: { bg: '#141313', card: '#1F1D1D', ink: '#F5ECEA', mute: '#C9B6B9', line: '#332F30', pri: '#F59FBD', 'pri-soft': '#4A2A36', 'on-pri': '#2A1A1F', pos: '#8FE0BD', neg: '#FF9B8A', warn: '#F3C26B', 'k-nec': '#F2D0D6', 'k-des': '#F7B2A3', 'k-pou': '#F59FBD', hero: '#F59FBD', 'hero-ink': '#2A1A1F' } },
];
const DARK = window.matchMedia('(prefers-color-scheme: dark)');
// Modo claro/escuro: automático segue o telemóvel; claro ou escuro ficam fixos.
const isDark = () => S.theme.mode === 'dark' || (S.theme.mode !== 'light' && DARK.matches);
const lum = hex => { const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255].map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
// Paleta criada pela pessoa: 7 cores base; o resto é derivado.
const BGS = { cinza: ['Cinza-claro', '#F4F5F2', '#FFFFFF'], areia: ['Areia', '#EDE8DC', '#F8F5EE'], pedra: ['Pedra', '#E7E1D4', '#F4F0E7'], branco: ['Branco', '#FFFFFF', '#F6F6F4'] };
function customVars(c0) {
  const b = BGS[c0.bgKey] || BGS.cinza, dark = isDark();
  const c = { ...c0, bg: dark ? '#141414' : b[1], card: dark ? '#1F1F1F' : b[2], ink: dark && lum(c0.ink) < .3 ? '#EEEEEA' : c0.ink };
  const darkBg = dark;
  return { bg: c.bg, card: c.card, ink: c.ink, mute: `color-mix(in srgb, ${c.ink} 62%, ${c.bg})`, line: `color-mix(in srgb, ${c.ink} 14%, ${c.bg})`,
    pri: c.pri, 'pri-soft': `color-mix(in srgb, ${c.pri} 22%, ${c.card})`, 'on-pri': lum(c.pri) > .4 ? c.ink : '#FFFFFF',
    pos: darkBg ? '#8FE0BD' : '#1E8A6F', neg: darkBg ? '#FF9B8A' : '#C0392B', warn: darkBg ? '#F3C26B' : '#A8730C',
    'k-nec': c.nec, 'k-des': c.des, 'k-pou': c.pou, hero: dark ? c.pri : c.ink, 'hero-ink': dark ? '#141414' : c.bg };
}
function paletteVars(id = S.theme.palette) {
  const own = S.theme.custom.find(x => x.id === id);
  if (own) return customVars(own.c);
  const p = PALETTES.find(x => x.id === id) || PALETTES[0];
  return isDark() ? p.dark : p.light;
}
const swatchStrip = v => ['bg', 'hero', 'pri', 'k-nec', 'k-des', 'k-pou'].map(k => `<i style="background:${v[k]}"></i>`).join('');
const hexOf = v => /^#[0-9a-f]{6}$/i.test(v || '') ? v.toLowerCase() : '#888888';
function applyTheme() {
  const st = document.documentElement.style, v = paletteVars();
  for (const [k, val] of Object.entries(v)) st.setProperty('--' + k, val);
  const c = S.theme.color;
  if (c) { st.setProperty('--pri', c); st.setProperty('--pri-soft', `color-mix(in srgb, ${c} 22%, ${v.card})`); st.setProperty('--on-pri', lum(c) > .4 ? v.ink : '#FFFFFF'); }
  for (const k of Object.keys(STATUS_COLORS)) if (S.theme.status[k]) st.setProperty('--' + k, S.theme.status[k]);
  const VARS = { necessidade: 'k-nec', desejo: 'k-des', poupanca: 'k-pou' };
  for (const [k, n] of Object.entries(VARS)) if (S.theme.kinds[k]) st.setProperty('--' + n, S.theme.kinds[k]);
  document.querySelector('meta[name=theme-color]').content = v.bg;
  st.colorScheme = isDark() ? 'dark' : 'light';
}
DARK.addEventListener?.('change', () => render());
function openPaletteEdit(id) {
  const own = id ? S.theme.custom.find(x => x.id === id) : null;
  const base = own ? own.c : (() => { const v = paletteVars(); return { bgKey: 'cinza', ink: v.ink, pri: v.pri, nec: v['k-nec'], des: v['k-des'], pou: v['k-pou'] }; })();
  const F = [['ink', 'Texto'], ['pri', 'Principal (botões)'], ['nec', 'Essenciais'], ['des', 'Extras'], ['pou', 'Poupança']];
  const body = field('Nome da paleta', `<input name="pname" value="${esc(own?.name || 'Minha paleta')}">`)
    + `<div class="mute">Começa com as cores da paleta atual. Muda as que quiseres; as restantes (linhas, texto secundário) são calculadas a partir destas. No modo escuro, o fundo passa a quase-preto.</div>`
    + field('Fundo (sempre neutro)', `<select name="bgKey">${Object.entries(BGS).map(([k, [n]]) => `<option value="${k}" ${(base.bgKey || 'cinza') === k ? 'selected' : ''}>${n}</option>`).join('')}</select>`)
    + `<div class="f2">${F.map(([k, l]) => `<label class="f"><span>${l}</span><input type="color" name="c_${k}" value="${hexOf(base[k])}" style="height:48px;padding:4px"></label>`).join('')}</div>`;
  openModal({
    title: own ? 'Editar paleta' : 'Criar paleta', body,
    extra: own ? '<button type="button" class="danger" data-m="del">Apagar</button>' : '',
    handlers: { del() { if (confirm('Apagar esta paleta?')) { S.theme.custom = S.theme.custom.filter(x => x !== own); if (S.theme.palette === own.id) S.theme.palette = 'mar'; closeModal(); openSection = 'look'; commit(); } } },
    submit(fd) {
      const c = { bgKey: fd.bgKey, ...Object.fromEntries(F.map(([k]) => [k, fd['c_' + k]])) };
      if (own) Object.assign(own, { name: fd.pname.trim() || 'Minha paleta', c });
      else { const n = { id: 'c' + uid(), name: fd.pname.trim() || 'Minha paleta', c }; S.theme.custom.push(n); S.theme.palette = n.id; }
      S.theme.color = ''; S.theme.kinds = {}; S.theme.status = {};
      openSection = 'look'; commit();
    }
  });
}
const TITLES = { home: 'Piggle', mov: 'Movimentos', joint: 'Conjunto', plans: 'Plan', wealth: 'Resumo', settings: 'Definições' };
function render() {
  MEMO.clear();
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.v === view));
  applyTheme();
  $('#title').textContent = view === 'home' ? (S.theme.appName || TITLES.home) : TITLES[view];
  $('#fab').hidden = !(view === 'home' || view === 'mov' || view === 'joint');
  $('#main').innerHTML = { home: vHome, mov: vMov, joint: vJoint, plans: vPlans, wealth: vWealth, settings: vSettings }[view]();
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b || b.closest('#modal')) return;
  const id = b.dataset.id;
  switch (b.dataset.act) {
    case 'tab': pickOpen = false; view = b.dataset.v; if (b.dataset.open) openSection = b.dataset.open; render(); window.scrollTo(0, 0); break;
    case 'mprev': vm = clampYM(addM(vm, -1)); pickYear = null; render(); break;
    case 'yprevm': vm = addM(vm, -12); render(); break;
    case 'ynextm': vm = addM(vm, 12); render(); break;
    case 'setm': vm = b.dataset.m; pickOpen = false; pickYear = null; render(); break;
    case 'mpick': pickOpen = !pickOpen; pickYear = null; render(); break;
    case 'pyprev': pickYear = Math.max(+firstYM().slice(0, 4), (pickYear ?? +vm.slice(0, 4)) - 1); render(); break;
    case 'pynext': pickYear = (pickYear ?? +vm.slice(0, 4)) + 1; render(); break;
    case 'mnext': vm = addM(vm, 1); pickYear = null; render(); break;
    case 'tmode': S.theme.mode = b.value; openSection = 'look'; commit(); break;
    case 'wmode': wealthMode = b.value; render(); break;
    case 'mmode': movMode = b.value; render(); break;
    case 'rper': rPeriod = b.value; render(); break;
    case 'rprev': vm = addM(vm, -({ mes: 1, tri: 3, ano: 12 }[rPeriod] || 1)); render(); break;
    case 'rnext': vm = addM(vm, ({ mes: 1, tri: 3, ano: 12 }[rPeriod] || 1)); render(); break;
    case 'new-cgroup': openCGroup(); break;
    case 'edit-cgroup': openCGroup(id); break;
    case 'trip': openTrip(id); break;
    case 'catdetail': openCatDetail(id); break;
    case 'plan-toggle': { const pl = S.plans.find(x => x.id === id); if (pl) { pl.off = !b.checked; commit(); } break; }
    case 'new-trip': { const n = prompt('Nome da viagem (ex.: Douro, Budapeste)'); if (n && n.trim()) { S.trips.push({ id: uid(), name: n.trim() }); commit(); } break; }
    case 'setfy': fy = +b.value; render(); break;
    case 'yprev': fy = Math.max(+firstYM().slice(0, 4), fy - 1); render(); break;
    case 'ynext': fy++; render(); break;
    case 'annual': fy = +b.dataset.y; wealthMode = 'ano'; view = 'wealth'; render(); window.scrollTo(0, 0); break;
    case 'occ-reset': S.forecast.occ = null; commit(); break;
    case 'new-tx': view === 'joint' ? openJoint() : openTx(); break;
    case 'bulk': case 'extrato': openExtrato(); break;
    case 'dup': resolveDup(id, b.dataset.how); break;
    case 'jmode': jointMode = b.value; render(); break;
    case 'jyprev': vm = clampYM(addM(vm, -12)); render(); break;
    case 'jynext': vm = addM(vm, 12); render(); break;
    case 'joint': openJoint(id); break;
    case 'catpick': openCatPicker(id); break;
    case 'qconfirm': { const [, rid, m] = id.split(':'), r = S.recurring.find(x => x.id === rid); if (r) { r.actuals[m] = estimate(r, m); commit(); } break; }
    case 'qconfirm-all': { const m = b.dataset.m, list = summary(m).items.filter(it => it.pending); if (confirm(`Confirmar ${list.length} fixos com o valor estimado?`)) { list.forEach(it => { const r = S.recurring.find(x => x.id === it.rid); if (r) r.actuals[m] = estimate(r, m); }); commit(); } break; }
    case 'new-joint': openJoint(); break;
    case 'joint-list': openExtrato({ joint: true }); break;
    case 'settle': {
      // Acerta o mês que estás a ver: data = hoje (mês atual) ou o último dia desse mês.
      const isCur = vm === curYM(), [yy, mm] = ymParts(vm), date = isCur ? todayStr() : `${vm}-${pad(new Date(yy, mm, 0).getDate())}`;
      const owed = jointOwed(isCur ? null : `${vm}-31`); if (Math.abs(owed) < 0.01) break;
      S.joint.settlements.push({ id: uid(), at: Date.now(), amount: r2(Math.abs(owed)), from: owed > 0 ? 'partner' : 'me', date, accountId: defAcc() });
      commit(); break;
    }
    case 'settle-edit': openSettle(id); break;
    case 'jname': { const n = prompt('Nome da pessoa com quem partilhas', partner()); if (n && n.trim()) { S.joint.partner = n.trim(); commit(); } break; }
    case 'cl-sync': case 'cl-pushon': case 'cl-pushoff': case 'cl-out': case 'cl-restart': cloudAct(b.dataset.act.slice(3)); break;
    case 'item': if (id.startsWith('r:')) { const [, rid, m] = id.split(':'); const r = S.recurring.find(x => x.id === rid); if (r && r.variable) openConfirm(r, m); else openRec(rid, m); } else openTx(id); break;
    case 'plan': openPlan(id); break;
    case 'new-plan': openPlanEdit(null, b.dataset.kind); break;
    case 'acc': openAcc(id); break;
    case 'new-acc': openAccEdit(); break;
    case 'edit-cat': openSection = 'cats'; openCat(id); break;
    case 'new-cat': openSection = 'cats'; openCat(null, id); break;
    case 'edit-group': openGroup(id); break;
    case 'new-group': openGroup(); break;
    case 'edit-rec': openSection = 'fixed'; openRec(id); break;
    case 'new-rec': openSection = 'fixed'; openRec(); break;
    case 'reset-look': S.theme = { ...S.theme, color: '', kinds: {}, status: {} }; openSection = 'look'; commit(); break;
    case 'palette': S.theme = { ...S.theme, palette: id, color: '', kinds: {}, status: {} }; openSection = 'look'; commit(); break;
    case 'new-palette': openPaletteEdit(); break;
    case 'edit-palette': openPaletteEdit(id); break;
    case 'export': exportData(); break;
    case 'import': $('#importFile').click(); break;
    case 'example': if (confirm('Substituir os dados atuais por dados de exemplo?')) { S = normalize(exampleState()); cloudForget(); vm = curYM(); openSection = ''; commit(); view = 'home'; render(); } break;
    case 'reset': if (confirm('Apagar todos os dados? Esta ação não se pode desfazer. Exporta primeiro se quiseres guardar.')) { S = normalize(baseState()); cloudForget(); vm = curYM(); commit(); } break;
  }
});
document.addEventListener('input', e => { if (e.target.name === 'custom') { e.target.form.querySelectorAll('input[name=color]').forEach(x => x.checked = false); } });
document.addEventListener('change', e => { if (e.target.classList?.contains('evo')) { evoKey = e.target.value; render(); return; } if (e.target.id === 'importFile' && e.target.files[0]) importData(e.target.files[0]); });
document.addEventListener('toggle', e => { if (e.target.matches?.('details[data-sec]') && e.target.open) openSection = e.target.dataset.sec; }, true);
document.addEventListener('submit', e => {
  const f = e.target;
  if (f.dataset.form?.startsWith('cl-')) { e.preventDefault(); cloudAct(f.dataset.form.slice(3), f); return; }
  if (f.dataset.form === 'start') { e.preventDefault(); S.startMonth = f.elements.startMonth.value || S.startMonth; vm = clampYM(vm); fy = Math.max(fy, +S.startMonth.slice(0, 4)); openSection = 'data'; commit(); return; }
  if (f.dataset.form === 'occ') { e.preventDefault(); S.forecast.occ = Math.max(0, r2(num(f.elements.occ.value))); commit(); return; }
  if (f.dataset.form === 'look') {
    e.preventDefault();
    const pv = paletteVars(), PV = { necessidade: 'k-nec', desejo: 'k-des', poupanca: 'k-pou', pos: 'pos', neg: 'neg', warn: 'warn' };
    const pick = (def, pre) => Object.fromEntries(Object.keys(def).map(k => [k, f.elements[pre + k].value.toLowerCase()]).filter(([k, v]) => v !== hexOf(pv[PV[k]])));
    const picked = f.elements.color.value || f.elements.custom.value;
    S.theme = { ...S.theme, appName: f.elements.appName.value.trim() || 'Piggle', color: picked && picked !== hexOf(pv.pri) ? picked : '', kinds: pick(KIND_COLORS, 'k_'), status: pick(STATUS_COLORS, 's_') };
    openSection = 'look'; commit(); return;
  }
  if (f.dataset.form !== 'rules') return; e.preventDefault();
  const v = Object.fromEntries(['necessidade', 'desejo', 'poupanca'].map(k => [k, num(f.elements[k].value)]));
  const tot = v.necessidade + v.desejo + v.poupanca;
  if (Math.abs(tot - 100) > 0.01 && !confirm(`As percentagens somam ${tot}%, não 100%. Guardar mesmo assim?`)) return;
  S.rules = v; openSection = 'rules'; commit();
});

/* ---------- Nuvem: Conjunto partilhado e notificações (Supabase) ---------- */
// Só o Conjunto (gastos em conjunto, acertos e fixos partilhados) vai para o servidor. O resto fica neste dispositivo.
// A chave abaixo é a chave pública do projeto: pode estar no código. A sessão fica guardada à parte e não entra nas exportações.
const SB_URL = 'https://ppodgchckjistzlgblvx.supabase.co', SB_KEY = 'sb_publishable_CAu5EcFrDcNRfOeXwP7L6Q_rR7CJgNR';
const VAPID_PUB = 'BEA_8WAMScPLMgGwPIjgzOH4-xd6diC1SLH0bIiY5742HNX9lV2dCL9jKmTnN6lTLtK939hGE1Eg88vnoZ7MQiA';
const CKEY = 'piggle.cloud';
let CL = (() => { try { return JSON.parse(localStorage.getItem(CKEY)) || {}; } catch (e) { return {}; } })();
CL.sent = CL.sent || {};
const csave = () => localStorage.setItem(CKEY, JSON.stringify(CL));
let cMsg = '', cBusy = false, syncing = null, syncTimer = 0, refreshing = null;
const cloudOn = () => !!(CL.at && CL.hid);
const r4 = x => Math.round(x * 10000) / 10000;

function sbErr(j, status) {
  const m = String((j && (j.msg || j.message || j.error_description || j.error)) || '').toLowerCase();
  if (m.includes('conjunto cheio')) return 'Este Conjunto já tem duas pessoas.';
  if (m.includes('codigo invalido')) return 'Não encontrei nenhum Conjunto com esse código.';
  if (m.includes('expired') || m.includes('invalid') && m.includes('token') || (j && j.error_code === 'otp_expired')) return 'Código errado ou expirado. Pede um novo.';
  if (status === 429 || m.includes('rate limit') || m.includes('security purposes')) return 'Demasiados pedidos seguidos. Espera um minuto e tenta outra vez.';
  return m ? `Erro do servidor: ${m}` : `Erro do servidor (${status}).`;
}
async function sbCall(path, opts = {}, auth = true) {
  if (auth) await sbFresh();
  const go = () => fetch(SB_URL + path, { ...opts, headers: { apikey: SB_KEY, 'Content-Type': 'application/json', ...(auth ? { Authorization: `Bearer ${CL.at}` } : {}), ...(opts.headers || {}) } });
  let r;
  try { r = await go(); if (r.status === 401 && auth && CL.rt) { CL.exp = 0; await sbFresh(); r = await go(); } }
  catch (e) { throw new Error('Sem ligação à internet. Tenta mais tarde.'); }
  const txt = await r.text(); let j = null; try { j = txt ? JSON.parse(txt) : null; } catch (e) { }
  if (!r.ok) throw new Error(sbErr(j, r.status));
  return j;
}
function setSession(j) { Object.assign(CL, { at: j.access_token, rt: j.refresh_token, exp: Date.now() + (j.expires_in || 3600) * 1000, uid: j.user?.id || CL.uid, email: j.user?.email || CL.email }); csave(); }
async function sbFresh() {
  if (CL.at && Date.now() < (CL.exp || 0) - 60000) return;
  if (!CL.rt) throw new Error('Sessão terminada. Entra de novo.');
  refreshing = refreshing || (async () => {
    try { setSession(await sbCall('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: CL.rt }) }, false)); }
    catch (e) { if (!/internet/.test(e.message)) { CL.at = CL.rt = ''; csave(); throw new Error('A sessão expirou. Entra de novo com o teu email.'); } throw e; }
    finally { refreshing = null; }
  })();
  return refreshing;
}

// Converte o Conjunto local em documentos, escritos do ponto de vista de quem os criou.
const isMineDoc = o => !o.cb || o.cb === CL.uid;
function jointDocs() {
  const out = new Map();
  for (const e of S.joint.entries) { const m = isMineDoc(e); out.set(e.id, { kind: 'entry', data: { date: e.date, desc: e.desc || '', total: e.total, cat: catName(e.categoryId), payerIsCreator: (e.paidBy === 'me') === m, shareCreator: r4(m ? e.share : 1 - e.share), at: e.at || 0 } }); }
  for (const s of S.joint.settlements) { const m = isMineDoc(s); out.set(s.id, { kind: 'settle', data: { date: s.date, amount: s.amount, fromCreator: (s.from === 'me') === m, at: s.at || 0 } }); }
  for (const r of S.recurring) if (r.joint && r.type === 'expense') {
    const m = isMineDoc(r);
    out.set(r.id, { kind: 'fixo', data: { name: r.name, amount: r.amount, variable: !!r.variable, day: r.day || 1, freq: r.freq || 1, start: r.start, end: r.end || null, offMonths: r.offMonths || [], skips: r.skips || [], actuals: r.actuals || {}, cat: catName(r.categoryId), payerIsCreator: (r.joint.paidBy === 'me') === m, shareCreator: r4(m ? r.joint.share : 1 - r.joint.share) } });
  }
  return out;
}
// Categoria pelo nome; se não existir, cria-a no grupo "Casa" (ou no primeiro grupo).
function catForDoc(name, keep) {
  if (keep && catName(keep) === name) return keep;
  const k = norm(name || ''), c = S.categories.find(x => norm(x.name) === k); if (c) return c.id;
  const g = S.groups.find(x => x.name === 'Casa') || S.groups[0], n = { id: uid(), groupId: g.id, name: name || 'Conjunto', kind: 'necessidade', budget: null };
  S.categories.push(n); return n.id;
}
function applyDoc(d) {
  const list = d.kind === 'entry' ? S.joint.entries : d.kind === 'settle' ? S.joint.settlements : S.recurring;
  const i = list.findIndex(o => o.id === d.id), cur = i >= 0 ? list[i] : null, before = JSON.stringify(cur);
  if (d.deleted) { if (cur) list.splice(i, 1); delete CL.sent[d.id]; return !!cur; }
  const mine = d.created_by === CL.uid, x = d.data, own = v => mine ? !!v : !v, sh = v => r4(mine ? v : 1 - v);
  let o;
  if (d.kind === 'entry') o = { date: x.date, desc: x.desc, total: x.total, categoryId: catForDoc(x.cat, cur?.categoryId), paidBy: own(x.payerIsCreator) ? 'me' : 'partner', share: sh(x.shareCreator), at: x.at, accountId: cur?.accountId || '' };
  else if (d.kind === 'settle') o = { date: x.date, amount: x.amount, from: own(x.fromCreator) ? 'me' : 'partner', at: x.at, accountId: cur?.accountId || defAcc() };
  else o = { name: x.name, type: 'expense', amount: x.amount, variable: !!x.variable, day: x.day, freq: x.freq, start: x.start, end: x.end, offMonths: x.offMonths || [], skips: x.skips || [], actuals: x.actuals || {}, categoryId: catForDoc(x.cat, cur?.categoryId), joint: { paidBy: own(x.payerIsCreator) ? 'me' : 'partner', share: sh(x.shareCreator) }, split: 1, accountId: cur?.accountId || '', toAccountId: '' };
  o.id = d.id; if (!mine) o.cb = d.created_by;
  const first = d.kind === 'fixo' ? x.start : String(x.date || '').slice(0, 7);   // dados partilhados mais antigos que o início desta app
  if (first && first < S.startMonth) S.startMonth = first;
  if (cur) Object.assign(cur, o); else list.push(o);
  const doc = jointDocs().get(d.id); if (doc) CL.sent[d.id] = { k: doc.kind, h: JSON.stringify(doc.data) };
  return JSON.stringify(cur || null) !== before || !cur;
}
async function loadMembers() {
  const rows = await sbCall('/rest/v1/members?select=household_id,user_id,name');
  const me = rows.find(r => r.user_id === CL.uid);
  if (!me) { CL.hid = ''; CL.code = ''; CL.members = []; csave(); return false; }
  if (CL.hid !== me.household_id) { CL.hid = me.household_id; CL.sent = {}; CL.lastPull = null; }
  CL.me = me.name; CL.members = rows.filter(r => r.household_id === CL.hid).map(r => r.name || 'Sem nome');
  const other = rows.find(r => r.household_id === CL.hid && r.user_id !== CL.uid);
  if (other && other.name && S.joint.partner !== other.name) { S.joint.partner = other.name; save(); }
  if (!CL.code) { const h = await sbCall(`/rest/v1/households?select=code&id=eq.${CL.hid}`); CL.code = h[0]?.code || ''; }
  csave(); return true;
}
// Recebe primeiro o que mudou no servidor e depois envia o que mudou aqui.
function cloudSync() {
  if (!cloudOn()) return Promise.resolve();
  if (syncing) return syncing;
  syncing = (async () => {
    try {
      await loadMembers(); if (!CL.hid) return;
      const since = CL.lastPull ? new Date(Date.parse(CL.lastPull) - 10000).toISOString() : '';
      const rows = await sbCall(`/rest/v1/joint_docs?select=id,kind,data,deleted,created_by,updated_at&household_id=eq.${CL.hid}&order=updated_at.asc${since ? `&updated_at=gte.${encodeURIComponent(since)}` : ''}`);
      let changed = false; const local = jointDocs();
      for (const d of rows) {
        const l = local.get(d.id), s = CL.sent[d.id];
        const dirty = s && (!l || JSON.stringify(l.data) !== s.h);   // mudou ou foi apagado aqui e ainda não foi enviado: fica o daqui
        if (!dirty && applyDoc(d)) changed = true;
        if (!CL.lastPull || d.updated_at > CL.lastPull) CL.lastPull = d.updated_at;
      }
      const now = jointDocs(), up = [];
      for (const [id, l] of now) { const h = JSON.stringify(l.data); if (CL.sent[id]?.h !== h) up.push({ id, household_id: CL.hid, kind: l.kind, data: l.data, deleted: false }); }
      for (const [id, s] of Object.entries(CL.sent)) if (!now.has(id)) up.push({ id, household_id: CL.hid, kind: s.k, data: {}, deleted: true });
      for (let i = 0; i < up.length; i += 200) {
        const part = up.slice(i, i + 200);
        await sbCall('/rest/v1/joint_docs?on_conflict=id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(part) });
        for (const u of part) if (u.deleted) delete CL.sent[u.id]; else CL.sent[u.id] = { k: u.kind, h: JSON.stringify(u.data) };
      }
      CL.lastSync = Date.now(); CL.err = ''; csave();
      if (changed) { save(); if ($('#modal').hidden) render(); }
      else if (view === 'joint' || view === 'settings') render();
    } catch (e) { CL.err = e.message; csave(); }
    finally { syncing = null; }
  })();
  return syncing;
}
function cloudSoon() { if (!cloudOn()) return; clearTimeout(syncTimer); syncTimer = setTimeout(cloudSync, 1500); }
// Depois de importar ou apagar tudo: não apagar nada no servidor, voltar a receber o Conjunto inteiro.
function cloudForget() { CL.sent = {}; CL.lastPull = null; csave(); }

function b64u(s) { const p = '='.repeat((4 - s.length % 4) % 4), b = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, c => c.charCodeAt(0)); }
async function pushEnable() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window))
    throw new Error('Este browser não deixa receber notificações. No iPhone, abre a Piggle pelo ícone no ecrã principal (iOS 16.4 ou mais recente).');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('As notificações não foram autorizadas. Podes mudar isso nas definições do telemóvel, em Notificações › Piggle.');
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(VAPID_PUB) });
  const j = sub.toJSON();
  await sbCall('/rest/v1/push_subs?on_conflict=endpoint', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }) });
  CL.push = j.endpoint; csave();
}
async function pushDisable() {
  try { const reg = await navigator.serviceWorker?.ready, sub = await reg?.pushManager?.getSubscription(); if (sub) await sub.unsubscribe(); } catch (e) { }
  if (CL.push && CL.at) await sbCall(`/rest/v1/push_subs?endpoint=eq.${encodeURIComponent(CL.push)}`, { method: 'DELETE' }).catch(() => { });
  CL.push = ''; csave();
}

const CLOUD_ACTS = {
  async email(f) {
    const email = f.elements.email.value.trim().toLowerCase(); if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('Escreve um email válido.');
    await sbCall('/auth/v1/otp', { method: 'POST', body: JSON.stringify({ email, create_user: true }) }, false);
    CL.pendingEmail = email; csave(); return `Enviei um código para ${email}. Pode demorar um minuto; vê também o spam.`;
  },
  async code(f) {
    const token = f.elements.code.value.replace(/\s/g, ''); if (!/^\d{6,10}$/.test(token)) throw new Error('O código tem 6 algarismos.');
    setSession(await sbCall('/auth/v1/verify', { method: 'POST', body: JSON.stringify({ type: 'email', email: CL.pendingEmail, token }) }, false));
    CL.pendingEmail = ''; csave(); await loadMembers(); if (CL.hid) await cloudSync(); return '';
  },
  async create(f) {
    const name = f.elements.me.value.trim(); if (!name) throw new Error('Escreve o teu nome.');
    const r = await sbCall('/rest/v1/rpc/create_household', { method: 'POST', body: JSON.stringify({ p_name: name }) });
    Object.assign(CL, { hid: r[0].id, code: r[0].code, sent: {}, lastPull: null }); csave(); await cloudSync();
    return `Conjunto criado. Dá o código ${r[0].code} a ${partner()} para entrar.`;
  },
  async join(f) {
    const name = f.elements.me.value.trim(), code = f.elements.code.value.trim().toUpperCase();
    if (!name) throw new Error('Escreve o teu nome.'); if (code.length !== 6) throw new Error('O código do Conjunto tem 6 letras ou números.');
    const r = await sbCall('/rest/v1/rpc/join_household', { method: 'POST', body: JSON.stringify({ p_code: code, p_name: name }) });
    Object.assign(CL, { hid: r[0].id, code: r[0].code, sent: {}, lastPull: null }); csave(); await cloudSync(); return 'Entraste no Conjunto.';
  },
  async sync() { await cloudSync(); if (CL.err) throw new Error(CL.err); return ''; },
  async pushon() { await pushEnable(); return 'Notificações ativas. Chegam no dia 1 de cada mês às 10h.'; },
  async pushoff() { await pushDisable(); return 'Notificações desligadas neste dispositivo.'; },
  async out() {
    if (!confirm('Terminar sessão? Os dados ficam neste dispositivo, mas o Conjunto deixa de sincronizar.')) return '';
    await pushDisable(); CL = { sent: {} }; csave(); return '';
  },
  async restart() { CL.pendingEmail = ''; csave(); return ''; },
};
async function cloudAct(name, f) {
  if (cBusy) return; cBusy = true; cMsg = ''; openSection = 'cloud'; render();
  try { cMsg = await CLOUD_ACTS[name](f); } catch (e) { cMsg = '⚠ ' + e.message; }
  cBusy = false; render();
}
const hm = t => { const d = new Date(t); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
function cloudSection() {
  const dis = cBusy ? 'disabled' : '', P = partner();
  let b = '';
  if (!CL.at) {
    b = CL.pendingEmail
      ? `<form data-form="cl-code">${field(`Código enviado para ${esc(CL.pendingEmail)}`, `<input name="code" inputmode="numeric" autocomplete="one-time-code" placeholder="123456">`)}<button class="btn pri wide" ${dis}>Entrar</button></form>
         <button class="btn wide" data-act="cl-restart" ${dis}>Usar outro email</button>`
      : `<div class="mute" style="margin-top:8px">Entra com o teu email para partilhar o Conjunto com ${esc(P)} e receber a notificação do dia 1 de cada mês. Recebes um código por email; não há palavra-passe.</div>
         <form data-form="cl-email">${field('Email', `<input name="email" type="email" autocomplete="email" value="${esc(CL.email || '')}">`)}<button class="btn pri wide" ${dis}>Enviar código</button></form>`;
  } else {
    b = `<div class="kv"><span>Sessão</span><b>${esc(CL.email || '')}</b></div>`;
    if (!CL.hid) b += `<div class="mute" style="margin-top:8px">Uma pessoa cria o Conjunto e dá o código à outra.</div>
      <form data-form="cl-create">${field('O teu nome', `<input name="me" value="${esc(CL.me || '')}">`)}<button class="btn pri wide" ${dis}>Criar Conjunto</button></form>
      <form data-form="cl-join"><div class="f2">${field('O teu nome', `<input name="me" value="${esc(CL.me || '')}">`)}${field('Código', `<input name="code" autocapitalize="characters" maxlength="6">`)}</div><button class="btn wide" ${dis}>Entrar com código</button></form>`;
    else b += `<div class="kv"><span>Código do Conjunto</span><b>${esc(CL.code || '')}</b></div>
      <div class="kv"><span>Pessoas</span><b>${esc((CL.members || []).join(' e '))}</b></div>
      ${(CL.members || []).length < 2 ? `<div class="mute">Dá o código a ${esc(P)}: na app dele, Definições › Conjunto e notificações › Entrar com código.</div>` : ''}
      <div class="kv"><span>Sincronizado</span><b>${CL.lastSync ? hm(CL.lastSync) : 'ainda não'}</b></div>
      ${CL.err ? `<div class="mute neg">${esc(CL.err)}</div>` : ''}
      <button class="btn wide" data-act="cl-sync" ${dis}>Sincronizar agora</button>`;
    b += `<div class="sec-h" style="margin:14px 0 0">Notificações</div>
      ${CL.push ? `<div class="mute">Ativas neste dispositivo: dia 1 de cada mês às 10h.</div><button class="btn wide" data-act="cl-pushoff" ${dis}>Desligar notificações</button>`
        : `<div class="mute">Uma notificação no dia 1 de cada mês às 10h para atualizares as contas do mês anterior.</div><button class="btn pri wide" data-act="cl-pushon" ${dis}>Ativar notificações</button>`}
      <button class="btn wide" data-act="cl-out" ${dis}>Terminar sessão</button>`;
  }
  return `<details class="card" ${openSection === 'cloud' ? 'open' : ''} data-sec="cloud"><summary>Conjunto e notificações</summary>
    ${cBusy ? '<div class="note">A tratar…</div>' : cMsg ? `<div class="note">${esc(cMsg)}</div>` : ''}${b}</details>`;
}
const cloudFooter = () => cloudOn()
  ? `Partilhado com ${esc(partner())}${CL.lastSync ? ` · sincronizado ${hm(CL.lastSync)}` : ''}${CL.err ? ` · <span class="neg">${esc(CL.err)}</span>` : ''}`
  : `Por agora esta página está só neste dispositivo.<div class="grid2b" style="margin-top:8px"><button class="btn" data-act="tab" data-v="settings" data-open="cloud">Partilhar</button><button class="btn" data-act="jname">Mudar nome</button></div>`;

document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') cloudSync(); });
setInterval(() => { if (document.visibilityState === 'visible') cloudSync(); }, 120000);
// Tocar na notificação abre a Home.
navigator.serviceWorker?.addEventListener('message', e => { if (e.data?.go === 'home') { closeModal(); view = 'home'; vm = curYM(); render(); window.scrollTo(0, 0); } });

// Sem zoom: o iOS ignora user-scalable, por isso bloqueia-se o gesto de aproximar.
['gesturestart', 'gesturechange'].forEach(ev => document.addEventListener(ev, e => e.preventDefault(), { passive: false }));
render();
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
cloudSync();
if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
