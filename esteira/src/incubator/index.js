/**
 * Ponto de entrada da incubadora: liga dados, cena 3D e interface HTML.
 *
 *   const incubadora = await mountIncubator(elemento, { repository });
 *   incubadora.open({ type: 'project', id: 'IB-2026-001' });
 *   incubadora.pause(); incubadora.refresh(); incubadora.dispose();
 */
import { createProjectRepository } from './data/repository.js?v=24';
import { FORMS, STAGES, getStage } from './data/incubation-stages.js?v=24';
import { button, el } from './ui/dom.js?v=24';
import { createPanel } from './ui/Panel.js?v=24';
import { createTooltip } from './ui/ProjectTooltip.js?v=24';
import { createStationLabels } from './ui/StationLabels.js?v=24';
import { createToolbar } from './ui/Toolbar.js?v=24';
import { renderProjectDetails } from './ui/ProjectDetailsPanel.js?v=24';
import { renderProjectIndex, renderStationPanel } from './ui/StationPanel.js?v=24';
import { sound } from './ui/sound.js?v=24';

const stageOrder = (id) => STAGES.findIndex((stage) => stage.id === id);

const NARROW = 760;
const TOOLBAR_SPACE = 68;

function hasWebGL2() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return Boolean(gl);
  } catch {
    return false;
  }
}

function loadStyles() {
  const href = new URL('./ui/incubator.css?v=24', import.meta.url).href;
  let link = document.querySelector(`link[href="${href}"]`);
  if (link?.sheet) return Promise.resolve();
  if (!link) {
    link = el('link', { rel: 'stylesheet', href });
    document.head.append(link);
  }
  return new Promise((resolve) => {
    link.addEventListener('load', resolve, { once: true });
    link.addEventListener('error', resolve, { once: true });
  });
}

const sameView = (a, b) => a?.type === b?.type && a?.id === b?.id;

/**
 * @param {HTMLElement} container  elemento com largura e altura definidas
 * @param {object} options
 *   repository            origem dos dados (predefinição: demonstração)
 *   quality               'auto' | 'high' | 'low'
 *   speed                 multiplicador da velocidade (predefinição 1)
 *   forceFallback         mostra a vista sem WebGL
 *   respectReducedMotion  começa parada com "reduzir movimento"
 *   onVisitChange         (id|null) => void, ao entrar ou sair do interior de uma estação
 */
