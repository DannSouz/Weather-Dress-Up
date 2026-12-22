/**
 * app.js
 * Orquestração automática da Janela de Clima & Sugestor de Look.
 * - Localização automática (Geolocation API -> IP -> Manaus, AM)
 * - Atualização do clima real (Open-Meteo) e rotação de dicas a cada 30 minutos
 * - Tema Light Pastel / Dark Coquette automático com botão discreto ☾ para alternar manualmente
 * - Integração nativa com Wallpaper Engine (window.wallpaperPropertyListener + pausa)
 */
(function () {
  const SETTINGS_KEY = "weather_dressup_settings_v2";
  const TIP_ROTATE_MS = 30 * 60 * 1000; // 30 minutos
  const MAX_RETRY_ATTEMPTS = 5;
  const RETRY_BASE_MS = 60 * 1000;
  const RETRY_MAX_MS = 30 * 60 * 1000;

  const state = {
    cityOverride: "", // Vazio = detecção automática; preenchido apenas se definido no Wallpaper Engine
    soturnoMode: "auto", // "auto" (Noite/Tempestade) | "on" (Dark Coquette manual) | "off" (Claro manual)
    refreshMinutes: 30,
    position: "center",
    widgetScale: 100,
    showClock: true,
    showControls: true,
    paused: false,
    lastWeather: null,
    lastFetchAt: 0,
  };

  // Referências DOM
  const els = {
    cityVibeLabel: document.getElementById("cityVibeLabel"),
    titleIcon: document.getElementById("titleIcon"),
    clockPill: document.getElementById("clockPill"),
    clockTime: document.getElementById("clockTime"),
    clockDate: document.getElementById("clockDate"),
    soturnoQuickBtn: document.getElementById("soturnoQuickBtn"),
    refreshBtn: document.getElementById("refreshBtn"),

    tempMain: document.getElementById("tempMain"),
    conditionText: document.getElementById("conditionText"),
    minMaxText: document.getElementById("minMaxText"),
    feelsLikeVal: document.getElementById("feelsLikeVal"),
    rainChanceVal: document.getElementById("rainChanceVal"),
    humidityVal: document.getElementById("humidityVal"),
    windVal: document.getElementById("windVal"),
    lastUpdateText: document.getElementById("lastUpdateText"),
    tipsList: document.getElementById("tipsList"),

    outfitMood: document.getElementById("outfitMood"),
    scrapBadgeText: document.getElementById("scrapBadgeText"),
    dollChibiImg: document.getElementById("dollChibiImg"),
    rainCanvas: document.getElementById("rainCanvas"),
  };

  // Pré-carrega bonequinhas chibi e molduras vazadas (clara e escura)
  [
    "assets/dolls/doll_ac_rain.png",
    "assets/dolls/doll_sunny.png",
    "assets/dolls/doll_raincoat.png",
    "assets/dolls/doll_cool.png",
    "assets/dolls/doll_casual.png",
    "assets/windows/frame_light.png",
    "assets/windows/frame_dark.png",
  ].forEach((src) => {
    const img = new Image();
    img.src = src;
  });

  let currentDollSrc = "assets/dolls/doll_ac_rain.png";
  const rainEngine = window.RainCanvas.createRainEngine(els.rainCanvas);

  let clockTimer = null;
  let refreshTimer = null;
  let tipRotateTimer = null;
  let inFlight = null;
  let retryTimer = null;
  let retryAttempt = 0;
  let lastWindDuration = "";
  let currentTipSignature = "";
  let tornDown = false;

  let currentTipPool = [];
  let currentTipIcons = {};
  let currentTipIndex = -1;

  function setText(el, value) {
    const v = String(value);
    if (el && el.textContent !== v) el.textContent = v;
  }

  /* ==================== PERSISTÊNCIA LOCAL ==================== */

  function loadLocalSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (saved.soturnoMode === "auto" || saved.soturnoMode === "on" || saved.soturnoMode === "off") {
        state.soturnoMode = saved.soturnoMode;
      }
    } catch (_) {}
  }

  function saveLocalSettings() {
    try {
      localStorage.setItem(
        SETTINGS_KEY,
        JSON.stringify({
          soturnoMode: state.soturnoMode,
        })
      );
    } catch (_) {}
  }

  /* ==================== RELÓGIO SINCRONIZADO (COM PAUSA) ==================== */

  function updateClock() {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    setText(els.clockTime, `${hh}:${mm}`);

    const weekday = now.toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "");
    const dayMonth = now.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }).replace(".", "");
    setText(els.clockDate, `${weekday}, ${dayMonth}`);
  }

  function scheduleNextClockTick() {
    if (clockTimer) clearTimeout(clockTimer);
    if (state.paused) return;
    const now = new Date();
    const msToNextMinute = (60 - now.getSeconds()) * 1000 - now.getMilliseconds() + 60;
    clockTimer = setTimeout(() => {
      updateClock();
      scheduleNextClockTick();
    }, Math.max(250, msToNextMinute));
  }

  /* ==================== LAYOUT & CABEÇALHO ==================== */

  function applyLayoutSettings() {
    document.body.classList.remove("pos-center", "pos-left", "pos-right");
    document.body.classList.add(`pos-${state.position}`);

    const scaleValue = Math.max(0.7, Math.min(1.3, (state.widgetScale || 100) / 100));
    document.documentElement.style.setProperty("--widget-scale", String(scaleValue));

    els.clockPill.classList.toggle("is-hidden", !state.showClock);
    els.soturnoQuickBtn.classList.toggle("is-hidden", !state.showControls);
    els.refreshBtn.classList.toggle("is-hidden", !state.showControls);
  }

  /* ==================== RENDERIZAÇÃO DE CLIMA & LOOK ==================== */

  const THEME_CLASSES = [
    "theme-sunny",
    "theme-partly_cloudy",
    "theme-cloudy",
    "theme-rain",
    "theme-storm",
    "theme-windy",
    "theme-cool",
    "theme-sunset",
  ];

  function updateSoturnoButtonState(isSoturno) {
    els.soturnoQuickBtn.classList.toggle("is-active", isSoturno);
    els.soturnoQuickBtn.setAttribute("aria-pressed", String(isSoturno));

    if (state.soturnoMode === "on") {
      els.soturnoQuickBtn.title = "Dark Coquette ativo (manual) · clique para voltar ao automático";
    } else if (state.soturnoMode === "off") {
      els.soturnoQuickBtn.title = "Pastel claro ativo (manual) · clique para voltar ao automático";
    } else {
      els.soturnoQuickBtn.title = isSoturno
        ? "Tema automático (Dark Coquette) · clique para alternar"
        : "Tema automático (Pastel) · clique para forçar Dark Coquette";
    }
  }

  function computeIsSoturno(weather) {
    if (state.soturnoMode === "on") return true;
    if (state.soturnoMode === "off") return false;
    return weather ? !weather.isDay || weather.scene === "storm" : false;
  }

  function applySoturnoTheme() {
    const weather = state.lastWeather;
    const isSoturno = computeIsSoturno(weather);
    document.body.classList.toggle("is-soturno", isSoturno);
    updateSoturnoButtonState(isSoturno);
    if (weather) {
      const useBokeh = isSoturno || !weather.isDay || weather.scene === "storm";
      rainEngine.setWeather(weather.rainLevel, weather.windSpeed, useBokeh);
    }
  }

  function renderWeather(weather, options) {
    state.lastWeather = weather;

    // 1. Tema do céu e mood Dark Coquette (sincroniza classes sem repaints desnecessários)
    const managed = [...THEME_CLASSES, "is-night", "has-wind", "is-soturno"];
    const sceneClass = THEME_CLASSES.includes(`theme-${weather.scene}`)
      ? `theme-${weather.scene}`
      : "theme-sunny";
    const desired = new Set([sceneClass]);
    if (!weather.isDay) {
      desired.add("is-night");
    }
    if (weather.windSpeed >= 20 || weather.scene === "windy" || weather.scene === "storm") {
      desired.add("has-wind");
    }

    const isSoturno = computeIsSoturno(weather);
    if (isSoturno) {
      desired.add("is-soturno");
    }
    managed.forEach((cls) => document.body.classList.toggle(cls, desired.has(cls)));
    updateSoturnoButtonState(isSoturno);

    // 2. Velocidade das nuvens externas conforme o vento real (só atualiza se mudou)
    const windClamped = Math.max(6, Math.min(40, weather.windSpeed || 10));
    const cloudSeconds = Math.round(42 - windClamped * 0.72);
    const nextDuration = `${Math.max(11, cloudSeconds)}s`;
    if (nextDuration !== lastWindDuration) {
      lastWindDuration = nextDuration;
      document.documentElement.style.setProperty("--wind-duration", nextDuration);
    }

    // 3. Chuva e bokeh urbano no canvas
    const useBokeh = isSoturno || !weather.isDay || weather.scene === "storm";
    rainEngine.setWeather(weather.rainLevel, weather.windSpeed, useBokeh);

    // 4. Regras de Look, dicas práticas e micro-história
    const plan = window.DressUpRules.evaluateWeather(weather);

    setText(els.cityVibeLabel, plan.cityVibe);
    setText(els.titleIcon, weather.icon || "☀");

    setText(els.tempMain, `${weather.temp}°C`);
    setText(els.conditionText, weather.condition);
    setText(els.minMaxText, `Mín ${weather.minTemp}°C · Máx ${weather.maxTemp}°C`);

    setText(els.feelsLikeVal, `${weather.feelsLike}°C`);
    setText(els.rainChanceVal, `${weather.rainChance}%`);
    setText(els.humidityVal, `${weather.humidity}%`);
    setText(els.windVal, `${weather.windSpeed} km/h`);

    if (weather.notice) {
      setText(els.lastUpdateText, weather.notice);
    } else {
      const updated = new Date(weather.updatedAt || Date.now());
      const hh = String(updated.getHours()).padStart(2, "0");
      const mm = String(updated.getMinutes()).padStart(2, "0");
      setText(els.lastUpdateText, `Atualizado ${hh}:${mm}`);
    }

    // Evita sortear outra dica quando o usuário apenas alterna o tema ☾
    if (!options?.preserveTip) {
      renderTips(plan.tips, plan.icons);
    }
    renderDressUp(plan);
  }

  /* ==================== DICAS PRÁTICAS (1 POR VEZ · TROCA A CADA 30 MIN) ==================== */

  function pickRandomTipIndex(poolLength, excludeIndex) {
    if (poolLength <= 1) return 0;
    let next = Math.floor(Math.random() * poolLength);
    if (next === excludeIndex) {
      next = (next + 1 + Math.floor(Math.random() * (poolLength - 1))) % poolLength;
    }
    return next;
  }

  const SVG_NS = "http://www.w3.org/2000/svg";
  const VALID_POSITIONS = ["center", "left", "right"];
  const VALID_SOTURNO_MODES = ["auto", "on", "off"];

  function buildSvgIcon(shapes) {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 16 16");
    if (!Array.isArray(shapes)) return svg;
    for (const entry of shapes) {
      if (!Array.isArray(entry) || entry.length < 2) continue;
      const [tag, attrs] = entry;
      if (tag !== "path" && tag !== "circle" && tag !== "rect") continue;
      const node = document.createElementNS(SVG_NS, tag);
      for (const [attr, val] of Object.entries(attrs || {})) {
        node.setAttribute(attr, String(val));
      }
      svg.appendChild(node);
    }
    return svg;
  }

  function buildTipNode(tip, iconShapes) {
    const li = document.createElement("li");
    li.className = "tip-item";

    const iconSpan = document.createElement("span");
    iconSpan.className = "tip-icon";
    iconSpan.setAttribute("aria-hidden", "true");
    iconSpan.appendChild(buildSvgIcon(iconShapes));

    const textSpan = document.createElement("span");
    textSpan.className = "tip-text";

    if (tip.title) {
      const strong = document.createElement("strong");
      strong.textContent = tip.title;
      textSpan.appendChild(strong);
      textSpan.appendChild(document.createTextNode(" " + (tip.body || "")));
    } else {
      textSpan.textContent = tip.body || "";
    }

    li.appendChild(iconSpan);
    li.appendChild(textSpan);
    return li;
  }

  function showTipAt(index, animate) {
    if (!currentTipPool.length) return;
    const tip = currentTipPool[index] || currentTipPool[0];
    currentTipIndex = index;

    const iconShapes = Object.prototype.hasOwnProperty.call(currentTipIcons, tip.icon)
      ? currentTipIcons[tip.icon]
      : currentTipIcons.sparkle || [];
    const existing = els.tipsList.querySelector(".tip-item");

    const applyContent = () => {
      els.tipsList.textContent = "";
      els.tipsList.appendChild(buildTipNode(tip, iconShapes));
    };

    if (animate && existing) {
      existing.classList.add("is-fading");
      setTimeout(applyContent, 220);
    } else {
      applyContent();
    }
  }

  function renderTips(tips, icons) {
    const pool = Array.isArray(tips) ? tips : [];
    const signature = pool.map((t) => `${t.icon}|${t.title}|${t.body}`).join("§");
    currentTipIcons = icons || {};
    if (signature === currentTipSignature && currentTipPool.length) return;

    currentTipSignature = signature;
    currentTipPool = pool;
    if (tipRotateTimer) clearInterval(tipRotateTimer);

    const initialIndex = pickRandomTipIndex(currentTipPool.length, -1);
    showTipAt(initialIndex, false);

    if (currentTipPool.length > 1) {
      tipRotateTimer = setInterval(() => {
        if (state.paused) return;
        const nextIdx = pickRandomTipIndex(currentTipPool.length, currentTipIndex);
        showTipAt(nextIdx, true);
      }, TIP_ROTATE_MS);
    }
  }

  function renderDressUp(plan) {
    setText(els.outfitMood, plan.mood);
    setText(els.scrapBadgeText, plan.scrapBadge);

    if (els.dollChibiImg && plan.dollImage && plan.dollImage !== currentDollSrc) {
      currentDollSrc = plan.dollImage;
      els.dollChibiImg.classList.add("is-swapping");
      setTimeout(() => {
        els.dollChibiImg.src = plan.dollImage;
        els.dollChibiImg.classList.remove("is-swapping");
      }, 150);
    }
  }

  /* ==================== ATUALIZAÇÃO AUTOMÁTICA (30 MIN) & BACKOFF ==================== */

  function setRefreshBusy(busy) {
    els.refreshBtn.classList.toggle("is-spinning", busy);
    els.refreshBtn.setAttribute("aria-busy", String(busy));
    els.refreshBtn.disabled = busy;
  }

  function clearRetry() {
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
  }

  function scheduleRetry() {
    clearRetry();
    if (tornDown || retryAttempt >= MAX_RETRY_ATTEMPTS) return; // sem loop infinito: espera o ciclo normal de 30 min
    const delay = Math.min(RETRY_MAX_MS, RETRY_BASE_MS * 2 ** retryAttempt);
    retryAttempt += 1;
    retryTimer = setTimeout(() => {
      retryTimer = null;
      if (!state.paused) refreshWeather(false);
    }, delay);
  }

  function refreshWeather(forceRedetect) {
    if (inFlight) return inFlight; // idempotente: cliques repetidos reaproveitam a mesma requisição
    setRefreshBusy(true);
    inFlight = (async () => {
      try {
        const result = await window.WeatherAPI.fetchRealWeather(state.cityOverride, {
          forceRedetect: Boolean(forceRedetect),
        });
        if (tornDown) return;
        state.lastFetchAt = Date.now();
        renderWeather(result);
        if (result.fromCache) {
          scheduleRetry();
        } else {
          retryAttempt = 0;
          clearRetry();
        }
      } catch (_) {
        scheduleRetry();
      } finally {
        inFlight = null;
        setTimeout(() => {
          if (!inFlight) setRefreshBusy(false);
        }, 420);
      }
    })();
    return inFlight;
  }

  function scheduleRefresh() {
    if (refreshTimer) clearInterval(refreshTimer);
    const ms = Math.max(10, state.refreshMinutes || 30) * 60 * 1000;
    refreshTimer = setInterval(() => {
      if (!state.paused) {
        refreshWeather(false);
      }
    }, ms);
  }

  /* ==================== CONTROLES DISCRETOS DO CABEÇALHO ==================== */

  // Botão ☾: alterna Dark Coquette manualmente e, no segundo clique, volta ao automático (instantâneo)
  function handleSoturnoClick() {
    if (state.soturnoMode === "auto") {
      const currentlySoturno = document.body.classList.contains("is-soturno");
      state.soturnoMode = currentlySoturno ? "off" : "on";
    } else {
      state.soturnoMode = "auto";
    }
    saveLocalSettings();
    applySoturnoTheme();
  }

  // Botão ↻: força atualização imediata do clima real (idempotente)
  function handleRefreshClick() {
    refreshWeather(true);
  }

  els.soturnoQuickBtn.addEventListener("click", handleSoturnoClick);
  els.refreshBtn.addEventListener("click", handleRefreshClick);

  /* ==================== INTEGRAÇÃO WALLPAPER ENGINE ==================== */

  function setPausedState(isPaused) {
    const nextPaused = Boolean(isPaused);
    if (nextPaused === state.paused) return;
    state.paused = nextPaused;
    document.body.classList.toggle("is-paused", state.paused);
    rainEngine.setPaused(state.paused);

    if (state.paused) {
      if (clockTimer) clearTimeout(clockTimer);
    } else {
      updateClock();
      scheduleNextClockTick();
      const refreshMs = Math.max(10, state.refreshMinutes || 30) * 60 * 1000;
      if (state.lastFetchAt && Date.now() - state.lastFetchAt >= refreshMs) {
        refreshWeather(false);
      }
    }
  }

  window.wallpaperPropertyListener = {
    applyUserProperties: function (properties) {
      let needsWeatherRefresh = false;
      let needsRerender = false;

      if (properties.city && typeof properties.city.value === "string") {
        const nextCity = properties.city.value.trim();
        if (nextCity !== state.cityOverride) {
          state.cityOverride = nextCity;
          needsWeatherRefresh = true;
        }
      }

      if (properties.soturnomode && VALID_SOTURNO_MODES.includes(properties.soturnomode.value)) {
        state.soturnoMode = properties.soturnomode.value;
        saveLocalSettings();
        needsRerender = true;
      }

      if (
        properties.refreshminutes &&
        typeof properties.refreshminutes.value === "number" &&
        Number.isFinite(properties.refreshminutes.value)
      ) {
        state.refreshMinutes = Math.max(10, Math.min(120, Math.round(properties.refreshminutes.value)));
        scheduleRefresh();
      }

      if (properties.position && VALID_POSITIONS.includes(properties.position.value)) {
        state.position = properties.position.value;
      }

      if (
        properties.widgetscale &&
        typeof properties.widgetscale.value === "number" &&
        Number.isFinite(properties.widgetscale.value)
      ) {
        state.widgetScale = Math.max(75, Math.min(125, Math.round(properties.widgetscale.value)));
      }

      if (properties.showclock && typeof properties.showclock.value === "boolean") {
        state.showClock = properties.showclock.value;
      }

      if (properties.showcontrols && typeof properties.showcontrols.value === "boolean") {
        state.showControls = properties.showcontrols.value;
      }

      applyLayoutSettings();

      if (needsRerender) {
        applySoturnoTheme();
      }

      if (needsWeatherRefresh) {
        if (inFlight) inFlight.then(() => refreshWeather(false));
        else refreshWeather(false);
      }
    },

    setPaused: function (isPaused) {
      setPausedState(isPaused);
    },
  };

  function handleVisibility() {
    setPausedState(document.hidden);
  }

  function handleOnline() {
    if (!state.paused) {
      retryAttempt = 0;
      refreshWeather(false);
    }
  }

  const reduceMotionMq = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  function applyMotionPreference() {
    rainEngine.setReducedMotion(Boolean(reduceMotionMq && reduceMotionMq.matches));
  }

  document.addEventListener("visibilitychange", handleVisibility);
  window.addEventListener("online", handleOnline);
  if (reduceMotionMq) {
    if (reduceMotionMq.addEventListener) reduceMotionMq.addEventListener("change", applyMotionPreference);
    else if (reduceMotionMq.addListener) reduceMotionMq.addListener(applyMotionPreference);
  }

  function teardown() {
    if (tornDown) return;
    tornDown = true;
    clearTimeout(clockTimer);
    clearRetry();
    clearInterval(refreshTimer);
    clearInterval(tipRotateTimer);
    document.removeEventListener("visibilitychange", handleVisibility);
    window.removeEventListener("online", handleOnline);
    els.soturnoQuickBtn.removeEventListener("click", handleSoturnoClick);
    els.refreshBtn.removeEventListener("click", handleRefreshClick);
    if (reduceMotionMq) {
      if (reduceMotionMq.removeEventListener) reduceMotionMq.removeEventListener("change", applyMotionPreference);
      else if (reduceMotionMq.removeListener) reduceMotionMq.removeListener(applyMotionPreference);
    }
    rainEngine.destroy();
  }

  window.addEventListener("pagehide", teardown);
  window.addEventListener("pageshow", (e) => {
    if (e.persisted && tornDown) location.reload();
  });

  /* ==================== BOOT ==================== */

  loadLocalSettings();
  applyLayoutSettings();
  applyMotionPreference();
  updateClock();
  scheduleNextClockTick();
  scheduleRefresh();
  const cachedBoot = window.WeatherAPI.getCachedWeather && window.WeatherAPI.getCachedWeather();
  if (cachedBoot) {
    renderWeather(cachedBoot);
  }
  refreshWeather(false);
})();
