// Testes às contas do Piggle. Correr com: node tests/calc.test.js
// Abre a app num browser sem janela (Playwright), carrega dados de teste e compara
// os resultados com valores calculados à mão. Não usa dados reais.
const { chromium } = require('playwright');
const path = require('path');

const cases = [];
const test = (name, fn) => cases.push([name, fn]);
const near = (a, b) => Math.abs(a - b) < 0.005;

// Dados base: 1 conta, salário fixo 1000, renda 400, começando em jan/2026.
const base = `(() => {
  const s = baseState();
  const C = n => s.categories.find(c => c.name === n).id;
  s.accounts.push({ id: 'san', name: 'Banco', kind: 'ordem', snapshots: [], contributions: [] });
  s.accounts.push({ id: 'pou', name: 'Poupança', kind: 'poupanca', snapshots: [], contributions: [] });
  s.defaultAccount = 'san';
  const R = (id, name, type, amount, cat, o = {}) => s.recurring.push({ id, name, type, amount, categoryId: C(cat), freq: 1, start: '2026-01', end: null, day: o.day || 1, skips: [], variable: !!o.variable, actuals: o.actuals || {}, offMonths: o.off || [], split: o.split || 1, accountId: o.acc || '', toAccountId: o.to || '' });
  R('sal', 'Salário', 'income', 1000, 'Salário', { day: 25 });
  R('renda', 'Renda', 'expense', 400, 'Renda', { day: 2 });
  window.__C = C;
  return s;
})()`;

test('Mês simples: ganho, gastos, poupado e divisão por 2', `
  S = normalize(${base});
  S.transactions.push({ id: 't1', type: 'expense', total: 100, split: 2, amount: 50, categoryId: __C('Compras'), date: '2026-03-10', note: '' });
  S.transactions.push({ id: 't2', type: 'expense', total: 30, split: 1, amount: 30, categoryId: __C('Go out'), date: '2026-03-12', note: '' });
  const s = summary('2026-03');
  return [[s.income, 1000], [s.necessidade, 450], [s.desejo, 30], [s.consumo, 480], [s.poupado, 520]];
`);

test('Transferência para poupança conta como poupado, não como gasto', `
  S = normalize(${base});
  S.transactions.push({ id: 't1', type: 'expense', total: 150, split: 1, amount: 150, categoryId: __C('Poupança'), date: '2026-03-05', note: '', accountId: 'san', toAccountId: 'pou' });
  const s = summary('2026-03');
  return [[s.consumo, 400], [s.poupanca, 150], [s.poupado, 600], [s.livre, 450]];
`);

test('Fixo que varia: estimativa = média dos últimos 3 confirmados', `
  S = normalize(${base});
  S.recurring.push({ id: 'luz', name: 'Luz', type: 'expense', amount: 50, categoryId: __C('Luz/água/gás'), freq: 1, start: '2026-01', end: null, day: 10, skips: [], variable: true, actuals: { '2026-01': 40, '2026-02': 60, '2026-03': 80, '2026-04': 100 }, offMonths: [], split: 1 });
  const r = S.recurring.find(x => x.id === 'luz');
  return [[estimate(r, '2026-04'), 60], [estimate(r, '2026-05'), 80], [summary('2026-04').necessidade, 500]];
`);

test('Fixo dividido por 2 e meses sem pagamento', `
  S = normalize(${base});
  S.recurring.push({ id: 'net', name: 'Internet', type: 'expense', amount: 44.48, categoryId: __C('Internet'), freq: 1, start: '2026-01', end: null, day: 10, skips: [], variable: false, actuals: {}, offMonths: [], split: 2 });
  S.recurring.push({ id: 'prop', name: 'Propinas', type: 'expense', amount: 275, categoryId: __C('Doutoramento'), freq: 1, start: '2026-01', end: null, day: 1, skips: [], variable: false, actuals: {}, offMonths: [8, 9], split: 1 });
  const has = m => monthItems(m).some(i => i.rid === 'prop');
  return [[monthItems('2026-03').find(i => i.rid === 'net').amount, 22.24], [has('2026-07') ? 1 : 0, 1], [has('2026-08') ? 1 : 0, 0], [has('2026-09') ? 1 : 0, 0], [has('2026-10') ? 1 : 0, 1]];
`);