export async function mountIncubator(container, options = {}) {
  const {
    repository = createProjectRepository(),
    quality = 'auto',
    speed = 1,
    forceFallback = false,
    respectReducedMotion = true,
    onVisitChange,
  } = options;

  await loadStyles();
  const root = el('div', { class: 'inc-root' });
  container.append(root);
  const stage = el('div', { class: 'inc-stage' });
  const notice = el('div', { class: 'inc-notice', role: 'status' });
  root.append(stage, notice);

  let scene = null;
  let disposed = false;
  let selection = null; // { type: 'project' | 'station' | 'list', id }
  let history = [];
  let pinned = null; // fase com destaque fixo
  let preview = null; // alvo escolhido ao toque, ainda sem painel
  let labelHover = null;
  const point = {};
  let counts = new Map();
  const stationTargets = new Map(STAGES.map(({ id }) => [id, { target: { type: 'station', id }, point: {} }]));

  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------------- Interface ---------------- */

  const panel = createPanel(root, { onClose: () => close(), onBack: () => back() });
  const tooltip = createTooltip(root);
  const labels = createStationLabels(root, {
    onSelect: (id) => visit(id),
    onHover: (id) => {
      if (id && id !== labelHover) sound.hover(stageOrder(id));
      labelHover = id;
      scene?.setHover(id ? { type: 'station', id } : null);
      if (id) tooltip.hide();
      labels.setActive(id);
    },
  });
  const toolbar = createToolbar(root, {
    sound,
    togglePlay: () => setPlaying(!scene?.playing),
    rotate: (direction) => scene?.rig.rotate(direction * 0.22, 0),
    zoom: (factor) => scene?.rig.zoom(factor),
    reset: () => scene?.rig.reset(),
    openList: () => open({ type: 'list' }),
    clearHighlight: () => {
      pinned = null;
      syncSelection();
    },
  });

  /** Abre o painel de uma fase; a câmara aproxima-se da estação. */
  function visit(id) {
    labelHover = null;
    scene?.setHover(null);
    open({ type: 'station', id });
  }

  // Marcas HTML das pontas da esteira e da ideia lançada pelo utilizador
  const tag = (cls, title, text) => el('div', { class: `inc-dock ${cls}`, 'aria-hidden': 'true' },
    el('strong', { text: title }), el('span', { text }));
  const docks = {
    start: tag('inc-dock--start', 'Início', 'As ideias entram aqui'),
    end: tag('inc-dock--end', 'Fim', 'Mercado: novos clientes'),
  };
  const mine = el('div', { class: 'inc-mine', 'aria-live': 'polite' });
  root.querySelector('.inc-labels').append(docks.start, docks.end, mine);
  let mineForm = -1;
  let mineLast = -1;
  let hoverSound = null;

  // Som: o navegador só deixa tocar depois de um gesto; o "ar" segue a velocidade do rato
  const unlockSound = () => sound.unlock();
  root.addEventListener('pointerdown', unlockSound);
  root.addEventListener('keydown', unlockSound);
  let lastMove = null;
  stage.addEventListener('pointermove', (event) => {
    const now = event.timeStamp;
    if (lastMove && now > lastMove.t) {
      sound.motion(Math.hypot(event.clientX - lastMove.x, event.clientY - lastMove.y) / ((now - lastMove.t) / 1000));
    }
    lastMove = { x: event.clientX, y: event.clientY, t: now };
  });
  stage.addEventListener('pointerleave', () => {
    lastMove = null;
    sound.quiet();
  });

  /** Fase com a câmara próxima: a do painel aberto (ou a do projeto aberto). */
  let focused = null;
  function syncFocus() {
    let id = null;
    if (selection?.type === 'station') id = selection.id;
    else if (selection?.type === 'project') id = repository.getById(selection.id)?.stage ?? null;
    const mode = kioskMode();
    if (id === focused && mode === focusMode) return;
    const changed = id !== focused;
    focused = id;
    focusMode = mode;
    if (scene) {
      if (id) scene.focusStation(id, mode);
      else scene.clearFocus();
    }
    root.classList.toggle('is-kiosk', Boolean(id) && mode);
    if (changed) onVisitChange?.(id);
  }

  /* ---------------- Quiosque: painel da fase no ecrã 3D ---------------- */

  let focusMode = null;
  /** Ecrã largo com uma fase aberta: câmara de frente e painel no quiosque 3D. */
  function kioskMode() {
    return Boolean(scene) && selection?.type === 'station' && root.clientWidth >= NARROW;
  }

  const KIOSK_W = 560;
  const KIOSK_H = Math.round((KIOSK_W * 1.15) / 1.8);
  const kiosk = el('section', { class: 'inc-kiosk', role: 'dialog', 'aria-label': 'Painel da fase', hidden: true });
  kiosk.style.width = `${KIOSK_W}px`;
  kiosk.style.height = `${KIOSK_H}px`;
  root.append(kiosk);
  let kioskTab = 0;
  let kioskStage = null;
  const TAB_NAMES = { 'O que precisas': 'Precisas', 'O que vais fazer': 'Vais fazer', 'Projetos nesta fase': 'Projetos' };

  function showKiosk(content) {
    const sections = content.body.filter((node) => node.tagName === 'SECTION');
    const nav = content.body.find((node) => node.tagName === 'NAV');
    if (kioskStage !== selection.id) {
      kioskStage = selection.id;
      kioskTab = 0;
    }
    kioskTab = Math.min(kioskTab, sections.length - 1);
    const label = (section) => {
      const text = section.querySelector('h3')?.firstChild?.textContent.trim() ?? '';
      return TAB_NAMES[text] ?? text;
    };
    const hadFocus = kiosk.contains(document.activeElement);
    kiosk.replaceChildren(
      el('header', { class: 'inc-kiosk__head' },
        el('div', null, el('p', { class: 'inc-panel__eyebrow', text: content.eyebrow }), el('h2', { text: content.title })),
        button({ class: 'inc-icon', 'aria-label': 'Fechar painel', onClick: () => close(), text: '✕' })),
      el('div', { class: 'inc-kiosk__tabs', role: 'tablist' }, sections.map((section, i) => button({
        class: 'inc-kiosk__tab',
        role: 'tab',
        'aria-selected': String(i === kioskTab),
        dataset: { kind: section.classList.contains('inc-try') ? 'try' : 'info' },
        onClick: () => {
          sound.tap();
          kioskTab = i;
          syncSelection();
        },
        text: label(section),
      }))),
      el('div', { class: 'inc-kiosk__body', role: 'tabpanel', 'data-lenis-prevent': '' }, sections[kioskTab]),
      nav,
    );
    kiosk.hidden = false;
    if (hadFocus) kiosk.querySelector('.inc-kiosk__tab[aria-selected="true"]')?.focus({ preventScroll: true });
  }

  function hideKiosk() {
    kiosk.hidden = true;
    kiosk.classList.remove('is-on');
    kioskStage = null;
  }

  /** Transformação projetiva que leva o retângulo src (4 pontos) aos 4 pontos dst. */
  function projection(src, dst) {
    const adj = (m) => [
      m[4] * m[8] - m[5] * m[7], m[2] * m[7] - m[1] * m[8], m[1] * m[5] - m[2] * m[4],
      m[5] * m[6] - m[3] * m[8], m[0] * m[8] - m[2] * m[6], m[2] * m[3] - m[0] * m[5],
      m[3] * m[7] - m[4] * m[6], m[1] * m[6] - m[0] * m[7], m[0] * m[4] - m[1] * m[3],
    ];
    const mul = (a, b) => {
      const c = [];
      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 3; j++) c[3 * i + j] = a[3 * i] * b[j] + a[3 * i + 1] * b[3 + j] + a[3 * i + 2] * b[6 + j];
      }
      return c;
    };
    const mulv = (m, v) => [0, 1, 2].map((i) => m[3 * i] * v[0] + m[3 * i + 1] * v[1] + m[3 * i + 2] * v[2]);
    const basis = (p) => {
      const m = [p[0], p[2], p[4], p[1], p[3], p[5], 1, 1, 1];
      const v = mulv(adj(m), [p[6], p[7], 1]);
      return mul(m, [v[0], 0, 0, 0, v[1], 0, 0, 0, v[2]]);
    };
    return mul(basis(dst), adj(basis(src)));
  }

  /** Aplica ao painel a perspetiva do ecrã do quiosque. */
  function fitKiosk() {
    const state = !kiosk.hidden && scene?.getKioskQuad();
    if (!state) return;
    const [[x1, y1], [x2, y2], [x3, y3], [x4, y4]] = state.quad;
    const t = projection([0, 0, KIOSK_W, 0, KIOSK_W, KIOSK_H, 0, KIOSK_H], [x1, y1, x2, y2, x3, y3, x4, y4]);
    const m = [t[0], t[3], 0, t[6], t[1], t[4], 0, t[7], 0, 0, 1, 0, t[2], t[5], 0, t[8]].map((v) => v / t[8]);
    kiosk.style.transform = `matrix3d(${m.join(',')})`;
    kiosk.classList.toggle('is-on', state.ready);
  }

  const bounds = () => {
    const width = root.clientWidth;
    const height = root.clientHeight;
    if (!panel.isOpen) return { width, height };
    return width >= NARROW
      ? { width: width - panel.element.offsetWidth - 12, height }
      : { width, height: height - panel.element.offsetHeight };
  };

  const stationState = (id) => {
    if (scene?.isProcessing(id)) return 'processing';
    return counts.get(id) ? 'active' : 'idle';
  };

  function describe(target) {
    if (target.type === 'project') {
      const project = repository.getById(target.id);
      return project && { type: 'project', project };
    }
    return {
      type: 'station',
      stage: target.id,
      count: repository.getByStage(target.id).length,
      state: stationState(target.id),
    };
  }

  function showTooltip(target, { actionable = false } = {}) {
    const data = target && describe(target);
    // não repete o que o painel aberto já mostra
    if (!data || sameView(selection, target)) {
      tooltip.hide();
      return;
    }
    tooltip.show(target, data, actionable ? { onDetails: () => open(target) } : {});
    placeOverlay();
  }

  function stationPoint(id) {
    const entry = stationTargets.get(id);
    return scene.getScreenPosition(entry.target, entry.point);
  }

  /** Reposiciona etiquetas e tooltip depois de cada imagem desenhada. */
  function placeOverlay() {
    if (!scene) return;
    const area = bounds();
    for (let i = 0; i < STAGES.length; i++) {
      const { id } = STAGES[i];
      labels.update(id, counts.get(id) ?? 0, stationState(id));
    }
    labels.place(stationPoint, area);
    fitKiosk();
    for (const [id, node] of Object.entries(docks)) {
      const p = scene.getScreenPosition({ type: 'dock', id }, point);
      node.hidden = !p?.visible || p.x > area.width - 20;
      if (!node.hidden) node.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px)`;
    }
    const item = scene.getMine();
    if (item) mineLast = item.form;
    else if (mineLast >= 0) {
      if (mineLast === FORMS.length - 1) sound.arrive(); // a ideia saiu da esteira para o mercado
      mineLast = -1;
    }
    const p = item && scene.getScreenPosition({ type: 'item', id: item.id }, point);
    mine.hidden = !p?.visible;
    if (!mine.hidden) {
      mine.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px)`;
      if (item.form !== mineForm) {
        if (mineForm >= 0 && item.form > mineForm) sound.transform(item.form);
        mineForm = item.form;
        mine.textContent = `A tua ideia · ${FORMS[item.form].name}`;
      }
    } else mineForm = -1;
    // a etiqueta da ideia tapa a do início enquanto sai do funil: esconde-se esta
    if (!mine.hidden && !docks.start.hidden) {
      const start = scene.getScreenPosition({ type: 'dock', id: 'start' }, point);
      if (Math.hypot(start.x - p.x, start.y - p.y) < 90) docks.start.hidden = true;
    }
    if (tooltip.target) tooltip.place(scene.getScreenPosition(tooltip.target, point), area);
    const live = panel.element.querySelector('[data-live]');
    if (live) {
      const status = stationState(live.dataset.live);
      if (live.dataset.state !== status) {
        live.dataset.state = status;
        live.textContent = { processing: 'A processar', active: 'Operacional', idle: 'Sem projetos' }[status];
      }
    }
  }

  /* ---------------- Seleção ---------------- */

  function view() {
    if (!selection) return null;
    if (selection.type === 'project') {
      const project = repository.getById(selection.id);
      return project && renderProjectDetails(project);
    }
    if (selection.type === 'station') {
      const info = getStage(selection.id);
      return info && renderStationPanel(info, {
        projects: repository.getByStage(info.id),
        state: stationState(info.id),
        onSelectProject: (id) => open({ type: 'project', id }, { push: true }),
        onStage: (id) => open({ type: 'station', id }),
        // a ideia entra pelo funil: o painel fecha-se e a câmara volta à vista geral para a seguir
        onLaunch: scene && (() => {
          scene.launchIdea();
          close();
        }),
        onPulse: () => scene?.pulse(info.id),
        refresh: () => syncSelection(),
      });
    }
    return renderProjectIndex({
      projectsByStage: repository.getByStage,
      onSelectProject: (id) => open({ type: 'project', id }, { push: true }),
      onSelectStage: (id) => open({ type: 'station', id }, { push: true }),
    });
  }

  function shiftCamera() {
    if (!scene) return;
    const width = root.clientWidth;
    if (!panel.isOpen) scene.rig.setViewShift(0, 0, 1);
    else if (width >= NARROW) {
      const taken = panel.element.offsetWidth;
      scene.rig.setViewShift(taken / 2, 0, Math.max(0.7, 1 - (taken / width) * 0.8));
    } else {
      // a folha ocupa a parte de baixo: a cena encolhe e sobe para o espaço livre
      scene.rig.setViewShift(0, panel.element.offsetHeight / 2, 0.72);
    }
  }

  /** Leva a seleção atual ao painel, à cena e à barra. */
  function syncSelection() {
    const content = view();
    if (selection && !content) {
      selection = null; // o projeto deixou de existir
      history = [];
    }
    if (content && kioskMode()) {
      panel.hide();
      showKiosk(content);
    } else if (content) {
      hideKiosk();
      const key = `${selection.type}:${selection.id ?? ''}`;
      const focused = panel.element.contains(document.activeElement) ? document.activeElement.textContent : null;
      panel.show(content, { key, canGoBack: history.length > 0 });
      if (focused) {
        // devolve o foco ao controlo equivalente depois de redesenhar
        [...panel.element.querySelectorAll('button')].find((b) => b.textContent === focused)?.focus({ preventScroll: true });
      }
    } else if (!scene) {
      selection = { type: 'list' };
      syncSelection();
      return;
    } else {
      panel.hide();
      hideKiosk();
    }
    root.classList.toggle('has-panel', panel.isOpen);
    scene?.setSelection(selection && selection.type !== 'list' ? selection : null);
    scene?.setHighlight(selection?.type === 'station' ? selection.id : pinned);
    syncFocus();
    toolbar.setHighlight(pinned);
    shiftCamera();
    placeOverlay();
  }

  /** @param {{type:'project'|'station'|'list', id?:string}} target */
  function open(target, { push = false } = {}) {
    if (target.type === 'station') {
      if (!(selection?.type === 'station' && selection.id === target.id)) sound.open(stageOrder(target.id));
    } else sound.tap();
    history = push && selection ? [...history, selection] : [];
    selection = { type: target.type, id: target.id };
    preview = null;
    tooltip.hide();
    if (!labelHover) scene?.setHover(null);
    syncSelection();
  }

  function back() {
    selection = history.pop() ?? null;
    syncSelection();
  }

  function close() {
    preview = null;
    tooltip.hide();
    scene?.setHover(null);
    if (!selection) return;
    sound.close();
    selection = null;
    history = [];
    syncSelection();
  }

  /* ---------------- Cena ---------------- */

  function setPlaying(playing) {
    if (!scene) return;
    if (playing) scene.play();
    else scene.pause();
    toolbar.setPlaying(playing);
  }

  function onHover(target) {
    const hovered = target?.type === 'station' ? target.id : null;
    if (hovered && hovered !== hoverSound) sound.hover(stageOrder(hovered));
    hoverSound = hovered;
    if (preview && !target) return;
    preview = null;
    scene.setHover(target);
    if (target) showTooltip(target);
    else tooltip.hide();
  }

  function onActivate(target, pointerType) {
    if (!target) {
      close();
      return;
    }
    if (target.type === 'station') {
      visit(target.id);
      return;
    }
    if (pointerType !== 'touch' || sameView(preview, target)) {
      open(target);
      return;
    }
    // Primeiro toque: faz de “hover”; o segundo (ou o botão) abre o painel
    close();
    preview = target;
    scene.setHover(target);
    showTooltip(target, { actionable: true });
  }

  const onKey = (event) => {
    if (event.key === 'Escape') {
      if (selection && !(selection.type === 'list' && !scene)) close();
      else if (preview || tooltip.target) close();
      return;
    }
    if (!scene || event.target !== scene.renderer.domElement) return;
    const actions = {
      ArrowLeft: () => scene.rig.rotate(-0.16, 0),
      ArrowRight: () => scene.rig.rotate(0.16, 0),
      ArrowUp: () => scene.rig.rotate(0, -0.1),
      ArrowDown: () => scene.rig.rotate(0, 0.1),
      '+': () => scene.rig.zoom(1 / 1.22),
      '=': () => scene.rig.zoom(1 / 1.22),
      '-': () => scene.rig.zoom(1.22),
      0: () => scene.rig.reset(),
      ' ': () => setPlaying(!scene.playing),
    };
    if (actions[event.key]) {
      event.preventDefault();
      actions[event.key]();
    }
  };
  document.addEventListener('keydown', onKey);

  // clique fora do componente também fecha o painel
  const onOutside = (event) => {
    if (!root.contains(event.target) && scene) close();
  };
  document.addEventListener('pointerdown', onOutside);

  const onMotion = () => {
    if (!scene || !respectReducedMotion) return;
    scene.rig.reducedMotion = motion.matches;
    scene.rig.controls.enableDamping = !motion.matches;
    scene.reducedMotion = motion.matches;
    if (motion.matches) setPlaying(false);
  };
  motion.addEventListener('change', onMotion);

  function useFallback(reason) {
    scene?.dispose();
    scene = null;
    root.classList.add('is-fallback');
    tooltip.hide();
    notice.textContent = reason;
    selection ??= { type: 'list' };
    syncSelection();
  }

  if (forceFallback || !hasWebGL2()) {
    root.classList.add('is-fallback');
    notice.textContent = 'A vista 3D não está disponível neste dispositivo. Os projetos continuam acessíveis na lista.';
  } else {
    notice.textContent = 'A preparar a cena…';
    try {
      const { IncubatorScene } = await import('./IncubatorScene.js?v=24');
      scene = new IncubatorScene(stage, {
        quality,
        speed,
        reducedMotion: respectReducedMotion && motion.matches,
        bottomInset: TOOLBAR_SPACE,
        onHover,
        onActivate,
        onRender: placeOverlay,
        onContextLost: () => {
          root.classList.add('is-lost');
          notice.textContent = 'A vista 3D foi interrompida pelo sistema. A tentar recuperar…';
          open({ type: 'list' });
        },
        onContextRestored: () => {
          root.classList.remove('is-lost');
          notice.textContent = '';
        },
      });
      notice.textContent = '';
      toolbar.setPlaying(scene.playing);
    } catch (error) {
      console.error('[incubadora] não foi possível iniciar a cena 3D', error);
      useFallback('Não foi possível iniciar a vista 3D. Os projetos continuam acessíveis na lista.');
    }
  }

  /* ---------------- Dados ---------------- */

  const unsubscribe = repository.subscribe((projects) => {
    counts = new Map(STAGES.map(({ id }) => [id, repository.getByStage(id).length]));
    scene?.setProjects(projects);
    preview = null;
    tooltip.hide();
    syncSelection();
  });

  async function refresh() {
    try {
      await repository.load();
      root.querySelector('.inc-error')?.remove();
    } catch (error) {
      console.error('[incubadora] falha ao carregar os projetos', error);
      if (root.querySelector('.inc-error')) return;
      root.append(el('div', { class: 'inc-error', role: 'alert' },
        el('span', { text: 'Não foi possível carregar os projetos.' }),
        button({ class: 'inc-button', text: 'Tentar novamente', onClick: refresh }),
      ));
    }
  }

  const resizeObserver = new ResizeObserver(() => {
    root.classList.toggle('is-narrow', root.clientWidth < NARROW);
    if (selection?.type === 'station' && kioskMode() !== focusMode) syncSelection();
    shiftCamera();
    placeOverlay();
  });
  resizeObserver.observe(root);
  root.classList.toggle('is-narrow', root.clientWidth < NARROW);

  await refresh();

  return {
    get isFallback() { return !scene; },
    /** exposto para diagnóstico e testes */
    get scene() { return scene; },
    repository,
    open,
    close,
    play: () => setPlaying(true),
    pause: () => setPlaying(false),
    setSpeed(value) { if (scene && value >= 0) scene.speed = value; },
    highlight(id) {
      pinned = getStage(id) ? id : null;
      syncSelection();
    },
    resetView: () => scene?.rig.reset(),
    /** abre o painel de uma fase (câmara próxima), ou fecha-o */
    enter: visit,
    leave: () => close(),
    /** lança uma ideia "tua" na esteira */
    launch: () => scene?.launchIdea(),
    /** percurso de câmara por estações, de 0 a 1 (ver IncubatorScene.tour) */
    tour: (t) => scene?.tour(t) ?? null,
    refresh,
    getStats: () => scene?.getStats() ?? null,
    dispose() {
      if (disposed) return;
      disposed = true;
      unsubscribe();
      resizeObserver.disconnect();
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onOutside);
      motion.removeEventListener('change', onMotion);
      scene?.dispose();
      root.remove();
    },
  };
}
