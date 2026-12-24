/**
 * Full-screen 60fps atmospheric sky renderer.
 * Adapts to time of day (dawn, morning, midday, dusk, night) and weather scene
 * (clear, partly, overcast, fog, rain, rain-heavy, snow, storm).
 * Pauses when the tab is hidden and respects animation intensity & prefers-reduced-motion.
 */

const SKY_PALETTES = {
  // Day phases
  night: {
    clear:    { a: "#070c1b", b: "#14213d", c: "rgba(96, 165, 250, 0.22)", lightText: true },
    partly:   { a: "#090f20", b: "#1b2845", c: "rgba(129, 140, 248, 0.16)", lightText: true },
    overcast: { a: "#111622", b: "#21293a", c: "rgba(100, 116, 139, 0.15)", lightText: true },
    fog:      { a: "#1a2230", b: "#2c3648", c: "rgba(148, 163, 184, 0.18)", lightText: true },
    rain:     { a: "#0d1526", b: "#1e2e47", c: "rgba(56, 189, 248, 0.16)", lightText: true },
    storm:    { a: "#080b14", b: "#191c2e", c: "rgba(139, 92, 246, 0.22)", lightText: true },
    snow:     { a: "#162033", b: "#2a3b56", c: "rgba(226, 232, 240, 0.2)", lightText: true },
  },
  dawn: {
    clear:    { a: "#304878", b: "#d9826c", c: "rgba(253, 214, 99, 0.42)", lightText: true },
    partly:   { a: "#354c78", b: "#c4847a", c: "rgba(253, 186, 116, 0.34)", lightText: true },
    overcast: { a: "#3f4c64", b: "#7b8498", c: "rgba(241, 182, 160, 0.22)", lightText: true },
    fog:      { a: "#4e5a6e", b: "#8b92a1", c: "rgba(254, 215, 170, 0.2)", lightText: true },
    rain:     { a: "#2b3b57", b: "#556881", c: "rgba(147, 197, 253, 0.22)", lightText: true },
    storm:    { a: "#1d2436", b: "#3d3f54", c: "rgba(167, 139, 250, 0.22)", lightText: true },
    snow:     { a: "#4d6180", b: "#9ba9bf", c: "rgba(254, 243, 199, 0.26)", lightText: true },
  },
  day: {
    clear:    { a: "#1565c0", b: "#4fc3f7", c: "rgba(255, 241, 170, 0.5)", lightText: true },
    partly:   { a: "#1e64a8", b: "#6cb2dc", c: "rgba(254, 240, 138, 0.36)", lightText: true },
    overcast: { a: "#475569", b: "#7d8da0", c: "rgba(226, 232, 240, 0.25)", lightText: true },
    fog:      { a: "#64748b", b: "#9aa8b8", c: "rgba(241, 245, 249, 0.32)", lightText: true },
    rain:     { a: "#2c4663", b: "#51708e", c: "rgba(125, 211, 252, 0.2)", lightText: true },
    storm:    { a: "#1e2738", b: "#3e4c63", c: "rgba(147, 197, 253, 0.16)", lightText: true },
    snow:     { a: "#5d7a9c", b: "#a9bed4", c: "rgba(248, 250, 252, 0.42)", lightText: true },
  },
  dusk: {
    clear:    { a: "#1e325c", b: "#d0684c", c: "rgba(251, 191, 36, 0.46)", lightText: true },
    partly:   { a: "#253459", b: "#b05f58", c: "rgba(253, 186, 116, 0.38)", lightText: true },
    overcast: { a: "#323b4e", b: "#6e6170", c: "rgba(251, 146, 60, 0.24)", lightText: true },
    fog:      { a: "#424a5e", b: "#7c727e", c: "rgba(254, 215, 170, 0.2)", lightText: true },
    rain:     { a: "#223047", b: "#47516b", c: "rgba(125, 211, 252, 0.18)", lightText: true },
    storm:    { a: "#151926", b: "#332c45", c: "rgba(192, 132, 252, 0.2)", lightText: true },
    snow:     { a: "#3e4f6e", b: "#8a7f96", c: "rgba(253, 230, 138, 0.24)", lightText: true },
  },
};

function resolveDayPhase(hour24, isDay) {
  if (hour24 >= 5 && hour24 < 7.5) return "dawn";
  if (hour24 >= 17.5 && hour24 < 20) return "dusk";
  if (isDay || (hour24 >= 7.5 && hour24 < 17.5)) return "day";
  return "night";
}

