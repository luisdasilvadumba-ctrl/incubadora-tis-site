/**
 * Fases do percurso da incubadora e estados possíveis de um projeto.
 * São as mesmas cinco etapas da secção "Da ideia ao cliente": cada estação da esteira é uma etapa.
 * Conteúdo baseado no documento de requisitos do site (percurso, candidatura,
 * pedido de empresa e ficha de projeto).
 */

/** @type {ReadonlyArray<import('../types').IncubationStage>} */
export const STAGES = Object.freeze([
  {
    id: 'descoberta',
    order: 1,
    name: 'Descoberta',
    shortName: 'Descoberta',
    weeks: 'Semanas 1–2',
    description: 'A porta de entrada. Clarificamos contigo o problema, quem o sente e o que vale a pena validar primeiro, antes de se escrever código.',
  },
  {
    id: 'incubacao',
    order: 2,
    name: 'Incubação',
    shortName: 'Incubação',
    weeks: 'Semanas 3–10',
    description: 'Validamos o problema e o produto com mentoria semanal e engenharia TIS, até haver um protótipo que se possa testar com um cliente.',
  },
  {
    id: 'validacao',
    order: 3,
    name: 'Validação com cliente',
    shortName: 'Validação',
    weeks: 'Semanas 11–16',
    description: 'Uma prova de conceito (PoC): um teste acordado com um cliente real, com problema, âmbito, duração e critérios de sucesso definidos à partida.',
  },
  {
    id: 'aceleracao',
    order: 4,
    name: 'Aceleração',
    shortName: 'Aceleração',
    weeks: 'Semanas 17–24',
    description: 'Com os resultados da PoC, ajustamos o produto e preparamos a entrada em operação no cliente. Produtos já demonstráveis podem entrar aqui pelo Fast Track.',
  },
  {
    id: 'escala',
    order: 5,
    name: 'Escala',
    shortName: 'Escala',
    weeks: 'Depois do piloto',
    description: 'Crescer com provas no terreno: novos contratos, parceiros, investidores e presença em instituições parceiras, com resultados medidos.',
  },
]);

/**
 * Formas do objeto que atravessa a esteira: entra como FORMS[0] e cada estação
 * transforma-o na forma seguinte (a estação n entrega FORMS[n]).
 */
export const FORMS = Object.freeze([
  { id: 'ideia', name: 'Ideia em bruto' },
  { id: 'problema', name: 'Problema definido' },
  { id: 'prototipo', name: 'Protótipo' },
  { id: 'validado', name: 'Solução validada' },
  { id: 'produto', name: 'Produto pronto a operar' },
  { id: 'escala', name: 'Negócio a crescer' },
]);

/**
 * O que cada fase pede e o que se faz nela (painel da estação).
 * `needs`: o que preparar antes de entrar.
 * `tasks`: o que a startup faz na fase.
 * `outcome`: com o que a startup sai da fase.
 * `roles`: papel da TIS e do cliente na fase.
 * `note`: aviso curto (opcional).
 * `action`: experiência interativa da fase, ou null quando não há.
 */
