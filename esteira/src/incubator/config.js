/**
 * Identidade visual, planta da cena e afinações da incubadora.
 * Unidades de mundo: X ao longo da linha principal, Z para a frente, Y para cima.
 */

export const PALETTE = {
  background: 0xeaf2fe,
  white: 0xffffff,
  grey: 0xced4da,
  accent: 0x036ef2,
  blue: 0x308cff,
  indigo: 0x3126b4,
  navy: 0x04165d,
};

export const BELT = {
  halfWidth: 0.6,
  surfaceHalfWidth: 0.53,
  /** altura do tapete acima do chão */
  height: 0.1,
  /** altura das abas acima do tapete */
  edge: 0.1,
};

export const STATION = {
  depth: 2.5,
  /** meia largura do túnel por onde passa a esteira */
  tunnelHalf: 0.66,
  tunnelHeight: 1.18,
  height: 1.72,
  frontArchWidth: 1.18,
};

export const MOTION = {
  /** unidades de mundo por segundo; multiplicado pela opção `speed` */
  speed: 0.95,
  acceleration: 2.6,
  /** distância mínima entre centros de objetos */
  minGap: 1.25,
  /** segundos de trabalho em cada estação (a transformação dá-se a meio) */
  dwell: 2.4,
  /** uma nova ideia entra na esteira a cada X segundos */
  spawnEvery: 3.6,
  maxItems: 16,
};

/**
 * Esteira em linha reta: começa no funil das ideias (esquerda) e acaba no mercado (direita).
 * Cada objeto pára no centro de cada estação, onde é transformado.
 */
export const LAYOUT = {
  /**
   * Na Aceleração a esteira entra no pilar esquerdo da ponte, sai pela frente, dá a volta em U
   * e regressa pelo pilar direito: a trajetória diferente assinala a passagem pela TIS.
   * (terceiro valor de um vértice = raio da curva)
   */
  line: { points: [[-13.1, 0], [3.15, 0, 0.85], [3.15, 3.9, 1.25], [6.85, 3.9, 1.25], [6.85, 0, 0.85], [13.6, 0]] },
  /** troço reto e decorativo por baixo da ponte, entre os dois pilares */
  bridge: { points: [[3.15, 0], [6.85, 0]] },
  /** funil de entrada e plataforma de saída */
  start: { x: -13.75, funnelY: 1.55 },
  end: { x: 14.7 },
  stations: [
    { stage: 'descoberta', x: -9, z: 0, width: 2, rotation: 0 },
    { stage: 'incubacao', x: -4.5, z: 0, width: 2, rotation: 0 },
    { stage: 'validacao', x: 0, z: 0, width: 2, rotation: 0 },
    {
      stage: 'aceleracao',
      x: 5,
      z: 0,
      rotation: 0,
      /** módulo maior, em ponte: dois pilares sob uma só tampa com o logótipo TIS */
      pillars: [-1.85, 1.85],
      width: 1.7,
      /** o trabalho é feito no pilar esquerdo, à entrada do U */
      stop: [3.15, 0.35],
      /** quiosque dentro do U; a câmara enquadra só o vão entre os pilares */
      kiosk: [0, 2.3, 0, 1.25, 0.42],
      frame: [-1.6, 1.6],
      /** câmara de frente, centrada e quase ao nível do ecrã: o painel fica direito */
      azimuth: 0,
      elevation: 9,
    },
    { stage: 'escala', x: 10.55, z: 0, width: 2.6, rotation: 0 },
  ],
  /** túneis de vidro sobre a esteira: [x inicial, x final] */
  tunnels: [[-13.05, -10.05], [-7.95, -5.55], [-3.45, -1.05], [1.05, 2.3], [4.0, 6.0], [7.7, 9.2], [11.9, 13.5]],
};

export const CAMERA = {
  /** lente muito longa: leitura isométrica, quase sem perspetiva */
  fov: 7,
  /** vistas base: paisagem segue a referência; retrato roda a linha para a vertical */
  landscape: { azimuth: -24, elevation: 38 },
  portrait: { azimuth: -72, elevation: 50 },
  target: [0, 0.6, 0],
  /** pontos que têm de caber no enquadramento */
  frame: [
    [-15, 0, 1.2],
    [-15, 2.3, -1.2],
    [16, 0, 1.6],
    [16, 1.4, -1.6],
    [-9, 2, -1.3],
    [9, 2, 1.3],
    [0, 0, 1.8],
    [0, 2, -1.8],
    [5, 0, 5.2],
  ],
  limits: { azimuth: 28, minElevation: 22, maxElevation: 66, minZoom: 0.3, maxZoom: 1.3 },
  /** fração da distância de casa quando a câmara se aproxima de uma estação */
  focus: 0.36,
};

export const QUALITY = {
  high: { maxPixelRatio: 1.75, shadowMap: 2048, fragments: 260 },
  low: { maxPixelRatio: 1.25, shadowMap: 1024, fragments: 160 },
};