function normalizeSceneKey(scene) {
  if (scene === "rain-heavy") return "rain";
  if (SKY_PALETTES.day[scene]) return scene;
  return "partly";
}

export class SkyCanvas {
  constructor(canvas, gradientEl) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d", { alpha: true });
    this.gradientEl = gradientEl;

    this.width = 0;
    this.height = 0;
    this.dpr = 1;

    this.scene = "clear";
    this.phase = "night";
    this.isDay = false;
    this.intensity = "full"; // "off" | "low" | "full"
    this.hidden = false;
    this.reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

    this.rafId = null;
    this.lastTime = 0;
    this.elapsed = 0;

    // Particle pools
    this.stars = [];
    this.clouds = [];
    this.rain = [];
    this.snow = [];
    this.lightningFlash = 0;
    this.lightningBolt = null;
    this.nextLightningIn = 3.5;

    this.resize();
    this.initPools();

    this.onResize = () => {
      this.resize();
      this.initPools();
      this.drawSingleFrameIfPaused();
    };
    window.addEventListener("resize", this.onResize, { passive: true });
  }

  get effectiveMode() {
    if (this.intensity === "off" || this.reducedMotion) return "off";
    return this.intensity; // "low" | "full"
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = Math.max(window.innerWidth, 1);
    this.height = Math.max(window.innerHeight, 1);
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  initPools() {
    const areaFactor = Math.min((this.width * this.height) / (1280 * 720), 1.6);

    // Stars
    const starCount = Math.round(90 * Math.max(areaFactor, 0.7));
    this.stars = Array.from({ length: starCount }, () => ({
      x: Math.random() * this.width,
      y: Math.random() * this.height * 0.72,
      r: 0.7 + Math.random() * 1.6,
      alpha: 0.35 + Math.random() * 0.65,
      twinkleSpeed: 0.7 + Math.random() * 2.2,
      phase: Math.random() * Math.PI * 2,
    }));

    // Layered drifting clouds
    this.clouds = Array.from({ length: 8 }, (_, i) => ({
      x: Math.random() * (this.width + 420) - 210,
      y: (0.06 + Math.random() * 0.56) * this.height,
      w: 180 + Math.random() * 260,
      h: 58 + Math.random() * 72,
      speed: 7 + Math.random() * 16 + (i % 3) * 4,
      opacity: 0.08 + Math.random() * 0.14,
    }));

    // Rain streaks
    const rainCount = Math.round(130 * Math.max(areaFactor, 0.65));
    this.rain = Array.from({ length: rainCount }, () => ({
      x: Math.random() * (this.width + 120),
      y: Math.random() * this.height,
      len: 14 + Math.random() * 22,
      speed: 520 + Math.random() * 340,
      alpha: 0.22 + Math.random() * 0.38,
    }));

    // Snow flakes
    const snowCount = Math.round(80 * Math.max(areaFactor, 0.65));
    this.snow = Array.from({ length: snowCount }, () => ({
      x: Math.random() * this.width,
      y: Math.random() * this.height,
      r: 1.4 + Math.random() * 3.2,
      speed: 28 + Math.random() * 44,
      sway: 14 + Math.random() * 26,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.45 + Math.random() * 0.5,
    }));
  }

  setState({ scene, hour24, isDay, intensity, reducedMotion }) {
    if (typeof reducedMotion === "boolean") this.reducedMotion = reducedMotion;
    if (intensity) this.intensity = intensity;
    if (scene) this.scene = scene;
    if (typeof isDay === "boolean") this.isDay = isDay;
    if (Number.isFinite(hour24)) {
      this.phase = resolveDayPhase(hour24, this.isDay);
    }

    this.applySkyPalette();
    this.syncLoop();
  }

  setHidden(hidden) {
    this.hidden = Boolean(hidden);
    this.syncLoop();
  }

  applySkyPalette() {
    const phaseGroup = SKY_PALETTES[this.phase] || SKY_PALETTES.night;
    const palette = phaseGroup[normalizeSceneKey(this.scene)] || phaseGroup.partly;
    const root = document.documentElement;

    root.style.setProperty("--sky-grad-a", palette.a);
    root.style.setProperty("--sky-grad-b", palette.b);
    root.style.setProperty("--sky-grad-c", palette.c);

    // Ensure hero clock text stays high-contrast on every sky backdrop
    if (palette.lightText) {
      root.style.setProperty("--hero-ink", "#f8fafc");
      root.style.setProperty("--hero-ink-muted", "rgba(248, 250, 252, 0.88)");
      root.style.setProperty("--hero-shadow", "0 2px 22px rgba(2, 6, 23, 0.34)");
      root.style.setProperty(
        "--sky-scrim-color",
        this.phase === "day" ? "rgba(8, 24, 54, 0.16)" : "rgba(4, 8, 20, 0.22)"
      );
    }

    const metaTheme = document.getElementById("meta-theme-color");
    if (metaTheme) metaTheme.setAttribute("content", palette.a);
  }

  syncLoop() {
    const shouldAnimate = !this.hidden && this.effectiveMode !== "off";
    if (shouldAnimate && !this.rafId) {
      this.lastTime = performance.now();
      const tick = (now) => {
        const rawDt = (now - this.lastTime) / 1000;
        const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
        this.lastTime = now;
        this.update(dt);
        this.draw();
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    } else if (!shouldAnimate) {
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      this.drawSingleFrameIfPaused();
    }
  }

  drawSingleFrameIfPaused() {
    if (!this.hidden) {
      this.draw();
    }
  }

  update(dt) {
    const speedMult = this.effectiveMode === "low" ? 0.45 : 1;
    this.elapsed += dt * speedMult;

    // Drifting clouds
    if (["partly", "overcast", "fog", "rain", "rain-heavy", "snow", "storm"].includes(this.scene)) {
      for (const c of this.clouds) {
        c.x += c.speed * dt * speedMult;
        if (c.x - c.w > this.width + 80) {
          c.x = -c.w - 40;
          c.y = (0.05 + Math.random() * 0.56) * this.height;
        }
      }
    }

    // Rain
    if (this.scene === "rain" || this.scene === "rain-heavy" || this.scene === "storm") {
      const windX = this.scene === "rain-heavy" || this.scene === "storm" ? -160 : -95;
      for (const r of this.rain) {
        r.x += windX * dt * speedMult;
        r.y += r.speed * dt * speedMult;
        if (r.y > this.height + 20 || r.x < -60) {
          r.y = -20 - Math.random() * 60;
          r.x = Math.random() * (this.width + 180);
        }
      }
    }

    // Snow
    if (this.scene === "snow") {
      for (const s of this.snow) {
        s.y += s.speed * dt * speedMult;
        s.x += Math.sin(this.elapsed * 0.9 + s.phase) * s.sway * dt * speedMult;
        if (s.y > this.height + 12) {
          s.y = -12;
          s.x = Math.random() * this.width;
        }
      }
    }

    // Lightning (storms only)
    if (this.scene === "storm") {
      if (this.lightningFlash > 0) {
        this.lightningFlash = Math.max(0, this.lightningFlash - dt * 2.8);
      }
      this.nextLightningIn -= dt;
      if (this.nextLightningIn <= 0) {
        this.triggerLightning();
        this.nextLightningIn = this.effectiveMode === "low"
          ? 7 + Math.random() * 8
          : 3.2 + Math.random() * 5.8;
      }
    } else {
      this.lightningFlash = 0;
      this.lightningBolt = null;
    }
  }

  triggerLightning() {
    this.lightningFlash = this.effectiveMode === "low" ? 0.25 : 0.55;
    const startX = this.width * (0.18 + Math.random() * 0.64);
    const pts = [{ x: startX, y: 0 }];
    let cx = startX;
    let cy = 0;
    const steps = 6 + Math.floor(Math.random() * 4);
    for (let i = 0; i < steps; i++) {
      cx += (Math.random() - 0.5) * 65;
      cy += (this.height * 0.55) / steps;
      pts.push({ x: cx, y: cy });
    }
    this.lightningBolt = pts;
  }

  draw() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    const isLow = this.effectiveMode === "low";
    const isOff = this.effectiveMode === "off";

    // 1. Twinkling stars at night/dawn/dusk on clear or partly cloudy skies
    if ((this.phase === "night" || this.phase === "dawn" || this.phase === "dusk") &&
        (this.scene === "clear" || this.scene === "partly")) {
      const baseFade = this.phase === "night" ? 1 : 0.38;
      const density = isLow ? 0.55 : 1;
      const count = Math.floor(this.stars.length * density);
      for (let i = 0; i < count; i++) {
        const s = this.stars[i];
        const twinkle = isOff ? 0.85 : 0.55 + 0.45 * Math.sin(this.elapsed * s.twinkleSpeed + s.phase);
        ctx.fillStyle = `rgba(248, 250, 252, ${s.alpha * twinkle * baseFade})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 2. Sun glow / Moon halo
    if (this.scene === "clear" || this.scene === "partly") {
      if (this.phase === "day" || this.phase === "dawn" || this.phase === "dusk") {
        const sx = this.width * (this.phase === "dawn" ? 0.18 : this.phase === "dusk" ? 0.82 : 0.76);
        const sy = this.height * (this.phase === "day" ? 0.17 : 0.32);
        const pulse = isOff ? 1 : 1 + 0.045 * Math.sin(this.elapsed * 0.7);
        const radius = Math.min(this.width, this.height) * 0.42 * pulse;
        const grad = ctx.createRadialGradient(sx, sy, 8, sx, sy, radius);
        grad.addColorStop(0, this.phase === "day" ? "rgba(255, 248, 200, 0.72)" : "rgba(253, 186, 116, 0.58)");
        grad.addColorStop(0.28, this.phase === "day" ? "rgba(251, 191, 36, 0.25)" : "rgba(251, 146, 60, 0.22)");
        grad.addColorStop(1, "rgba(251, 191, 36, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(sx, sy, radius, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Soft moon halo at night
        const mx = this.width * 0.78;
        const my = this.height * 0.17;
        const haloR = Math.min(this.width, this.height) * 0.26;
        const grad = ctx.createRadialGradient(mx, my, 12, mx, my, haloR);
        grad.addColorStop(0, "rgba(226, 232, 240, 0.45)");
        grad.addColorStop(0.25, "rgba(148, 163, 184, 0.14)");
        grad.addColorStop(1, "rgba(148, 163, 184, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(mx, my, haloR, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 3. Soft drifting clouds
    if (["partly", "overcast", "fog", "rain", "rain-heavy", "snow", "storm"].includes(this.scene)) {
      const cloudCount = this.scene === "partly" ? 4 : this.scene === "fog" ? 8 : 6;
      const limit = Math.min(cloudCount, this.clouds.length);
      const rgb = this.phase === "night" || this.scene === "storm"
        ? "148, 163, 184"
        : this.scene === "overcast" || this.scene === "rain" || this.scene === "rain-heavy"
          ? "226, 232, 240"
          : "255, 255, 255";

      for (let i = 0; i < limit; i++) {
        const c = this.clouds[i];
        const alpha = this.scene === "fog" ? c.opacity * 1.35 : c.opacity;
        const grad = ctx.createRadialGradient(c.x, c.y, c.h * 0.15, c.x, c.y, c.w * 0.55);
        grad.addColorStop(0, `rgba(${rgb}, ${Math.min(alpha, 0.26)})`);
        grad.addColorStop(1, `rgba(${rgb}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(c.x, c.y, c.w * 0.55, c.h * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 4. Rain streaks (skip moving drops if anim off, show subtle static tint only)
    if (!isOff && (this.scene === "rain" || this.scene === "rain-heavy" || this.scene === "storm")) {
      const heavy = this.scene === "rain-heavy" || this.scene === "storm";
      const ratio = isLow ? 0.35 : heavy ? 1 : 0.65;
      const count = Math.floor(this.rain.length * ratio);
      ctx.strokeStyle = heavy ? "rgba(186, 230, 253, 0.42)" : "rgba(186, 230, 253, 0.3)";
      ctx.lineWidth = heavy ? 1.4 : 1.1;
      ctx.lineCap = "round";
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const r = this.rain[i];
        ctx.moveTo(r.x, r.y);
        ctx.lineTo(r.x - (heavy ? 5.5 : 3.4), r.y + r.len);
      }
      ctx.stroke();
    }

    // 5. Snow flakes
    if (!isOff && this.scene === "snow") {
      const count = Math.floor(this.snow.length * (isLow ? 0.45 : 1));
      for (let i = 0; i < count; i++) {
        const s = this.snow[i];
        ctx.fillStyle = `rgba(248, 250, 252, ${s.alpha})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 6. Lightning bolt + flash
    if (!isOff && this.scene === "storm" && this.lightningFlash > 0.01) {
      ctx.fillStyle = `rgba(226, 232, 255, ${this.lightningFlash * 0.42})`;
      ctx.fillRect(0, 0, this.width, this.height);

      if (this.lightningBolt && this.lightningFlash > 0.2) {
        ctx.save();
        ctx.strokeStyle = `rgba(254, 249, 195, ${Math.min(this.lightningFlash * 1.4, 0.9)})`;
        ctx.lineWidth = 2.4;
        ctx.shadowColor = "rgba(192, 132, 252, 0.9)";
        ctx.shadowBlur = 14;
        ctx.beginPath();
        this.lightningBolt.forEach((p, idx) => {
          if (idx === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  destroy() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    window.removeEventListener("resize", this.onResize);
  }
}
