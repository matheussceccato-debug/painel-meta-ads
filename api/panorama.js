// Formulário Panorama (captura da Arquitetura de Escala) / recebe e grava.
//
// O formulário mora em supplymize.com.br e manda um registro por momento:
// parcial (saiu da página no meio, já com nome e e-mail), completo (chegou na
// agenda) e agendou. Desde 09/12/2026 ele tem uma tela só (nome, e-mail,
// WhatsApp, situação, segmento e faturamento); o tipo contato e as colunas
// lojas..incomoda ficam para os registros antigos.
// Só aceita envio vindo do site (cabeçalho Origin). O parcial não vai ao Telegram.
// Os três têm a mesma "sessao", para a página de funil juntar.
//
// Cada registro vai para os dois lugares: a tabela panorama_respostas do
// Supabase (schema em formulario-panorama/schema-panorama.sql) e o Telegram,
// para o aviso chegar na hora. Se o Supabase falhar, o Telegram diz isso.
//
// Env vars na Vercel, nunca no código: SUPABASE_URL, SUPABASE_SERVICE_KEY,
// TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID.

const TIPOS = ["contato", "parcial", "completo", "agendou"];
const ORIGENS = ["https://supplymize.com.br", "https://www.supplymize.com.br"];

const texto = (v, max) => {
  if (v == null) return null;
  const s = String(v).trim();
  return s ? s.slice(0, max) : null;
};
const numero = (v) => {
  if (v == null || v === "") return null;   /* sem resposta fica vazio; 0 é "não sei" */
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

async function gravaSupabase(linha) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_KEY;
  if (!url || !key) throw new Error("Faltando na Vercel: " + [!url && "SUPABASE_URL", !key && "SUPABASE_SERVICE_KEY"].filter(Boolean).join(" e "));
  const r = await fetch(`${url.replace(/\/$/, "")}/rest/v1/panorama_respostas`, {
    method: "POST",
    headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify(linha),
  });
  if (!r.ok) throw new Error("Supabase " + r.status + ": " + (await r.text()).slice(0, 200));
}

/* de onde a pessoa veio: utm_content (nome do anúncio) ou utm_source, lidos do endereço da página */
function origem(pagina) {
  try {
    const q = new URL(pagina).searchParams;
    return q.get("utm_content") || q.get("utm_source") || null;
  } catch { return null; }
}

/* link que abre a conversa direto no WhatsApp: só dígitos, com 55 quando veio só DDD + número */
function linkWhats(w) {
  let d = String(w || "").replace(/\D/g, "");
  if (d.length === 10 || d.length === 11) d = "55" + d;
  return d.length >= 12 && d.length <= 13 ? "https://wa.me/" + d : null;
}
/* @ da loja vira link do perfil; resposta que não é @ (ex.: "não tenho") aparece como veio */
function linkInsta(v) {
  const h = String(v || "").trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, "").replace(/^@/, "").replace(/[/?].*$/, "");
  return /^[A-Za-z0-9._]{1,30}$/.test(h) ? "@" + h + " https://instagram.com/" + h : v;
}

function mensagem(l) {
  const quem = `${l.nome}${l.marca ? ", " + l.marca : ""}`;
  const veio = origem(l.pagina);
  const wa = linkWhats(l.whats);
  const contato = [
    l.whats && "WhatsApp: " + l.whats + (wa ? "\nAbrir conversa: " + wa : ""),
    l.insta && "Instagram: " + linkInsta(l.insta),
    "E-mail: " + l.email,
    veio && "Origem: " + veio,
  ].filter(Boolean).join("\n");
  if (l.tipo === "contato") return `Panorama: novo contato\n${quem}\n${l.funcao || ""}\n${contato}`;
  if (l.tipo === "agendou") return `Panorama: AGENDOU\n${quem}\n${contato}`;
  return [
    l.tipo === "parcial" ? "Panorama: saiu no meio (deixou nome e e-mail)" : "Panorama: NOVO CADASTRO (chamar no WhatsApp)",
    quem,
    contato,
    "",
    l.situacao && "Situação: " + l.situacao,
    l.segmento && "Segmento: " + l.segmento,
    l.lojas != null && "Lojas físicas: " + l.lojas,
    l.internet && "Internet: " + l.internet,
    l.faturamento && "Faturamento: " + l.faturamento,
    l.decide && "Quem decide a compra: " + l.decide,
    l.falta && "Falta e sobra: " + l.falta,
    (l.pecas != null || l.custo != null) && "Parado há mais de 90 dias: " + (l.pecas ? l.pecas + " peças" : "não sabe") + (l.custo ? " a R$ " + l.custo : ""),
    l.plano && "Plano para 12 meses: " + l.plano,
    l.incomoda && "O que mais incomoda: " + l.incomoda,
  ].filter((x) => x !== false && x != null).join("\n");
}

async function avisaTelegram(linha, falhaBanco) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chat = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chat) return false;
  let msg = mensagem(linha);
  if (falhaBanco) msg += `\n\nATENÇÃO: não gravou no Supabase (${falhaBanco}). Este aviso é o único registro.`;
  const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chat, text: msg.slice(0, 4000) }),
  });
  return r.ok;
}

export default async function handler(req, res) {
  // CORS vem do vercel.json. Aqui só o preflight.
  if (req.method === "OPTIONS") { res.status(204).end(); return; }
  if (req.method !== "POST") { res.status(405).json({ erro: "Use POST." }); return; }
  if (!ORIGENS.includes(req.headers.origin)) { res.status(403).json({ erro: "Origem não autorizada." }); return; }

  // O formulário manda text/plain (sem preflight, funciona com keepalive).
  let b = req.body || {};
  if (typeof b === "string") {
    try { b = JSON.parse(b); } catch { res.status(400).json({ erro: "Corpo inválido." }); return; }
  }

  const tipo = TIPOS.includes(b.tipo) ? b.tipo : null;
  const email = texto(b.email, 180);
  if (!tipo || !texto(b.nome, 120) || !email || !email.includes("@")) {
    res.status(400).json({ erro: "Tipo, nome e e-mail válido são obrigatórios." });
    return;
  }

  const linha = {
    sessao: texto(b.sessao, 40),
    tipo,
    nome: texto(b.nome, 120),
    funcao: texto(b.funcao, 60),
    marca: texto(b.marca, 120),
    insta: texto(b.insta, 120),
    whats: texto(b.whats, 40),
    email,
    situacao: texto(b.situacao, 120),   /* desde 09/12/2026: formulário de uma tela */
    segmento: texto(b.segmento, 60),
    lojas: numero(b.lojas),
    internet: texto(Array.isArray(b.internet) ? b.internet.join(", ") : b.internet, 200),
    faturamento: texto(b.faturamento, 60),
    decide: texto(b.decide, 80),
    falta: texto(b.falta, 40),
    pecas: numero(b.pecas),
    custo: numero(b.custo),
    plano: texto(b.plano, 80),
    incomoda: texto(b.incomoda, 400),
    pagina: texto(b.pagina, 500),
  };

  let falha = null;
  try { await gravaSupabase(linha); } catch (erro) { falha = erro.message; }
  const avisou = linha.tipo === "parcial" && !falha ? false : await avisaTelegram(linha, falha).catch(() => false);

  const ok = !falha || avisou;
  res.status(ok ? 200 : 500).json({ ok, supabase: !falha, telegram: avisou, erro: falha });
}
