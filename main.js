(() => {
  gsap.registerPlugin(ScrollTrigger);

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Scroll suave (Lenis) ligado ao ScrollTrigger
  if (!reduce && window.Lenis) {
    const lenis = new Lenis({ lerp: 0.1, smoothWheel: true });
    window.__lenis = lenis;
    lenis.on("scroll", ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }

  const mm = gsap.matchMedia();

  // Abertura do hero: surge uma linha fina no meio do título, que se torna um círculo
  // e depois uma cápsula com a foto, afastando "Construindo" e "Inovação" para os lados.
  // As medidas finais vêm do CSS (estado sem animação); aqui só se anima até lá.
  // Depois, só com o scroll: o hero fica fixo e a foto abre-se até preencher o hero inteiro.
  mm.add({ desktop: "(min-width: 701px)", reduce: "(prefers-reduced-motion: reduce)" }, (ctx) => {
    if (ctx.conditions.reduce) return;
    const hero = document.querySelector(".hero");
    const pill = hero.querySelector(".hero__pill");
    const media = hero.querySelector(".hero__media");
    const img = media.querySelector("img");
    const halves = hero.querySelectorAll(".hero__half");
    const W = pill.offsetWidth, H = pill.offsetHeight;
    hero.classList.add("is-anim");

    // A foto ocupa o hero todo, recortada à forma da cápsula. p = quanto o scroll já abriu (0 → 1).
    let p = 0;
    const zoom = { v: 1.35 }; // ligeiro zoom-out da foto durante a abertura
    const render = () => {
      const h = hero.getBoundingClientRect(), r = pill.getBoundingClientRect();
      const k = 1 - p;
      // a foto encolhe para caber inteira na cápsula e cresce com ela até ao tamanho do hero
      const s0 = Math.max(W / h.width, H / h.height) * 1.02;
      img.style.transformOrigin = `${r.left - h.left + r.width / 2}px ${r.top - h.top + r.height / 2}px`;
      img.style.transform = `scale(${(s0 + (1 - s0) * p) * zoom.v})`;
      const radius = (Math.min(r.width, r.height) / 2) * k;
      media.style.clipPath = `inset(${(r.top - h.top) * k}px ${(h.right - r.right) * k}px ${(h.bottom - r.bottom) * k}px ${(r.left - h.left) * k}px round ${radius}px)`;
      // as duas palavras saem pelos lados enquanto a foto cresce (translate3d: fica na GPU)
      const push = p * h.width * 0.6;
      halves[0].style.transform = `translate3d(${-push}px,0,0)`;
      halves[1].style.transform = `translate3d(${push}px,0,0)`;
    };
    // Inércia na abertura (como na página de referência): o scroll define o alvo
    // e a foto aproxima-se dele suavemente a cada frame, em vez de saltar
    let pTarget = 0;
    const EASE_RATE = 5; // quanto maior, mais depressa alcança o scroll
    const glide = (time, dt) => {
      // já na 2.ª fase (a foto a rodar): a abertura tem de estar completa, sem atraso
      if (q2 > T.turn[0]) {
        if (p !== 1) { p = pTarget = 1; render(); render2(); } // salto rápido: completa a foto e volta a desenhar a rotação
        return;
      }
      if (pTarget === p) return;
      const d = pTarget - p;
      p = Math.abs(d) < 0.0005 ? pTarget : p + d * (1 - Math.exp(-(dt / 1000) * EASE_RATE));
      render();
    };
    const line = Math.max(2, Math.round(H * 0.035));
    // no ecrã largo a cápsula abre na horizontal; no telemóvel (palavras empilhadas) abre na vertical
    const wide = ctx.conditions.desktop;
    const along = wide ? "width" : "height";   // eixo em que a cápsula cresce
    const across = wide ? "height" : "width";  // eixo da "linha" inicial
    const full = wide ? W : H, cross = wide ? H : W;

    const tl = gsap.timeline({ delay: 0.25, defaults: { ease: "power3.inOut" }, onUpdate: render });
    gsap.set(pill, { [along]: 0, [across]: 0 });
    gsap.set(img, { opacity: 0 });
    gsap.set(".site-header, .hero__foot > *, .hero__tag", { opacity: 0, y: 16 });

    tl.to(pill, { [along]: line, [across]: cross, duration: 0.45, ease: "power3.out" })       // a linha fina
      .to(pill, { [along]: cross, duration: 0.6 }, 0.55)                                        // abre num círculo
      .to(img, { opacity: 1, duration: 0.45, ease: "power2.out" }, 0.7)
      .to(pill, { [along]: full, duration: 0.85 }, 1.15)                                        // estica até à cápsula
      .to(zoom, { v: 1, duration: 1.4, ease: "power2.out" }, 0.7)
      .to(".site-header, .hero__foot > *, .hero__tag", { opacity: 1, y: 0, duration: 0.7, stagger: 0.08, ease: "power3.out" }, 1.45);
    render();

    // Nada acontece até o utilizador fazer scroll; depois a foto abre-se ao ritmo do scroll
    const header = document.querySelector(".site-header").offsetHeight;
    // ---- 2.ª fase (igual à página de referência): a foto roda 90° e encolhe até ser um card,
    // o card 1 entra a deslizar por dentro dela e depois os cards giram num prisma 3D ----
    const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
    const seg = (q, a, b) => clamp((q - a) / (b - a));
    const io = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
    const ss = (t) => t * t * (3 - 2 * t);
    const mix = (a, b, t) => a + (b - a) * t;
    // fracções da 2.ª fase (as mesmas da referência): rodar, afastar os cards, girar, botão
    const T = { turn: [0.03, 0.26], gap: [0.26, 0.3], spin: [0.29, 0.65], end: 0.68 };

    const spin = document.querySelector(".spin");
    const ring = spin.querySelector(".spin__ring");
    const cards = gsap.utils.toArray(".card", ring);
    const stage = hero.querySelector(".hero__stage");
    const ticker = hero.querySelector(".hero__marquee");
    const next = hero.querySelector(".hero__next");
    const covered = [hero.querySelector(".hero__title"), hero.querySelector(".hero__foot"), hero.querySelector(".hero__tag")];
    hero.querySelector(".hero__view").appendChild(ring);
    spin.classList.add("is-moved");
    // cópia do card 1 dentro da foto: é ela que entra a deslizar enquanto a foto roda
    const slot = document.createElement("div");
    slot.className = "hero__slot";
    slot.setAttribute("aria-hidden", "true");
    slot.appendChild(cards[0].cloneNode(true));
    media.appendChild(slot);
    const slotImg = slot.querySelector(".card__img");
    const slotShade = slot.querySelector(".card__shade");
    const slotText = [...slot.querySelector(".card__body").children];
    const FEATHER = 45; // largura da borda suave da troca de imagem (% do card)
    const sineIO = (t) => -(Math.cos(Math.PI * t) - 1) / 2;
    const quartIO = (t) => (t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2);
    const quartOut = (t) => 1 - (1 - t) ** 4;

    const STEP = 360 / cards.length;
    const M = {};
    const measure = () => {
      M.W = hero.offsetWidth; M.H = hero.offsetHeight;
      // tamanho dos cards igual à referência: altura 66% do ecrã (máx. 680px), largura quase o ecrã todo (máx. 1008px)
      M.ch = Math.min(window.innerHeight * 0.66, M.W * 0.98, 680, M.H * 0.86);
      M.cw = Math.min(1008, Math.max(M.ch * 0.84, M.W - 100));
      M.s = Math.max(M.ch / M.W, M.cw / M.H);
      M.r0 = (M.cw / 2) / Math.tan(Math.PI / cards.length); // raio em que os cards se tocam nas arestas
      hero.style.setProperty("--cw", M.cw + "px");
      hero.style.setProperty("--ch", M.ch + "px");
      M.tw = ticker.firstElementChild.offsetWidth;
    };
    measure();
    ScrollTrigger.addEventListener("refreshInit", measure);

    let q2 = 0; // progresso da 2.ª fase, nas mesmas fracções da referência
    let faded = false; // a foto do hero já começou a desaparecer (2.ª fase)
    // Textos de impacto por cima da foto: entram um a um (sobem e ganham nitidez) quando a foto acaba de abrir
    const impact = media.querySelector(".hero__impact");
    const impactParts = [...impact.querySelectorAll(".hero__impact-title span"), impact.querySelector(".hero__impact-lead"), impact.querySelector(".hero__impact-note")];
    let cIn = 0, cOut = 0;
    const renderCopy = () => {
      impact.style.visibility = cIn > 0 && cOut < 1 ? "visible" : "hidden";
      impact.classList.toggle("is-live", cIn > 0.9 && cOut < 0.1);
      impact.style.setProperty("--shade", (ss(seg(cIn, 0, 0.5)) * (1 - cOut)).toFixed(3));
      impactParts.forEach((el, i) => {
        const v = ss(seg(cIn, i * 0.14, i * 0.14 + 0.58));
        const blur = (1 - v) * 14 + cOut * 14;
        el.style.opacity = (v * (1 - cOut)).toFixed(3);
        el.style.filter = blur > 0.05 ? `blur(${blur.toFixed(1)}px)` : "none";
        el.style.transform = `translate3d(0,${((1 - v) * 28).toFixed(1)}px,0)`;
      });
    };
    const render2 = () => {
      const q = q2;
      // 1. a foto, sem rodar, encolhe até ao tamanho e ao lugar do card da frente
      // t: progresso desta etapa; e: encolher (termina aos 70%, antes de a imagem trocar)
      const t = seg(q, ...T.turn), e = sineIO(seg(t, 0, 0.7)), on = q < T.turn[1];
      media.style.visibility = on ? "" : "hidden";
      covered.forEach((el) => { el.style.visibility = t > 0 ? "hidden" : ""; });
      if (t > 0 && on) {
        faded = true;
        const x0 = (M.W - M.cw) / 2, y0 = (M.H - M.ch) / 2;
        media.style.clipPath = `inset(${y0 * e}px ${x0 * e}px round ${20 * e}px)`;
        // a imagem reduz-se ao mesmo tempo, para chegar ao card com o mesmo enquadramento que ele tem
        const nw = img.naturalWidth || 16, nh = img.naturalHeight || 9;
        // (nunca abaixo do tamanho do card, para a foto não deixar faixas vazias nos lados)
        const k = Math.max(Math.max(M.cw / nw, M.ch / nh) / Math.max(M.W / nw, M.H / nh), M.cw / M.W, M.ch / M.H);
        // 2. troca de imagem já no tamanho do card: a foto do card 1 entra da direita (o sentido
        // em que os cards vão rodar) com uma borda suave, e "assenta" (escala 1.09 → 1);
        // a foto do hero recua um pouco para a esquerda, como se fosse empurrada
        const w = quartIO(seg(t, 0.5, 0.9));
        img.style.transformOrigin = "50% 50%";
        img.style.transform = `translate3d(${(-w * M.cw * 0.03).toFixed(1)}px,0,0) scale(${mix(1, k, e) * (1 + 0.07 * w)})`;
        slot.style.visibility = t > 0.5 ? "inherit" : "hidden";
        slot.style.opacity = "1";
        slot.style.transform = "none";
        const edge = mix(-FEATHER, 100, w); // posição da borda, a partir da direita (%)
        const mask = w >= 1 ? "none" : `linear-gradient(to left, #000 ${edge.toFixed(2)}%, transparent ${(edge + FEATHER).toFixed(2)}%)`;
        slotImg.style.webkitMaskImage = slotImg.style.maskImage = mask;
        slotImg.style.transform = `translate3d(${((1 - w) * M.cw * 0.04).toFixed(1)}px,0,0) scale(${1 + 0.09 * (1 - w)})`;
        // 3. a sombra do card e depois o texto, uma linha de cada vez (sobe e ganha nitidez)
        slotShade.style.opacity = ss(seg(t, 0.62, 0.92)).toFixed(3);
        slotText.forEach((el, i) => {
          const v = quartOut(seg(t, 0.74 + i * 0.05, 0.92 + i * 0.025));
          el.style.opacity = v.toFixed(3);
          el.style.filter = v < 1 ? `blur(${((1 - v) * 8).toFixed(1)}px)` : "none";
          el.style.transform = v < 1 ? `translate3d(0,${((1 - v) * 18).toFixed(1)}px,0)` : "none";
        });
      } else if (t === 0) {
        if (faded) faded = false;
        slot.style.visibility = "hidden";
        render(); // devolve o recorte e a escala da 1.ª fase
      }
      cOut = seg(t, 0, 0.32); // os textos de impacto saem com desfoque logo que a foto começa a encolher
      renderCopy();
      // 2. letreiro e prisma
      const m = seg(q, 0.15, 0.25);
      ticker.style.opacity = m;
      ticker.style.visibility = m > 0 ? "visible" : "hidden";
      ticker.style.filter = m < 1 ? `blur(${(1 - m) * 16}px)` : "none";
      ticker.style.transform = `translate(${mix(M.W * 0.12, M.W - M.tw, seg(q, 0.12, 0.85))}px,-50%)`;
      const show = !on;
      stage.style.visibility = show ? "visible" : "hidden";
      if (show) {
        const g = ss(seg(q, ...T.gap)), r = M.r0 + g * M.cw * 0.085;
        const k = seg(q, ...T.spin) * (cards.length - 1), i = Math.floor(k), a = i + mix(k - i, ss(k - i), 0.75);
        ring.style.transform = `translateZ(${-r}px) rotateY(${-a * STEP}deg)`;
        cards.forEach((c, n) => { c.inert = n !== Math.round(a); c.style.transform = `rotateY(${n * STEP}deg) translateZ(${r}px)`; });
      }
      const b = seg(q, 0.25, 0.28) * (1 - seg(q, 0.665, 0.69));
      next.style.opacity = b;
      next.style.visibility = b > 0.01 ? "visible" : "hidden";
    };

    // Uma só linha de tempo, presa ao scroll: 1.ª fase (a foto abre-se) e 2.ª fase (cards).
    // A duração está em "ecrãs de scroll", com as mesmas proporções da referência (750vh para a fase toda).
    // OPEN: a foto abre-se; HOLD: os textos de impacto entram e ficam a ler-se; PHASE2: cards
    const OPEN = 1.8, HOLD = 1.0, PHASE2 = (T.end - T.turn[0]) * 7.5;
    const tl2 = gsap.timeline({
      defaults: { ease: "none" },
      scrollTrigger: {
        trigger: hero,
        start: `top top+=${header}`,
        end: () => "+=" + Math.round(window.innerHeight * (OPEN + HOLD + PHASE2)),
        pin: true,
        scrub: 0.5,
        anticipatePin: 1,
        invalidateOnRefresh: true,
        onRefresh: () => { if (q2 <= T.turn[0]) render(); render2(); },
      },
    });
    tl2.to({}, { duration: OPEN + HOLD + PHASE2 }, 0); // só dá a duração; o desenho é feito em drive()
    render2();
    // Um só ciclo por frame: lê o tempo (já suavizado) da linha de tempo e desenha tudo a partir dele.
    // Assim nada fica preso depois de o ecrã mudar de tamanho ou de um salto de scroll.
    const openEase = gsap.parseEase("sine.inOut");
    const drive = (time, dt) => {
      const tt = tl2.time();
      pTarget = openEase(clamp(tt / OPEN));
      const cI = clamp((tt - OPEN) / 0.55);
      if (cI !== cIn) { cIn = cI; renderCopy(); }
      const q = T.turn[0] + clamp((tt - OPEN - HOLD) / PHASE2) * (T.end - T.turn[0]);
      if (q !== q2) { q2 = q; render2(); }
      glide(time, dt);
    };
    gsap.ticker.add(drive);

    // "Próximo tema": salta para o card seguinte (como o botão da referência)
    const stops = cards.map((_, i) => T.spin[0] + (T.spin[1] - T.spin[0]) * i / (cards.length - 1));
    const scrollFor = (q) => {
      const st = tl2.scrollTrigger;
      return st.start + (st.end - st.start) * (OPEN + HOLD + (q - T.turn[0]) / (T.end - T.turn[0]) * PHASE2) / (OPEN + HOLD + PHASE2);
    };
    const onNext = () => {
      const s = stops.find((x) => x > q2 + 0.015);
      const y = s === undefined ? tl2.scrollTrigger.end + 2 : scrollFor(s);
      if (window.__lenis) window.__lenis.scrollTo(y, { duration: 1.2 }); else window.scrollTo({ top: y, behavior: "smooth" });
    };
    next.addEventListener("click", onNext);

    return () => {
      tl2.scrollTrigger.kill();
      tl2.kill();
      gsap.ticker.remove(drive);
      next.removeEventListener("click", onNext);
      ScrollTrigger.removeEventListener("refreshInit", measure);
      slot.remove();
      spin.appendChild(ring);
      spin.classList.remove("is-moved");
      ring.style.cssText = "";
      cards.forEach((c) => { c.style.cssText = ""; c.inert = false; });
      hero.classList.remove("is-anim");
      [media, ticker, stage, next, impact, ...impactParts, ...covered].forEach((el) => { el.style.cssText = ""; });
      impact.classList.remove("is-live");
      gsap.set([pill, img, ...halves, ".site-header", ".hero__foot > *"], { clearProps: "all" });
    };
  });

  // Secção "Qual é o seu próximo passo?": pin + painéis de altura total da direita para a esquerda
  mm.add("(min-width: 901px) and (prefers-reduced-motion: no-preference)", () => {
    const section = document.querySelector(".paths");
    const track = section.querySelector(".paths__track");
    const photos = gsap.utils.toArray(".path__photo i");
    const lines = gsap.utils.toArray(".paths__head .line > span");
    const outroLines = gsap.utils.toArray(".paths__outro .line > span");
    const outroText = gsap.utils.toArray(".paths__outro .eyebrow, .paths__outro-text");
    const outro = section.querySelector(".paths__outro");
    const reveal = section.querySelector(".reveal");
    const frame = reveal.querySelector(".reveal__frame");
    const scene = reveal.querySelector(".reveal__scene");
    const header = document.querySelector(".site-header").offsetHeight;

    reveal.classList.add("is-pinned");

    const tl = gsap.timeline({
      defaults: { ease: "none" },
      // a esteira só aceita rato/toque depois de o painel de texto ter saído
      onUpdate: () => frame.classList.toggle("is-live", tl.time() > 4.25),
      scrollTrigger: {
        trigger: section,
        start: `top top+=${header}`,
        end: () => "+=" + Math.round(window.innerHeight * 11.5),
        pin: true,
        scrub: 0.8,
        anticipatePin: 1,
        invalidateOnRefresh: true,
      },
    });

    // Estado inicial: painéis fora do ecrã, à direita; título pronto a entrar
    gsap.set(track, { xPercent: 100 });
    gsap.set(reveal, { yPercent: 101 }); // fora de vista (não gasta GPU) até os cartões taparem o ecrã
    gsap.set(photos, { xPercent: 11 });
    gsap.set(lines, { yPercent: 115 });
    gsap.set(".paths__intro", { opacity: 0, y: 20 });

    // 0 → 0.3: o título aparece e o utilizador tem tempo de o ler
    tl.to(lines, { yPercent: 0, duration: 0.25, stagger: 0.05, ease: "power3.out" }, 0)
      .to(".paths__intro", { opacity: 1, y: 0, duration: 0.25, ease: "power2.out" }, 0.08);

    // 0.45 → 1.65: os 3 painéis atravessam o ecrã até o preencherem;
    // 1.65 → 2.85: sem parar e à mesma velocidade, a faixa continua até os painéis saírem todos e ficar só o texto "O processo"
    tl.fromTo(track, { xPercent: 100 }, { xPercent: -100, duration: 2.4, immediateRender: false }, 0.45)
      .to(photos, { xPercent: -11, duration: 2.4 }, 0.45)                   // parallax das fotos
      .to(".paths__inner", { xPercent: -6, duration: 1.2 }, 0.45)         // o título inicial recua
      .to(".paths__shade", { opacity: 0.75, duration: 1.2, ease: "power1.in" }, 0.45)
      .fromTo(outroLines, { yPercent: 115 }, { yPercent: 0, duration: 0.4, stagger: 0.1, ease: "power3.out" }, 1.95)
      .fromTo(outroText, { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.35, stagger: 0.12, ease: "power2.out" }, 1.98);

    // 2.85 → 3.1: pausa curta para ler o texto
    // 3.1 → 4.3: o scroll horizontal continua; o painel de texto sai pela esquerda e revela a esteira por trás
    tl.set(reveal, { yPercent: 0 }, 1.7)
      .fromTo(outro, { borderRadius: "0px 0px 0px 0px" }, { borderRadius: "0px 56px 56px 0px", duration: 0.12 }, 3.1)
      .to(track, { xPercent: -207, duration: 1.24 }, 3.1) // 7% a mais para a sombra do painel também sair
      .fromTo(scene, { scale: 1.15, xPercent: 6 }, { scale: 1, xPercent: 0, duration: 1.2 }, 3.1);

    // 4.3 → 7.1: com o ecrã todo da esteira, o scroll conduz a câmara por cada estação, com pausas
    const caption = section.querySelector(".reveal__caption");
    const stages = {
      descoberta: ["01", "Descoberta", "A porta de entrada: definir o problema, quem o sente e o que validar primeiro."],
      incubacao: ["02", "Incubação", "Mentoria e engenharia TIS validam o problema e o produto até um protótipo testável."],
      validacao: ["03", "Validação com cliente", "Uma prova de conceito: um teste acordado com um cliente real, com critérios de sucesso."],
      aceleracao: ["04", "Aceleração", "Com os resultados da PoC, preparamos a operação. Também a porta do Fast Track."],
      escala: ["05", "Escala", "Novos contratos, parceiros e investimento, com resultados medidos no terreno."],
    };
    const tour = { t: 0 };
    let lastStage;
    tl.to(tour, {
      t: 1, duration: 2.8, ease: "none",
      onUpdate: () => {
        const api = window.incubadora;
        if (!api || !api.tour) return;
        const stage = api.tour(tour.t);
        if (stage === lastStage) return;
        lastStage = stage;
        api.highlight(stage);
        const info = stages[stage];
        if (info) {
          caption.querySelector(".reveal__cap-n").textContent = `Etapa ${info[0]} / 05`;
          caption.querySelector(".reveal__cap-title").textContent = info[1];
          caption.querySelector(".reveal__cap-text").textContent = info[2];
        }
        caption.classList.toggle("is-on", Boolean(info));
      },
    }, 4.3);
    tl.to({}, { duration: 0.1 });

    return () => {
      reveal.classList.remove("is-pinned");
      frame.classList.remove("is-live");
      gsap.set([track, photos, lines, outro, outroLines, outroText, reveal, scene, ".paths__intro", ".paths__inner", ".paths__shade"], { clearProps: "all" });
    };
  });

  // Secção "Da ideia ao cliente": a linha vertical preenche-se com o scroll e os círculos acendem-se à passagem
  (() => {
    const section = document.querySelector(".journey");
    const track = section.querySelector(".journey__track");
    const fill = section.querySelector(".journey__fill");
    const steps = gsap.utils.toArray(".journey .step");
    const badges = steps.map((s) => s.querySelector(".step__badge"));
    const LINE = 0.55; // a "linha de leitura" fica a 55% da altura do ecrã
    let lh = 0;

    const layout = () => {
      const top = track.getBoundingClientRect().top;
      const c = (b) => b.getBoundingClientRect().top - top + b.offsetHeight / 2;
      const first = c(badges[0]), last = c(badges[badges.length - 1]);
      lh = last - first;
      track.style.setProperty("--lt", first + "px");
      track.style.setProperty("--lh", lh + "px");
    };

    const update = () => {
      const y = window.innerHeight * LINE;
      const firstY = badges[0].getBoundingClientRect().top + badges[0].offsetHeight / 2;
      fill.style.transform = `scaleY(${lh > 0 ? gsap.utils.clamp(0, 1, (y - firstY) / lh) : 0})`;
      let idx = -1;
      badges.forEach((b, i) => { if (b.getBoundingClientRect().top + b.offsetHeight / 2 <= y) idx = i; });
      steps.forEach((s, i) => { s.classList.toggle("is-active", i === idx); s.classList.toggle("is-seen", i < idx); });
    };

    if (reduce) {
      steps.forEach((s) => s.classList.add("is-seen"));
      layout();
      fill.style.transform = "scaleY(1)";
      window.addEventListener("resize", () => { layout(); fill.style.transform = "scaleY(1)"; });
      return;
    }

    ScrollTrigger.create({
      trigger: track,
      start: "top bottom",
      end: "bottom top",
      onUpdate: update,
      onRefresh: () => { layout(); update(); },
    });
  })();

  // Entradas suaves (texto e cartão da chamada em destaque)
  mm.add("(prefers-reduced-motion: no-preference)", () => {
    gsap.utils.toArray(".call [data-reveal]").forEach((el, i) => {
      gsap.from(el, {
        y: 36, opacity: 0, duration: 0.9, ease: "power3.out", delay: i * 0.12,
        scrollTrigger: { trigger: ".call", start: "top 70%", once: true },
      });
    });
  });

  // Entrada suave da secção "Impacto e confiança" (cartão e linhas, em cascata)
  mm.add("(prefers-reduced-motion: no-preference)", () => {
    gsap.from(".impact [data-reveal]", {
      y: 32, opacity: 0, duration: 0.8, ease: "power3.out", stagger: 0.1,
      scrollTrigger: { trigger: ".impact__body", start: "top 78%", once: true },
    });
  });

  window.addEventListener("load", () => ScrollTrigger.refresh());
})();
