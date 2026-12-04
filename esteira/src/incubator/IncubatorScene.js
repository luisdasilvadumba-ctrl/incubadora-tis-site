/**
 * Cena da incubadora: composição, ciclo de vida, ligação entre o fluxo de
 * objetos, estações, câmara e interação. Não conhece o HTML dos painéis: fala
 * com a interface através de callbacks e de uma pequena API pública.
 */
import * as THREE from 'three';
import { CAMERA, LAYOUT, MOTION, QUALITY } from './config.js?v=24';
import { STAGES } from './data/incubation-stages.js?v=24';
import { createIncubatorMaterials } from './materials.js?v=24';
import { createConveyorSystem, createPaths } from './ConveyorSystem.js?v=24';
import { createStation, mergeStaticParts } from './ConveyorStation.js?v=24';
import { createLighting } from './LightingSetup.js?v=24';
import { CameraRig } from './CameraRig.js?v=24';
import { createInteraction, sameTarget } from './interaction.js?v=24';
import { createFlow } from './simulation.js?v=24';
import { createFlowItems } from './FlowItems.js?v=24';
import { createKiosk } from './Kiosk.js?v=24';

function detectQuality() {
  const small = Math.min(window.innerWidth, window.innerHeight) < 600;
  const weak = (navigator.hardwareConcurrency || 8) <= 4;
  return small || weak ? 'low' : 'high';
}

export class IncubatorScene {
  constructor(container, options = {}) {
    const {
      quality = 'auto', speed = 1, reducedMotion = false, bottomInset = 0,
      onHover, onActivate, onRender, onContextLost, onContextRestored,
    } = options;
    this.container = container;
    this.quality = QUALITY[quality === 'auto' ? detectQuality() : quality] ?? QUALITY.high;
    this.speed = speed;
    this.bottomInset = bottomInset;
    this.callbacks = { onHover, onActivate, onRender };

    // tela transparente: o branco do fundo vem do CSS e não passa pelo tone mapping
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer = renderer;
    const canvas = renderer.domElement;
    try {
      this.build(canvas, reducedMotion, { onContextLost, onContextRestored });
    } catch (error) {
      renderer.dispose();
      canvas.remove();
      throw error;
    }
  }

  build(canvas, reducedMotion, { onContextLost, onContextRestored }) {
    const { renderer, container } = this;
    renderer.setClearColor(0xffffff, 0);
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false; // só a estrutura, imóvel, projeta sombras
    renderer.shadowMap.needsUpdate = true;
    renderer.info.autoReset = false;

    canvas.className = 'inc-canvas';
    canvas.tabIndex = 0;
    canvas.setAttribute('role', 'application');
    canvas.setAttribute('aria-label', 'Esteira 3D da incubadora: as ideias entram à esquerda, passam pelas cinco fases '
      + 'e saem como negócios à direita. Setas rodam a vista, mais e menos aproximam. As fases também estão nos botões.');
    container.prepend(canvas);

    const scene = new THREE.Scene();
    this.scene = scene;
    this.materials = createIncubatorMaterials();
    this.paths = createPaths();
    this.conveyor = createConveyorSystem(this.paths, this.materials, this.quality);
    scene.add(this.conveyor.group);

    this.stations = new Map(LAYOUT.stations.map((config) => {
      const stage = STAGES.find((item) => item.id === config.stage);
      const station = createStation(config, stage, this.materials);
      scene.add(station.group);
      return [config.stage, station];
    }));
    scene.add(mergeStaticParts([...this.stations.values()], this.materials));

    this.lighting = createLighting(scene, renderer, this.quality);

    const { line } = this.paths;
    this.flow = createFlow({
      ...MOTION,
      length: line.length,
      stops: LAYOUT.stations.map((config) => ({ stage: config.stage, s: line.closest(...(config.stop ?? [config.x, config.z])) })),
    });
    // a esteira já está a trabalhar quando aparece
    this.flow.warm(reducedMotion ? 70 : 55);
    this.items = createFlowItems(scene, line, this.materials);
    this.kiosk = createKiosk(this.materials);
    scene.add(this.kiosk.group);

    this.volumes = [...this.stations.values()].flatMap((station) => station.hitVolumes);
    this.pulses = new Map();
    this.reducedMotion = reducedMotion;
    this.playing = !reducedMotion;
    this.time = 0;
    this.hovered = null;
    this.selected = null;
    this.highlight = null;
    this.focus = null;
    this.tourView = null;
    this.dirty = true;
    this.visible = true;
    this.disposed = false;
    this.lastTick = null;
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, this.quality.maxPixelRatio);
    this.frameStats = { fps: 0, elapsed: 0, frames: 0, slow: 0 };

