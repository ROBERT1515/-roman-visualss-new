/**
 * Nombre gigante del pie: letras rayadas que se rellenan de píxeles verdes
 * alrededor del cursor. Sin cursor encima, la mancha pasea sola.
 *
 * Solo se dibuja mientras el pie está a la vista; con "reducir movimiento"
 * queda fijo, con las letras rayadas.
 */

import { clamp01, ditherPattern, hash, noise } from "./pixels";

const CLOUD = ["#2f5b41", "#4c7a5c", "#9fc3a9"];

export function startPixelWordmark(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext("2d");
  const mask = document.createElement("canvas");
  const maskCtx = mask.getContext("2d");
  if (!ctx || !maskCtx) return;

  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const word = canvas.dataset.word ?? "";
  let dpr = 1;
  let cell = 10;
  let hatch: CanvasPattern | string = "#9fc3a9";
  let light: CanvasPattern | string = "#9fc3a9";

  const layout = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = canvas.clientWidth;
    if (!cssW) return;
    // En pantallas estrechas el nombre va en dos líneas para que siga grande
    const lines =
      cssW < 560 && canvas.dataset.split
        ? [word.slice(0, +canvas.dataset.split), word.slice(+canvas.dataset.split)]
        : [word];

    const family = getComputedStyle(canvas).fontFamily;
    const setFont = (px: number) => {
      maskCtx.font = `700 ${px}px ${family}`;
      maskCtx.letterSpacing = `${-0.045 * px}px`;
    };
    setFont(100);
    const widest = Math.max(...lines.map((l) => maskCtx.measureText(l).width));
    const size = ((cssW * dpr) / widest) * 100 * 0.985;
    const lineHeight = size * 0.84;

    canvas.width = mask.width = Math.round(cssW * dpr);
    // La última línea se hunde un poco en el borde inferior
    canvas.height = mask.height = Math.round(
      size * 0.76 + lineHeight * (lines.length - 1)
    );
    canvas.style.height = `${canvas.height / dpr}px`;

    setFont(size);
    maskCtx.fillStyle = "#000";
    lines.forEach((l, i) => maskCtx.fillText(l, 0, size * 0.78 + lineHeight * i));

    const dot = Math.max(1, Math.round(2 * dpr));
    cell = Math.max(1, Math.round((cssW / 110) * dpr / (dot * 2))) * dot * 2;
    light = ditherPattern(ctx, CLOUD[2], dot);

    const gap = Math.round(5 * dpr);
    const tile = document.createElement("canvas");
    tile.width = tile.height = gap;
    const t = tile.getContext("2d");
    if (t) {
      t.strokeStyle = "#9fc3a9";
      t.lineWidth = 1.1 * dpr;
      t.beginPath();
      for (const o of [-gap, 0, gap]) {
        t.moveTo(o - 1, gap + 1);
        t.lineTo(o + gap + 1, -1);
      }
      t.stroke();
      hatch = ctx.createPattern(tile, "repeat") ?? hatch;
    }
  };

  // Mancha: posición, destino y tamaño (todo en píxeles del canvas)
  let x = 0;
  let y = 0;
  let size = 0;
  let pointer: { x: number; y: number } | null = null;

  const draw = (time: number) => {
    const { width: w, height: h } = canvas;
    ctx.globalCompositeOperation = "source-over";
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = hatch;
    ctx.fillRect(0, 0, w, h);

    if (size > 1) {
      const drift = time / 1400;
      const cols = Math.ceil(w / cell);
      const rows = Math.ceil(h / cell);
      const reach = size * 1.25;
      const x0 = Math.max(0, Math.floor((x - reach) / cell));
      const x1 = Math.min(cols, Math.ceil((x + reach) / cell));
      const y0 = Math.max(0, Math.floor((y - reach) / cell));
      const y1 = Math.min(rows, Math.ceil((y + reach) / cell));
      for (let cy = y0; cy < y1; cy++) {
        for (let cx = x0; cx < x1; cx++) {
          const d = Math.hypot((cx + 0.5) * cell - x, (cy + 0.5) * cell - y) / size;
          const edge = d + (hash(cx, cy) - 0.5) * 0.3;
          if (edge > 1) continue;
          const tone = clamp01(noise(cx / 9 + drift, cy / 3.5) * 1.1 - 0.05);
          ctx.clearRect(cx * cell, cy * cell, cell, cell);
          ctx.fillStyle =
            edge > 0.9 ? light : CLOUD[Math.min(2, Math.floor(tone * 3))];
          ctx.fillRect(cx * cell, cy * cell, cell, cell);
        }
      }
    }

    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(mask, 0, 0);
  };

  let visible = false;
  let raf = 0;
  const loop = (time: number) => {
    const { width: w, height: h } = canvas;
    const tx = pointer ? pointer.x : w * (0.5 + 0.42 * Math.sin(time / 2600));
    const ty = pointer ? pointer.y : h * (0.5 + 0.3 * Math.sin(time / 1500));
    const ease = pointer ? 0.16 : 0.05;
    x += (tx - x) * ease;
    y += (ty - y) * ease;
    size += (Math.max(h * 0.5, w * 0.085) * (pointer ? 1.15 : 1) - size) * 0.06;
    draw(time);
    raf = visible ? requestAnimationFrame(loop) : 0;
  };

  const refresh = () => {
    layout();
    draw(performance.now());
  };

  refresh();
  // La fuente puede llegar después: se vuelve a medir con la definitiva
  document.fonts
    .load(`700 100px ${getComputedStyle(canvas).fontFamily}`, word)
    .then(refresh, () => {});

  let lastWidth = canvas.clientWidth;
  new ResizeObserver(() => {
    if (canvas.clientWidth === lastWidth) return;
    lastWidth = canvas.clientWidth;
    refresh();
  }).observe(canvas);

  if (reduce) return;

  const area = canvas.closest("footer") ?? canvas;
  area.addEventListener(
    "pointermove",
    (event) => {
      const e = event as PointerEvent;
      if (e.pointerType !== "mouse") return;
      const box = canvas.getBoundingClientRect();
      pointer = { x: (e.clientX - box.left) * dpr, y: (e.clientY - box.top) * dpr };
    },
    { passive: true }
  );
  area.addEventListener("pointerleave", () => (pointer = null));

  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible && !raf) raf = requestAnimationFrame(loop);
  }).observe(canvas);
}
