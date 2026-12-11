// Piggle · notificação do dia 1 de cada mês às 10h (hora de Lisboa).
// Chamada pela tarefa agendada (pg_cron) às 9h e às 10h UTC; só envia quando em Lisboa são 10h do dia 1.
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

// Data e hora em Lisboa
export function lisbon(now) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Lisbon", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" }).formatToParts(now).map(x => [x.type, x.value]));
  return { year: +p.year, month: +p.month, day: +p.day, hour: +p.hour };
}
// "Atualizar contas de novembro" no dia 1 de dezembro
export function message(now) {
  const l = lisbon(now), prev = (l.month + 10) % 12;
  return { title: "Piggle", body: `Atualizar contas de ${MESES[prev]}`, url: "./" };
}
export function shouldSend(now, force) {
  const l = lisbon(now);
  return force || (l.day === 1 && l.hour === 10);
}

if (typeof Deno !== "undefined" && Deno.serve) Deno.serve(async (req) => {
  if (req.headers.get("x-cron-secret") !== Deno.env.get("CRON_SECRET")) return new Response("não autorizado", { status: 401 });
  const force = new URL(req.url).searchParams.get("teste") === "1";
  const now = new Date();
  if (!shouldSend(now, force)) return new Response("fora de horas", { status: 200 });
  webpush.setVapidDetails("https://margaridabiscaia.github.io/finances/", Deno.env.get("VAPID_PUBLIC_KEY"), Deno.env.get("VAPID_PRIVATE_KEY"));
  const sb = createClient(Deno.env.get("SUPABASE_URL"), Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"));
  const { data: subs, error } = await sb.from("push_subs").select("*");
  if (error) return new Response(error.message, { status: 500 });
  const payload = JSON.stringify(message(now));
  let ok = 0, gone = 0;
  for (const s of subs || []) {
    try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload); ok++; }
    catch (e) { if (e.statusCode === 404 || e.statusCode === 410) { await sb.from("push_subs").delete().eq("endpoint", s.endpoint); gone++; } }
  }
  return new Response(JSON.stringify({ enviadas: ok, removidas: gone }), { headers: { "Content-Type": "application/json" } });
});
