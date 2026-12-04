/** Controlos da cena: animação, câmara, lista de projetos e destaque ativo. */
import { getStage } from '../data/incubation-stages.js?v=24';
import { button, el } from './dom.js?v=24';

export function createToolbar(root, actions) {
  const { sound } = actions;
  const control = (name, text, label, onClick) => button({
    class: 'inc-button',
    dataset: { action: name },
    'aria-label': label,
    title: label,
    onClick: (event) => {
      sound?.tap();
      onClick(event);
    },
    text,
  });
  // Ligar/desligar os efeitos sonoros (a escolha fica guardada no navegador)
  const soundButton = sound && button({
    class: 'inc-button inc-button--sound',
    dataset: { action: 'sound' },
    onClick: () => {
      sound.setEnabled(!sound.enabled);
      sound.tap();
    },
  });
  const syncSound = (on) => {
    if (!soundButton) return;
    soundButton.textContent = on ? 'Som' : 'Sem som';
    soundButton.setAttribute('aria-pressed', String(on));
    const label = on ? 'Desligar os efeitos sonoros' : 'Ligar os efeitos sonoros';
    soundButton.setAttribute('aria-label', label);
    soundButton.title = label;
  };
  syncSound(sound?.enabled);
  sound?.onChange(syncSound);
  const play = control('play', 'Pausar', 'Pausar a animação', actions.togglePlay);
  const camera = [
    control('rotate-left', '↺', 'Rodar para a esquerda', () => actions.rotate(-1)),
    control('rotate-right', '↻', 'Rodar para a direita', () => actions.rotate(1)),
    control('zoom-out', '−', 'Afastar', () => actions.zoom(1.22)),
    control('zoom-in', '+', 'Aproximar', () => actions.zoom(1 / 1.22)),
    control('reset', 'Repor vista', 'Repor a vista inicial', actions.reset),
  ];
  const list = control('list', 'Projetos', 'Abrir a lista de projetos', actions.openList);
  const chip = button({ class: 'inc-chip', hidden: true, onClick: actions.clearHighlight });
  const bar = el('div', { class: 'inc-toolbar', role: 'toolbar', 'aria-label': 'Controlos da cena' },
    play, el('span', { class: 'inc-toolbar__group' }, camera), list, soundButton);
  root.append(chip, bar);

  return {
    element: bar,
    setPlaying(playing) {
      play.textContent = playing ? 'Pausar' : 'Retomar';
      const label = playing ? 'Pausar a animação' : 'Retomar a animação';
      play.setAttribute('aria-label', label);
      play.title = label;
      play.dataset.playing = String(playing);
    },
    setHighlight(stage) {
      chip.hidden = !stage;
      if (!stage) return;
      const name = getStage(stage).name;
      chip.replaceChildren(el('span', { text: `Em destaque: ${name}` }), el('span', { 'aria-hidden': 'true', text: '✕' }));
      chip.setAttribute('aria-label', `Retirar o destaque de ${name}`);
    },
  };
}
