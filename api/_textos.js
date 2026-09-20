// Pre-analise 4E / textos aprovados
//
// Toda frase que chega na tela do respondente nasce aqui. A IA nunca escreve
// afirmacao sobre varejo: ela recebe estas frases prontas e encaixa o nome da
// marca. Sem essa trava, o modelo inventou em 2026-09-10 que "o CD ja esta ativo
// para garantir a distribuicao adequada", coisa que ninguem informou.
//
// Transcrito de formulario-pre-analise-4e.md, Parte 6.

// Os doze boxes. Linha = nivel, coluna = E.
const BOXES = {
  enxergar:   { 3: "O problema chega até você",    2: "Você olha quando lembra",       1: "Você descobre pelo cliente" },
  estruturar: { 3: "A base sustenta leitura",      2: "Organizado por quem cadastrou", 1: "Cada peça é um caso" },
  escalar:    { 3: "Cada loja recebe a sua curva", 2: "Ajuste pelo pedido da loja",    1: "Grade fechada para todas" },
  evoluir:    { 3: "Cada coleção ensina a próxima", 2: "O placar existe em planilha",  1: "A coleção acaba e o aprendizado some" },
};

const ES_NOMES = {
  enxergar: "Enxergar", estruturar: "Estruturar", escalar: "Escalar", evoluir: "Evoluir",
};

