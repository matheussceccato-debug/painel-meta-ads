// Pre-analise 4E / recebe o formulario, pontua e grava.
//
// A classificacao acontece aqui, no motor deterministico. A mesma resposta
// sempre devolve o mesmo box e o mesmo gato preto.
//
// Env vars na Vercel, nunca no codigo: SUPABASE_URL, SUPABASE_SERVICE_KEY


import { avaliar, ES } from "./_motor.js";
import { textoDoGato, SEPARACAO } from "./_textos.js";

const env = (k) => {
  const v = process.env[k];
  if (!v) throw new Error(`Env ausente: ${k}`);
  return v;
};

const headersSupabase = (extra = {}) => ({
  apikey: env("SUPABASE_SERVICE_KEY"),
  Authorization: "Bearer " + env("SUPABASE_SERVICE_KEY"),
  "Content-Type": "application/json",
  ...extra,
});

const texto = (v, max) =>
  typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null;

export default async function handler(req, res) {
  // Os cabecalhos de CORS vem do vercel.json. Repetir aqui duplica o header e
  // o navegador bloqueia. A funcao so precisa responder ao preflight.
  if (req.method === "OPTIONS") { res.status(204).end(); return; }

  if (req.method !== "POST") {
    res.status(405).json({ erro: "Use POST." });
    return;
  }

  const { identificacao = {}, operacao = {}, respostas = {} } = req.body || {};

  const nome = texto(identificacao.nome, 120);
  const marca = texto(identificacao.marca, 120);
  const email = texto(identificacao.email, 180);
  if (!nome || !marca || !email || !email.includes("@")) {
    res.status(400).json({ erro: "Nome, marca e e-mail válido são obrigatórios." });
    return;
  }

  let leitura;
  try {
    leitura = avaliar(respostas, operacao);
  } catch (erro) {
    res.status(400).json({ erro: "Respostas incompletas ou fora do formato esperado." });
    return;
  }

  // Sem loja e sem internet nao ha operacao para ler. Nao grava, nao agenda.
  if (leitura.encerrado) {
    res.status(200).json({ encerrado: true, motivo: leitura.motivo });
    return;
  }

  const linha = {
    nome, marca, email,
    whatsapp: texto(identificacao.whatsapp, 40),
    perfil: leitura.perfil,
    lojas: texto(String(operacao.lojas ?? ""), 20),
    internet: texto(operacao.internet, 40),
    plataforma: texto(operacao.plataforma, 60),
    marketplaces: Array.isArray(operacao.marketplaces) ? operacao.marketplaces.slice(0, 10) : null,
    cd: texto(operacao.cd, 40),
    itens_ativos: texto(operacao.itens_ativos, 40),
    sistema: texto(operacao.sistema, 60),
    producao: texto(operacao.producao, 40),
    historico: texto(operacao.historico, 40),
    plano_12m: texto(operacao.plano_12m, 40),
    faturamento: texto(operacao.faturamento, 40),
    investimentos: Array.isArray(operacao.investimentos) ? operacao.investimentos.slice(0, 10) : null,
    soma_enxergar: leitura.soma.enxergar,
    soma_estruturar: leitura.soma.estruturar,
    soma_escalar: leitura.soma.escalar,
    soma_evoluir: leitura.soma.evoluir,
    nivel_enxergar: leitura.nivel.enxergar,
    nivel_estruturar: leitura.nivel.estruturar,
    nivel_escalar: leitura.nivel.escalar,
    nivel_evoluir: leitura.nivel.evoluir,
    desenho: leitura.desenho,
    gato_preto: leitura.gato_preto,
    avisos: leitura.avisos,
  };

  const gato = textoDoGato(leitura.gato_preto, leitura.perfil);

  try {
    const criada = await fetch(env("SUPABASE_URL") + "/rest/v1/pre_analises", {
      method: "POST",
      headers: headersSupabase({ Prefer: "return=representation" }),
      body: JSON.stringify(linha),
    });
    if (!criada.ok) throw new Error("insert pre_analises " + criada.status + ": " + (await criada.text()));

    const [registro] = await criada.json();

    const itens = Object.values(ES).flat().map((id) => ({
      pre_analise_id: registro.id,
      pergunta_id: id,
      valor: respostas[id],
    }));
    const gravadas = await fetch(env("SUPABASE_URL") + "/rest/v1/respostas", {
      method: "POST",
      headers: headersSupabase(),
      body: JSON.stringify(itens),
    });
    // Se as respostas item a item falharem, a pre-analise ainda vale. Registra e segue.
    if (!gravadas.ok) console.error("respostas nao gravadas:", gravadas.status, await gravadas.text());

    res.status(200).json({
      codigo: registro.codigo,
      perfil: leitura.perfil,
      nivel: leitura.nivel,
      niveis_legiveis: leitura.niveis_legiveis,
      desenho: leitura.desenho,
      leitura: leitura.leitura,
      gato_preto: leitura.gato_preto,
      gato: gato,
      separacao: SEPARACAO,
      avisos: leitura.avisos,
    });
  } catch (erro) {
    console.error("Falha ao gravar pre-analise:", erro.message);
    res.status(500).json({ erro: "Não foi possível registrar agora. Tente de novo em instantes." });
  }
}
