// Página de funil da captura (funil.html) / junta as três fontes num JSON só.
//
// 1. Meta Ads: gasto, impressões, cliques e Lead/Schedule por anúncio da campanha escolhida.
// 2. Pixel: os eventos do formulário (PanoramaEtapa1..4, Lead, Schedule), de todas as origens.
// 3. Supabase: os cadastros do formulário (panorama_respostas), um por pessoa (sessao).
//
// Mostra nome e WhatsApp, então exige a chave FUNIL_CHAVE (header x-chave).
// Env vars na Vercel: FB_ACCESS_TOKEN_PERMANENTE, FB_AD_ACCOUNT_ID, META_PIXEL_ID,
// SUPABASE_URL, SUPABASE_SERVICE_KEY, FUNIL_CHAVE. Somente leitura.

const G = "https://graph.facebook.com/v25.0";
const ETAPAS_PIXEL = ["PanoramaEtapa1", "PanoramaInicio", "PanoramaEtapa2", "PanoramaEtapa3", "PanoramaEtapa4", "Lead", "Schedule"];
const FAIXAS_ABAIXO = ["Até R$ 100 mil por ano", "R$ 100 a 200 mil por ano"];
const ORDEM = { contato: 1, completo: 2, agendou: 3 };

const acao = (actions, tipos) => {
  for (const t of tipos) {
    const a = (actions || []).find((x) => x.action_type === t);
    if (a) return Number(a.value) || 0;
  }
  return 0;
};

async function graph(caminho, params) {
  const q = new URLSearchParams({ ...params, access_token: process.env.FB_ACCESS_TOKEN_PERMANENTE });
  const r = await fetch(`${G}/${caminho}?${q}`);
  const j = await r.json();
  if (j.error) throw new Error("Meta: " + j.error.message);
  return j;
}

async function campanhas() {
  const j = await graph(`act_${String(process.env.FB_AD_ACCOUNT_ID).replace(/^act_/, "")}/campaigns`, {
    fields: "id,name,effective_status,objective,created_time", limit: "50",
  });
  return (j.data || []).map((c) => ({ id: c.id, nome: c.name, status: c.effective_status, objetivo: c.objective }));
}

async function anuncios(campanha, since, until) {
  const j = await graph(`${campanha}/insights`, {
    level: "ad", limit: "100",
    time_range: JSON.stringify({ since, until }),
    fields: "ad_id,ad_name,spend,impressions,reach,inline_link_clicks,actions",
  });
  return (j.data || []).map((a) => ({
    id: a.ad_id, nome: a.ad_name,
    gasto: Number(a.spend) || 0,
    impressoes: Number(a.impressions) || 0,
    alcance: Number(a.reach) || 0,
    cliques: Number(a.inline_link_clicks) || 0,
    visitas: acao(a.actions, ["landing_page_view", "omni_landing_page_view"]),
    leads: acao(a.actions, ["offsite_conversion.fb_pixel_lead", "lead"]),
    agendamentos: acao(a.actions, ["offsite_conversion.fb_pixel_schedule", "schedule_website", "schedule_total"]),
  }));
}

async function pixel(since, until) {
  const inicio = Math.floor(new Date(since + "T00:00:00-03:00").getTime() / 1000);
  const fim = Math.min(Math.floor(new Date(until + "T23:59:59-03:00").getTime() / 1000), Math.floor(Date.now() / 1000));
  const j = await graph(`${process.env.META_PIXEL_ID}/stats`, { aggregation: "event", start_time: String(inicio), end_time: String(fim) });
  const total = {};
  for (const bloco of j.data || []) for (const d of bloco.data || []) total[d.value] = (total[d.value] || 0) + d.count;
  return Object.fromEntries(ETAPAS_PIXEL.map((e) => [e, total[e] || 0]));
}

async function cadastros(since, until) {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_KEY;
  if (!url || !key) throw new Error("Faltando na Vercel: SUPABASE_URL ou SUPABASE_SERVICE_KEY");
  const de = new Date(since + "T00:00:00-03:00").toISOString();
  const ate = new Date(until + "T23:59:59-03:00").toISOString();
  const r = await fetch(
    `${url.replace(/\/$/, "")}/rest/v1/panorama_respostas?select=*&criado_em=gte.${de}&criado_em=lte.${ate}&order=criado_em.asc&limit=2000`,
    { headers: { apikey: key, Authorization: "Bearer " + key } }
  );
  if (!r.ok) {
    const t = await r.text();
    if (t.includes("PGRST205")) throw new Error("A tabela panorama_respostas ainda não foi criada no Supabase (rodar schema-panorama.sql).");
    throw new Error("Supabase " + r.status + ": " + t.slice(0, 200));
  }
  // Uma pessoa por sessão, com o ponto mais longe que ela chegou e as respostas mais completas.
  const pessoas = {};
  for (const l of await r.json()) {
    const k = l.sessao || l.email;
    const p = pessoas[k] || (pessoas[k] = { ...l, etapa: l.tipo, primeiro: l.criado_em });
    if (ORDEM[l.tipo] >= ORDEM[p.etapa]) {
      Object.assign(p, Object.fromEntries(Object.entries(l).filter(([, v]) => v != null && v !== "")));
      p.etapa = l.tipo;
    }
    p.ultimo = l.criado_em;
  }
  return Object.values(pessoas)
    .map((p) => ({
      nome: p.nome, marca: p.marca, funcao: p.funcao, insta: p.insta, whats: p.whats, email: p.email,
      lojas: p.lojas, internet: p.internet, faturamento: p.faturamento, decide: p.decide, falta: p.falta,
      pecas: p.pecas, custo: p.custo, plano: p.plano, incomoda: p.incomoda,
      etapa: p.etapa, primeiro: p.primeiro, ultimo: p.ultimo,
      faixa: !p.faturamento ? null : FAIXAS_ABAIXO.includes(p.faturamento) ? "abaixo" : p.faturamento === "Prefere não informar" ? "nao_informou" : "acima",
    }))
    .sort((a, b) => (a.ultimo < b.ultimo ? 1 : -1));
}

export default async function handler(req, res) {
  if (req.method === "OPTIONS") { res.status(204).end(); return; }
  const chave = process.env.FUNIL_CHAVE;
  if (!chave || req.headers["x-chave"] !== chave) { res.status(401).json({ erro: "Chave inválida." }); return; }

  const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
  const dataOk = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || "");
  const until = dataOk(req.query.ate) ? req.query.ate : hoje;
  const since = dataOk(req.query.de) ? req.query.de : new Date(Date.now() - 3 * 3600e3 - 6 * 864e5).toISOString().slice(0, 10);
  const campanha = /^\d+$/.test(req.query.campanha || "") ? req.query.campanha : null;

  // Cada fonte falha sozinha: um erro na Meta não esconde os cadastros, e vice-versa.
  const tenta = (p) => p.then((dados) => ({ dados }), (e) => ({ erro: e.message }));
  const [lista, ads, px, cad] = await Promise.all([
    tenta(campanhas()),
    campanha ? tenta(anuncios(campanha, since, until)) : Promise.resolve({ dados: [] }),
    tenta(pixel(since, until)),
    tenta(cadastros(since, until)),
  ]);

  res.status(200).json({ periodo: { de: since, ate: until }, campanha, campanhas: lista, anuncios: ads, pixel: px, cadastros: cad });
}