export const STAGE_GUIDE = Object.freeze({
  descoberta: {
    needs: [
      'Equipa identificada: nome do projeto, contacto e província',
      'O problema que queres resolver e quem o sente',
      'A solução que propões, mesmo que ainda seja só uma ideia',
      'Estágio do produto e setor (e um link de demonstração, se houver)',
    ],
    tasks: [
      'Submeter a candidatura em três passos: equipa, solução e revisão',
      'Entrevistar potenciais clientes antes de construir',
      'Escrever o problema numa frase e escolher a primeira hipótese a validar',
    ],
    outcome: 'Problema e público-alvo definidos, e a primeira hipótese a validar.',
    roles: {
      tis: 'Analisa a candidatura e ajuda a enquadrar o problema.',
      cliente: 'Potenciais clientes contam como trabalham hoje.',
    },
    action: 'checklist',
  },
  incubacao: {
    needs: [
      'O problema e a hipótese definidos na descoberta',
      'Tempo semanal de toda a equipa',
      'Abertura para mostrar trabalho por acabar',
    ],
    tasks: [
      'Validar o problema e o produto com mentoria semanal',
      'Construir o protótipo em ciclos curtos com a engenharia TIS',
      'Trabalhar o modelo de negócio e os custos',
      'Escolher o cliente certo para a prova de conceito',
    ],
    outcome: 'Um protótipo testável e um cliente para o piloto.',
    roles: {
      tis: 'Mentoria semanal e engenharia para construir o protótipo.',
      cliente: 'Vê versões curtas e diz o que falta.',
    },
    note: 'Entrada gratuita e sem cedência de capital.',
    action: 'cycle',
  },
  validacao: {
    needs: [
      'Um protótipo que funcione num contexto real',
      'Uma empresa com um problema concreto (a TIS ajuda a encontrá-la)',
      'Âmbito, duração e critérios de sucesso acordados antes de começar',
    ],
    tasks: [
      'Definir com o cliente o que está a ser testado',
      'Correr a PoC e medir o que os utilizadores fazem, não só o que dizem',
      'Registar os resultados com data e fonte, e apresentá-los ao cliente',
    ],
    outcome: 'Resultados medidos da PoC, com data e fonte.',
    roles: {
      tis: 'Faz a ponte com a empresa e acompanha o teste.',
      cliente: 'Define o problema e o resultado desejado, e abre o contexto real.',
    },
    note: 'Uma PoC é um teste acordado e não equivale a uma contratação. Receber o pedido de uma empresa também não garante uma PoC.',
    action: 'criteria',
  },
  aceleracao: {
    needs: [
      'Resultados medidos da PoC, ou um produto já demonstrável (Fast Track)',
      'Um desafio ou compromisso de um cliente',
      'Uma equipa dedicada a operar a solução',
    ],
    tasks: [
      'Corrigir o que o piloto mostrou',
      'Preparar alojamento, monitorização e proteção de dados',
      'Definir o plano de lançamento, a equipa e os custos',
      'Entrar em operação no cliente',
    ],
    outcome: 'Um produto pronto a operar no cliente.',
    roles: {
      tis: 'Apoia o ajuste do produto, a infraestrutura e o plano de operação.',
      cliente: 'Prepara a sua equipa para usar a solução no dia a dia.',
    },
    note: 'Fast Track: produtos demonstráveis, com um desafio de cliente, podem entrar diretamente nesta fase.',
    action: null,
  },
  escala: {
    needs: [
      'Provas no terreno com pelo menos um cliente',
      'Resultados com período de referência e fonte',
      'Capacidade para servir novos clientes',
    ],
    tasks: [
      'Chegar a novos contratos com o apoio da TIS',
      'Falar com parceiros, patrocinadores e investidores',
      'Expandir com incubação on-premises em instituições parceiras',
      'Publicar resultados medidos, separando objetivos de impacto de resultados',
    ],
    outcome: 'Um negócio a crescer, com casos que servem de referência.',
    roles: {
      tis: 'Liga a parceiros, investidores e instituições parceiras.',
      cliente: 'Os primeiros clientes tornam-se referência para os seguintes.',
    },
    action: null,
  },
});

export const STATUSES = Object.freeze({
  'em-curso': { label: 'Em curso', color: '#0D9DDA' },
  'em-analise': { label: 'Em análise', color: '#CED4DA' },
  'em-espera': { label: 'À espera do cliente', color: '#0070FB' },
  concluido: { label: 'Concluído', color: '#FFFFFF' },
});

export const getStage = (id) => STAGES.find((stage) => stage.id === id) ?? null;

export const getStatus = (id) => STATUSES[id] ?? { label: String(id), color: '#CED4DA' };
