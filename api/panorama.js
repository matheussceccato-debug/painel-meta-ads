// Formulário Panorama (captura da Arquitetura de Escala) / recebe e grava.
//
// O formulário mora em supplymize.com.br e manda um registro por momento:
// contato (fechou a 1ª etapa), completo (chegou na agenda) e agendou.
// Os três têm a mesma "sessao", para a página de acompanhamento juntar.
//
// Grava na tabela panorama_respostas do Supabase (schema em
// formulario-panorama/schema-panorama.sql). Se o Supabase falhar ou faltar
// variável, manda o registro para o Telegram, para nenhum cadastro se perder.
//
// Env vars na Vercel, nunca no código: SUPABASE_URL, SUPABASE_SERVICE_KEY,
// TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID.

const TIPOS = ["contato", "completo", "agendou"];

const texto = (v, max) => {
  if (v == null) return null;
  const s = String(v).trim();
  return s ? s.slice(0, max) : null;
};
const numero = (v) => {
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

async function avisaTelegram(linha, motivo) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chat = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chat) return false;
  const campos = Object.entries(linha).filter(([, v]) => v != null && v !== "").map(([k, v]) => `${k}: ${v}`);
  const msg = `Formulário Panorama (${linha.tipo}). Guardado aqui porque o banco falhou: ${motivo}\n\n${campos.join("\n")}`;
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

  try {
    await gravaSupabase(linha);
    res.status(200).json({ ok: true, gravado: "supabase" });
  } catch (erro) {
    const salvo = await avisaTelegram(linha, erro.message).catch(() => false);
    res.status(salvo ? 200 : 500).json({ ok: salvo, gravado: salvo ? "telegram" : null, erro: erro.message });
  }
}
