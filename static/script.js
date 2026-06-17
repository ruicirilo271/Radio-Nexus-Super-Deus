document.addEventListener("DOMContentLoaded", () => {
  const $ = (id) => document.getElementById(id);

  const autoBtn = $("autoBtn");
  const playBtn = $("playBtn");
  const dockPlayBtn = $("dockPlayBtn");
  const stopBtn = $("stopBtn");
  const muteBtn = $("muteBtn");
  const reloadBtn = $("reloadBtn");
  const volumeSlider = $("volumeSlider");
  const player = $("player");
  const progNome = $("progNome");
  const progDesc = $("progDesc");
  const progCategory = $("progCategory");
  const progSchedule = $("progSchedule");
  const progStreamType = $("progStreamType");
  const proximoTxt = $("proximoTxt");
  const remainingTime = $("remainingTime");
  const connectionState = $("connectionState");
  const nextBlock = $("nextBlock");
  const modeState = $("modeState");
  const datetime = $("datetime");
  const canvas = $("equalizer");
  const ctx = canvas.getContext("2d");
  const logContent = $("logContent");
  const toggleLogs = $("toggleLogs");
  const showLogsBtn = $("showLogsBtn");
  const weatherEl = $("weather");
  const playerStatus = $("playerStatus");
  const dockTitle = $("dockTitle");
  const dockSub = $("dockSub");
  const dockStatus = $("dockStatus");
  const dockClock = $("dockClock");
  const spectrumMode = $("spectrumMode");

  let autoMode = true;
  let intervalId = null;
  let countdownId = null;
  let audioCtx = null;
  let analyser = null;
  let source = null;
  let dataArray = null;
  let smoothArray = null;
  let hlsInstance = null;
  let ultimoPrograma = null;
  let currentStream = null;
  let currentEndDate = null;
  let userStarted = false;
  let drawing = false;
  let reconnectTimer = null;
  let spectrumRealFrames = 0;
  let liveStartTime = null;
  let fakeSeed = Math.random() * 999;
  let canvasRatio = 1;

  player.volume = 0.85;

  function setStatus(text, tipo = "info") {
    if (playerStatus) {
      playerStatus.textContent = text;
      playerStatus.dataset.tipo = tipo;
    }
    if (dockStatus) dockStatus.textContent = tipo === "ok" ? "ON AIR" : tipo === "warn" ? "A recuperar" : "Standby";
    if (connectionState) connectionState.textContent = tipo === "ok" ? "Ligado" : tipo === "warn" ? "Reconexão" : "Preparado";
  }

  function logMensagem(msg, tipo = "info") {
    if (!logContent) return;
    const agora = new Date().toLocaleTimeString("pt-PT", { hour12: false });
    const linha = document.createElement("div");
    linha.className = `log-line ${tipo}`;
    linha.textContent = `[${agora}] ${msg}`;
    logContent.prepend(linha);
    if (logContent.childElementCount > 40) logContent.lastChild.remove();
  }

  function atualizarDataHora() {
    const agora = new Date();
    const dias = ["Domingo", "Segunda-feira", "Terça-feira", "Quarta-feira", "Quinta-feira", "Sexta-feira", "Sábado"];
    if (datetime) {
      datetime.textContent = `${dias[agora.getDay()]}, ${agora.toLocaleDateString("pt-PT", { day: "2-digit", month: "long", year: "numeric" })} — ${agora.toLocaleTimeString("pt-PT", { hour12: false })}`;
    }
    if (dockClock) {
      if (liveStartTime && !player.paused) {
        const seconds = Math.max(0, Math.floor((Date.now() - liveStartTime) / 1000));
        dockClock.textContent = `Ao vivo há ${formatDuration(seconds)}`;
      } else {
        dockClock.textContent = agora.toLocaleTimeString("pt-PT", { hour12: false });
      }
    }
  }

  function formatDuration(totalSeconds) {
    const h = Math.floor(totalSeconds / 3600);
    const m = Math.floor((totalSeconds % 3600) / 60);
    const s = totalSeconds % 60;
    if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m`;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  setInterval(atualizarDataHora, 1000);
  atualizarDataHora();

  async function atualizarTempo() {
    if (!weatherEl) return;
    try {
      const resp = await fetch("https://api.open-meteo.com/v1/forecast?latitude=38.72&longitude=-9.14&current=temperature_2m,weather_code,is_day&timezone=Europe/Lisbon", { cache: "no-store" });
      if (!resp.ok) throw new Error("Tempo indisponível");
      const data = await resp.json();
      const temp = data.current?.temperature_2m;
      const codigo = data.current?.weather_code;
      const isDay = data.current?.is_day;
      if (temp === undefined || codigo === undefined) return;

      let icone = "☀️";
      if ([0, 1].includes(codigo)) icone = isDay ? "☀️" : "🌙";
      else if ([2, 3].includes(codigo)) icone = isDay ? "🌤️" : "☁️";
      else if ([45, 48].includes(codigo)) icone = "🌫️";
      else if ([51, 53, 55, 56, 57, 80, 81, 82].includes(codigo)) icone = "🌦️";
      else if ([61, 63, 65, 66, 67].includes(codigo)) icone = "🌧️";
      else if ([71, 73, 75, 77].includes(codigo)) icone = "❄️";
      else if ([95, 96, 99].includes(codigo)) icone = "⛈️";

      weatherEl.textContent = `${icone} Lisboa • ${Number(temp).toFixed(1)} °C`;
    } catch (err) {
      weatherEl.textContent = "🌤️ Lisboa • — °C";
    }
  }

  atualizarTempo();
  setInterval(atualizarTempo, 15 * 60 * 1000);

  function resizeCanvas() {
    const wrap = canvas.parentElement;
    const rect = wrap.getBoundingClientRect();
    canvasRatio = window.devicePixelRatio || 1;
    const cssWidth = Math.max(320, rect.width || window.innerWidth * 0.9);
    const cssHeight = Math.max(180, Math.min(260, window.innerHeight * 0.28));

    canvas.style.width = `${cssWidth}px`;
    canvas.style.height = `${cssHeight}px`;
    canvas.width = Math.floor(cssWidth * canvasRatio);
    canvas.height = Math.floor(cssHeight * canvasRatio);
    ctx.setTransform(canvasRatio, 0, 0, canvasRatio, 0, 0);
  }

  function roundedRect(context, x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, height / 2);
    context.beginPath();
    context.moveTo(x + r, y);
    context.lineTo(x + width - r, y);
    context.quadraticCurveTo(x + width, y, x + width, y + r);
    context.lineTo(x + width, y + height - r);
    context.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
    context.lineTo(x + r, y + height);
    context.quadraticCurveTo(x, y + height, x, y + height - r);
    context.lineTo(x, y + r);
    context.quadraticCurveTo(x, y, x + r, y);
    context.closePath();
  }

  window.addEventListener("resize", resizeCanvas);
  resizeCanvas();

  function getSpectrumValues(bars) {
    let realAudio = false;
    let values = [];

    if (analyser && dataArray) {
      analyser.getByteFrequencyData(dataArray);
      const step = Math.max(1, Math.floor(dataArray.length / bars));
      let sum = 0;

      for (let i = 0; i < bars; i++) {
        const groupStart = Math.min(dataArray.length - 1, i * step);
        let max = 0;
        for (let j = 0; j < step; j++) max = Math.max(max, dataArray[Math.min(dataArray.length - 1, groupStart + j)] || 0);
        sum += max;
        values.push(max);
      }

      realAudio = sum > bars * 2.4;
      if (realAudio) spectrumRealFrames += 1;
    }

    const playing = !player.paused && !player.ended && userStarted;
    if (!realAudio) {
      const t = performance.now() / (playing ? 360 : 820);
      values = Array.from({ length: bars }, (_, i) => {
        const wave1 = Math.abs(Math.sin(t + fakeSeed + i * 0.19));
        const wave2 = Math.abs(Math.cos(t * 0.72 + i * 0.11));
        const wave3 = Math.abs(Math.sin(t * 1.42 + i * 0.047));
        const base = playing ? 38 : 10;
        const power = playing ? 154 : 38;
        return base + wave1 * power * 0.58 + wave2 * power * 0.28 + wave3 * power * 0.18;
      });
    }

    if (spectrumMode) {
      spectrumMode.textContent = realAudio || spectrumRealFrames > 8 ? "Áudio real / Web Audio" : "Modo Visual Super Deus";
    }

    return values;
  }

  function drawSpectrum() {
    if (drawing) return;
    drawing = true;

    function draw() {
      requestAnimationFrame(draw);
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      const bars = Math.max(42, Math.min(96, Math.floor(width / 10)));
      const gap = Math.max(2, Math.floor(width / 260));
      const barWidth = Math.max(4, (width - gap * (bars - 1)) / bars);
      const values = getSpectrumValues(bars);

      if (!smoothArray || smoothArray.length !== bars) smoothArray = new Float32Array(bars);

      ctx.clearRect(0, 0, width, height);

      const bg = ctx.createLinearGradient(0, 0, width, height);
      bg.addColorStop(0, "rgba(40, 244, 255, 0.06)");
      bg.addColorStop(0.5, "rgba(141, 92, 255, 0.07)");
      bg.addColorStop(1, "rgba(255, 214, 107, 0.05)");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      ctx.save();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.05)";
      ctx.lineWidth = 1;
      for (let y = 22; y < height; y += 28) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }
      ctx.restore();

      const gradient = ctx.createLinearGradient(0, 0, width, height);
      gradient.addColorStop(0, "rgba(40, 244, 255, 0.98)");
      gradient.addColorStop(0.42, "rgba(92, 123, 255, 0.98)");
      gradient.addColorStop(0.72, "rgba(178, 105, 255, 0.98)");
      gradient.addColorStop(1, "rgba(255, 214, 107, 0.98)");

      const mirrorGradient = ctx.createLinearGradient(0, height * 0.45, 0, height);
      mirrorGradient.addColorStop(0, "rgba(40, 244, 255, 0.20)");
      mirrorGradient.addColorStop(1, "rgba(40, 244, 255, 0)");

      ctx.save();
      ctx.shadowBlur = !player.paused ? 24 : 10;
      ctx.shadowColor = "rgba(40, 244, 255, 0.58)";

      for (let i = 0; i < bars; i++) {
        smoothArray[i] += (values[i] - smoothArray[i]) * 0.16;
        const raw = Math.min(255, Math.max(4, smoothArray[i]));
        const pulse = !player.paused ? 1 : 0.55;
        const barHeight = Math.max(7, (raw / 255) * (height - 42) * pulse);
        const x = i * (barWidth + gap);
        const y = height - 22 - barHeight;
        const radius = Math.min(13, barWidth * 0.55);

        ctx.fillStyle = gradient;
        roundedRect(ctx, x, y, barWidth, barHeight, radius);
        ctx.fill();

        ctx.fillStyle = mirrorGradient;
        roundedRect(ctx, x, height - 20, barWidth, Math.min(44, barHeight * 0.34), radius);
        ctx.fill();
      }
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = "rgba(255, 214, 107, 0.78)";
      ctx.shadowColor = "rgba(255, 214, 107, 0.5)";
      ctx.shadowBlur = 14;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < bars; i++) {
        const raw = Math.min(255, Math.max(4, smoothArray[i] || 0));
        const x = i * (barWidth + gap) + barWidth / 2;
        const y = height - 22 - Math.max(7, (raw / 255) * (height - 42) * 0.65);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();
    }

    draw();
  }

  function iniciarAudioContext() {
    try {
      if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 512;
        analyser.smoothingTimeConstant = 0.72;

        if (!source) {
          source = audioCtx.createMediaElementSource(player);
          source.connect(analyser);
          analyser.connect(audioCtx.destination);
        }
        dataArray = new Uint8Array(analyser.frequencyBinCount);
        logMensagem("🎚️ Web Audio iniciado para o spectrum.", "ok");
      }

      if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
    } catch (err) {
      analyser = null;
      dataArray = null;
      if (spectrumMode) spectrumMode.textContent = "Modo Visual Super Deus";
      logMensagem("ℹ️ O stream bloqueou análise real. Spectrum visual ativado.", "warn");
    }

    drawSpectrum();
  }

  function isHlsUrl(url) {
    return /\.m3u8(\?|$)/i.test(url || "");
  }

  function limparHls() {
    if (hlsInstance) {
      hlsInstance.destroy();
      hlsInstance = null;
    }
  }

  function limparReconexao() {
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  }

  function updatePlayButtons(playing) {
    if (playBtn) playBtn.textContent = playing ? "⏸ Rádio Ligada" : "▶ Ligar Rádio";
    if (dockPlayBtn) dockPlayBtn.textContent = playing ? "⏸" : "▶";
    document.body.classList.toggle("radio-playing", playing);
  }

  async function playAtual() {
    if (!currentStream) return;
    userStarted = true;
    iniciarAudioContext();

    try {
      player.muted = false;
      await player.play();
      if (!liveStartTime) liveStartTime = Date.now();
      updatePlayButtons(true);
      setStatus("Emissão ligada em direto. Player Super Deus ativo.", "ok");
      logMensagem("✅ Player ligado com sucesso.", "ok");
    } catch (err) {
      updatePlayButtons(false);
      setStatus("O browser bloqueou o autoplay. Clica novamente em “Ligar Rádio”.", "warn");
      logMensagem("⚠️ O browser bloqueou o autoplay. Precisa de clique do utilizador.", "warn");
    }
  }

  function pauseAtual() {
    player.pause();
    updatePlayButtons(false);
    setStatus("Emissão em pausa no player.", "info");
  }

  function stopAtual() {
    limparReconexao();
    player.pause();
    try { player.currentTime = 0; } catch (err) {}
    liveStartTime = null;
    updatePlayButtons(false);
    setStatus("Player parado. Clica em ligar para retomar a emissão.", "info");
    logMensagem("■ Player parado pelo utilizador.", "info");
  }

  function configurarHls(url) {
    limparHls();

    if (window.Hls && Hls.isSupported()) {
      hlsInstance = new Hls({
        enableWorker: true,
        lowLatencyMode: true,
        liveSyncDurationCount: 3,
        backBufferLength: 45,
        manifestLoadingMaxRetry: 5,
        levelLoadingMaxRetry: 5,
        fragLoadingMaxRetry: 5,
      });

      hlsInstance.loadSource(url);
      hlsInstance.attachMedia(player);

      hlsInstance.on(Hls.Events.MANIFEST_PARSED, () => {
        logMensagem("📶 Stream HLS carregado.", "ok");
        if (userStarted) playAtual();
      });

      hlsInstance.on(Hls.Events.ERROR, (_, data) => {
        if (!data?.fatal) return;
        logMensagem("⚠️ Falha HLS detetada. A recuperar stream…", "warn");

        if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
          hlsInstance.startLoad();
        } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          hlsInstance.recoverMediaError();
        } else {
          agendarReconexao(true);
        }
      });
    } else if (player.canPlayType("application/vnd.apple.mpegurl")) {
      player.src = url;
      player.load();
      if (userStarted) playAtual();
    } else {
      setStatus("Este browser não suporta HLS para este stream.", "warn");
      logMensagem("❌ HLS não suportado neste browser.", "warn");
    }
  }

  function tocarStream(stream, tentarTocar = false) {
    if (!stream?.url) return;
    limparReconexao();
    currentStream = stream;
    currentEndDate = stream.termina_em ? new Date(stream.termina_em) : null;

    progNome.textContent = stream.nome || "Rádio Nexus";
    progDesc.textContent = stream.descricao || "Emissão em direto.";
    progCategory.textContent = `Categoria: ${stream.categoria || "Direto"}`;
    progSchedule.textContent = `Horário: ${stream.inicio_txt || "—"} → ${stream.fim_txt || "—"}`;
    progStreamType.textContent = `Stream: ${stream.tipo_stream || "Direto"}`;
    dockTitle.textContent = stream.nome || "Rádio Nexus";
    dockSub.textContent = `${stream.categoria || "Direto"} • ${stream.tipo_stream || "Stream"}`;

    logMensagem(`▶ ${stream.nome}`, "atual");
    logMensagem(`📻 ${stream.descricao || "Emissão em direto."}`);
    logMensagem(`🎚️ Tipo de stream: ${stream.tipo_stream || "Direto"}`);

    try {
      if (isHlsUrl(stream.url)) {
        configurarHls(stream.url);
      } else {
        limparHls();
        if (player.src !== stream.url) {
          player.src = stream.url;
          player.load();
        }
        if (tentarTocar || userStarted) playAtual();
      }
      setStatus("Stream preparado. Clica em “Ligar Rádio” se não começar automaticamente.", "info");
      atualizarCountdown();
    } catch (err) {
      setStatus("Erro ao preparar o stream. A tentar recuperar…", "warn");
      logMensagem("⚠️ Erro ao preparar stream. Nova tentativa em 5 segundos.", "warn");
      reconnectTimer = setTimeout(() => tocarStream(stream, userStarted), 5000);
    }
  }

  function atualizarCountdown() {
    if (!currentEndDate || Number.isNaN(currentEndDate.getTime())) {
      if (remainingTime) remainingTime.textContent = "—";
      return;
    }
    const diff = Math.max(0, Math.floor((currentEndDate.getTime() - Date.now()) / 1000));
    const mins = Math.floor(diff / 60);
    const hours = Math.floor(mins / 60);
    const restMin = mins % 60;
    if (remainingTime) remainingTime.textContent = hours > 0 ? `${hours}h ${String(restMin).padStart(2, "0")}m` : `${restMin} min`;
  }

  countdownId = setInterval(atualizarCountdown, 1000);

  async function atualizarPrograma(tentarTocar = false) {
    if (!autoMode) return;

    try {
      const res = await fetch(`/programa_atual?t=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) throw new Error("Falha ao obter programação");

      const data = await res.json();
      const atual = data.atual;
      const proximo = data.proximo;

      if (ultimoPrograma !== atual.nome) {
        ultimoPrograma = atual.nome;
        tocarStream(atual, tentarTocar || userStarted);
      } else {
        currentEndDate = atual.termina_em ? new Date(atual.termina_em) : currentEndDate;
      }

      if (proximo) {
        const nextText = `${proximo.nome} • ${proximo.inicio_txt || String(proximo.inicio).padStart(2, "0") + ":00"}`;
        proximoTxt.textContent = `🕒 A seguir: ${nextText}`;
        if (nextBlock) nextBlock.textContent = nextText;
      }
      atualizarCountdown();
    } catch (err) {
      setStatus("Não consegui atualizar a programação. Vou tentar novamente.", "warn");
      logMensagem("❌ Erro ao atualizar programação.", "warn");
    }
  }

  function agendarReconexao(force = false) {
    if (!userStarted && !force) return;
    if (reconnectTimer) return;

    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      if (currentStream && !document.hidden) {
        logMensagem("🔁 Reconexão automática do player.", "warn");
        tocarStream(currentStream, true);
      }
    }, 4500);
  }

  async function togglePlay() {
    if (!currentStream) await atualizarPrograma(true);
    if (!player.paused) {
      pauseAtual();
    } else {
      userStarted = true;
      await atualizarPrograma(true);
      await playAtual();
    }
  }

  playBtn.addEventListener("click", togglePlay);
  dockPlayBtn.addEventListener("click", togglePlay);
  stopBtn.addEventListener("click", stopAtual);

  reloadBtn.addEventListener("click", async () => {
    if (currentStream) {
      logMensagem("🔁 Stream recarregado manualmente.", "info");
      tocarStream(currentStream, userStarted);
    } else {
      await atualizarPrograma(userStarted);
    }
  });

  autoBtn.addEventListener("click", async () => {
    autoMode = !autoMode;
    autoBtn.classList.toggle("active", autoMode);
    autoBtn.innerHTML = autoMode ? '<span class="led"></span>Modo Automático' : '<span class="led off"></span>Modo Manual';
    if (modeState) modeState.textContent = autoMode ? "Automático" : "Manual";
    logMensagem(autoMode ? "🔄 Modo Automático ativado." : "⏸ Modo Manual ativado.", "info");
    if (autoMode) await atualizarPrograma(userStarted);
  });

  muteBtn.addEventListener("click", () => {
    player.muted = !player.muted;
    muteBtn.textContent = player.muted ? "🔇" : "🔊";
    logMensagem(player.muted ? "🔇 Som silenciado." : "🔊 Som ativado.", "info");
  });

  volumeSlider.addEventListener("input", () => {
    player.volume = Math.max(0, Math.min(1, Number(volumeSlider.value) / 100));
    if (player.volume > 0 && player.muted) {
      player.muted = false;
      muteBtn.textContent = "🔊";
    }
  });

  player.addEventListener("playing", () => {
    if (!liveStartTime) liveStartTime = Date.now();
    updatePlayButtons(true);
    setStatus("Emissão ligada em direto.", "ok");
    limparReconexao();
  });

  player.addEventListener("pause", () => {
    updatePlayButtons(false);
    if (!player.ended) setStatus("Player em pausa.", "info");
  });

  player.addEventListener("stalled", () => agendarReconexao());
  player.addEventListener("waiting", () => agendarReconexao());
  player.addEventListener("error", () => {
    logMensagem("⚠️ Erro no elemento áudio. A tentar reconectar…", "warn");
    agendarReconexao(true);
  });

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && userStarted && player.paused) playAtual();
  });

  if (toggleLogs) {
    toggleLogs.addEventListener("click", () => {
      const painel = $("logPanel");
      painel.classList.add("hidden");
      showLogsBtn.style.display = "inline-flex";
    });
  }

  if (showLogsBtn) {
    showLogsBtn.addEventListener("click", () => {
      const painel = $("logPanel");
      painel.classList.remove("hidden");
      showLogsBtn.style.display = "none";
    });
  }

  async function iniciarRadio() {
    drawSpectrum();
    setStatus("Rádio pronta. Clica em ligar para iniciar o stream.", "info");
    logMensagem("🚀 Rádio Nexus inicializada em modo Super Deus.", "ok");
    await atualizarPrograma(false);
    intervalId = setInterval(() => atualizarPrograma(false), 60 * 1000);
  }

  iniciarRadio();
});