test('Saldo da conta: valor registado + movimentos depois dessa data', `
  S = normalize(${base});
  const a = S.accounts.find(x => x.id === 'san');
  a.snapshots.push({ id: 's1', date: '2026-03-15', value: 1000, at: 0 });
  S.transactions.push({ id: 'antes', type: 'expense', total: 70, split: 1, amount: 70, categoryId: __C('Compras'), date: '2026-03-10', note: '' });
  S.transactions.push({ id: 'depois', type: 'expense', total: 40, split: 2, amount: 20, categoryId: __C('Compras'), date: '2026-03-20', note: '' });
  MEMO.clear();
  // 1000 − 20 (só a tua parte) + 1000 (salário dia 25) = 1980; a renda (dia 2) e a compra de dia 10 são anteriores ao registo
  return [[accValue(a, '2026-03-31'), 1980], [accValue(a, '2026-03-19'), 1000]];
`);

test('Transferência entre contas não altera o total', `
  S = normalize(${base});
  S.accounts.find(x => x.id === 'san').snapshots.push({ id: 's1', date: '2026-03-01', value: 1000, at: 0 });
  S.accounts.find(x => x.id === 'pou').snapshots.push({ id: 's2', date: '2026-03-01', value: 500, at: 0 });
  MEMO.clear(); const before = netWorth('2026-03-04');
  S.transactions.push({ id: 't1', type: 'expense', total: 150, split: 1, amount: 150, categoryId: __C('Poupança'), date: '2026-03-05', note: '', accountId: 'san', toAccountId: 'pou' });
  MEMO.clear();
    // 1000 + 500 − 400 (renda dia 2) = 1100, antes e depois da transferência
  return [[before, 1100], [netWorth('2026-03-06'), 1100], [accValue(S.accounts.find(x => x.id === 'pou'), '2026-03-06'), 650]];
`);

test('Transferência entre contas à ordem: muda saldos, não conta como ganho nem gasto', `
  S = normalize(${base});
  S.accounts.find(x => x.id === 'san').snapshots.push({ id: 's1', date: '2026-03-01', value: 1000, at: 0 });
  S.accounts.find(x => x.id === 'pou').snapshots.push({ id: 's2', date: '2026-03-01', value: 0, at: 0 });
  S.transactions.push({ id: 'tr', type: 'transfer', total: 200, split: 1, amount: 200, categoryId: '', date: '2026-03-08', note: '', accountId: 'san', toAccountId: 'pou' });
  MEMO.clear(); const s = summary('2026-03');
  // banco: 1000 − 400 (renda) − 200 = 400; poupança: 200; mês: ganho 1000, gastos 400
  return [[accValue(S.accounts.find(x => x.id === 'san'), '2026-03-10'), 400], [accValue(S.accounts.find(x => x.id === 'pou'), '2026-03-10'), 200], [s.income, 1000], [s.consumo, 400], [s.poupado, 600]];
`);

test('Juros: 15 754,26 € a 2,5% com 28% de IRS = 23,63 €/mês', `
  S = normalize(${base});
  const a = S.accounts.find(x => x.id === 'pou'); a.rate = 2.5; a.tax = 28;
  a.snapshots.push({ id: 's1', date: '2026-01-01', value: 15754.26, at: 0 });
  MEMO.clear();
  return [[interestEst(a, '2026-02'), 23.63]];
`);

test('Previsão do ano: fixos + ocasionais fixados em 300 + gasto planeado', `
  S = normalize(${base});
  S.forecast.occ = 300;
  const y = +curYM().slice(0, 4) + 1;
  const f1 = yearForecast(y).poupado;
  S.plans.push({ id: 'p1', kind: 'spend', name: 'Viagem', target: 2000, initial: 0, start: curYM(), end: y + '-12', annualReturn: 0, categoryId: '', contributions: [] });
  MEMO.clear();
  const f2 = yearForecast(y).poupado;
  // 12 × (1000 − 400 − 300) = 3600; com a viagem: 3600 − 2000 = 1600
  return [[f1, 3600], [f2, 1600]];
`);

