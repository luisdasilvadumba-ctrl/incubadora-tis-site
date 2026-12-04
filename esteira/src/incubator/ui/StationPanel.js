import { FORMS, STAGES, STAGE_GUIDE } from '../data/incubation-stages.js?v=24';
import { button, el, plural } from './dom.js?v=24';
import { sound } from './sound.js?v=24';

export const STATION_STATES = {
  processing: 'A trabalhar',
  active: 'Operacional',
  idle: 'Sem projetos',
};

const projectList = (projects, onSelect) => (projects.length
  ? el('ul', { class: 'inc-list' }, projects.map((project) => (
    el('li', null, button({ class: 'inc-row inc-row--slim', onClick: () => onSelect(project.id) },
      el('span', { class: 'inc-row__title', text: project.title }),
      el('span', { class: 'inc-row__code', text: project.id })))
  )))
  : el('p', { class: 'inc-empty', text: 'Nenhum projeto nesta fase neste momento.' }));

/** Estado das experiências de cada fase: sobrevive a cada redesenho do painel. */
const memory = {
  checklist: new Set(),
  cycle: 0,
  criteria: new Set(),
  launched: false,
};

const CRITERIA = [
  'Utilizadores ativos por semana',
  'Tempo poupado por tarefa',
  'Custos reduzidos',
  'Erros evitados',
  'Satisfação do cliente',
];
const CYCLE = ['Construir', 'Mostrar', 'Corrigir'];

const formTag = (form) => el('span', { class: 'inc-form', dataset: { form: form.id } },
  el('i', { 'aria-hidden': 'true' }), form.name);

/* ---------------- Experiências ---------------- */

/** Descoberta: verificar se se tem o necessário e lançar a ideia na esteira. */
function checklist(guide, { onLaunch, refresh }) {
  const ready = guide.needs.every((_, i) => memory.checklist.has(i));
  const missing = guide.needs.length - memory.checklist.size;
  return [
    el('p', { class: 'inc-try__intro', text: 'Marca o que já tens. Quando estiver tudo, lança a tua ideia e vê-a transformar-se em cada fase.' }),
    el('ul', { class: 'inc-checks' }, guide.needs.map((need, i) => el('li', null,
      el('label', null,
        el('input', {
          type: 'checkbox',
          checked: memory.checklist.has(i),
          onChange: (event) => {
            sound.check(event.target.checked);
            if (event.target.checked) memory.checklist.add(i);
            else memory.checklist.delete(i);
            refresh();
          },
        }),
        el('span', { text: need }))))),
    ready
      ? el('div', { class: 'inc-try__result' },
        el('p', { text: memory.launched
          ? 'A tua ideia já está na esteira. Fecha o painel e segue o marcador roxo.'
          : 'Estás pronto para a descoberta.' }),
        onLaunch && button({
          class: 'inc-button inc-button--primary inc-button--wide',
          text: memory.launched ? 'Lançar outra ideia' : 'Lançar a minha ideia na esteira',
          onClick: () => {
            memory.launched = true;
            sound.launch();
            onLaunch();
          },
        }))
      : el('p', { class: 'inc-try__hint', text: `Falta${missing === 1 ? '' : 'm'} ${missing} ${missing === 1 ? 'ponto' : 'pontos'}. A equipa TIS ajuda-te a chegar lá.` }),
  ];
}

/** Incubação: percorrer um ciclo construir → mostrar → corrigir. */
function cycle(guide, { onPulse, refresh }) {
  const done = memory.cycle;
  const round = Math.floor(done / CYCLE.length);
  const at = done % CYCLE.length;
  return [
    el('p', { class: 'inc-try__intro', text: 'O protótipo avança em ciclos curtos. Clica em cada passo para completar um ciclo.' }),
    el('ol', { class: 'inc-cycle' }, CYCLE.map((name, i) => el('li', null, button({
      class: 'inc-cycle__step',
      dataset: { state: i < at ? 'done' : i === at ? 'now' : 'next' },
      disabled: i !== at,
      onClick: () => {
        sound.step(memory.cycle);
        memory.cycle += 1;
        onPulse?.();
        refresh();
      },
    }, el('b', { text: String(i + 1) }), name)))),
    el('p', { class: 'inc-try__hint', text: round
      ? `${plural(round, 'ciclo concluído', 'ciclos concluídos')}. Um protótipo costuma ficar pronto em 4 a 6 ciclos, cerca de uma semana cada.`
      : 'Cada ciclo dura cerca de uma semana.' }),
  ];
}

