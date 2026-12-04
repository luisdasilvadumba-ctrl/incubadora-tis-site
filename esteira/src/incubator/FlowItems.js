/**
 * Objetos que atravessam a esteira. Cada um tem seis formas, uma por etapa
 * cumprida, e troca de forma (com um pequeno salto) dentro de cada estação:
 *
 *   0 ideia em bruto     esfera facetada luminosa
 *   1 problema definido  maço de folhas com notas
 *   2 protótipo          cubo em arame com o miolo à vista
 *   3 solução validada   cubo branco com o visto
 *   4 produto            caixa azul cintada, pronta a sair
 *   5 negócio a crescer  três caixas empilhadas
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { BELT, PALETTE } from './config.js?v=24';
import { canvasTexture } from './materials.js?v=24';

/** escala dos objetos: legíveis à distância da vista geral */
const SIZE = 1.55;

const easeOutBack = (t) => {
  const c = 1.9;
  const x = Math.min(1, Math.max(0, t)) - 1;
  return 1 + (c + 1) * x * x * x + c * x * x;
};

function badge(draw) {
  return canvasTexture(128, 128, (ctx, w) => {
    ctx.clearRect(0, 0, w, w);
    draw(ctx, w);
  });
}

export function createFlowAssets(materials) {
  const check = badge((ctx, w) => {
    ctx.fillStyle = '#036ef2';
    ctx.beginPath();
    ctx.arc(w / 2, w / 2, w * 0.44, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = w * 0.1;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(w * 0.3, w * 0.52);
    ctx.lineTo(w * 0.45, w * 0.66);
    ctx.lineTo(w * 0.71, w * 0.37);
    ctx.stroke();
  });
  const arrow = badge((ctx, w) => {
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(w * 0.5, w * 0.16);
    ctx.lineTo(w * 0.82, w * 0.52);
    ctx.lineTo(w * 0.62, w * 0.52);
    ctx.lineTo(w * 0.62, w * 0.84);
    ctx.lineTo(w * 0.38, w * 0.84);
    ctx.lineTo(w * 0.38, w * 0.52);
    ctx.lineTo(w * 0.18, w * 0.52);
    ctx.closePath();
    ctx.fill();
  });
  const notes = badge((ctx, w) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, w);
    ctx.fillStyle = '#036ef2';
    ctx.fillRect(w * 0.12, w * 0.16, w * 0.44, w * 0.1);
    ctx.fillStyle = '#9fbdf0';
    for (let i = 0; i < 4; i++) ctx.fillRect(w * 0.12, w * (0.38 + i * 0.14), w * (i === 3 ? 0.46 : 0.76), w * 0.05);
  });

  const assets = {
    idea: new THREE.IcosahedronGeometry(0.17, 0),
    sheet: new THREE.BoxGeometry(0.46, 0.035, 0.34),
    sheetTop: new THREE.PlaneGeometry(0.44, 0.32).rotateX(-Math.PI / 2),
    wire: new THREE.EdgesGeometry(new THREE.BoxGeometry(0.42, 0.42, 0.42)),
    core: new THREE.BoxGeometry(0.2, 0.2, 0.2),
    cube: new RoundedBoxGeometry(0.44, 0.4, 0.44, 3, 0.06),
    product: new RoundedBoxGeometry(0.48, 0.42, 0.48, 3, 0.07),
    band: new RoundedBoxGeometry(0.5, 0.05, 0.5, 2, 0.02),
    small: new RoundedBoxGeometry(0.29, 0.27, 0.29, 2, 0.05),
    badge: new THREE.PlaneGeometry(0.26, 0.26).rotateX(-Math.PI / 2),
    floor: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    pin: new THREE.ConeGeometry(0.13, 0.28, 4).rotateX(Math.PI),
  };
  const mats = {
    idea: new THREE.MeshStandardMaterial({
      color: 0xa9cbff, emissive: PALETTE.blue, emissiveIntensity: 0.75, roughness: 0.3, flatShading: true,
    }),
    paper: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 }),
    notes: new THREE.MeshBasicMaterial({ map: notes }),
    wire: new THREE.LineBasicMaterial({ color: PALETTE.accent }),
    core: new THREE.MeshStandardMaterial({
      color: PALETTE.blue, emissive: PALETTE.blue, emissiveIntensity: 0.4, transparent: true, opacity: 0.55,
    }),
    white: new THREE.MeshStandardMaterial({ color: 0xf7faff, roughness: 0.35 }),
    blue: new THREE.MeshStandardMaterial({ color: PALETTE.accent, roughness: 0.35 }),
    navy: new THREE.MeshStandardMaterial({ color: PALETTE.navy, roughness: 0.4 }),
    sky: new THREE.MeshStandardMaterial({ color: PALETTE.blue, roughness: 0.35 }),
    check: new THREE.MeshBasicMaterial({ map: check, transparent: true }),
    arrow: new THREE.MeshBasicMaterial({ map: arrow, transparent: true }),
    shadow: new THREE.MeshBasicMaterial({
      map: materials.textures.shadow, color: 0x0b3fae, opacity: 0.45, transparent: true, depthWrite: false,
    }),
    glow: new THREE.MeshBasicMaterial({
      map: materials.textures.glow, color: PALETTE.blue, opacity: 0.55, transparent: true, depthWrite: false, toneMapped: false,
    }),
    mine: new THREE.MeshBasicMaterial({ color: PALETTE.indigo, depthTest: false, depthWrite: false, transparent: true }),
  };
  const textures = [check, arrow, notes];
  return {
    geometry: assets,
    materials: mats,
    dispose() {
      Object.values(assets).forEach((g) => g.dispose());
      Object.values(mats).forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}

/** As seis formas de um objeto, já montadas; só uma fica visível. */
function buildForms({ geometry: g, materials: m }) {
  const mesh = (geometry, material, y = 0) => {
    const object = new THREE.Mesh(geometry, material);
    object.position.y = y;
    object.castShadow = true;
    return object;
  };

  const idea = new THREE.Group();
  const gem = mesh(g.idea, m.idea, 0.24);
  const glow = new THREE.Mesh(g.floor, m.glow);
  glow.scale.setScalar(0.9);
  glow.position.y = 0.012;
  idea.add(gem, glow);
  idea.userData.spin = gem;

  const problem = new THREE.Group();
  [[0.02, 0.04, 0.12], [-0.02, 0.08, -0.1], [0, 0.12, 0.04]].forEach(([x, y, r]) => {
    const sheet = mesh(g.sheet, m.paper, y);
    sheet.position.x = x;
    sheet.rotation.y = r;
    problem.add(sheet);
  });
  const top = new THREE.Mesh(g.sheetTop, m.notes);
  top.position.y = 0.14;
  top.rotation.y = 0.04;
  problem.add(top);

  const prototype = new THREE.Group();
  const wire = new THREE.LineSegments(g.wire, m.wire);
  wire.position.y = 0.23;
  const core = mesh(g.core, m.core, 0.23);
  prototype.add(wire, core);
  prototype.userData.spin = core;

  const validated = new THREE.Group();
  validated.add(mesh(g.cube, m.white, 0.2));
  const check = new THREE.Mesh(g.badge, m.check);
  check.position.y = 0.405;
  validated.add(check);

  const product = new THREE.Group();
  product.add(mesh(g.product, m.blue, 0.21), mesh(g.band, m.white, 0.24));
  const arrow = new THREE.Mesh(g.badge, m.arrow);
  arrow.position.y = 0.425;
  product.add(arrow);

  const scale = new THREE.Group();
  const a = mesh(g.small, m.navy, 0.135);
  a.position.x = -0.16;
  const b = mesh(g.small, m.blue, 0.135);
  b.position.x = 0.16;
  const c = mesh(g.small, m.sky, 0.405);
  c.rotation.y = 0.3;
  scale.add(a, b, c);

  return [idea, problem, prototype, validated, product, scale];
}

/**
 * Gere as vistas 3D dos objetos do fluxo (cria, posiciona, transforma e remove).
 * @param {THREE.Scene} scene
 * @param {import('./path.js').Path} path
 */
export function createFlowItems(scene, path, materials) {
  const assets = createFlowAssets(materials);
  const views = new Map();
  const sample = {};

  function create(item) {
    const group = new THREE.Group();
    group.name = `Flow:${item.id}`;
    const body = new THREE.Group();
    const forms = buildForms(assets);
    forms.forEach((form, i) => {
      form.visible = i === item.form;
      body.add(form);
    });
    const shadow = new THREE.Mesh(assets.geometry.floor, assets.materials.shadow);
    shadow.scale.setScalar(0.95);
    shadow.position.y = 0.006;
    group.add(body, shadow);
    let pin = null;
    if (item.special) {
      pin = new THREE.Mesh(assets.geometry.pin, assets.materials.mine);
      pin.renderOrder = 20;
      group.add(pin);
    }
    scene.add(group);
    return { group, body, forms, form: item.form, pin, seed: Math.random() * 10 };
  }

  return {
    views,
    /** Sincroniza as vistas com os objetos da simulação. */
    update(items, time) {
      const alive = new Set();
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        alive.add(item.id);
        let view = views.get(item.id);
        if (!view) {
          view = create(item);
          views.set(item.id, view);
        }
        if (view.form !== item.form) {
          view.forms[view.form].visible = false;
          view.forms[item.form].visible = true;
          view.form = item.form;
        }
        const p = path.sample(item.s, sample);
        view.group.position.set(p.x, BELT.height + 0.004, p.z);

        // sai do funil a crescer e desaparece ao chegar ao mercado
        const enter = Math.min(1, item.s / 0.9);
        const leave = Math.min(1, Math.max(0, (path.length - item.s) / 0.9));
        const pop = item.form > 0 ? easeOutBack(item.changed / 0.55) : 1;
        const size = Math.min(enter, leave) * pop;
        view.body.scale.setScalar(Math.max(0.001, size * SIZE));
        view.group.children[1].scale.setScalar(0.95 * SIZE * Math.max(0.001, Math.min(enter, leave)));

        const current = view.forms[view.form];
        if (current.userData.spin) current.userData.spin.rotation.y = time * 1.4 + view.seed;
        if (view.form === 0) current.userData.spin.position.y = 0.24 + Math.sin(time * 3 + view.seed) * 0.03;
        if (view.pin) view.pin.position.y = 1.35 + Math.sin(time * 3.2) * 0.06;
      }
      for (const [id, view] of views) {
        if (alive.has(id)) continue;
        scene.remove(view.group);
        views.delete(id);
      }
    },
    /** posição do objeto (para etiquetas HTML) */
    position(id) {
      return views.get(id)?.group.position ?? null;
    },
    dispose() {
      for (const view of views.values()) scene.remove(view.group);
      views.clear();
      assets.dispose();
    },
  };
}
