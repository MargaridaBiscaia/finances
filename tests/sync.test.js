// Teste da sincronização do Conjunto entre duas pessoas. Correr com: node tests/sync.test.js
// Dois browsers sem janela (Ana e Rui) falam com um Supabase falso, em memória, que imita
// as regras do servidor verdadeiro: quem criou o documento nunca muda, só membros veem o Conjunto,
// máximo duas pessoas. Não usa dados reais.
const { chromium } = require('playwright');
const path = require('path');

const SB = 'https://ppodgchckjistzlgblvx.supabase.co';
const db = { users: {}, households: [], members: [], docs: new Map(), subs: new Map(), tick: 0, otps: {} };
const ts = () => new Date(Date.UTC(2026, 11, 1) + (++db.tick) * 1000).toISOString();
const isMember = (uid, hid) => db.members.some(m => m.user_id === uid && m.household_id === hid);

async function handle(route) {
  const req = route.request(), u = new URL(req.url()), m = req.method(), body = req.postData() ? JSON.parse(req.postData()) : null;
  const H = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'Content-Type': 'application/json' };
  const send = (status, j) => route.fulfill({ status, headers: H, body: j === undefined ? '' : JSON.stringify(j) });
  if (m === 'OPTIONS') return send(204);
  if (req.headers()['apikey'] !== 'sb_publishable_CAu5EcFrDcNRfOeXwP7L6Q_rR7CJgNR') return send(401, { message: 'no apikey' });
  const p = u.pathname;
  if (p === '/auth/v1/otp') { db.otps[body.email] = '123456'; return send(200, {}); }
  if (p === '/auth/v1/verify') {
    if (db.otps[body.email] !== body.token) return send(403, { error_code: 'otp_expired', msg: 'Token has expired or is invalid' });
    const id = db.users[body.email] ||= 'uid-' + body.email.split('@')[0];
    return send(200, { access_token: 'tok-' + id, refresh_token: 'ref-' + id, expires_in: 3600, user: { id, email: body.email } });
  }
  const auth = req.headers()['authorization'] || '', uid = auth.startsWith('Bearer tok-') ? auth.slice(11) : null;
  if (!uid) return send(401, { message: 'JWT' });
  if (p === '/rest/v1/rpc/create_household') {
    const h = { id: 'h' + db.households.length, code: 'ABC' + (100 + db.households.length) };
    db.households.push(h); db.members.push({ household_id: h.id, user_id: uid, name: body.p_name }); return send(200, [h]);
  }
  if (p === '/rest/v1/rpc/join_household') {
    const h = db.households.find(x => x.code === body.p_code); if (!h) return send(400, { message: 'codigo invalido' });
    if (db.members.filter(x => x.household_id === h.id && x.user_id !== uid).length >= 2) return send(400, { message: 'conjunto cheio' });
    if (!isMember(uid, h.id)) db.members.push({ household_id: h.id, user_id: uid, name: body.p_name }); return send(200, [h]);
  }
  if (p === '/rest/v1/members') return send(200, db.members.filter(x => isMember(uid, x.household_id)));
  if (p === '/rest/v1/households') { const id = u.searchParams.get('id').slice(3); return send(200, db.households.filter(h => h.id === id && isMember(uid, id))); }
  if (p === '/rest/v1/joint_docs' && m === 'GET') {
    const hid = u.searchParams.get('household_id').slice(3), gte = u.searchParams.get('updated_at');
    let rows = [...db.docs.values()].filter(d => d.household_id === hid && isMember(uid, hid));
    if (gte) rows = rows.filter(d => d.updated_at >= gte.slice(4));
    return send(200, rows.sort((a, b) => a.updated_at.localeCompare(b.updated_at)));
  }
  if (p === '/rest/v1/joint_docs' && m === 'POST') {
    for (const d of body) {
      if (!isMember(uid, d.household_id)) return send(403, { message: 'row-level security' });
      const old = db.docs.get(d.id);
      db.docs.set(d.id, { ...d, household_id: old ? old.household_id : d.household_id, created_by: old ? old.created_by : uid, updated_by: uid, updated_at: ts() });
    }
    return send(201);
  }
  if (p === '/rest/v1/push_subs') { if (m === 'POST') db.subs.set(body.endpoint, { ...body, user_id: uid }); return send(201); }
  return send(404, { message: 'mock: ' + m + ' ' + p });
}

const checks = []; let fail = 0;
const ok = (name, cond, extra = '') => { checks.push(name); if (cond) console.log('✓', name); else { fail++; console.log('✗', name, extra); } };

