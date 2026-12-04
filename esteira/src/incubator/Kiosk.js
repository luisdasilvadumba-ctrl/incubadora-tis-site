/**
 * Quiosque 3D que sobe ao lado da estação escolhida: base branca com friso
 * azul, pé fino e ecrã inclinado. O conteúdo do ecrã é HTML (ver index.js),
 * projetado por cima dos quatro cantos de `screen`.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { PALETTE } from './config.js?v=24';
import { plan, prism } from './shapes.js?v=24';

export const KIOSK = { width: 1.8, height: 1.15 };

const easeOutBack = (t) => {
  const c = 1.6;
  const x = Math.min(1, Math.max(0, t)) - 1;
  return 1 + (c + 1) * x * x * x + c * x * x;
};

export function createKiosk(materials) {
  const { width: W, height: H } = KIOSK;
  const group = new THREE.Group();
  group.name = 'Kiosk';
  group.visible = false;

  const white = materials.body;
  const glow = new THREE.MeshBasicMaterial({ color: PALETTE.accent, toneMapped: false });
  const base = new THREE.Mesh(prism(plan(-0.42, -0.3, 0.42, 0.3, 0.12), 0, 0.09), white);
  const band = new THREE.Mesh(prism(plan(-0.44, -0.32, 0.44, 0.32, 0.13), 0.03, 0.055, 0), glow);
  const post = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.86, 0.1, 2, 0.03), white);
  post.position.y = 0.5;

  const head = new THREE.Group();
  head.position.y = 0.86 + H / 2;
  head.rotation.x = -0.14; // ligeiramente inclinado para trás
  const frame = new THREE.Mesh(new RoundedBoxGeometry(W + 0.14, H + 0.14, 0.08, 3, 0.04), white);
  const rim = new THREE.Mesh(new RoundedBoxGeometry(W + 0.2, H + 0.2, 0.03, 3, 0.05), glow);
  rim.position.z = -0.035;
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(W, H),
    new THREE.MeshBasicMaterial({ color: 0xf4f8ff, toneMapped: false }),
  );
  screen.position.z = 0.042;
  head.add(rim, frame, screen);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      map: materials.textures.shadow, color: 0x0b3fae, opacity: 0.4, transparent: true, depthWrite: false,
    }),
  );
  shadow.scale.set(2.4, 1, 1.4);
  shadow.position.y = 0.004;

  const body = new THREE.Group();
  body.add(base, band, post, head);
  group.add(shadow, body);

  const corners = [
    new THREE.Vector3(-W / 2, H / 2, 0), new THREE.Vector3(W / 2, H / 2, 0),
    new THREE.Vector3(W / 2, -H / 2, 0), new THREE.Vector3(-W / 2, -H / 2, 0),
  ];
  const world = new THREE.Vector3();
  let grow = 0;
  let goal = 0;

  return {
    group,
    get ready() { return goal === 1 && grow > 0.98; },
    show(x, z, rotation, scale = 1, height = 0.86) {
      // altura do pé: mais baixo quando o ecrã fica por baixo da ponte
      post.scale.y = height / 0.86;
      post.position.y = 0.07 + height / 2;
      head.position.y = height + H / 2;
      if (!group.visible || group.position.x !== x) grow = 0;
      group.position.set(x, 0, z);
      group.scale.setScalar(scale);
      group.rotation.y = rotation;
      group.visible = true;
      goal = 1;
    },
    hide() { goal = 0; },
    /** @returns {boolean} verdadeiro enquanto anima */
    update(dt) {
      if (!group.visible) return false;
      const before = grow;
      grow = goal ? Math.min(1, grow + dt / 0.55) : Math.max(0, grow - dt / 0.3);
      const k = goal ? easeOutBack(grow) : grow;
      body.scale.set(1, Math.max(0.001, k), 1);
      shadow.material.opacity = 0.4 * Math.min(1, grow * 1.5);
      if (!goal && grow === 0) group.visible = false;
      return before !== grow;
    },
    /** Cantos do ecrã no contentor (px): sup-esq, sup-dir, inf-dir, inf-esq. */
    quad(camera, width, height) {
      if (!group.visible) return null;
      screen.updateWorldMatrix(true, false);
      return corners.map((corner) => {
        world.copy(corner).applyMatrix4(screen.matrixWorld).project(camera);
        return [((world.x + 1) / 2) * width, ((1 - world.y) / 2) * height];
      });
    },
    dispose() {
      group.traverse((object) => {
        object.geometry?.dispose();
        if (object.material && object.material !== white) object.material.dispose();
      });
    },
  };
}
