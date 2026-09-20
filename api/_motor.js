// Pre-analise 4E / motor de pontuacao
//
// REGRA QUE VALE ACIMA DE TUDO: nada aqui calcula numero sobre a operacao do
// respondente. Nao temos os dados da loja dele. O motor so organiza o que ele
// mesmo respondeu.
//
// Tudo e deterministico: a mesma resposta sempre devolve o mesmo box e o mesmo
// gato preto. A IA nunca decide classificacao, ela so costura texto ja aprovado.
//
// Especificacao: meus-produtos/arquitetura-escala-varejo-moda/formulario-pre-analise-4e.md

const ES = {
  enxergar:   ["E1", "E2", "E3"],
  estruturar: ["S1", "S2", "S3"],
  escalar:    ["C1", "C2", "C3"],
  evoluir:    ["V1", "V2", "V3"],
};

const NIVEIS = { 1: "no escuro", 2: "na mão", 3: "estruturado" };

// Ordem de prioridade dos gatos pretos. O primeiro que disparar e o escolhido.
// Identificados por nome porque a ordem vai mudar conforme a gente aprender
// qual converte melhor, e renumerar vinte e tres textos convida a erro.
//
// Os de cruzamento vem primeiro porque apontam para um fato mais especifico.
// Os de pergunta unica fecham a cobertura: toda pergunta em zero tem gato proprio.
const GATOS = [
  ["Escalando em cima de base que mente",          (r, o) => o.nivel.escalar >= o.nivel.estruturar + 2],
  ["Você já pagou por essa cadeira",               (r, o) => o.investiu("contratou_pessoa") && o.nivel.estruturar === 1],
  ["A consultoria terminou e o placar não ficou",  (r, o) => o.investiu("consultoria") && r.V1 === 0],
  ["Você fabrica, e o cadastro é seu",             (r, o) => o.produz && r.S1 <= 1],
  ["O saldo positivo que já é ruptura",            (r)    => r.S1 === 0],
  ["A loja que mais vende fica sem primeiro",      (r, o) => (o.perfil === "C" || o.perfil === "D") && r.C1 === 0],
  ["O anúncio que paga pelo que acabou",           (r, o) => (o.perfil === "A" || o.perfil === "D") && r.C2 === 0],
  ["O CD atende quem liga, não quem vende",        (r, o) => o.temCD && r.C2 <= 1],
  ["Plano de crescer sem orçamento de comprar",    (r, o) => o.vaiCrescer && r.C3 === 0],
  ["O histórico existe, a leitura não",            (r, o) => o.historicoLongo && r.E2 === 0],
  ["Sistema novo, histórico curto",                (r, o) => o.investiu("trocou_sistema") && !o.historicoLongo],
  ["Você não sabe quantos itens tem",              (r, o) => o.itensDesconhecido],
  ["Você descobre pela boca do cliente",           (r)    => r.E1 === 0],
  ["O parado que ninguém soma",                    (r)    => r.E2 === 0],
  ["A leitura que acontece quando sobra tempo",    (r)    => r.E3 === 0],
  ["A categoria que cada um preenche de um jeito", (r)    => r.S2 === 0],
  ["Não existe loja média, existe loja",           (r)    => r.S3 === 0],
  ["A grade que vem do fornecedor",                (r)    => r.C1 === 0],
  ["O que parou continua ocupando lugar",          (r)    => r.C2 === 0],
  ["A compra que sai do gosto",                    (r)    => r.C3 === 0],
  ["A coleção que termina sem placar",             (r)    => r.V1 === 0],
  ["Vendeu bem e não dá para repetir",             (r)    => r.V2 === 0],
  ["O fornecedor que atrasa e nunca é cobrado",    (r)    => r.V3 === 0],
  // Rede de seguranca: sempre dispara. Quem chega aqui respondeu 1 ou 2 em tudo,
  // entao nenhum gatilho de zero pegou. Dizer que talvez nao seja cliente vale
  // mais que forcar uma revelacao que as respostas dele nao sustentam.
  ["Você já está na ponta",                        ()     => true],
];

/** Perfil A, B, C ou D. Devolve null quando nao ha operacao para ler (regra 4). */
function definirPerfil(op) {
  const lojas = Number(op.lojas ?? 0);
  const naInternet = op.internet && op.internet !== "nao";
  if (lojas === 0 && !naInternet) return null;
  if (lojas === 0) return "A";
  if (lojas === 1) return "B";
  return naInternet ? "D" : "C";
}