    this.rig = new CameraRig(canvas, { reducedMotion, onChange: () => { this.dirty = true; } });
    this.camera = this.rig.camera;

    this.interaction = createInteraction({
      element: canvas,
      camera: this.camera,
      getVolumes: () => this.volumes,
      getPoints: () => [],
      onHover: (target) => this.callbacks.onHover?.(target),
      onActivate: (target, pointerType) => this.callbacks.onActivate?.(target, pointerType),
      onPointer: (x, y) => this.rig.setPointer(x, y),
    });

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(container);
    this.intersectionObserver = new IntersectionObserver((entries) => {
      this.visible = entries[entries.length - 1].isIntersecting;
      this.syncLoop();
    });
    this.intersectionObserver.observe(container);
    this.onVisibility = () => this.syncLoop();
    document.addEventListener('visibilitychange', this.onVisibility);

    this.onLost = (event) => {
      event.preventDefault();
      renderer.setAnimationLoop(null);
      onContextLost?.();
    };
    this.onRestored = () => {
      renderer.shadowMap.needsUpdate = true;
      this.dirty = true;
      this.syncLoop();
      onContextRestored?.();
    };
    canvas.addEventListener('webglcontextlost', this.onLost);
    canvas.addEventListener('webglcontextrestored', this.onRestored);

