// Página de funil da captura (funil.html) / junta as fontes num JSON só.
//
// 1. Meta Ads: métricas por criativo, dia a dia e lista de campanhas.
// 2. Pixel: etapas do formulário e uma marca por pergunta respondida (PanoramaQ_<campo>),
//    de todas as origens, contadas uma vez por visita.
// 3. Supabase: cadastros do formulário (panorama_respostas), um por pessoa (sessao).
//
// Mostra nome e WhatsApp: trancado pela chave (ver _auth.js). Somente leitura.
// Env vars: FB_ACCESS_TOKEN_PERMANENTE, FB_AD_ACCOUNT_ID, META_PIXEL_ID,
// SUPABASE_URL, SUPABASE_SERVICE_KEY, FUNIL_CHAVE.
import { autorizado } from "./_auth.js";

const G = "https://graph.facebook.com/v25.0";
const ETAPAS_PIXEL = ["PanoramaEtapa1", "PanoramaInicio", "PanoramaEtapa2", "PanoramaEtapa3", "PanoramaEtapa4", "Lead", "Schedule", "Contact"];

// Ordem do formulário. Os 5 primeiros são o contato; depois as 9 perguntas.
const PERGUNTAS = [
  ["nome", "Seu nome", "Contato"], ["funcao", "Sua função na empresa", "Contato"], ["marca", "Nome da marca", "Contato"],
  ["whats", "WhatsApp", "Contato"], ["email", "E-mail", "Contato"],
  ["lojas", "1. Quantas lojas físicas", "A operação"], ["internet", "2. Onde vende na internet", "A operação"],
  ["faturamento", "3. Faturamento anual", "A operação"], ["decide", "4. Quem decide a compra", "A operação"],
  ["falta", "5. Falta o que vende, sobra o que não sai", "O estoque hoje"], ["pecas", "6. Peças paradas há mais de 90 dias", "O estoque hoje"],
  ["custo", "7. Custo médio da peça", "O estoque hoje"],
  ["plano", "8. Plano para os próximos 12 meses", "Para onde quer ir"], ["incomoda", "9. O que mais incomoda no estoque", "Para onde quer ir"],
];
const FAIXAS = [
  "Até R$ 100 mil por ano", "R$ 100 a 200 mil por ano", "R$ 200 a 360 mil por ano", "R$ 360 a 600 mil por ano",
  "R$ 600 mil a 1,2 milhão por ano", "R$ 1,2 a 3,6 milhões por ano", "R$ 3,6 a 12 milhões por ano",
  "Acima de R$ 12 milhões por ano", "Prefere não informar",
];
const ORDEM = { contato: 1, parcial: 2, completo: 3, agendou: 4 };

const acao = (lista, tipos) => {
  for (const t of tipos) {
    const a = (lista || []).find((x) => x.action_type === t);
    if (a) return Number(a.value) || 0;
  }
  return 0;
};
const LEAD = ["offsite_conversion.fb_pixel_lead", "lead"];
const AGENDOU = ["offsite_conversion.fb_pixel_schedule", "schedule_website", "schedule_total"];
const VISITA = ["landing_page_view", "omni_landing_page_view"];

async function graph(caminho, params) {
  const q = new URLSearchParams({ ...params, access_token: process.env.FB_ACCESS_TOKEN_PERMANENTE });
  const r = await fetch(`${G}/${caminho}?${q}`);
  const j = await r.json();
  if (j.error) throw new Error("Meta: " + j.error.message);
  return j;
}

async function campanhas() {
  const j = await graph(`act_${String(process.env.FB_AD_ACCOUNT_ID).replace(/^act_/, "")}/campaigns`, {
    fields: "id,name,effective_status,objective", limit: "50",
  });
  return (j.data || []).map((c) => ({ id: c.id, nome: c.name, status: c.effective_status, objetivo: c.objective }));
}

function metricas(a) {
  const impressoes = Number(a.impressions) || 0;
  return {
    gasto: Number(a.spend) || 0,
    impressoes,
    alcance: Number(a.reach) || 0,
    frequencia: Number(a.frequency) || 0,
    cliquesTodos: Number(a.clicks) || 0,
    cliques: Number(a.inline_link_clicks) || 0,
    visitas: acao(a.actions, VISITA),
    leads: acao(a.actions, LEAD),
    agendamentos: acao(a.actions, AGENDOU),
    video3s: acao(a.actions, ["video_view"]),
    thruplay: acao(a.video_thruplay_watched_actions, ["video_view"]),
  };
}
const CAMPOS = "spend,impressions,reach,frequency,clicks,inline_link_clicks,actions,video_thruplay_watched_actions";

async function criativos(campanha, since, until) {
  const [ins, ads] = await Promise.all([
    graph(`${campanha}/insights`, { level: "ad", limit: "100", time_range: JSON.stringify({ since, until }), fields: "ad_id,ad_name," + CAMPOS }),
    graph(`${campanha}/ads`, { limit: "100", fields: "id,name,effective_status,creative{thumbnail_url,object_type}" }),
  ]);
  const porId = Object.fromEntries((ins.data || []).map((a) => [a.ad_id, a]));
  // Todos os anúncios da campanha aparecem, mesmo sem entrega no período.
  return (ads.data || []).map((ad) => ({
    id: ad.id, nome: ad.name, status: ad.effective_status,
    thumb: ad.creative && ad.creative.thumbnail_url || null,
    tipo: ad.creative && ad.creative.object_type || null,
    ...metricas(porId[ad.id] || {}),
  }));
}