/** 0 a 1 = no escuro, 2 a 4 = na mao, 5 a 6 = estruturado. */
function nivelDe(soma) {
  if (soma <= 1) return 1;
  if (soma <= 4) return 2;
  return 3;
}

/**
 * O formato dos quatro niveis, que e a leitura principal.
 *
 * reta_alta exige as doze respostas em 2, nao os quatro niveis em 3. Nivel 3
 * aceita soma 5, o que deixa passar uma resposta zero escondida: o respondente
 * era chamado de estruturado nos quatro pontos e logo abaixo recebia um gato
 * preto que contradizia a propria classificacao.
 */
function desenhoDe(n, respostas) {
  const v = [n.enxergar, n.estruturar, n.escalar, n.evoluir];
  const todas = Object.values(ES).flat().map((id) => respostas[id]);
  if (n.escalar >= n.estruturar + 2) return "escalar_acima";
  if (todas.every((x) => x === 2)) return "reta_alta";
  if (todas.every((x) => x === 0)) return "reta_baixa";
  if (v.every((x) => x === v[0])) return "reta_media";
  const caiDepoisDoPrimeiro = v[0] > v[1] && v[0] >= v[2] && v[0] >= v[3];
  return caiDepoisDoPrimeiro ? "escada" : "irregular";
}

const LEITURA_DESENHO = {
  escada: "Você enxerga o que está acontecendo, e a estrutura para sustentar essa leitura no dia a dia ainda não existe.",
  reta_baixa: "A operação inteira roda no olho hoje, o que significa que a primeira semana já muda o que você vê.",
  reta_alta: "A sua operação já tem estrutura nos quatro pontos, e essa é a resposta mais rara que aparece aqui.",
  reta_media: "Os quatro pontos estão no mesmo nível, o que costuma significar que a operação cresceu junta e agora depende de você em todos eles.",
  escalar_acima: "Você já decide como quem tem estrutura, e a base ainda não sustenta a decisão.",
  irregular: "A sua operação está forte em alguns pontos e descoberta em outros, sem seguir a ordem esperada.",
};

/**
 * @param {Object} respostas  { E1..V3 } com valores 0, 1 ou 2
 * @param {Object} operacao   respostas do bloco 1
 */
function avaliar(respostas, operacao) {
  const perfil = definirPerfil(operacao);
  if (!perfil) {
    return { encerrado: true, motivo: "Sem loja e sem venda pela internet, não há operação para ler." };
  }

  for (const id of Object.values(ES).flat()) {
    const v = respostas[id];
    if (!Number.isInteger(v) || v < 0 || v > 2) {
      throw new Error(`Resposta invalida em ${id}: ${JSON.stringify(v)}`);
    }
  }

  const soma = {}, nivel = {};
  for (const [e, ids] of Object.entries(ES)) {
    soma[e] = ids.reduce((a, id) => a + respostas[id], 0);
    nivel[e] = nivelDe(soma[e]);
  }

  const investimentos = operacao.investimentos || [];
  const ctx = {
    perfil,
    nivel,
    temCD: operacao.cd === "sim",
    produz: operacao.producao === "produzo" || operacao.producao === "os_dois",
    historicoLongo: operacao.historico === "mais_de_12",
    itensDesconhecido: operacao.itens_ativos === "nao_sei",
    vaiCrescer: ["abrir_loja", "crescer_ecommerce", "crescer_no_que_tenho"].includes(operacao.plano_12m),
    investiu: (x) => investimentos.includes(x),
  };

  const achado = GATOS.find(([, dispara]) => dispara(respostas, ctx));
  const desenho = desenhoDe(nivel, respostas);

  // Avisos honestos: o que a gente nao vai conseguir entregar cedo, e por que.
  const avisos = [];
  if (respostas.S1 === 0) {
    avisos.push("Cor e tamanho no mesmo campo travam a leitura de grade, que passa a entrar a partir do mês 3.");
  }
  if (!ctx.historicoLongo) {
    avisos.push("Com menos de 12 meses de histórico, a sazonalidade trabalha com calendário comercial no primeiro ano.");
  }

  return {
    encerrado: false,
    perfil,
    soma,
    nivel,
    niveis_legiveis: Object.fromEntries(Object.entries(nivel).map(([k, v]) => [k, NIVEIS[v]])),
    desenho,
    leitura: LEITURA_DESENHO[desenho],
    gato_preto: achado ? achado[0] : null,
    avisos,
  };
}

export { avaliar, definirPerfil, nivelDe, desenhoDe, GATOS, ES, NIVEIS, LEITURA_DESENHO };
