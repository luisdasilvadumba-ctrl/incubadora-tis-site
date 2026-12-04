/**
 * Esteira em linha reta com abas, funil de entrada (onde caem as ideias
 * soltas), mercado à saída e chão. As folhas soltas são animadas na GPU.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { flatProfile, sweep } from '../geometry/sweep.js';
import { BELT, LAYOUT, PALETTE } from './config.js?v=24';
import { Path } from './path.js?v=24';
import { plan, prism } from './shapes.js?v=24';

const AZUL = 'vec3(.001, .156, .888)'; // #036ef2 em linear
const INDIGO = 'vec3(.001, .008, .11)'; // #04165d em linear

export function createPaths() {
  return {
    line: new Path(LAYOUT.line.points, { height: BELT.height }),
    bridge: new Path(LAYOUT.bridge.points, { height: BELT.height - 0.004 }),
  };
}

const mirror = (points) => points.map(([x, y]) => [-x, y]).reverse();

/** Verdadeiro quando o ponto está coberto por uma estação. */
export const insideStation = (x, z) => LAYOUT.stations.some((station) => (
  Math.abs(x - station.x) < station.width / 2 + 0.15 && Math.abs(z - station.z) < 1.3
));

/** Calha: fundo azul, abas claras e faces laterais, sem juntas nem pernas. */
function createBelts(paths, materials) {
  const { halfWidth: W, surfaceHalfWidth: S, edge: E, height: H } = BELT;
  const inner = [[S, 0], [S, E]];
  const top = [[S, E], [W, E]];
  const outer = [[W, E], [W, -H + 0.002]];
  const groups = [
    [materials.belt, [[[-S, 0], [S, 0]]]],
    [materials.rail, [top, mirror(top)]],
    [materials.skirt, [inner, mirror(inner), outer, mirror(outer)]],
  ];
  const group = new THREE.Group();
  for (const [material, profiles] of groups) {
    const parts = [];
    for (const path of Object.values(paths)) {
      for (const points of profiles) parts.push(sweep(path, flatProfile(points), { step: 0.12 }));
    }
    const mesh = new THREE.Mesh(mergeGeometries(parts), material);
    parts.forEach((part) => part.dispose());
    mesh.receiveShadow = true;
    mesh.castShadow = material === materials.skirt;
    group.add(mesh);
  }
  return group;
}

