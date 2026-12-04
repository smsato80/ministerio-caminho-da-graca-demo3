/* ==========================================================================
   Ministério Caminho da Graça — VERSÃO DE DEMONSTRAÇÃO 3
   Camada cinematográfica v3 (cinema3.js) — JavaScript nativo, sem libs.
   --------------------------------------------------------------------------
   Arquitetura do movimento:
   - UM ÚNICO laço de animação central alimenta partículas, luz do
     cursor, parallax, progresso de leitura, linha do tempo, tilt e a
     coreografia de abertura;
   - a abertura é UMA coreografia só: logotipo -> selo -> título ->
     versículo -> referência -> botões, disparados de um relógio único;
   - zonas fora da tela suspendem seus efeitos (classe .zona-off +
     tarefas do motor que deixam de rodar);
   - Nenhum texto do site é alterado: o split text apenas envolve as
     palavras existentes em spans, com aria-label no elemento pai.

   ESTADO DE MOVIMENTO — precedência (homologação final):
   1) a escolha manual salva (localStorage "mcg3-movimento" = on/off)
      vence o sistema;
   2) sem escolha salva, vale o prefers-reduced-motion do sistema;
   3) mudança do sistema com a página aberta só tem efeito quando NÃO
      há escolha manual salva (nunca briga com a escolha do visitante);
   4) clicar no botão alterna o estado; se o novo estado coincide com
      o que o sistema imporia sozinho, a escolha salva é APAGADA e o
      sistema volta a valer — senão, a escolha é salva;
   5) as classes do <html> são função pura do estado, em qualquer
      caminho (carga, clique, mudança do sistema):
        .sem-movimento    <=> movimento desligado;
        .movimento-manual <=> movimento ligado APESAR de o sistema
                              pedir redução (é o que autoriza a camada
                              a contornar o bloco @media no CSS).

   INSTRUMENTAÇÃO REAL: window.__MOTOR3 é alimentado pelo próprio
   motor a cada quadro (loops ativos, quadros, fps médio, partículas
   ativas, tarefas registradas com estado ao vivo, zonas, movimento).
   window.__cinema3 é um alias legado do mesmo objeto vivo.
   ========================================================================== */