// Tres camadas em cada gato preto: a revelacao, a tarefa que ele faz sozinho,
// e o agente que faria aquilo continuamente.
const GATO_TEXTOS = {
  "Escalando em cima de base que mente": {
    agente: "Estruturador",
    revelacao: "Você já decide como quem tem estrutura, e a base não sustenta a decisão.",
    tarefa: "Feche o cadastro de uma categoria só, com cor, tamanho e subcategoria.",
    entrega: "O agente Estruturador faz a base inteira com IA e devolve para você validar por amostra, em vez de item por item.",
  },
  "Você já pagou por essa cadeira": {
    agente: "Estruturador",
    revelacao: "Você já contratou uma pessoa para cuidar disso, e a base continua sem sustentar a leitura. O problema nunca foi falta de mão de obra, era falta de método. Sem árvore, sem atributo e sem cluster, qualquer pessoa nessa cadeira vira produtora de relatório sob demanda.",
    tarefa: "Peça para essa pessoa o critério escrito de como ela decide o que vai para cada loja. Se não existir no papel, ele está só na cabeça dela.",
    entrega: "O agente Estruturador monta esse critério e deixa registrado, para a estrutura não ir embora junto com quem sair.",
  },
  "A consultoria terminou e o placar não ficou": {
    agente: "Planejamento",
    revelacao: "Você já pagou por diagnóstico antes e continua fechando a coleção pela memória. Consultoria entrega um documento e termina. O que ela deixou não roda sozinho na segunda-feira seguinte.",
    tarefa: "Procure o último material que você recebeu de consultoria e veja quantas recomendações dele ainda estão de pé hoje.",
    entrega: "O agente Planejamento fecha o placar a cada ciclo, sem depender de alguém lembrar de fazer.",
  },
  "Você fabrica, e o cadastro é seu": {
    agente: "Estruturador",
    revelacao: "Quem compra pronto herda o cadastro do fornecedor e reclama dele. Você fabrica, então o cadastro é inteiramente seu, e o problema de cor e tamanho está a uma decisão sua de distância.",
    tarefa: "Defina o padrão antes da próxima coleção entrar. Cor num campo, tamanho em outro, e ninguém cadastra fora disso.",
    entrega: "O agente Estruturador entrega o template de atributo por categoria, e o produto novo já nasce classificado.",
  },
  "O saldo positivo que já é ruptura": {
    agente: "Merchandising",
    revelacao: "Seu sistema não distingue doze peças em cinco tamanhos de doze peças só em PP e GG. Para ele, os dois casos são 12 disponível.",
    tarefa: "Pegue os dez mais vendidos do mês e confira quais tamanhos ainda existem.",
    entrega: "O agente Merchandising calcula isso como saúde de grade ponderada pela venda real de cada tamanho, item por item.",
  },
  "A loja que mais vende fica sem primeiro": {
    agente: "Merchandising e Política de Estoque",
    revelacao: "Se a grade é a mesma para todas, quem vende mais esgota antes, e é justamente quem mais merecia estoque.",
    tarefa: "Compare a venda por tamanho das suas duas lojas mais diferentes, numa categoria só.",
    entrega: "O agente Merchandising mantém a curva de cada cluster viva, e a Política de Estoque transforma isso no quanto de cada tamanho vai para cada unidade.",
  },
  "O anúncio que paga pelo que acabou": {
    agente: "Merchandising",
    revelacao: "Você segue investindo tráfego em SKU com o tamanho principal esgotado.",
    tarefa: "Cruze os vinte SKUs com mais verba do último mês com o estoque por tamanho de cada um.",
    entrega: "O agente Merchandising avisa no dia em que a grade quebra, para a verba parar de sair.",
  },
  "O CD atende quem liga, não quem vende": {
    agente: "Política de Estoque",
    revelacao: "Sem regra, a fila do centro de distribuição é definida por insistência de gerente.",
    tarefa: "Compare o que cada loja pediu no último pedido com o que cada loja vende.",
    entrega: "O agente Política de Estoque divide o que existe na proporção da demanda de cada unidade, e mostra quem ficou sem e por quê.",
  },
  "Plano de crescer sem orçamento de comprar": {
    agente: "Planejamento",
    revelacao: "Existe meta de crescimento e não existe quanto dá para comprar.",
    tarefa: "Divida a meta do ano pelo peso histórico de cada categoria e veja quanto sobra para compra.",
    entrega: "O agente Planejamento fecha o OTB e desce a sua meta até virar target de estoque por loja e categoria.",
  },
  "O histórico existe, a leitura não": {
    agente: "Política de Estoque",
    revelacao: "Você tem mais de um ano de venda registrada e não sabe quanto está parado. Os dois números moram no mesmo banco, desde o ano passado.",
    tarefa: "Puxe do seu sistema os produtos com saldo e sem venda nos últimos 90 dias. É um filtro só.",
    entrega: "O agente Política de Estoque roda essa varredura toda madrugada e coloca o valor na sua tela antes de a loja abrir.",
  },
  "Sistema novo, histórico curto": {
    agente: "Planejamento",
    revelacao: "Você trocou de sistema e o histórico começou do zero junto. Sazonalidade precisa de doze meses para deixar de ser chute, então o primeiro ano vai trabalhar com calendário comercial no lugar do seu próprio padrão.",
    tarefa: "Veja se a base antiga ainda pode ser exportada. Um ano de venda do sistema anterior vale mais do que parece.",
    entrega: "O agente Planejamento trabalha com o calendário comercial enquanto o seu histórico não fecha doze meses, e marca na tela quando o número é estimativa.",
  },
  "Você não sabe quantos itens tem": {
    agente: "Estruturador",
    revelacao: "A contagem de itens ativos é a primeira linha de qualquer decisão de sortimento. Não saber quantos são significa que ninguém está olhando o conjunto.",
    tarefa: "Puxe do sistema a contagem de produtos com saldo maior que zero. É um filtro só, e o número costuma surpreender.",
    entrega: "O agente Estruturador mantém essa contagem viva por categoria e ainda aponta o mesmo produto cadastrado duas vezes.",
  },
  "Você descobre pela boca do cliente": {
    agente: "Política de Estoque",
    revelacao: "Quando a informação chega até você, a ruptura já aconteceu. E a venda perdida não aparece em relatório nenhum, porque venda que não aconteceu não vira registro.",
    tarefa: "Escolha os cinco produtos que mais vendem e confira hoje, um a um, se todos os tamanhos estão lá.",
    entrega: "O agente Política de Estoque faz essa conferência na base inteira toda madrugada, e o que precisa de decisão chega antes de a loja abrir.",
  },
  "O parado que ninguém soma": {
    agente: "Planejamento",
    revelacao: "Estoque encalhado aparece no balanço como patrimônio, e é por isso que passa despercebido. Ele não some, só para de ser dinheiro.",
    tarefa: "Separe o que entrou há mais de 90 dias e ainda tem saldo, e some o valor de custo.",
    entrega: "O agente Planejamento transforma esse valor em custo mensal com um percentual definido uma vez, sem abrir a contabilidade da sua loja.",
  },
  "A leitura que acontece quando sobra tempo": {
    agente: "Política de Estoque",
    revelacao: "Estoque não avisa quando quebra. Se a leitura só acontece quando aparece problema, ela sempre chega depois que o problema já custou.",
    tarefa: "Marque trinta minutos fixos na segunda-feira para olhar cobertura por categoria. Só isso, toda semana.",
    entrega: "O agente Política de Estoque faz essa leitura todo dia, e você só é chamado quando alguma coisa sai da curva.",
  },
  "A categoria que cada um preenche de um jeito": {
    agente: "Estruturador",
    revelacao: "Se cada pessoa cadastra do seu jeito, o mesmo tipo de produto fica espalhado em três lugares. Quando você soma uma categoria, você soma um pedaço dela.",
    tarefa: "Pegue uma categoria e liste como ela aparece escrita no sistema. Conte quantas grafias diferentes existem para a mesma coisa.",
    entrega: "O agente Estruturador propõe a árvore em três níveis lendo padrão de nome e comportamento de venda, e normaliza os valores repetidos.",
  },
  "Não existe loja média, existe loja": {
    agente: "Estruturador",
    revelacao: "Tratar todas igual é usar a média da rede como se fosse o comportamento de cada uma. A média não compra em nenhuma delas.",
    tarefa: "Compare a venda por categoria das suas duas lojas mais diferentes. A distância entre elas é o tamanho do erro que a média esconde.",
    entrega: "O agente Estruturador agrupa as lojas por mix, ticket e curva de tamanho, nunca por metragem.",
    // Perfis A e B nao tem rede, entao a mesma pergunta S3 mede outra coisa.
    variante_ab: {
      revelacao: "Sem saber quais itens sustentam o faturamento, a compra trata o que paga a conta e o que só ocupa espaço com o mesmo peso.",
      tarefa: "Ordene a venda dos últimos doze meses e marque onde chega a 80% do faturamento. O que está acima dessa linha é a sua operação de verdade.",
    },
  },
  "A grade que vem do fornecedor": {
    agente: "Merchandising",
    revelacao: "A grade fechada foi montada para o estoque do fornecedor, não para a sua venda. Você está comprando a curva de outra pessoa.",
    tarefa: "Compare a sua venda por tamanho dos últimos seis meses com a proporção da grade que você recebe.",
    entrega: "O agente Merchandising calcula a sua curva real por subcategoria e mostra a diferença contra a grade comprada.",
  },
  "O que parou continua ocupando lugar": {
    agente: "Política de Estoque",
    revelacao: "Peça parada não custa só o dinheiro dela, custa o lugar. Cada uma que fica ocupa a vaga da que ia vender.",
    tarefa: "Escolha uma categoria e marque o que está ali há mais de 60 dias sem sair. Esse espaço está com o dono errado.",
    entrega: "O agente Política de Estoque aponta desaceleração e ponto de remarcação antes de virar prejuízo.",
  },
  "A compra que sai do gosto": {
    agente: "Planejamento",
    revelacao: "Você lembra da peça que estourou e da que encalhou. Não lembra das oitenta que venderam morno e concentram a maior parte do seu capital.",
    tarefa: "Antes da próxima compra, escreva quanto pretende gastar por categoria. Só o número, antes de ver qualquer coleção.",
    entrega: "O agente Planejamento fecha o OTB descontando o que já foi pedido, para você não comprar a mesma coisa duas vezes.",
  },
  "A coleção que termina sem placar": {
    agente: "Planejamento",
    revelacao: "Se o fechamento acontece pela memória, o erro desta coleção volta na próxima. Sem placar, cada compra recomeça do zero.",
    tarefa: "No fim da coleção atual, liste o que vendeu acima e abaixo do esperado por categoria. Uma folha só.",
    entrega: "O agente Planejamento entrega o placar fechado, coleção contra coleção e fornecedor contra fornecedor.",
  },
  "Vendeu bem e não dá para repetir": {
    agente: "Estruturador e Planejamento",
    revelacao: "A peça campeã do ano passado não existe mais, então o aprendizado morreu com ela.",
    tarefa: "Escreva ao lado dos dez melhores do ano o tecido, a modelagem, o comprimento e a cor.",
    entrega: "O agente Estruturador faz essa decomposição na base inteira, e o Planejamento passa a comparar coleção contra coleção por atributo.",
  },
  "O fornecedor que atrasa e nunca é cobrado": {
    agente: "Compras",
    revelacao: "Você negocia desconto todo ano com quem atrasa, e o atraso custa mais que o desconto.",
    tarefa: "Nos últimos dez pedidos, anote a data prometida e a data que chegou.",
    entrega: "O agente Compras acompanha prazo, atendimento e consistência a cada entrega, e leva o dossiê pronto para a sua reunião de negociação.",
  },
  // Rede de seguranca. Nao estava na especificacao original: foi criado em
  // 2026-09-12, quando o teste mostrou que a operacao madura nao disparava gato
  // nenhum e a tela de resultado ficava vazia. Dizer que talvez nao seja cliente
  // vale mais que aprovar todo mundo, e isso ja era decisao registrada no
  // desenho "reta alta".
  "Você já está na ponta": {
    agente: "nenhum",
    revelacao: "As suas respostas não acusam nenhum ponto no escuro, e essa é a leitura mais rara que aparece aqui. Operação nesse nível costuma precisar de ajuste fino, não de estrutura nova.",
    tarefa: "Pegue a última coleção fechada e veja se o placar dela mudou alguma decisão de compra da coleção seguinte. Se não mudou, o placar existe e não está sendo usado.",
    entrega: "Vale a conversa mesmo assim, e ela pode terminar comigo dizendo que você não precisa do programa. Prefiro isso a vender uma estrutura que você já tem.",
  },
};

// A separacao que protege a conversa. Vai sempre, depois do gato preto.
const SEPARACAO =
  "Essa é a leitura do que você respondeu, e ela para aqui, porque eu ainda não vi os seus números. " +
  "Na conversa de 30 minutos a gente cruza isso com o que é público da sua operação e com o que o agente " +
  "consegue ler, e você sai com três atividades para rodar na mesma semana.";

const CAL_URL = "https://cal.com/matheus-ceccato-nqxbnn/diagnostico-operacao";

/** Aplica a variante A e B quando existir. */
function textoDoGato(nome, perfil) {
  const t = GATO_TEXTOS[nome];
  if (!t) return null;
  const ehAB = perfil === "A" || perfil === "B";
  if (ehAB && t.variante_ab) {
    return { ...t, ...t.variante_ab };
  }
  return t;
}

export { BOXES, ES_NOMES, GATO_TEXTOS, SEPARACAO, CAL_URL, textoDoGato };
