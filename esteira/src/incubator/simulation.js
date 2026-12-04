/**
 * Fluxo da esteira em linha reta, sem dependências gráficas.
 *
 * As ideias entram no início (s = 0), param no centro de cada estação durante
 * `dwell` segundos, mudam de forma a meio desse tempo e saem no fim (s = length).
 * Ninguém ultrapassa ninguém e mantém-se uma distância mínima.
 *
 * `form` é o número de estações já atravessadas: 0 = ideia em bruto … 5 = negócio a crescer.
 */
export function createFlow(config) {
  const {
    length, speed, acceleration, minGap, dwell, spawnEvery, maxItems,
  } = config;
  const stops = [...config.stops].sort((a, b) => a.s - b.s);

  /** da frente (mais avançado) para trás */
  let items = [];
  let nextId = 1;
  let timer = 0;
  let wanted = 0; // ideias pedidas pelo utilizador, à espera de lugar

  const canSpawn = () => items.length < maxItems
    && (!items.length || items[items.length - 1].s >= minGap);

  function spawn(special = false) {
    const item = {
      id: special ? `mine-${nextId++}` : `item-${nextId++}`,
      special,
      s: 0,
      v: 0,
      state: 'moving',
      next: 0,
      form: 0,
      timer: 0,
      changed: 0, // segundos desde a última transformação
    };
    items.push(item);
    return item;
  }

  function step(dt) {
    if (!(dt > 0)) return;
    timer -= dt;
    if (wanted && canSpawn()) {
      wanted -= 1;
      spawn(true);
      timer = Math.max(timer, spawnEvery * 0.6);
    } else if (timer <= 0 && canSpawn()) {
      spawn();
      timer = spawnEvery;
    }

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      item.changed += dt;
      if (item.state === 'processing') {
        const before = item.timer;
        item.timer -= dt;
        item.v = 0;
        // a meio do trabalho, o objeto ganha a forma seguinte
        if (before > dwell / 2 && item.timer <= dwell / 2) {
          item.form = item.next + 1;
          item.changed = 0;
        }
        if (item.timer > 0) continue;
        item.state = 'moving';
        item.next += 1;
        continue;
      }

      const ahead = i > 0 ? items[i - 1].s - minGap - item.s : Infinity;
      const stop = stops[item.next];
      const toStop = stop ? stop.s - item.s : Infinity;
      const toEnd = length + 0.01 - item.s;
      const limit = Math.max(0, Math.min(ahead, toStop, toEnd + 1));
      const target = Math.min(speed, Math.sqrt(2 * acceleration * Math.min(ahead, toStop)));
      item.v = target > item.v ? Math.min(target, item.v + acceleration * dt) : target;
      const move = Math.min(item.v * dt, limit);
      item.s += move;
      item.state = item.v < 0.02 && ahead <= toStop ? 'waiting' : 'moving';

      if (stop && toStop - move < 0.004) {
        item.s = stop.s;
        item.v = 0;
        item.state = 'processing';
        item.stage = stop.stage;
        item.timer = dwell;
      }
    }
    // quem chegou ao fim sai da esteira
    if (items.length && items[0].s >= length) items = items.filter((item) => item.s < length);
  }

  /** Avança o fluxo sem desenhar, para a esteira já estar cheia quando aparece. */
  function warm(seconds, dt = 1 / 15) {
    for (let t = 0; t < seconds; t += dt) step(dt);
  }

  return {
    step,
    warm,
    stops,
    items: () => items,
    /** pede uma ideia "tua", que entra assim que houver lugar */
    launch() { wanted += 1; },
    get pending() { return wanted; },
    /** fases cuja estação está a processar um objeto neste instante */
    isProcessing(stage) {
      for (let i = 0; i < items.length; i++) {
        if (items[i].state === 'processing' && items[i].stage === stage) return true;
      }
      return false;
    },
  };
}