async function diario(campanha, since, until) {
  const j = await graph(`${campanha}/insights`, { time_increment: "1", limit: "100", time_range: JSON.stringify({ since, until }), fields: "date_start," + CAMPOS });
  return (j.data || []).map((d) => ({ dia: d.date_start, ...metricas(d) }));
}

async function pixel(since, until) {
  const inicio = Math.floor(new Date(since + "T00:00:00-03:00").getTime() / 1000);
  const fim = Math.min(Math.floor(new Date(until + "T23:59:59-03:00").getTime() / 1000), Math.floor(Date.now() / 1000));
  const j = await graph(`${process.env.META_PIXEL_ID}/stats`, { aggregation: "event", start_time: String(inicio), end_time: String(fim) });
  const total = {};
  for (const bloco of j.data || []) for (const d of bloco.data || []) total[d.value] = (total[d.value] || 0) + d.count;
  const chaves = [...ETAPAS_PIXEL, ...PERGUNTAS.map(([c]) => "PanoramaQ_" + c)];
  return Object.fromEntries(chaves.map((e) => [e, total[e] || 0]));
}

const vazio = (v) => v == null || v === "";

async function cadastros(since, until) {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_KEY;
  if (!url || !key) throw new Error("Faltando na Vercel: SUPABASE_URL ou SUPABASE_SERVICE_KEY");
  const de = new Date(since + "T00:00:00-03:00").toISOString();
  const ate = new Date(until + "T23:59:59-03:00").toISOString();
  const r = await fetch(
    `${url.replace(/\/$/, "")}/rest/v1/panorama_respostas?select=*&criado_em=gte.${de}&criado_em=lte.${ate}&order=criado_em.asc&limit=5000`,
    { headers: { apikey: key, Authorization: "Bearer " + key } }
  );
  if (!r.ok) {
    const t = await r.text();
    if (t.includes("PGRST205")) throw new Error("A tabela panorama_respostas ainda não foi criada no Supabase (rodar schema-panorama.sql).");
    throw new Error("Supabase " + r.status + ": " + t.slice(0, 200));
  }
  // Uma pessoa por sessão: guarda o ponto mais longe e junta as respostas mais recentes.
  const pessoas = {};
  for (const l of await r.json()) {
    const k = l.sessao || l.email;
    const p = pessoas[k] || (pessoas[k] = { etapa: l.tipo, primeiro: l.criado_em });
    for (const [c, v] of Object.entries(l)) if (!vazio(v)) p[c] = v;
    if (ORDEM[l.tipo] > ORDEM[p.etapa]) p.etapa = l.tipo;
    p.ultimo = l.criado_em;
  }
  return Object.values(pessoas)
    .map((p) => {
      const parou = p.etapa === "completo" || p.etapa === "agendou" ? null : PERGUNTAS.slice(5).find(([c]) => vazio(p[c]));
      const iFaixa = FAIXAS.indexOf(p.faturamento);
      return {
        nome: p.nome, marca: p.marca, funcao: p.funcao, insta: p.insta, whats: p.whats, email: p.email,
        lojas: p.lojas, internet: p.internet, faturamento: p.faturamento, decide: p.decide, falta: p.falta,
        pecas: p.pecas, custo: p.custo, plano: p.plano, incomoda: p.incomoda,
        etapa: p.etapa, primeiro: p.primeiro, ultimo: p.ultimo,
        parouEm: parou ? parou[1] : null,
        faixa: iFaixa < 0 ? null : iFaixa === 8 ? "nao_informou" : iFaixa < 2 ? "abaixo" : "acima",
      };
    })
    .sort((a, b) => (a.ultimo < b.ultimo ? 1 : -1));
}

export default async function handler(req, res) {
  if (!autorizado(req, res)) return;

  const agora = Date.now() - 3 * 3600e3;   // dia de São Paulo
  const dataOk = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || "");
  const until = dataOk(req.query.ate) ? req.query.ate : new Date(agora).toISOString().slice(0, 10);
  const since = dataOk(req.query.de) ? req.query.de : new Date(agora - 6 * 864e5).toISOString().slice(0, 10);
  const campanha = /^\d+$/.test(req.query.campanha || "") ? req.query.campanha : null;

  // Cada fonte falha sozinha: erro na Meta não esconde os cadastros, e vice-versa.
  const tenta = (p) => p.then((dados) => ({ dados }), (e) => ({ erro: e.message }));
  const nada = Promise.resolve({ dados: [] });
  const [lista, ads, dias, px, cad] = await Promise.all([
    tenta(campanhas()),
    campanha ? tenta(criativos(campanha, since, until)) : nada,
    campanha ? tenta(diario(campanha, since, until)) : nada,
    tenta(pixel(since, until)),
    tenta(cadastros(since, until)),
  ]);

  res.status(200).json({
    periodo: { de: since, ate: until }, campanha,
    perguntas: PERGUNTAS, faixas: FAIXAS,
    campanhas: lista, anuncios: ads, diario: dias, pixel: px, cadastros: cad,
  });
}