test('Lista colada: somas, vírgulas e datas no início da linha', `
  S = normalize(${base});
  const r = parseLines('continente 78+14+45\\n15/11 gasolina 65,37\\njantar douro 63 + 75', true);
  return [[r.length, 6], [r[0].total, 78], [r[2].total, 45], [r[3].total, 65.37], [r[3].date.d, 15], [r[3].date.m, 11], [r[5].total, 75]];
`);

test('Extrato: datas, valores com milhares, sinal e saldo', `
  S = normalize(${base});
  const r = parseStatement('10-12-2026 10-12-2026 COMPRA 4521 CONTINENTE LISBOA -45,30 € 1.651,42 €\\n09-12-2026 TRF ACCENTURE PORTUGAL 1.520,39 1.696,72\\n08/12/2026 MB WAY JOAO\\n -12,00  176,33');
  return [[r.length, 3], [r[0].total, 45.3], [r[0].type === 'expense' ? 1 : 0, 1], [r[0].saldo, 1651.42], [r[1].total, 1520.39], [r[1].type === 'income' ? 1 : 0, 1], [r[2].total, 12], [+r[2].date.slice(8), 8]];
`);

test('Conjunto: a tua parte conta como gasto; quem deve a quem; acerto', `
  S = normalize(${base});
  S.accounts.find(x => x.id === 'san').snapshots.push({ id: 's1', date: '2026-03-01', value: 1000, at: 0 });
  // pagaste 80 (50/50) e ele pagou 30 (50/50) → ele deve-te 40 − 15 = 25
  S.joint.entries.push({ id: 'j1', date: '2026-03-05', desc: 'Continente', total: 80, categoryId: __C('Compras'), paidBy: 'me', share: 0.5, accountId: 'san' });
  S.joint.entries.push({ id: 'j2', date: '2026-03-06', desc: 'Jantar', total: 30, categoryId: __C('Go out'), paidBy: 'partner', share: 0.5, accountId: '' });
  MEMO.clear();
  const s = summary('2026-03'), o1 = jointOwed();
  const b1 = accValue(S.accounts.find(x => x.id === 'san'), '2026-03-10'); // 1000 − 400 renda − 80 pagos por ti
  S.joint.settlements.push({ id: 'st', date: '2026-03-20', amount: 25, from: 'partner', accountId: 'san' });
  MEMO.clear();
  const b2 = accValue(S.accounts.find(x => x.id === 'san'), '2026-03-21');
  return [[s.consumo, 455], [s.poupado, 545], [o1, 25], [jointOwed(), 0], [b1, 520], [b2, 545]];
`);

test('Repetidos: mesmo valor no mesmo mês (ou até 3 dias) é detetado; noutro mês não; fixo também', `
  S = normalize(${base});
  S.transactions.push({ id: 't1', type: 'expense', total: 45.3, split: 1, amount: 45.3, categoryId: __C('Compras'), date: '2026-03-10', note: 'Continente' });
  const a = findDup({ type: 'expense', total: 45.3, date: '2026-03-12' }), b = findDup({ type: 'expense', total: 45.3, date: '2026-04-20' }), c = findDup({ type: 'expense', total: 400, date: '2026-03-15' });
  return [[a && a.id === 't1' ? 1 : 0, 1], [b ? 1 : 0, 0], [c && c.src === 'r' ? 1 : 0, 1]];
`);