    this.tick = this.tick.bind(this);
    this.items.update(this.flow.items(), 0);
    this.resize();
    this.syncLoop();
  }

  /* ---------------- Dados ---------------- */

  /** Os projetos reais só contam para os números de cada estação. */
  setProjects(projects) {
    for (const station of this.stations.values()) {
      station.setState({ count: projects.filter((p) => p.stage === station.id).length });
    }
    this.dirty = true;
    this.renderFrame();
  }

  /* ---------------- Estado de interação ---------------- */

  setHover(target) {
    if (sameTarget(target, this.hovered)) return;
    this.hovered = target;
    this.rig.calm = Boolean(target) || Boolean(this.focus);
    this.applyFlags();
  }

  setSelection(target) {
    this.selected = target;
    this.applyFlags();
  }

  setHighlight(stage) {
    this.highlight = stage;
    this.applyFlags();
  }

  applyFlags() {
    const { hovered, selected, highlight, focus } = this;
    for (const station of this.stations.values()) {
      const target = { type: 'station', id: station.id };
      station.setState({
        hovered: sameTarget(hovered, target),
        selected: sameTarget(selected, target) || highlight === station.id || focus === station.id,
      });
    }
    this.dirty = true;
  }

  isProcessing(stage) {
    return this.flow.isProcessing(stage) || (this.pulses.get(stage) ?? 0) > 0;
  }

  /** Faz uma estação "trabalhar" durante uns segundos (resposta às ações do painel). */
  pulse(stage, seconds = 1.6) {
    this.pulses.set(stage, seconds);
    this.dirty = true;
  }

  /** Lança a ideia do utilizador na esteira; ela entra pelo funil assim que houver lugar. */
  launchIdea() {
    this.flow.launch();
    this.dirty = true;
  }

  /** Objeto do utilizador que está na esteira (o mais recente), com a forma atual. */
  getMine() {
    const items = this.flow.items();
    for (let i = items.length - 1; i >= 0; i--) if (items[i].special) return items[i];
    return null;
  }

  /** Posição no ecrã (píxeis do contentor) de uma estação, de uma ponta da esteira ou de um objeto. */
  getScreenPosition(target, out = {}) {
    const world = this.scratch ??= new THREE.Vector3();
    if (target.type === 'station') {
      const station = this.stations.get(target.id);
      if (!station) return null;
      world.copy(station.anchor);
    } else if (target.type === 'dock') {
      if (target.id === 'start') world.set(LAYOUT.start.x, LAYOUT.start.funnelY + 0.75, 0);
      else world.set(LAYOUT.end.x + 0.3, 1.45, 0);
    } else if (target.type === 'item') {
      const position = this.items.position(target.id);
      if (!position) return null;
      world.copy(position).y += 1.75;
    } else return null;
    world.project(this.camera);
    out.x = ((world.x + 1) / 2) * this.container.clientWidth;
    out.y = ((1 - world.y) / 2) * this.container.clientHeight;
    out.visible = world.z < 1 && Math.abs(world.x) <= 1.02 && Math.abs(world.y) <= 1.02;
    return out;
  }

  /* ---------------- Câmara ---------------- */

  /** Enquadramento próximo de uma estação, na mesma orientação da vista geral. */
  stationView(id, closeness = CAMERA.focus) {
    const config = LAYOUT.stations.find((item) => item.stage === id);
    const { rig } = this;
    const direction = rig.home.position.clone().sub(rig.home.target).normalize();
    const target = new THREE.Vector3(config.x, 0.55, config.z);
    return { position: direction.multiplyScalar(rig.home.distance * closeness).add(target), target };
  }

  /**
   * Vista de frente, quase ao nível do módulo: a frente da estação à esquerda e,
   * ao lado, o quiosque com o painel da fase. A lente longa mantém a leitura gráfica.
   */
  frontView(id) {
    const config = LAYOUT.stations.find((item) => item.stage === id);
    const [kx, kz, kr, ks = 1, kh = 0.86] = config.kiosk ?? [1.95, 2.0, -0.3];
    const [from, to] = config.frame ?? [-1.3, 3.05];
    const left = config.x + from;
    const right = config.x + to;
    // um quiosque maior pede mais altura no enquadramento
    const target = new THREE.Vector3((left + right) / 2, 1.12 + (ks - 1) * 0.5, 1.0);
    const az = THREE.MathUtils.degToRad(config.azimuth ?? -11);
    const el = THREE.MathUtils.degToRad(config.elevation ?? 11);
    const direction = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    const tanV = Math.tan(THREE.MathUtils.degToRad(CAMERA.fov / 2));
    const tanH = tanV * this.camera.aspect;
    const distance = Math.max((right - left) / 2 / (tanH * 0.92), (1.42 + (ks - 1) * 1.1) / (tanV * 0.9));
    return {
      position: direction.multiplyScalar(distance).add(target),
      target,
      kiosk: [config.x + kx, kz, kr, ks, kh],
    };
  }

  /**
   * Aproxima a câmara de uma estação (painel da fase aberto).
   * @param {boolean} front  vista de frente com o quiosque; senão, aproximação na vista geral
   */
  focusStation(id, front = false, immediate = false) {
    if (!this.stations.has(id)) return;
    this.focus = id;
    this.front = front;
    this.rig.calm = true;
    if (front) {
      const view = this.frontView(id);
      this.kiosk.show(...view.kiosk);
      this.rig.free(true);
      this.rig.moveTo(view.position, view.target, immediate);
    } else {
      this.kiosk.hide();
      this.rig.free(false);
      const view = this.stationView(id);
      this.rig.moveTo(view.position, view.target, immediate);
    }
    this.applyFlags();
  }

  /** Volta à vista anterior: a do percurso guiado, se existir, ou a vista geral. */
  clearFocus() {
    if (!this.focus) return;
    this.focus = null;
    this.front = false;
    this.kiosk.hide();
    this.rig.free(false);
    this.rig.calm = Boolean(this.hovered);
    if (this.tourView) this.rig.moveTo(this.tourView.position, this.tourView.target);
    else this.rig.reset();
    this.applyFlags();
  }

  /** Cantos do ecrã do quiosque no contentor, e se já está pronto para ler. */
  getKioskQuad() {
    const quad = this.kiosk.quad(this.camera, this.container.clientWidth, this.container.clientHeight);
    return quad && { quad, ready: this.kiosk.ready && !this.rig.tween };
  }

  /**
   * Percurso de câmara guiado (por scroll): t=0 é a vista geral; depois a câmara visita cada
   * estação por ordem, com uma pausa em cada uma.
   * @param {number} t  progresso de 0 a 1
   * @returns {string|null}  fase em que a câmara está parada, ou null durante a viagem
   */
  tour(t) {
    const { rig } = this;
    const stops = LAYOUT.stations;
    const n = stops.length;
    const x = THREE.MathUtils.clamp(t, 0, 1) * n;
    const segment = Math.min(n - 1, Math.floor(x));
    const frac = x - segment;
    // pausa de 20% no início e no fim de cada troço; a viagem ocupa os 60% do meio
    const travel = THREE.MathUtils.smootherstep(frac, 0.2, 0.8);

    const keyframe = (k) => (k === 0
      ? { position: rig.home.position.clone(), target: rig.home.target.clone() }
      : this.stationView(stops[k - 1].stage, 0.46));
    const from = keyframe(segment);
    const to = keyframe(segment + 1);
    const position = from.position.lerp(to.position, travel);
    const target = from.target.lerp(to.target, travel);
    this.tourView = t > 0 ? { position, target } : null;
    // com o painel de uma fase aberto, a câmara fica onde está
    if (!this.focus) rig.moveTo(position, target);

    if (travel >= 1) return stops[segment].stage;
    if (travel <= 0) return segment > 0 ? stops[segment - 1].stage : null;
    return null;
  }

  /* ---------------- Ciclo ---------------- */

  syncLoop() {
    if (this.disposed) return;
    const run = this.visible && !document.hidden;
    this.lastTick = null;
    this.renderer.setAnimationLoop(run ? this.tick : null);
  }

  resize() {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(width, height, false);
    this.rig.resize(width, height, { bottomInset: this.bottomInset });
    if (this.focus) this.focusStation(this.focus, this.front, true);
    this.rig.update(0, false);
    this.renderFrame();
  }

  tick(now) {
    const raw = this.lastTick === null ? 1 / 60 : (now - this.lastTick) / 1000;
    this.lastTick = now;
    this.advance(Math.min(raw, 0.05));
    this.measure(raw);
  }

  /** Um passo completo. Só desenha quando algo mudou. */
  advance(dt) {
    let changed = this.dirty;
    this.dirty = false;
    if (this.playing) {
      const scaled = dt * this.speed;
      this.time += scaled;
      this.flow.step(scaled);
      this.items.update(this.flow.items(), this.time);
      this.conveyor.update(this.time);
      changed = true;
    }
    for (const [stage, left] of this.pulses) {
      if (left - dt <= 0) this.pulses.delete(stage);
      else this.pulses.set(stage, left - dt);
      changed = true;
    }
    if (this.kiosk.update(dt)) changed = true;
    if (this.rig.update(dt, this.playing)) changed = true;
    for (const station of this.stations.values()) {
      station.setState({ processing: this.isProcessing(station.id) });
      if (station.update(this.time, dt)) changed = true;
    }
    if (changed) {
      this.draw();
      this.interaction.refresh();
      this.callbacks.onRender?.();
    }
  }

  draw() {
    this.renderer.info.reset();
    this.renderer.render(this.scene, this.camera);
  }

  renderFrame() {
    for (const station of this.stations.values()) station.update(this.time, 0);
    this.draw();
    this.callbacks.onRender?.();
  }

  /** Reduz a resolução se o dispositivo não acompanhar. */
  measure(raw) {
    if (raw > 0.2 || !this.playing) return;
    const stats = this.frameStats;
    stats.elapsed += raw;
    stats.frames += 1;
    if (stats.elapsed < 1) return;
    stats.fps = stats.frames / stats.elapsed;
    stats.slow = stats.fps < 42 ? stats.slow + 1 : 0;
    stats.elapsed = 0;
    stats.frames = 0;
    if (stats.slow >= 3 && this.pixelRatio > 1) {
      stats.slow = 0;
      this.pixelRatio = Math.max(1, this.pixelRatio - 0.25);
      this.resize();
    }
  }

  /* ---------------- API pública ---------------- */

  play() { this.playing = true; this.dirty = true; }

  pause() { this.playing = false; this.dirty = true; }

  getStats() {
    const { render, memory } = this.renderer.info;
    return {
      fps: Math.round(this.frameStats.fps),
      calls: render.calls,
      triangles: render.triangles,
      geometries: memory.geometries,
      textures: memory.textures,
      pixelRatio: this.pixelRatio,
      time: this.time,
      playing: this.playing,
      items: this.flow.items().length,
    };
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.renderer.setAnimationLoop(null);
    this.resizeObserver.disconnect();
    this.intersectionObserver.disconnect();
    document.removeEventListener('visibilitychange', this.onVisibility);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('webglcontextlost', this.onLost);
    canvas.removeEventListener('webglcontextrestored', this.onRestored);
    this.interaction.dispose();
    this.rig.dispose();
    this.items.dispose();
    this.kiosk.dispose();

    const geometries = new Set();
    const materials = new Set();
    const textures = new Set(Object.values(this.materials.textures));
    this.scene.traverse((object) => {
      if (object.geometry) geometries.add(object.geometry);
      if (object.material) materials.add(object.material);
      if (object.isInstancedMesh) object.dispose();
    });
    Object.values(this.materials).forEach((material) => material.isMaterial && materials.add(material));
    materials.forEach((material) => {
      Object.values(material).forEach((value) => value?.isTexture && textures.add(value));
    });
    [...geometries, ...materials, ...textures].forEach((resource) => resource.dispose());
    this.lighting.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    canvas.remove();
  }
}
