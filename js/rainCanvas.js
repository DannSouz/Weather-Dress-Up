/**
 * rainCanvas.js
 * Chuva com profundidade dupla em Canvas 2D otimizado para Wallpaper Engine:
 * - Taxa controlada (~36 FPS) com delta-time independente de monitores 60Hz/144Hz/240Hz
 * - Sprites de bokeh pré-renderizados em offscreen canvas (zero alocação de gradiente por frame)
 * - ResizeObserver com debounce + pausa imediata (Wallpaper Engine, aba oculta ou prefers-reduced-motion)
 * - Limpeza completa de timers/listeners via destroy()
 */
(function (global) {
  const TARGET_FPS = 36;
  const FRAME_INTERVAL_MS = 1000 / TARGET_FPS;
  const BASE_STEP_MS = 1000 / 60;

  const BOKEH_COLORS = [
    [255, 210, 142], // poste âmbar quente
    [246, 178, 198], // neon rosa-antigo
    [255, 232, 186], // champanhe suave
    [196, 178, 238], // lavanda urbana
  ];

  function createBokehSprites() {
    const size = 64;
    const half = size / 2;
    return BOKEH_COLORS.map(([r, g, b]) => {
      const off = document.createElement("canvas");
      off.width = size;
      off.height = size;
      const octx = off.getContext("2d");
      const grad = octx.createRadialGradient(half, half, half * 0.12, half, half, half);
      grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 1)`);
      grad.addColorStop(0.58, `rgba(${r}, ${g}, ${b}, 0.46)`);
      grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
      octx.fillStyle = grad;
      octx.fillRect(0, 0, size, size);
      return off;
    });
  }

  function createRainEngine(canvas) {
    const ctx = canvas.getContext("2d");
    const bokehSprites = createBokehSprites();

    let width = 0;
    let height = 0;
    let dpr = 1;
    let intensity = 0; // 0 = desligado, 1 = garoa, 2 = chuva, 3 = tempestade
    let windAngle = 0.12;
    let bokehEnabled = false;
    let paused = false;
    let reducedMotion = false;
    let rafId = null;
    let lastFrameTime = 0;
    let elapsedTicks = 0;
    let resizeDebounce = null;
    let ro = null;

    let streaks = [];
    let glassDrops = [];
    let bokehOrbs = [];

    function resize() {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
      const nextW = Math.round(rect.width);
      const nextH = Math.round(rect.height);
      if (nextW === width && nextH === height && nextDpr === dpr) return;

      dpr = nextDpr;
      width = nextW;
      height = nextH;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      rebuildParticles();
      if (reducedMotion || paused) paintStatic();
    }

    function scheduleResize() {
      if (resizeDebounce) clearTimeout(resizeDebounce);
      resizeDebounce = setTimeout(resize, 120);
    }

    function rebuildParticles() {
      streaks = [];
      glassDrops = [];
      bokehOrbs = [];
      if (!width || !height) return;

      if (bokehEnabled) {
        const orbCount = intensity > 0 ? 14 : 9;
        for (let i = 0; i < orbCount; i++) {
          bokehOrbs.push({
            x: 18 + Math.random() * Math.max(10, width - 36),
            y: height * 0.42 + Math.random() * (height * 0.46),
            r: 8 + Math.random() * 18,
            spriteIdx: i % bokehSprites.length,
            baseAlpha: (intensity > 0 ? 0.14 : 0.09) + Math.random() * 0.15,
            phase: Math.random() * Math.PI * 2,
            speed: 0.008 + Math.random() * 0.012,
          });
        }
      }

      if (intensity <= 0) return;

      const streakCount = intensity === 1 ? 28 : intensity === 2 ? 58 : 96;
      const dropCount = intensity === 1 ? 14 : intensity === 2 ? 30 : 44;

      for (let i = 0; i < streakCount; i++) {
        streaks.push({
          x: Math.random() * (width + 60) - 30,
          y: Math.random() * height,
          len: 10 + Math.random() * (intensity === 3 ? 18 : 12),
          speed: (5 + Math.random() * 5) * (intensity === 3 ? 1.45 : intensity === 2 ? 1.1 : 0.8),
          alpha: 0.22 + Math.random() * 0.34,
        });
      }

      for (let i = 0; i < dropCount; i++) {
        glassDrops.push(spawnGlassDrop(true));
      }
    }

    function spawnGlassDrop(randomY) {
      const r = 1.6 + Math.random() * 3.1;
      return {
        x: Math.random() * width,
        y: randomY ? Math.random() * height : -10 - Math.random() * 40,
        r,
        vy: 0.12 + Math.random() * 0.38 + (r > 3.2 ? 0.35 : 0),
        wobblePhase: Math.random() * Math.PI * 2,
        pauseTimer: Math.random() > 0.65 ? Math.random() * 50 : 0,
        trail: [],
      };
    }

    function hasActiveVisuals() {
      return intensity > 0 || bokehEnabled;
    }

    function paint(step) {
      elapsedTicks += step;
      ctx.clearRect(0, 0, width, height);

      // 0. Bokeh desfocado pré-renderizado (zero GC por frame)
      if (bokehEnabled && bokehOrbs.length) {
        for (let i = 0; i < bokehOrbs.length; i++) {
          const b = bokehOrbs[i];
          const pulse = 0.78 + 0.22 * Math.sin(elapsedTicks * b.speed + b.phase);
          ctx.globalAlpha = b.baseAlpha * pulse;
          const d = b.r * 2;
          ctx.drawImage(bokehSprites[b.spriteIdx], b.x - b.r, b.y - b.r, d, d);
        }
        ctx.globalAlpha = 1;
      }

      // 1. Gotas finas de chuva caindo lá fora
      if (intensity > 0) {
        ctx.lineCap = "round";
        ctx.lineWidth = intensity === 3 ? 1.45 : 1.1;

        for (let i = 0; i < streaks.length; i++) {
          const s = streaks[i];
          const dx = s.len * windAngle;

          ctx.strokeStyle = `rgba(238, 244, 255, ${s.alpha.toFixed(2)})`;
          ctx.beginPath();
          ctx.moveTo(s.x, s.y);
          ctx.lineTo(s.x + dx, s.y + s.len);
          ctx.stroke();

          s.x += s.speed * windAngle * step;
          s.y += s.speed * step;

          if (s.y > height + 20) {
            s.y = -s.len - Math.random() * 30;
            s.x = Math.random() * (width + 60) - 30;
          }
        }

        // 2. Gotinhas translúcidas coladas e escorrendo no vidro
        const dropFill = bokehEnabled
          ? "rgba(255, 232, 240, 0.28)"
          : "rgba(235, 247, 255, 0.34)";
        const dropStroke = bokehEnabled
          ? "rgba(255, 224, 210, 0.58)"
          : "rgba(255, 255, 255, 0.55)";

        for (let i = 0; i < glassDrops.length; i++) {
          const d = glassDrops[i];

          if (d.pauseTimer > 0) {
            d.pauseTimer -= step;
          } else {
            d.wobblePhase += 0.08 * step;
            d.y += d.vy * (intensity === 3 ? 1.35 : 1) * step;
            d.x += Math.sin(d.wobblePhase) * 0.16 * step;

            if (d.r > 2.8 && Math.random() < 0.22) {
              d.trail.push({ x: d.x, y: d.y, r: Math.max(0.8, d.r * 0.36), a: 0.34 });
              if (d.trail.length > 7) d.trail.shift();
            }

            if (Math.random() < 0.008 * step) {
              d.pauseTimer = 20 + Math.random() * 45;
            }
          }

          for (let t = 0; t < d.trail.length; t++) {
            const tr = d.trail[t];
            tr.a *= Math.pow(0.975, step);
            ctx.fillStyle = `rgba(255, 248, 252, ${tr.a.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(tr.x, tr.y, tr.r, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.fillStyle = dropFill;
          ctx.strokeStyle = dropStroke;
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.ellipse(d.x, d.y, d.r * 0.88, d.r * 1.15, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = "rgba(255, 250, 245, 0.85)";
          ctx.beginPath();
          ctx.arc(d.x - d.r * 0.28, d.y - d.r * 0.32, Math.max(0.65, d.r * 0.26), 0, Math.PI * 2);
          ctx.fill();

          if (d.y > height + 15) {
            glassDrops[i] = spawnGlassDrop(false);
          }
        }
      }
    }

    function drawFrame(now) {
      if (paused || reducedMotion || !hasActiveVisuals()) {
        rafId = null;
        return;
      }
      rafId = requestAnimationFrame(drawFrame);
      if (lastFrameTime && now - lastFrameTime < FRAME_INTERVAL_MS) return;
      const rawDt = lastFrameTime ? now - lastFrameTime : BASE_STEP_MS;
      lastFrameTime = now;
      paint(Math.min(3, Math.max(0.5, rawDt / BASE_STEP_MS)));
    }

    function paintStatic() {
      if (width && height && hasActiveVisuals()) paint(0);
    }

    function startLoop() {
      if (paused || !hasActiveVisuals()) return;
      if (reducedMotion) {
        paintStatic();
        return;
      }
      if (!rafId) {
        lastFrameTime = 0;
        rafId = requestAnimationFrame(drawFrame);
      }
    }

    function setWeather(rainLevel, windSpeed, useBokeh) {
      const nextIntensity = Math.max(0, Math.min(3, rainLevel || 0));
      const nextBokeh = Boolean(useBokeh);
      windAngle = Math.min(0.42, Math.max(0.06, (windSpeed || 10) / 85));

      const changed = nextIntensity !== intensity || nextBokeh !== bokehEnabled;
      intensity = nextIntensity;
      bokehEnabled = nextBokeh;

      if (!hasActiveVisuals()) {
        if (rafId) cancelAnimationFrame(rafId);
        rafId = null;
        ctx.clearRect(0, 0, width, height);
        streaks = [];
        glassDrops = [];
        bokehOrbs = [];
        return;
      }

      if (changed || (!streaks.length && intensity > 0) || (!bokehOrbs.length && bokehEnabled)) {
        rebuildParticles();
      }
      startLoop();
    }

    function setPaused(nextPaused) {
      paused = Boolean(nextPaused);
      if (paused && rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      } else if (!paused) {
        startLoop();
      }
    }

    function setReducedMotion(flag) {
      reducedMotion = Boolean(flag);
      if (reducedMotion && rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      startLoop();
    }

    function destroy() {
      paused = true;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = null;
      if (resizeDebounce) clearTimeout(resizeDebounce);
      if (ro) ro.disconnect();
      window.removeEventListener("resize", scheduleResize);
      streaks = [];
      glassDrops = [];
      bokehOrbs = [];
    }

    if (typeof ResizeObserver !== "undefined" && canvas.parentElement) {
      ro = new ResizeObserver(scheduleResize);
      ro.observe(canvas.parentElement);
    }
    window.addEventListener("resize", scheduleResize, { passive: true });
    resize();

    return {
      setWeather,
      setPaused,
      setReducedMotion,
      resize,
      destroy,
    };
  }

  global.RainCanvas = {
    createRainEngine,
  };
})(window);