/** Túneis de vidro sobre a linha, com arestas azuis, reflexo no topo e pontos de luz lá dentro. */
function createTunnels(materials, uniforms) {
  const group = new THREE.Group();
  const roof = 1.12;
  const width = 1.34;
  const start = [];
  const local = [];

  for (const [x0, x1] of LAYOUT.tunnels) {
    const length = x1 - x0;
    const geometry = new THREE.BoxGeometry(length, roof - 0.1, width);
    const tunnel = new THREE.Group();
    tunnel.position.set((x0 + x1) / 2, (roof + 0.1) / 2, 0);
    const glass = new THREE.Mesh(geometry, materials.glass);
    glass.renderOrder = 4;
    const cover = new THREE.Mesh(new THREE.PlaneGeometry(length, width).rotateX(-Math.PI / 2), materials.glassTop);
    cover.position.y = (roof - 0.1) / 2 + 0.004;
    cover.renderOrder = 5;
    // faixa de brilho em diagonal no topo: lê-se como vidro mesmo à distância
    const sheen = new THREE.Mesh(new THREE.PlaneGeometry(Math.min(0.5, length * 0.3), width).rotateX(-Math.PI / 2), materials.glassSheen);
    sheen.position.set(-length * 0.18, cover.position.y + 0.002, 0);
    sheen.rotation.y = 0.5;
    sheen.renderOrder = 6;
    const rim = new THREE.LineSegments(new THREE.EdgesGeometry(geometry), materials.glassRim);
    rim.renderOrder = 6;
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(length + 1.6, 2.6).rotateX(-Math.PI / 2), materials.pool);
    pool.position.y = -tunnel.position.y + BELT.height + 0.02;
    pool.renderOrder = 2;
    tunnel.add(glass, cover, sheen, rim, pool);
    group.add(tunnel);

    const columns = Math.max(2, Math.round(length / 0.33));
    for (let i = 0; i < columns; i++) {
      for (let lane = -1; lane <= 1; lane++) {
        for (let level = 0; level < 3; level++) {
          start.push(x0, length);
          local.push((i / columns) * length, level, lane);
        }
      }
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(local, 3));
  geometry.setAttribute('aStart', new THREE.Float32BufferAttribute(start, 2));
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec2 aStart;
      uniform float uTime, uHeight;
      varying float vA;
      void main() {
        float len = aStart.y;
        float s = mod( position.x + uTime * .46, len );
        float id = floor( position.x * 3. + .5 );
        float wave = .5 + .5 * sin( id * 2.4 + position.z * 1.7 );
        bool ground = position.y < .5;
        float y = ground ? .13 : .34 + ( position.y - 1. ) * .28 + wave * .13;
        vA = ( ground ? .4 : 1. ) * ( .4 + .6 * wave ) * smoothstep( 0., .22, s ) * ( 1. - smoothstep( len - .22, len, s ) );
        gl_Position = projectionMatrix * viewMatrix * vec4( aStart.x + s, y, position.z * .38, 1. );
        gl_PointSize = uHeight * .5 * projectionMatrix[ 1 ][ 1 ] * ( ground ? .3 : .27 ) / gl_Position.w;
      }`,
    fragmentShader: /* glsl */ `
      varying float vA;
      void main() {
        float d = length( gl_PointCoord - .5 ) * 2.;
        if ( d > 1. ) discard;
        float c = smoothstep( .5, .15, d ), h = pow( 1. - d, 2. );
        gl_FragColor = vec4( mix( vec3( .1, .35, 1. ), ${AZUL}, c ), min( 1., c * .9 + h * .4 ) * vA );
        #include <colorspace_fragment>
      }`,
  }));
  points.frustumCulled = false;
  points.renderOrder = 3;
  const size = new THREE.Vector2();
  points.onBeforeRender = (renderer) => { uniforms.uHeight.value = renderer.getDrawingBufferSize(size).y; };
  group.add(points);
  return group;
}

/**
 * Início e fim da esteira: um funil onde entram as ideias e, à saída, o
 * "mercado" (plataforma com edifícios) onde os negócios chegam.
 */
function createDocks(materials) {
  const group = new THREE.Group();
  group.name = 'Docks';
  const white = materials.body;
  const sx = LAYOUT.start.x;
  const add = (geometry, material = white) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  // Funil: base com túnel aberto para a esteira e cone por cima
  const x0 = sx - 0.9;
  const x1 = sx + 0.65;
  add(prism(plan(x0, -0.95, x1, -0.68, [0.22, 0, 0, 0]), 0, 1.0));
  add(prism(plan(x0, 0.68, x1, 0.95, [0, 0, 0, 0.22]), 0, 1.0));
  add(prism(plan(x0, -0.68, x0 + 0.26, 0.68), 0, 1.0));
  add(prism(plan(x0, -0.95, x1, 0.95, 0.22), 1.0, 1.14));
  const funnel = new THREE.CylinderGeometry(0.78, 0.32, 0.62, 40, 1, true).translate(sx, LAYOUT.start.funnelY - 0.1, 0);
  const funnelMat = new THREE.MeshStandardMaterial({ color: 0xf3f6fb, roughness: 0.5, side: THREE.DoubleSide });
  add(funnel, funnelMat);
  const rim = new THREE.TorusGeometry(0.78, 0.035, 8, 48).rotateX(Math.PI / 2).translate(sx, LAYOUT.start.funnelY + 0.21, 0);
  add(rim, new THREE.MeshBasicMaterial({ color: PALETTE.accent, toneMapped: false }));
  const neck = new THREE.CylinderGeometry(0.32, 0.32, 0.14, 32, 1, true).translate(sx, 1.2, 0);
  add(neck, funnelMat);
  // boca azul por onde as ideias saem para a esteira
  const mouth = new THREE.Mesh(
    new THREE.PlaneGeometry(1.32, 0.98).rotateY(Math.PI / 2).translate(x1 - 0.002, 0.59, 0),
    new THREE.MeshBasicMaterial({ color: PALETTE.accent, transparent: true, opacity: 0.18, depthWrite: false }),
  );
  group.add(mouth);

  // Mercado: plataforma com degrau e pequenos edifícios (os clientes)
  const ex = LAYOUT.end.x;
  add(prism(plan(ex - 1.15, -1.45, ex + 1.35, 1.45, 0.4), 0, 0.12), materials.plate);
  const towers = [
    [ex + 0.55, -0.85, 0.42, 0.95], [ex + 0.05, -0.95, 0.36, 0.62], [ex + 0.95, -0.25, 0.34, 0.75],
    [ex + 0.95, 0.5, 0.32, 0.5], [ex + 0.45, 0.95, 0.3, 0.38],
  ];
  const windows = new THREE.MeshBasicMaterial({ color: PALETTE.blue, toneMapped: false });
  for (const [x, z, w, h] of towers) {
    add(prism(plan(x - w / 2, z - w / 2, x + w / 2, z + w / 2, 0.05), 0.12, 0.12 + h));
    for (let y = 0.3; y < h - 0.05; y += 0.18) {
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.6, 0.05), windows);
      pane.position.set(x, 0.12 + y, z + w / 2 + 0.003);
      group.add(pane);
    }
  }
  return group;
}

/** Folhas soltas (ideias em bruto) que esvoaçam e caem dentro do funil. */
function createFragments(count, uniforms) {
  const base = new THREE.PlaneGeometry(0.12, 0.085);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = base.index;
  geometry.setAttribute('position', base.attributes.position);
  geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(
    new Float32Array(count * 4).map(() => Math.random()), 4,
  ));
  geometry.instanceCount = count;
  const fx = LAYOUT.start.x.toFixed(2);
  const fy = (LAYOUT.start.funnelY + 0.15).toFixed(2);
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
    uniforms,
    side: THREE.DoubleSide,
    transparent: true,
    vertexShader: /* glsl */ `
      attribute vec4 seed;
      uniform float uTime;
      varying vec3 vCol;
      varying float vA;
      mat3 rot( vec3 a, float t ) {
        float c = cos( t ), s = sin( t ), o = 1. - c;
        return mat3(
          o*a.x*a.x+c, o*a.x*a.y+a.z*s, o*a.x*a.z-a.y*s,
          o*a.x*a.y-a.z*s, o*a.y*a.y+c, o*a.y*a.z+a.x*s,
          o*a.x*a.z+a.y*s, o*a.y*a.z-a.x*s, o*a.z*a.z+c );
      }
      void main() {
        float t = fract( seed.x + uTime * .05 );
        // esvoaçam vindas da esquerda e, na parte final, convergem para a boca do funil
        vec3 drift = vec3( ${fx} - 4.2 + t * 3.2, .5 + seed.y * 2.1, ( seed.z - .5 ) * 2.6 );
        drift.y += sin( uTime * 1.6 + seed.w * 40. ) * .08;
        drift.z += sin( uTime * .9 + seed.y * 30. ) * .1;
        float fall = smoothstep( .55, 1., t );
        vec3 mouth = vec3( ${fx} + ( seed.z - .5 ) * .5, ${fy} - fall * .35, ( seed.y - .5 ) * .5 );
        vec3 p = mix( drift, mouth, fall );
        mat3 r = rot( normalize( seed.wyz - .5 + vec3( .001 ) ), seed.w * 6.28 + uTime * ( .5 + seed.z * 1.4 ) );
        float s = mix( .6, 1.3, seed.w ) * ( 1. - .6 * fall );
        float d = abs( dot( r * vec3( 0., 0., 1. ), normalize( vec3( -.4, .8, -.45 ) ) ) );
        float pick = fract( seed.x * 7. );
        vec3 paper = pick < .3 ? ${INDIGO} : pick < .75 ? ${AZUL} : vec3( .3, .55, 1. );
        vCol = paper * ( .5 + .55 * d );
        vA = smoothstep( 0., .2, t ) * ( 1. - smoothstep( .9, .99, t ) );
        gl_Position = projectionMatrix * viewMatrix * vec4( p + r * ( position * s ), 1. );
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vCol;
      varying float vA;
      void main() {
        gl_FragColor = vec4( vCol, vA );
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  return mesh;
}

/** Chão que só recebe sombra azul, e uma placa clara ao longo da linha. */
function createFloor(materials) {
  const group = new THREE.Group();
  const material = new THREE.ShadowMaterial({ color: 0x0b3fae, opacity: 0.34, depthWrite: false });
  material.customProgramCacheKey = () => 'incubator-floor';
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = 'varying vec3 vFloor;\n' + shader.vertexShader.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\nvFloor = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;',
    );
    // as sombras desvanecem-se com a distância
    shader.fragmentShader = 'varying vec3 vFloor;\n' + shader.fragmentShader.replace(
      '#include <tonemapping_fragment>',
      `float reach = length( vFloor.xz / vec2( 19.0, 6.0 ) );
       gl_FragColor.a *= 1.0 - smoothstep( 0.7, 1.0, reach );
       #include <tonemapping_fragment>`,
    );
  };
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 44).rotateX(-Math.PI / 2), material);
  floor.position.y = -0.01;
  floor.renderOrder = -2;
  floor.receiveShadow = true;
  const [[x0], [x1]] = LAYOUT.line.points;
  const plates = new THREE.Mesh(mergeGeometries([
    prism(plan(x0 + 0.3, -1.6, x1 - 0.3, 1.6, 0.35), 0, 0.035, 0),
    // placa sob o U da Aceleração
    prism(plan(2.15, 1.2, 7.85, 5.0, 0.9), 0, 0.022, 0),
  ]), materials.plate);
  plates.receiveShadow = true;
  group.add(floor, plates);
  return group;
}

export function createConveyorSystem(paths, materials, { fragments }) {
  const group = new THREE.Group();
  group.name = 'ConveyorSystem';
  const uniforms = { uTime: { value: 12 }, uHeight: { value: 800 } };
  group.add(
    createBelts(paths, materials),
    createTunnels(materials, uniforms),
    createDocks(materials),
    createFloor(materials),
    createFragments(fragments, uniforms),
  );
  return {
    group,
    update(time) {
      uniforms.uTime.value = time + 12;
    },
  };
}