(async () => {
  const b = await chromium.launch();
  const open = async () => { const c = await b.newContext(); await c.route(SB + '/**', handle); const p = await c.newPage(); p.on('pageerror', e => console.log('pageerror', e.message)); await p.goto('file://' + path.resolve(__dirname, '..', 'index.html')); return p; };
  const ana = await open(), rui = await open();
  const ev = (p, js) => p.evaluate(js);
  const login = async (p, email) => {
    await ev(p, `view = 'settings'; openSection = 'cloud'; render()`);
    await p.fill('form[data-form=cl-email] input[name=email]', email); await p.click('form[data-form=cl-email] button');
    await p.waitForSelector('form[data-form=cl-code]'); await p.fill('input[name=code]', '123456'); await p.click('form[data-form=cl-code] button');
    await p.waitForFunction(() => !cBusy && CL.at);
  };
  const sync = p => ev(p, `cloudSync().then(() => CL.err || '')`);

  // Ana já tem dados: um gasto em conjunto, um acerto, a renda partilhada e um gasto pessoal.
  await ev(ana, `(() => {
    S = normalize(baseState()); S.startMonth = '2026-11'; const C = n => S.categories.find(c => c.name === n).id;
    S.joint.entries.push({ id: 'e1', at: 1, date: '2026-11-10', desc: 'Supermercado', total: 60, share: 0.5, paidBy: 'me', categoryId: C('Compras'), accountId: '' });
    S.joint.settlements.push({ id: 's1', at: 2, date: '2026-11-20', amount: 10, from: 'partner', accountId: '' });
    S.recurring.push({ id: 'renda', name: 'Renda', type: 'expense', amount: 800, categoryId: C('Renda'), freq: 1, start: '2026-11', end: null, day: 1, skips: [], variable: false, actuals: {}, offMonths: [], split: 1, accountId: '', toAccountId: '', joint: { paidBy: 'me', share: 0.5 } });
    S.recurring.push({ id: 'gym', name: 'Ginásio', type: 'expense', amount: 30, categoryId: C('Ginásio'), freq: 1, start: '2026-11', end: null, day: 1, skips: [], variable: false, actuals: {}, offMonths: [], split: 1, accountId: '', toAccountId: '' });
    S.transactions.push({ id: 'p1', type: 'expense', total: 15, amount: 15, split: 1, categoryId: C('Go out'), date: '2026-11-12', note: 'Cafe' });
    save(); render();
  })()`);
  await login(ana, 'ana@exemplo.pt');
  ok('Ana entra com o código do email', await ev(ana, `CL.uid === 'uid-ana' && !CL.hid`));
  await ev(ana, `render()`); await ana.fill('form[data-form=cl-create] input[name=me]', 'Ana'); await ana.click('form[data-form=cl-create] button');
  await ana.waitForFunction(() => !cBusy && CL.hid);
  const code = await ev(ana, `CL.code`);
  ok('Conjunto criado com código', code === 'ABC100', code);
  ok('Só o Conjunto vai para o servidor (gasto, acerto, renda; nada pessoal)', [...db.docs.keys()].sort().join() === 'e1,renda,s1', [...db.docs.keys()].join());

  await login(rui, 'rui@exemplo.pt');
  await ev(rui, `render()`); await rui.fill('form[data-form=cl-join] input[name=me]', 'Rui'); await rui.fill('form[data-form=cl-join] input[name=code]', code.toLowerCase());
  await rui.click('form[data-form=cl-join] button'); await rui.waitForFunction(() => !cBusy && CL.hid);
  await sync(ana);
  ok('Nomes: a Ana vê "Rui" e o Rui vê "Ana"', await ev(ana, `S.joint.partner`) === 'Rui' && await ev(rui, `S.joint.partner`) === 'Ana');
  const r1 = await ev(rui, `({ e: S.joint.entries.find(x => x.id === 'e1'), s: S.joint.settlements[0], f: S.recurring.find(x => x.id === 'renda'), n: S.recurring.length, t: S.transactions.length })`);
  ok('O Rui recebe o gasto como "pagou a Ana", parte dele 50%', r1.e && r1.e.paidBy === 'partner' && r1.e.share === 0.5 && r1.e.total === 60, JSON.stringify(r1.e));
  ok('O Rui recebe o acerto do lado certo (pagou ele)', r1.s && r1.s.from === 'me' && r1.s.amount === 10, JSON.stringify(r1.s));
  ok('O Rui recebe a renda partilhada (paga pela Ana) e não o ginásio da Ana', r1.f && r1.f.joint.paidBy === 'partner' && r1.n === 1 && r1.t === 0);
  const ow = async () => [await ev(ana, `jointOwed('2026-11-30')`), await ev(rui, `jointOwed('2026-11-30')`)];
  let [oa, or] = await ow();
  ok('Contas iguais dos dois lados: Rui deve 420 à Ana', oa === 420 && or === -420, `${oa} ${or}`);

  // O Rui paga um jantar de 30 em que a parte dele é 30%.
  await ev(rui, `(() => { S.joint.entries.push({ id: 'e2', at: 3, date: '2026-11-15', desc: 'Jantar', total: 30, share: 0.3, paidBy: 'me', categoryId: S.categories.find(c => c.name === 'Go out').id, accountId: '' }); commit(); })()`);
  await sync(rui); await sync(ana);
  const e2 = await ev(ana, `S.joint.entries.find(x => x.id === 'e2')`);
  ok('A Ana recebe o jantar: pagou o Rui, parte dela 70%, categoria Go out', e2 && e2.paidBy === 'partner' && e2.share === 0.7 && (await ev(ana, `catName('${e2 && e2.categoryId}')`)) === 'Go out', JSON.stringify(e2));
  [oa, or] = await ow();
  ok('Depois do jantar: Rui deve 399 à Ana, nos dois telemóveis', oa === 399 && or === -399, `${oa} ${or}`);

  // A Ana altera o valor do supermercado; o Rui apaga o acerto.
  await ev(ana, `(() => { S.joint.entries.find(x => x.id === 'e1').total = 80; commit(); })()`);
  await ev(rui, `(() => { S.joint.settlements = []; commit(); })()`);
  await sync(ana); await sync(rui); await sync(ana);
  ok('Alteração da Ana chega ao Rui', await ev(rui, `S.joint.entries.find(x => x.id === 'e1').total`) === 80);
  ok('Acerto apagado pelo Rui desaparece na Ana', await ev(ana, `S.joint.settlements.length`) === 0);
  ok('Quem criou o gasto continua a ser a Ana', db.docs.get('e1').created_by === 'uid-ana' && db.docs.get('e1').updated_by === 'uid-ana' && db.docs.get('s1').deleted === true);
  [oa, or] = await ow();
  ok('Contas continuam iguais dos dois lados', oa === -or && oa === 419, `${oa} ${or}`);

  // A renda variável confirmada pelo Rui chega à Ana.
  await ev(rui, `(() => { S.recurring[0].actuals['2026-11'] = 820; commit(); })()`); await sync(rui); await sync(ana);
  ok('Valor real da renda confirmado pelo Rui chega à Ana', await ev(ana, `S.recurring.find(x => x.id === 'renda').actuals['2026-11']`) === 820);

  // Sem alterações, sincronizar não envia nada.
  const before = db.tick; await sync(ana); await sync(rui);
  ok('Sincronizar sem alterações não envia nada', db.tick === before, `${before} → ${db.tick}`);

  // Importar uma cópia antiga não apaga nada no servidor e o Conjunto volta.
  await ev(ana, `(() => { S = normalize(baseState()); S.startMonth = '2026-11'; cloudForget(); commit(); })()`);
  await sync(ana);
  ok('Apagar tudo na Ana não apaga o Conjunto no servidor; volta ao sincronizar', [...db.docs.values()].filter(d => !d.deleted).length === 3 && await ev(ana, `S.joint.entries.length`) === 2 && await ev(ana, `S.recurring.length`) === 1);

  // Exportar não leva a sessão.
  ok('A exportação não leva a sessão nem o token', await ev(ana, `!JSON.stringify(S).includes('tok-') && !('at' in S)`));

  // Terceira pessoa não entra.
  const z = await open(); await login(z, 'zeca@exemplo.pt'); await ev(z, `render()`);
  await z.fill('form[data-form=cl-join] input[name=me]', 'Zeca'); await z.fill('form[data-form=cl-join] input[name=code]', code); await z.click('form[data-form=cl-join] button');
  await z.waitForFunction(() => !cBusy);
  ok('Uma terceira pessoa não entra (Conjunto cheio)', (await ev(z, `cMsg`)).includes('duas pessoas') && !(await ev(z, `CL.hid`)));

  // Página do Conjunto mostra o estado da sincronização.
  await ev(rui, `view = 'joint'; vm = '2026-11'; render()`);
  ok('Página Conjunto diz "Partilhado com Ana"', (await rui.textContent('#main')).includes('Partilhado com Ana'));

  await b.close();
  console.log(fail ? `\n${fail} de ${checks.length} falharam.` : `\nTodos os ${checks.length} testes passaram.`);
  process.exit(fail ? 1 : 0);
})();