(function(){
  "use strict";

  var root = document.documentElement;
  var CHAVE_MOVIMENTO = "mcg3-movimento";

  /* ---------------- Estado de movimento ---------------- */
  var mqReduz = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  var reduzSO = !!(mqReduz && mqReduz.matches);
  var guardado = null; /* "on" | "off" | null (sem escolha salva) */
  try {
    var g0 = localStorage.getItem(CHAVE_MOVIMENTO);
    if (g0 === "on" || g0 === "off") { guardado = g0; }
  } catch(e) {}
  var ligado = guardado ? (guardado === "on") : !reduzSO;
  var origem = guardado ? "manual" : (reduzSO ? "sistema" : "padrao");

  root.classList.add("fx");

  /* ---------------- Instrumentação (window.__MOTOR3) ---------------- */
  var tarefas = [];
  var zonasEstado = { hero: true, palavra: false, oracao: false, vdia: false, proximoCulto: false };
  var MOTOR = {
    versao: 3,
    loopsAtivos: 0,
    quadros: 0,
    fpsMedio: 0,
    quadrosParticulas: 0,
    particulasAtivas: 0,
    particulas: { poeira: 0, bokeh: 0 },
    aberturaMs: null,
    zonas: zonasEstado,
    movimento: { ligado: ligado, origem: origem, reduzSO: reduzSO, escolhaSalva: guardado },
    estado: function(){
      return {
        versao: 3,
        loopsAtivos: MOTOR.loopsAtivos,
        quadros: MOTOR.quadros,
        fpsMedio: Math.round(MOTOR.fpsMedio * 10) / 10,
        quadrosParticulas: MOTOR.quadrosParticulas,
        particulasAtivas: MOTOR.particulasAtivas,
        particulas: { poeira: MOTOR.particulas.poeira, bokeh: MOTOR.particulas.bokeh },
        aberturaMs: MOTOR.aberturaMs,
        tarefas: tarefas.map(function(t){
          return { nome: t.nome, ativa: !!t.ativa(), continua: !!t.continua };
        }),
        zonas: {
          hero: zonasEstado.hero, palavra: zonasEstado.palavra,
          oracao: zonasEstado.oracao, vdia: zonasEstado.vdia,
          proximoCulto: zonasEstado.proximoCulto
        },
        movimento: { ligado: ligado, origem: origem, reduzSO: reduzSO, escolhaSalva: guardado }
      };
    }
  };
  window.__MOTOR3 = MOTOR;
  window.__cinema3 = MOTOR; /* alias legado: o mesmo objeto vivo */

  /* ====================================================================
     MOTOR CENTRAL — um só laço, um só relógio.
     Cada efeito contínuo é uma "tarefa" { nome, ativa(), continua,
     passo() }. O laço só agenda o próximo quadro se alguma tarefa
     contínua estiver ativa; eventos (scroll, ponteiro) apenas marcam
     trabalho e acordam o motor. Aba oculta = motor parado.
     ==================================================================== */
  var rafId = null, ultimoTs = 0;
  function agendar(){
    if (rafId === null && ligado && !document.hidden) {
      rafId = requestAnimationFrame(laco);
      MOTOR.loopsAtivos = 1;
    }
  }
  function laco(ts){
    rafId = null;
    var dt = ultimoTs ? Math.min(100, ts - ultimoTs) : 16;
    ultimoTs = ts;
    MOTOR.quadros++;
    if (dt > 0) {
      var fInst = 1000 / dt;
      MOTOR.fpsMedio = MOTOR.fpsMedio ? (MOTOR.fpsMedio * 0.92 + fInst * 0.08) : fInst;
    }
    var continua = false, particulasRodou = false;
    for (var i = 0; i < tarefas.length; i++) {
      var t = tarefas[i];
      if (t.ativa()) {
        t.passo(ts, dt);
        if (t.nome === "particulas") { particulasRodou = true; }
        if (t.continua) { continua = true; }
      }
    }
    if (!particulasRodou) { MOTOR.particulasAtivas = 0; }
    if (continua) { agendar(); }
    if (rafId === null) { MOTOR.loopsAtivos = 0; }
  }
  function pararMotor(){
    if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; }
    MOTOR.loopsAtivos = 0;
    MOTOR.particulasAtivas = 0;
  }
  document.addEventListener("visibilitychange", function(){
    if (document.hidden) { pararMotor(); } else { agendar(); }
  });

  /* ====================================================================
     BOTÃO MANUAL DE MOVIMENTO — sempre presente (é ele que permite
     ligar de volta). Estado visível, aria-pressed, escolha persistida
     ou apagada conforme a regra 4 da precedência.
     ==================================================================== */
  var botao = document.createElement("button");
  botao.type = "button";
  botao.className = "botao-movimento";
  botao.innerHTML = '<span class="bm-ponto" aria-hidden="true"></span>' +
    '<span>Movimento</span><span class="bm-estado" aria-hidden="true"></span>';
  document.body.appendChild(botao);
  var bmEstado = botao.querySelector(".bm-estado");
  function atualizaBotao(){
    botao.setAttribute("aria-pressed", ligado ? "true" : "false");
    botao.setAttribute("aria-label",
      ligado ? "Desativar animações contínuas" : "Ativar animações contínuas");
    bmEstado.textContent = ligado ? "ligado" : "desligado";
  }
  function aplicarEstado(){
    root.classList.toggle("sem-movimento", !ligado);
    root.classList.toggle("movimento-manual", ligado && reduzSO);
    MOTOR.movimento.ligado = ligado;
    MOTOR.movimento.origem = origem;
    MOTOR.movimento.reduzSO = reduzSO;
    MOTOR.movimento.escolhaSalva = guardado;
    atualizaBotao();
  }
  var assentarAbertura = null; /* registrado por montar() */
  /* FIXAR O ESTADO FINAL: uma transição JÁ EM VOO não é cancelada só
     por trocar classes (o Chrome a deixa terminar no mesmo valor-alvo
     — medido na homologação: restava um deslize de ~260ms). O remédio
     provado em sonda: pinos inline (transition:none + valores finais)
     com reflow forçado, removidos ~90ms depois — tempo bastante para
     cancelar qualquer transição em voo, sem deixar estilo residual
     (o hover do logo e os reveals futuros voltam ao CSS normal). */
  var pinTimer = null;
  function fixarEstadoFinal(){
    var alvos = document.querySelectorAll(
      ".hero .logo, .selo-ano, .hero .referencia, .hero .acoes, " +
      ".split .w-in, .fx-item, .fx-img, .regua, .divisor path");
    alvos.forEach(function(el){
      el.style.transition = "none";
      el.style.opacity = "1";
      el.style.transform = "none";
      el.style.filter = "none";
      if (el.classList && el.classList.contains("fx-img")) { el.style.clipPath = "inset(0 0 0% 0)"; }
      if (el.tagName === "path") { el.style.strokeDashoffset = "0"; }
    });
    void document.body.offsetWidth; /* reflow: comita o cancelamento */
    if (pinTimer) { clearTimeout(pinTimer); }
    pinTimer = setTimeout(function(){
      alvos.forEach(function(el){
        el.style.removeProperty("transition");
        el.style.removeProperty("opacity");
        el.style.removeProperty("transform");
        el.style.removeProperty("filter");
        el.style.removeProperty("clip-path");
        el.style.removeProperty("stroke-dashoffset");
      });
    }, 90);
  }
  function definirLigado(novo, novaOrigem){
    ligado = novo;
    origem = novaOrigem;
    if (ligado) {
      root.classList.remove("assentado");
      iniciar();
    } else {
      /* Desligar (inclusive no meio da abertura) assenta TUDO na hora:
         executa os passos pendentes da coreografia, remove o overlay
         e só então para o motor — nada fica invisível nem transitório. */
      if (assentarAbertura) { try { assentarAbertura(); } catch(e) {} }
      pararMotor();
    }
    aplicarEstado();
  }
  botao.addEventListener("click", function(){
    var alvo = !ligado;
    var impostoPeloSistema = !reduzSO;
    if (alvo === impostoPeloSistema) {
      /* O novo estado é o mesmo que o sistema imporia: a escolha é
         apagada e o sistema volta a valer (inclusive mudanças futuras). */
      guardado = null;
      try { localStorage.removeItem(CHAVE_MOVIMENTO); } catch(e) {}
      definirLigado(alvo, reduzSO ? "sistema" : "padrao");
    } else {
      guardado = alvo ? "on" : "off";
      try { localStorage.setItem(CHAVE_MOVIMENTO, guardado); } catch(e) {}
      definirLigado(alvo, "manual");
    }
  });
  function aoMudarSistema(e){
    reduzSO = !!e.matches;
    if (guardado === null) {
      definirLigado(!reduzSO, reduzSO ? "sistema" : "padrao");
    } else {
      /* Escolha manual salva vence: só as classes são recalculadas
         (.movimento-manual depende de reduzSO), o estado não muda. */
      aplicarEstado();
    }
  }
  if (mqReduz) {
    if (mqReduz.addEventListener) { mqReduz.addEventListener("change", aoMudarSistema); }
    else if (mqReduz.addListener) { mqReduz.addListener(aoMudarSistema); }
  }

  /* ==================================================================== */
  var iniciado = false;
  function iniciar(){
    if (iniciado) { agendar(); return; }
    iniciado = true;
    montar();
  }
  aplicarEstado();
  if (ligado) { iniciar(); }

  function montar(){
    var MOBILE = window.matchMedia("(max-width: 720px)").matches;
    var PONTEIRO_FINO = window.matchMedia("(pointer: fine)").matches;
    var temIO = "IntersectionObserver" in window;
    function lista(seletor){ return Array.prototype.slice.call(document.querySelectorAll(seletor)); }
    function observar(alvos, classe, limiar){
      if (!alvos.length) { return; }
      if (!temIO) { alvos.forEach(function(el){ el.classList.add(classe); }); return; }
      var io = new IntersectionObserver(function(entradas){
        entradas.forEach(function(e){
          if (e.isIntersecting) { e.target.classList.add(classe); io.unobserve(e.target); }
        });
      }, {threshold: limiar});
      alvos.forEach(function(el){ io.observe(el); });
    }

    /* ---------------- Barra de progresso de leitura ---------------- */
    var barraProgresso = document.createElement("div");
    barraProgresso.className = "barra-progresso";
    barraProgresso.setAttribute("aria-hidden", "true");
    document.body.appendChild(barraProgresso);

    /* ---------------- Split text (antes da coreografia) ---------------- */
    function dividir(el){
      if (!el || el.getAttribute("data-split")) { return; }
      var texto = (el.textContent || "").replace(/\s+/g, " ").replace(/^\s+|\s+$/g, "");
      if (!texto) { return; }
      el.setAttribute("data-split", "1");
      el.setAttribute("aria-label", texto);
      el.classList.add("split");
      var palavras = texto.split(" ");
      el.textContent = "";
      palavras.forEach(function(pal, idx){
        var w = document.createElement("span");
        w.className = "w";
        w.setAttribute("aria-hidden", "true");
        var dentro = document.createElement("span");
        dentro.className = "w-in";
        dentro.style.setProperty("--i", idx);
        dentro.textContent = pal;
        w.appendChild(dentro);
        el.appendChild(w);
        if (idx < palavras.length - 1) { el.appendChild(document.createTextNode(" ")); }
      });
    }
    var heroTitulo = document.querySelector(".hero h1");
    var heroVerso = document.querySelector(".hero .versiculo");
    dividir(heroTitulo);
    dividir(heroVerso);
    var splitsRolagem = lista("main h2, #vd-texto");
    splitsRolagem.forEach(dividir);
    observar(splitsRolagem, "in-view", .35);

    /* ---------------- Logo reveal + COREOGRAFIA da abertura ----------------
       Um relógio só (t0). Abertura CONTEMPLATIVA de ~3,5s (ordem do
       Minoru durante a homologação, revertendo a meta anterior de
       abertura curta): o logotipo surge devagar no overlay azul, com
       a luz dourada crescendo e a linha se expandindo; um momento de
       contemplação do logo completo; então o véu se DISSOLVE devagar
       (sem corte seco) enquanto a coreografia do hero — logotipo ->
       selo -> título -> versículo -> referência -> botões — assenta
       junto do fim da dissolução, na mesma curva de sempre. */
    var overlay = null;
    try {
      var jaViu = false;
      try { jaViu = !!sessionStorage.getItem("mcg-reveal"); } catch(e) {}
      if (!jaViu) {
        overlay = document.createElement("div");
        overlay.className = "reveal-abertura";
        overlay.setAttribute("aria-hidden", "true");
        overlay.innerHTML = '<div class="reveal-marca"><div class="reveal-luz"></div>' +
          '<img src="assets/logo-emblema-novo.png" alt="">' +
          '<div class="reveal-linha"></div></div>';
        document.body.appendChild(overlay);
      }
    } catch(e) {}
    var heroLogo = document.querySelector(".hero .logo");
    var seloAno = document.querySelector(".selo-ano");
    var heroRef = document.querySelector(".hero .referencia");
    var heroAcoes = document.querySelector(".hero .acoes");
    var atores = [heroLogo, seloAno, heroRef, heroAcoes];
    atores.forEach(function(el){ if (el) { el.classList.add("coreo"); } });

    var t0 = performance.now();
    var passos = [];
    function passo(ms, fn){ passos.push({ t: ms, fn: fn, feito: false }); }
    if (overlay) {
      /* O véu começa a se dissolver aos 2,35s (transição de 1s no CSS:
         some por completo perto de 3,35s) e é removido aos 3,4s. */
      passo(2350, function(){ overlay.classList.add("saindo"); });
      passo(3400, function(){
        if (overlay.parentNode) { overlay.parentNode.removeChild(overlay); }
        try { sessionStorage.setItem("mcg-reveal", "1"); } catch(e) {}
      });
    }
    /* O hero nasce DURANTE a dissolução, na ordem de sempre. */
    passo(2200, function(){ if (heroLogo) { heroLogo.classList.add("entra"); } });
    passo(2350, function(){ if (seloAno) { seloAno.classList.add("entra"); } });
    passo(2500, function(){ if (heroTitulo) { heroTitulo.classList.add("in-view"); } });
    passo(2650, function(){ if (heroVerso) { heroVerso.classList.add("in-view"); } });
    passo(2850, function(){ if (heroRef) { heroRef.classList.add("entra"); } });
    passo(2900, function(){
      if (heroAcoes) { heroAcoes.classList.add("entra"); }
      setTimeout(function(){
        if (MOTOR.aberturaMs === null) { MOTOR.aberturaMs = Math.round(performance.now() - t0); }
      }, 600);
    });
    passo(4000, function(){
      atores.forEach(function(el){ if (el) { el.classList.remove("coreo", "entra"); } });
    });
    /* ASSENTAR A ABERTURA: executa já todos os passos pendentes (na
       ordem), remove o overlay e mata as transições dos atores
       (classe .assentado) — o conteúdo aparece em estado final, sem
       espera e sem meio-termo. Usado pelo skip (clique/toque no
       overlay) e pelo desligar do botão durante a abertura. */
    assentarAbertura = function(){
      root.classList.add("assentado");
      passos.forEach(function(p){
        if (!p.feito) { p.feito = true; try { p.fn(); } catch(e) {} }
      });
      if (overlay && overlay.parentNode) { overlay.parentNode.removeChild(overlay); }
      if (MOTOR.aberturaMs === null) { MOTOR.aberturaMs = Math.round(performance.now() - t0); }
      fixarEstadoFinal();
    };
    if (overlay) {
      overlay.addEventListener("click", assentarAbertura);
      overlay.addEventListener("touchstart", assentarAbertura, {passive:true});
    }
    /* Rede de segurança: nada fica preso se algo falhar */
    setTimeout(function(){
      passos.forEach(function(p){ if (!p.feito) { p.feito = true; try { p.fn(); } catch(e) {} } });
      if (overlay && overlay.parentNode) { overlay.parentNode.removeChild(overlay); }
    }, 5200);
    tarefas.push({
      nome: "coreografia",
      ativa: function(){
        for (var i = 0; i < passos.length; i++) { if (!passos[i].feito) { return true; } }
        return false;
      },
      continua: true,
      passo: function(){
        var agora = performance.now() - t0;
        passos.forEach(function(p){
          if (!p.feito && agora >= p.t) { p.feito = true; p.fn(); }
        });
      }
    });

    /* ---------------- HERO: camadas, partículas, luz do cursor ---------------- */
    var hero = document.querySelector(".hero");
    var heroMidia = null, heroRays = null, heroVisivel = true;
    var luz = { el: null, alvoX: 0, alvoY: 0, curX: 0, curY: 0, dentro: false, assentou: true };
    var part = { pronto: false, ultimo: 0, ctx: null, cv: null, sprite: null, W: 0, H: 0, poeira: [], bokeh: [] };
    if (hero) {
      heroMidia = document.createElement("div");
      heroMidia.className = "hero-midia";
      heroMidia.setAttribute("aria-hidden", "true");
      heroMidia.innerHTML = '<div class="hero-foto"></div>';
      hero.insertBefore(heroMidia, hero.firstChild);

      var veu = document.createElement("div");
      veu.className = "hero-veu";
      veu.setAttribute("aria-hidden", "true");
      hero.appendChild(veu);

      heroRays = document.createElement("div");
      heroRays.className = "god-rays";
      heroRays.setAttribute("aria-hidden", "true");
      for (var i = 0; i < 5; i++) { heroRays.appendChild(document.createElement("i")); }
      hero.appendChild(heroRays);

      var canvas = document.createElement("canvas");
      canvas.className = "hero-particulas";
      canvas.setAttribute("aria-hidden", "true");
      hero.appendChild(canvas);
      montarParticulas(hero, canvas);
      montarLuzCursor(hero);
    }
    function montarLuzCursor(heroEl){
      if (!PONTEIRO_FINO) { return; }
      var el = document.createElement("div");
      el.className = "hero-luz";
      el.setAttribute("aria-hidden", "true");
      heroEl.appendChild(el);
      luz.el = el;
      var r = heroEl.getBoundingClientRect();
      luz.alvoX = luz.curX = r.width / 2;
      luz.alvoY = luz.curY = r.height * .38;
      heroEl.addEventListener("pointermove", function(e){
        var rc = heroEl.getBoundingClientRect();
        luz.alvoX = e.clientX - rc.left;
        luz.alvoY = e.clientY - rc.top;
        luz.dentro = true;
        luz.assentou = false;
        el.classList.add("ativa");
        agendar();
      }, {passive:true});
      heroEl.addEventListener("pointerleave", function(){
        luz.dentro = false;
        el.classList.remove("ativa");
      });
    }
    tarefas.push({
      nome: "luz-cursor",
      ativa: function(){ return !!luz.el && (luz.dentro || !luz.assentou); },
      continua: true,
      passo: function(){
        luz.curX += (luz.alvoX - luz.curX) * .055;
        luz.curY += (luz.alvoY - luz.curY) * .055;
        luz.el.style.setProperty("--cx", luz.curX.toFixed(1) + "px");
        luz.el.style.setProperty("--cy", luz.curY.toFixed(1) + "px");
        if (!luz.dentro &&
            Math.abs(luz.alvoX - luz.curX) < .6 && Math.abs(luz.alvoY - luz.curY) < .6) {
          luz.assentou = true;
        }
      }
    });
    function montarParticulas(heroEl, cv){
      var ctx = cv.getContext && cv.getContext("2d");
      if (!ctx) { return; }
      var N_POEIRA = MOBILE ? 18 : 50;
      var N_BOKEH  = MOBILE ? 6  : 20;
      MOTOR.particulas.poeira = N_POEIRA;
      MOTOR.particulas.bokeh = N_BOKEH;
      var sprite = document.createElement("canvas");
      sprite.width = sprite.height = 64;
      var sctx = sprite.getContext("2d");
      var grad = sctx.createRadialGradient(32, 32, 2, 32, 32, 32);
      grad.addColorStop(0, "rgba(255,224,150,.85)");
      grad.addColorStop(.45, "rgba(240,196,100,.32)");
      grad.addColorStop(1, "rgba(240,196,100,0)");
      sctx.fillStyle = grad;
      sctx.fillRect(0, 0, 64, 64);
      part.ctx = ctx; part.cv = cv; part.sprite = sprite;
      function dimensiona(){
        var r = heroEl.getBoundingClientRect();
        var dpr = Math.min(window.devicePixelRatio || 1, 2);
        part.W = r.width; part.H = r.height;
        cv.width = Math.max(1, Math.round(part.W * dpr));
        cv.height = Math.max(1, Math.round(part.H * dpr));
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      function novaPoeira(doInicio){
        return { x: Math.random() * part.W, y: doInicio ? Math.random() * part.H : part.H + 6,
          r: .7 + Math.random() * 1.7, s: .12 + Math.random() * .30,
          fase: Math.random() * Math.PI * 2, amp: 8 + Math.random() * 16, a: .13 + Math.random() * .30 };
      }
      function novoBokeh(doInicio){
        return { x: Math.random() * part.W, y: doInicio ? Math.random() * part.H : part.H + 30,
          d: 14 + Math.random() * 30, s: .07 + Math.random() * .16,
          fase: Math.random() * Math.PI * 2, amp: 14 + Math.random() * 22, a: .05 + Math.random() * .08 };
      }
      dimensiona();
      var j;
      for (j = 0; j < N_POEIRA; j++) { part.poeira.push(novaPoeira(true)); }
      for (j = 0; j < N_BOKEH; j++) { part.bokeh.push(novoBokeh(true)); }
      part.pronto = true;
      var esperaResize = null;
      window.addEventListener("resize", function(){
        clearTimeout(esperaResize);
        esperaResize = setTimeout(dimensiona, 200);
      }, {passive:true});
    }
    tarefas.push({
      nome: "particulas",
      ativa: function(){ return part.pronto && heroVisivel; },
      continua: true,
      passo: function(ts){
        if (ts - part.ultimo < 33) { return; } /* ~30fps: leve e sereno */
        part.ultimo = ts;
        var ctx = part.ctx, W = part.W, H = part.H;
        ctx.clearRect(0, 0, W, H);
        var j, p, x, cintila;
        for (j = 0; j < part.bokeh.length; j++) {
          p = part.bokeh[j];
          p.y -= p.s;
          p.fase += .005;
          if (p.y < -40) { part.bokeh[j] = { x: Math.random() * W, y: H + 30, d: p.d, s: p.s, fase: p.fase, amp: p.amp, a: p.a }; continue; }
          x = p.x + Math.sin(p.fase) * p.amp * .5;
          cintila = .75 + Math.sin(p.fase * 1.7) * .25;
          ctx.globalAlpha = Math.max(0, p.a * cintila);
          ctx.drawImage(part.sprite, x - p.d / 2, p.y - p.d / 2, p.d, p.d);
        }
        ctx.globalAlpha = 1;
        for (j = 0; j < part.poeira.length; j++) {
          p = part.poeira[j];
          p.y -= p.s;
          p.fase += .008;
          if (p.y < -8) { part.poeira[j] = { x: Math.random() * W, y: H + 6, r: p.r, s: p.s, fase: p.fase, amp: p.amp, a: p.a }; continue; }
          x = p.x + Math.sin(p.fase) * p.amp * .4;
          cintila = .72 + Math.sin(p.fase * 2.3) * .28;
          ctx.beginPath();
          ctx.arc(x, p.y, p.r, 0, 6.2832);
          ctx.fillStyle = "rgba(227,170,60," + (p.a * cintila).toFixed(3) + ")";
          ctx.fill();
        }
        MOTOR.quadrosParticulas++;
        MOTOR.particulasAtivas = part.poeira.length + part.bokeh.length;
      }
    });

    /* ---------------- God rays na Oração ---------------- */
    var secaoOracao = document.querySelector(".oracao");
    if (secaoOracao) {
      var raysOracao = document.createElement("div");
      raysOracao.className = "rays-secao";
      raysOracao.setAttribute("aria-hidden", "true");
      for (var r = 0; r < 5; r++) { raysOracao.appendChild(document.createElement("i")); }
      secaoOracao.insertBefore(raysOracao, secaoOracao.firstChild);
    }

    /* ---------------- Iluminação progressiva do versículo do dia ----------------
       Se o movimento for desligado no caminho, a iluminação assenta de
       uma vez (estado final estático), sem continuar o relógio. */
    var vdTexto = document.getElementById("vd-texto");
    var secaoVd = document.querySelector(".vdia");
    if (vdTexto && secaoVd) {
      var palavrasVd = Array.prototype.slice.call(vdTexto.querySelectorAll(".w-in"));
      if (palavrasVd.length) {
        var acenderTodas = function(){
          palavrasVd.forEach(function(sp){ sp.classList.add("aceso"); });
        };
        var iluminar = function(){
          if (!ligado) { acenderTodas(); return; }
          setTimeout(function(){
            if (!ligado) { acenderTodas(); return; }
            palavrasVd.forEach(function(sp, idx){
              setTimeout(function(){
                if (!ligado) { acenderTodas(); return; }
                sp.classList.add("aceso");
              }, idx * 130);
            });
          }, 1000);
        };
        if (!temIO) { iluminar(); }
        else {
          var ioVd = new IntersectionObserver(function(entradas){
            if (entradas[0].isIntersecting) { ioVd.disconnect(); iluminar(); }
          }, {threshold: .4});
          ioVd.observe(secaoVd);
        }
      }
    }

    /* ---------------- Scroll reveal com stagger + desfoque ---------------- */
    function marcarGrupo(seletorContainer, seletorFilhos){
      lista(seletorContainer).forEach(function(cont){
        var filhos = Array.prototype.slice.call(cont.querySelectorAll(seletorFilhos));
        filhos.forEach(function(filho, idx){
          filho.classList.add("fx-item");
          filho.style.setProperty("--d", idx);
        });
      });
    }
    marcarGrupo(".cartoes", ".cartao");
    marcarGrupo(".cartoes-cultos", ".culto");
    marcarGrupo(".instagram-diario .horarios", ".horario");
    marcarGrupo(".sobre .texto", "p");
    [".oracao .cartao-oracao", ".proximo-culto", ".sobre .citacao", ".culto .texto"].forEach(function(sel){
      lista(sel).forEach(function(el){ el.classList.add("fx-item"); el.style.setProperty("--d", 0); });
    });
    if (!temIO) {
      lista(".fx-item").forEach(function(el){ el.classList.add("fx-in"); });
    } else {
      var ioFx = new IntersectionObserver(function(entradas){
        entradas.forEach(function(e){
          if (!e.isIntersecting) { return; }
          var el = e.target;
          el.classList.add("fx-in");
          ioFx.unobserve(el);
          setTimeout(function(){
            el.classList.remove("fx-item", "fx-in");
            el.style.removeProperty("--d");
          }, 1900);
        });
      }, {threshold: .15, rootMargin: "0px 0px -6% 0px"});
      lista(".fx-item").forEach(function(el){ ioFx.observe(el); });
    }

    /* ---------------- Tilt sutil (via motor central) ---------------- */
    var filaTilt = [];
    if (PONTEIRO_FINO && window.matchMedia("(hover: hover)").matches) {
      lista(".cartao, .culto, .cartao-oracao").forEach(function(card){
        card.addEventListener("pointermove", function(e){
          var r = card.getBoundingClientRect();
          if (!r.width || !r.height) { return; }
          var dado = null;
          for (var i = 0; i < filaTilt.length; i++) { if (filaTilt[i].card === card) { dado = filaTilt[i]; break; } }
          if (!dado) { dado = { card: card }; filaTilt.push(dado); }
          dado.px = (e.clientX - r.left) / r.width;
          dado.py = (e.clientY - r.top) / r.height;
          agendar();
        }, {passive:true});
        card.addEventListener("pointerleave", function(){
          card.style.setProperty("--rx", "0deg");
          card.style.setProperty("--ry", "0deg");
          card.style.setProperty("--mx", "50%");
          card.style.setProperty("--my", "50%");
        });
      });
    }
    tarefas.push({
      nome: "tilt",
      ativa: function(){ return filaTilt.length > 0; },
      continua: false,
      passo: function(){
        filaTilt.forEach(function(d){
          d.card.style.setProperty("--ry", ((d.px - .5) * 6).toFixed(2) + "deg");
          d.card.style.setProperty("--rx", ((.5 - d.py) * 6).toFixed(2) + "deg");
          d.card.style.setProperty("--mx", (d.px * 100).toFixed(1) + "%");
          d.card.style.setProperty("--my", (d.py * 100).toFixed(1) + "%");
        });
        filaTilt.length = 0;
      }
    });

    /* ---------------- Varredura do logo do rodapé ----------------
       Checagem por retângulo (não por IO): o clip-path zera a área
       visível e o Chrome reportaria a imagem como fora da tela. */
    var imgRodape = document.querySelector("footer .logo-rodape");
    if (imgRodape) { imgRodape.classList.add("fx-img"); }
    function verificaImgRodape(){
      if (!imgRodape || imgRodape.classList.contains("fx-in")) { return; }
      var r = imgRodape.getBoundingClientRect();
      if (r.top < window.innerHeight * .88 && r.bottom > 0) { imgRodape.classList.add("fx-in"); }
    }

    /* ---------------- Fade de pouso das âncoras ---------------- */
    lista('a[href^="#"]').forEach(function(a){
      a.addEventListener("click", function(){
        var id = a.getAttribute("href");
        if (!id || id.length < 2) { return; }
        var alvo = document.querySelector(id);
        if (!alvo) { return; }
        setTimeout(function(){
          alvo.classList.remove("pouso");
          void alvo.offsetWidth;
          alvo.classList.add("pouso");
          alvo.addEventListener("animationend", function apaga(){
            alvo.classList.remove("pouso");
            alvo.removeEventListener("animationend", apaga);
          });
        }, 550);
      });
    });

    /* ---------------- Line draw: réguas + divisores ---------------- */
    lista(".regua").forEach(function(r){ r.classList.add("fx-linha"); });
    observar(lista(".regua"), "fx-in", .6);
    function criarDivisor(){
      var d = document.createElement("div");
      d.className = "divisor";
      d.setAttribute("aria-hidden", "true");
      d.innerHTML = '<svg viewBox="0 0 600 24" preserveAspectRatio="none" focusable="false">' +
        '<path pathLength="100" vector-effect="non-scaling-stroke" d="M0 12 H262"/>' +
        '<path pathLength="100" vector-effect="non-scaling-stroke" d="M338 12 H600"/>' +
        '<path class="divisor-cruz" pathLength="100" vector-effect="non-scaling-stroke" d="M300 4 V20"/>' +
        '<path class="divisor-cruz" pathLength="100" vector-effect="non-scaling-stroke" d="M293 9 H307"/>' +
        '</svg>';
      return d;
    }
    ["#palavra", "#cultos"].forEach(function(sel){
      var s = document.querySelector(sel);
      if (s && s.parentNode) { s.parentNode.insertBefore(criarDivisor(), s); }
    });
    observar(lista(".divisor"), "fx-in", .6);

    /* ---------------- Linha do tempo (#um-ano, também no celular) ---------------- */
    var contAno = document.querySelector("#um-ano .container");
    var fluxoTempo = null, nosTempo = [], blocosTempo = [];
    if (contAno) {
      var lt = document.createElement("div");
      lt.className = "linha-tempo";
      lt.setAttribute("aria-hidden", "true");
      lt.innerHTML = '<span class="lt-trilho"></span><span class="lt-fluxo"></span>';
      contAno.appendChild(lt);
      fluxoTempo = lt.querySelector(".lt-fluxo");
      blocosTempo = lista("#um-ano h2, #um-ano .texto p, #um-ano .citacao");
      blocosTempo.forEach(function(){
        var no = document.createElement("span");
        no.className = "lt-no";
        lt.appendChild(no);
        nosTempo.push(no);
      });
    }
    function posicionaNos(){
      if (!fluxoTempo) { return; }
      blocosTempo.forEach(function(bloco, idx){
        var no = nosTempo[idx];
        if (no) {
          var centro = bloco.offsetTop + bloco.offsetHeight / 2 - 10;
          no.style.top = centro + "px";
          no.setAttribute("data-topo", centro);
        }
      });
    }
    function atualizaTempo(){
      if (!fluxoTempo) { return; }
      var trilho = fluxoTempo.parentNode;
      var r = trilho.getBoundingClientRect();
      var progresso = Math.min(Math.max(window.innerHeight * .62 - r.top, 0), r.height);
      fluxoTempo.style.height = progresso + "px";
      nosTempo.forEach(function(no){
        var topo = parseFloat(no.getAttribute("data-topo") || "0");
        no.classList.toggle("fx-in", progresso >= topo);
      });
    }

    /* ---------------- Parallax extra em camadas opostas ---------------- */
    var extrasParallax = [];
    var marcaVerbo = document.querySelector(".verbo .marca");
    var tituloVerbo = document.querySelector(".verbo h3");
    if (marcaVerbo) { marcaVerbo.setAttribute("data-px", ".045"); extrasParallax.push(marcaVerbo); }
    if (tituloVerbo) { tituloVerbo.setAttribute("data-px", "-.035"); extrasParallax.push(tituloVerbo); }
    if (imgRodape) { imgRodape.setAttribute("data-px", ".05"); extrasParallax.push(imgRodape); }
    function atualizaParallaxExtra(){
      var vh = window.innerHeight;
      extrasParallax.forEach(function(el){
        var r = el.getBoundingClientRect();
        if (r.bottom < -90 || r.top > vh + 90) { return; }
        var centro = r.top + r.height / 2 - vh / 2;
        var f = parseFloat(el.getAttribute("data-px") || "0");
        var v = Math.max(-12, Math.min(12, -centro * f));
        el.style.setProperty("--py", v.toFixed(1) + "px");
      });
    }

    /* ---------------- Zonas: suspensão fora da tela ---------------- */
    function observarZona(el, chave, aoMudar){
      if (!el || !temIO) { return; }
      new IntersectionObserver(function(entradas){
        var v = entradas[0].isIntersecting;
        if (chave) { zonasEstado[chave] = v; }
        aoMudar(v);
      }, {threshold: 0}).observe(el);
    }
    observarZona(hero, "hero", function(v){
      heroVisivel = v;
      if (hero) { hero.classList.toggle("zona-off", !v); }
      if (v) { agendar(); }
    });
    [[".palavra", "palavra"], [".oracao", "oracao"], [".vdia", "vdia"]].forEach(function(par){
      var s = document.querySelector(par[0]);
      observarZona(s, par[1], function(v){ s.classList.toggle("zona-off", !v); });
    });
    var pcCard = document.querySelector(".proximo-culto");
    observarZona(pcCard, "proximoCulto", function(v){ pcCard.classList.toggle("zona-off", !v); });

    /* ---------------- Rolagem: UMA tarefa no motor central ---------------- */
    var cabecalho = document.querySelector("header");
    var rolagemPendente = true;
    function aplicaRolagem(){
      var y = window.scrollY || window.pageYOffset || 0;
      if (cabecalho) { cabecalho.classList.toggle("vidro", y > 40); }
      if (hero && heroMidia && y < hero.offsetHeight) {
        heroMidia.style.transform = "translate3d(0," + (y * .10).toFixed(1) + "px,0)";
        if (heroRays) { heroRays.style.translate = "0 " + (y * .22).toFixed(1) + "px"; }
      }
      var maximo = document.documentElement.scrollHeight - window.innerHeight;
      barraProgresso.style.transform = "scaleX(" + (maximo > 0 ? Math.min(1, y / maximo) : 0).toFixed(4) + ")";
      atualizaTempo();
      atualizaParallaxExtra();
      verificaImgRodape();
    }
    tarefas.push({
      nome: "rolagem",
      ativa: function(){ return rolagemPendente; },
      continua: false,
      passo: function(){ rolagemPendente = false; aplicaRolagem(); }
    });
    window.addEventListener("scroll", function(){
      rolagemPendente = true;
      agendar();
    }, {passive:true});
    window.addEventListener("resize", function(){
      posicionaNos();
      rolagemPendente = true;
      agendar();
    }, {passive:true});
    window.addEventListener("load", function(){
      posicionaNos();
      rolagemPendente = true;
      agendar();
    });
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function(){ posicionaNos(); });
    }
    posicionaNos();
    agendar();
  }
})();