/** Validação: escolher critérios de sucesso para a prova de conceito. */
function criteria(guide, { refresh }) {
  const chosen = CRITERIA.filter((_, i) => memory.criteria.has(i));
  const sentence = chosen.length
    ? `A tua prova de conceito conta como sucesso se melhorar: ${chosen.join(', ').toLowerCase()}.`
    : 'Escolhe pelo menos um critério.';
  return [
    el('p', { class: 'inc-try__intro', text: 'Antes de começar, combina com o cliente o que conta como sucesso. Escolhe os teus critérios.' }),
    el('div', { class: 'inc-choices' }, CRITERIA.map((name, i) => button({
      class: 'inc-choice',
      'aria-pressed': String(memory.criteria.has(i)),
      onClick: () => {
        sound.check(!memory.criteria.has(i));
        if (memory.criteria.has(i)) memory.criteria.delete(i);
        else memory.criteria.add(i);
        refresh();
      },
      text: name,
    }))),
    el('p', { class: chosen.length ? 'inc-try__result' : 'inc-try__hint', text: sentence }),
  ];
}

/* ---------------- Painel ---------------- */

/**
 * @param {import('../types').IncubationStage} stage
 * @param {object} options  projects, state, onSelectProject, onStage, onLaunch, onPulse, refresh
 */
export function renderStationPanel(stage, options) {
  const { projects, state, onSelectProject, onStage } = options;
  const guide = STAGE_GUIDE[stage.id];
  const at = STAGES.indexOf(stage);
  const input = FORMS[at];
  const output = FORMS[at + 1];
  const action = guide.action && { checklist, cycle, criteria }[guide.action];
  const step = (offset, label) => {
    const target = STAGES[at + offset];
    return button({
      class: 'inc-button inc-step',
      disabled: !target,
      'aria-label': target ? `${label}: ${target.name}` : label,
      onClick: () => target && onStage(target.id),
      text: offset < 0 ? `‹ ${target?.shortName ?? 'Início'}` : `${target?.shortName ?? 'Fim'} ›`,
    });
  };

  return {
    eyebrow: stage.weeks ? `Fase ${stage.order} de ${STAGES.length} · ${stage.weeks}` : `Fase ${stage.order} de ${STAGES.length}`,
    title: stage.name,
    body: [
      el('section', { class: 'inc-section' },
        el('h3', { text: 'O que é' }),
        el('p', { class: 'inc-lead', text: stage.description }),
        el('div', { class: 'inc-morph', 'aria-label': `Entra: ${input.name}. Sai: ${output.name}.` },
          el('div', null, el('small', { text: 'Entra' }), formTag(input)),
          el('span', { class: 'inc-morph__arrow', 'aria-hidden': 'true', text: '→' }),
          el('div', null, el('small', { text: 'Sai' }), formTag(output))),
        guide.outcome && el('p', { class: 'inc-outcome' }, el('b', { text: 'Sais com: ' }), guide.outcome),
        guide.note && el('p', { class: 'inc-note', text: guide.note }),
      ),
      el('section', { class: 'inc-section' },
        el('h3', { text: 'O que precisas' }),
        el('ul', { class: 'inc-bullets' }, guide.needs.map((text) => el('li', { text }))),
      ),
      el('section', { class: 'inc-section' },
        el('h3', { text: 'O que vais fazer' }),
        el('ol', { class: 'inc-bullets inc-bullets--n' }, guide.tasks.map((text) => el('li', { text }))),
        guide.roles && el('dl', { class: 'inc-roles', 'aria-label': 'Quem faz o quê' },
          el('dt', { text: 'TIS' }), el('dd', { text: guide.roles.tis }),
          el('dt', { text: 'Cliente' }), el('dd', { text: guide.roles.cliente })),
      ),
      action && el('section', { class: 'inc-section inc-try' },
        el('h3', { text: 'Experimenta' }),
        ...action(guide, options),
      ),
      el('section', { class: 'inc-section' },
        el('h3', null, 'Projetos nesta fase ',
          el('span', { class: 'inc-state', dataset: { state, live: stage.id }, text: STATION_STATES[state] })),
        projectList(projects, onSelectProject),
      ),
      el('nav', { class: 'inc-steps', 'aria-label': 'Outras fases' }, step(-1, 'Fase anterior'), step(1, 'Fase seguinte')),
    ].filter(Boolean),
  };
}

/** Todas as fases e projetos: alternativa por teclado e vista sem WebGL. */
export function renderProjectIndex({ projectsByStage, onSelectProject, onSelectStage }) {
  return {
    eyebrow: 'Incubadora',
    title: 'Fases e projetos',
    body: STAGES.map((stage) => {
      const projects = projectsByStage(stage.id);
      return el('section', { class: 'inc-section' },
        el('h3', null, button({
          class: 'inc-link',
          dataset: { stage: stage.id },
          onClick: () => onSelectStage(stage.id),
          text: `${stage.order}. ${stage.name} (${projects.length})`,
        })),
        projectList(projects, onSelectProject),
      );
    }),
  };
}