test('Extrato Santander (PDF): reconstrói a ordem pelos saldos e alinha com as descrições', `
  S = normalize(${base});
  const txt = '02-03 02-03 COMPRA *1111 LOJA A LISBOA 02-03 02-03 DÉBITO DIRETO-GINASIO X,-0000123456 03-03 03-03 TRF.IMED. P/ MARIA EXEMPLO-E123456 -100,00 2.246,86\\n' +
    '03-03 03-03 COMPRA *1111 LOJA B 03-03 03-03 TRF.IMED. DE MARIA EXEMPLO-R123456 200,00 2.394,42\\n' +
    '09-03 09-03 COMPRA *1111 GALP P12345 LISBOA LISBOA -5,68 2.388,74\\n-68,34 2.427,82\\n-24,97 2.402,85\\n-55,99 2.346,86\\n-52,44 2.194,42';
  const r = parseSantander(txt);
  // ordem pelos saldos: 68,34 (sem descrição) · 24,97 Loja A · 55,99 Ginásio · 100 transf. · 52,44 Loja B · +200 transf. · 5,68 Galp
  return [[r.length, 7], [r[0].total, 68.34], [r[1].total, 24.97], [r[1].desc === 'Loja A Lisboa' ? 1 : 0, 1], [r[2].desc === 'Ginasio X' ? 1 : 0, 1], [r[3].total, 100], [r[5].type === 'income' ? 1 : 0, 1], [r[6].desc === 'Galp Lisboa' ? 1 : 0, 1], [r[6].saldo, 2388.74]];
`);

test('Fixo do Conjunto: renda 800 paga por ti a meias → gasto teu 400, conta −800, o outro deve 400', `
  S = normalize(${base});
  const r = S.recurring.find(x => x.id === 'renda'); r.amount = 800; r.joint = { paidBy: 'me', share: 0.5 }; r.accountId = 'san';
  S.accounts.find(x => x.id === 'san').snapshots.push({ id: 's1', date: '2026-03-01', value: 1000, at: 0 });
  // a renda é fixa desde janeiro: jan + fev + mar = 3 × 400 = 1200 em dívida do outro
  MEMO.clear(); const s = summary('2026-03'), item = monthItems('2026-03').find(i => i.rid === 'renda');
  return [[s.consumo, 400], [item.total, 800], [accValue(S.accounts.find(x => x.id === 'san'), '2026-03-10'), 200], [jointOwed('2026-03-31'), 1200], [jointFixed('2026-03').length, 1]];
`);

test('Aprender: descrição completa e palavra da loja; nunca palavras genéricas como "transf"', `
  S = normalize(${base});
  S.aliases[norm('Transf. para Maria Exemplo')] = { dest: 'xfer', scope: 'pessoal', acc2: 'pou' };
  S.aliases['moinho'] = { dest: 'cat:' + __C('Go out'), scope: 'pessoal' };
  const a = guessRow('Transf. para Maria Exemplo', 'expense', '2026-03').dest, b = guessRow('Transf. para Outra Pessoa', 'expense', '2026-03').dest, c = guessRow('Moinho Velho Coimbra', 'expense', '2026-03').dest;
  return [[a === 'xfer' ? 1 : 0, 1], [b === 'xfer' ? 1 : 0, 0], [c === 'cat:' + __C('Go out') ? 1 : 0, 1], [LEARN_STOP.includes('transf') ? 1 : 0, 1]];
`);

test('Juntar ficheiro duas vezes não duplica', `
  S = normalize(${base}); window.alert = () => {}; window.confirm = () => true;
  const d = { piggleMerge: true, transactions: [{ id: 'x1', type: 'expense', total: 10, split: 1, amount: 10, date: '2026-03-01', cat: { name: 'Compras' } }], recurring: [] };
  mergeData(d); mergeData(d);
  return [[S.transactions.filter(t => t.id === 'x1').length, 1]];
`);

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  await p.goto('file://' + path.resolve(__dirname, '..', 'index.html'));
  let fails = 0;
  for (const [name, body] of cases) {
    const res = await p.evaluate(`(() => { ${body} })()`);
    const bad = res.filter(([got, exp]) => !near(got, exp));
    console.log(`${bad.length ? '✗' : '✓'} ${name}`);
    for (const [got, exp] of bad) console.log(`    esperado ${exp}, obtido ${got}`);
    if (bad.length) fails++;
  }
  if (errors.length) { console.log('Erros na página:', errors); fails++; }
  await b.close();
  console.log(fails ? `\n${fails} teste(s) falharam.` : `\nTodos os ${cases.length} testes passaram.`);
  process.exit(fails ? 1 : 0);
})();
