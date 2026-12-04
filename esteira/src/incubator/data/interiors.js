/**
 * Textos e enquadramentos do interior de cada estação (conteúdo demonstrativo).
 * `view` é a câmara: [posição, ponto para onde olha], em unidades da sala.
 * Cada etapa usa a sala 3D que melhor a representa (ver `builders` em StationInterior.js).
 */
export const INTERIORS = Object.freeze({
  descoberta: {
    title: 'Sala de descoberta',
    photo: [85, 115, 570],
    topics: [
      { title: 'Entrevistas com clientes', text: 'Falamos com a equipa e com potenciais clientes antes de construir. O problema define-se com quem o sente.', view: [[0.2, 1.75, 2.6], [0.1, 1.35, -6]] },
      { title: 'Arquivo de problemas', text: 'Cada ideia fica registada com o problema, a equipa e o cliente-alvo. Nenhuma se perde, mesmo quando ainda não é o momento.', view: [[0.9, 1.6, 0.6], [-3.6, 1.45, -4.6]] },
      { title: 'O que validar primeiro', text: 'Saímos da descoberta com uma hipótese clara: a primeira coisa que vale a pena testar com um cliente.', view: [[0.1, 1.7, 1.2], [2.5, 1.2, -2.4]] },
    ],
  },
  incubacao: {
    title: 'Oficina de protótipos',
    photo: [370, 465, 295],
    topics: [
      { title: 'Engenharia TIS', text: 'Engenheiros da TIS trabalham lado a lado com a equipa para transformar a ideia num protótipo que se possa testar.', view: [[0.2, 1.75, 2.6], [0.1, 1.35, -6]] },
      { title: 'Construção por ciclos', text: 'O protótipo avança em ciclos curtos: construir, mostrar, corrigir e voltar a construir.', view: [[0.8, 1.9, -0.4], [-1.9, 1.15, -4.4]] },
      { title: 'Mentoria semanal', text: 'Todas as semanas, mentores ajudam a definir o modelo de negócio, os custos e o cliente certo para o piloto.', view: [[-0.8, 1.7, 0.6], [3.6, 1.35, -3.6]] },
    ],
  },
  validacao: {
    title: 'Laboratório da prova de conceito',
    photo: [85, 115, 570],
    topics: [
      { title: 'Prova de conceito (PoC)', text: 'Um teste com um cliente real, com âmbito e duração acordados. Não equivale a uma contratação.', view: [[0.2, 1.75, 2.6], [0.1, 1.35, -6]] },
      { title: 'Critérios de sucesso', text: 'Antes de começar, cliente e equipa combinam o que conta como sucesso. O que as pessoas fazem conta mais do que o que dizem.', view: [[0.8, 1.6, 0.4], [-2.8, 1.2, -3.2]] },
      { title: 'Resultados medidos', text: 'Os dados confirmam ou corrigem as hipóteses. Só com resultados o projeto segue para a aceleração.', view: [[-0.8, 1.6, 0.2], [2.8, 1.25, -3.2]] },
    ],
  },
  aceleracao: {
    title: 'Sala de aceleração',
    photo: [90, 245, 400],
    topics: [
      { title: 'Ler os resultados do piloto', text: 'A equipa e a TIS analisam o que a PoC mostrou: o que funcionou, o que falhou e o que mudar.', view: [[0.2, 1.75, 2.6], [0.1, 1.35, -6]] },
      { title: 'Ajustar o produto', text: 'Mentores e engenheiros priorizam as correções que separam o protótipo de um produto pronto a operar.', view: [[0.9, 1.7, 0.4], [-3.6, 1.5, -3.8]] },
      { title: 'Preparar a operação', text: 'Plano de lançamento, equipa e custos definidos para a entrada em operação no cliente.', view: [[-0.6, 1.75, 0.2], [0.2, 1.9, -11]] },
    ],
  },
  escala: {
    title: 'Centro de crescimento',
    photo: [290, 215, 360],
    topics: [
      { title: 'Novos contratos', text: 'Com provas no terreno, a solução chega a novos clientes, com a TIS a apoiar a entrada em cada um.', view: [[0.2, 1.75, 2.6], [0.1, 1.35, -6]] },
      { title: 'Infraestrutura para crescer', text: 'A TIS assegura alojamento, monitorização e proteção dos dados à medida que o número de clientes aumenta.', view: [[0.9, 1.65, 0.4], [-3.4, 1.4, -4.2]] },
      { title: 'Parceiros e investimento', text: 'Ligamos a equipa a parceiros e investidores que procuram soluções já validadas.', view: [[-0.7, 1.75, 1.2], [2.8, 0.9, -3]] },
    ],
  },
});
