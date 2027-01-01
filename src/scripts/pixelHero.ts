/**
 * Portada: nubes de píxeles verdes alrededor del titular.
 *
 *   · Entrada: la página empieza vacía y las nubes brotan del centro hacia
 *     los bordes. Las palabras nacen a la vez (CSS en Hero.astro, clase
 *     .intro en <html>).
 *   · Reposo: las nubes derivan despacio, a saltos de píxel.
 *   · Scroll: las nubes se deshacen y el titular se recoge palabra a palabra
 *     (variable --out). Al volver arriba se recompone.
 *
 * Con "reducir movimiento" las nubes se pintan una vez y quedan quietas.
 */

import { clamp01, ditherPattern, hash, noise, smooth } from "./pixels";

const INTRO_MS = 1800;
/** Duración total hasta que la última palabra y el menú están en su sitio. */
const INTRO_END_MS = 2300;
/** Cada cuánto avanzan las nubes: pocas veces por segundo, como un GIF. */
const DRIFT_MS = 110;
/** Parte del scroll de la portada en la que las nubes desaparecen. */
const SCROLL_END = 0.62;

/** De la orilla de la nube a su interior. `over` es la trama de encima. */
const TONES: { from: number; fill?: string; over?: string }[] = [
  { from: 0.2, over: "#9fc3a9" },
  { from: 0.31, fill: "#b9d4c0" },
  { from: 0.42, fill: "#b9d4c0", over: "#4c7a5c" },
  { from: 0.52, fill: "#6f9a7e" },
  { from: 0.64, fill: "#4c7a5c" },
  { from: 0.78, fill: "#2f5b41" },
];

export function startPixelHero(hero: HTMLElement): void {
  const root = document.documentElement;
  const canvas = hero.querySelector<HTMLCanvasElement>(".hero-pixels");
  const copy = hero.querySelector<HTMLElement>(".hero-copy");
  const ctx = canvas?.getContext("2d");
  const words = Array.from(hero.querySelectorAll<HTMLElement>(".hero-word"));
  if (!canvas || !copy || !ctx) {
    root.classList.remove("intro");
    return;
  }

  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const patterns = new Map<string, CanvasPattern | string>();
  let cell = 20;
  let dot = 2; // lado del punto de la trama
  let cols = 0;
  let rows = 0;
  let room = new Float32Array(0); // 0 junto al titular → 1 lejos de él
  let introAt = new Float32Array(0); // momento (0-1) en que aparece la celda
  let scrollAt = new Float32Array(0); // momento (0-1) en que desaparece
  let tones = new Int8Array(0); // tono actual de la nube (-1: vacío)

  const ditherOf = (color: string) => {
    const cached = patterns.get(color);
    if (cached) return cached;
    const pattern = ditherPattern(ctx, color, dot);
    patterns.set(color, pattern);
    return pattern;
  };

  /** Hueco que ocupa el titular, en píxeles CSS dentro del banner. */
  const textBox = () => {
    const box = { left: Infinity, top: Infinity, right: 0, bottom: 0 };
    for (const word of words) {
      const left = copy.offsetLeft + word.offsetLeft;
      const top = copy.offsetTop + word.offsetTop;
      box.left = Math.min(box.left, left);
      box.top = Math.min(box.top, top);
      box.right = Math.max(box.right, left + word.offsetWidth);
      box.bottom = Math.max(box.bottom, top + word.offsetHeight);
    }
    return box;
  };

  const layout = () => {
    // Todo en píxeles físicos y con celdas enteras: con el escalado de Windows
    // (125 %, 150 %) las medidas CSS dejarían líneas finas entre celdas.
    const dpr = window.devicePixelRatio || 1;
    const cssW = hero.clientWidth;
    const cssH = hero.clientHeight;
    const w = (canvas.width = Math.round(cssW * dpr));
    const h = (canvas.height = Math.round(cssH * dpr));
    dot = Math.max(1, Math.round(1.5 * dpr));
    patterns.clear();

    const size = Math.min(26, Math.max(12, cssW / 64)) * dpr;
    cell = Math.max(2, Math.round(size / (dot * 2))) * dot * 2;
    cols = Math.ceil(w / cell);
    rows = Math.ceil(h / cell);
    room = new Float32Array(cols * rows);
    introAt = new Float32Array(cols * rows);
    scrollAt = new Float32Array(cols * rows);
    tones = new Int8Array(cols * rows);

    const box = textBox();
    const margin = Math.min(36, cssW * 0.04);
    const fade = Math.max(90, Math.min(cssW, cssH) * 0.3);

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        const px = ((x + 0.5) * cell) / dpr;
        const py = ((y + 0.5) * cell) / dpr;
        const away = Math.hypot(
          Math.max(box.left - margin - px, 0, px - box.right - margin),
          Math.max(box.top - margin - py, 0, py - box.bottom - margin)
        );
        room[i] = smooth(clamp01(away / fade));

        const dx = (px / cssW) * 2 - 1;
        const dy = (py / cssH) * 2 - 1;
        const grain = noise(x / 6, y / 3) * 0.45 + hash(x, y) * 0.55;
        introAt[i] = (Math.hypot(dx, dy) / Math.SQRT2) * 0.62 + grain * 0.36;
        scrollAt[i] = (1 - Math.abs(dx)) * 0.5 + grain * 0.48 + 0.02;
      }
    }
  };

  /** Calcula el tono de cada celda en un instante de la deriva. */
  const drift = (time: number) => {
    const t = time / 5200;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        if (room[i] === 0) {
          tones[i] = -1;
          continue;
        }
        const big = noise(x / 11 + t, y / 4.2 + 20);
        const small = noise(x / 4 - t * 1.6 + 50, y / 2 + 7);
        const v = ((big * 0.72 + small * 0.28) * 1.45 - 0.2) * room[i];
        let tone = -1;
        while (tone + 1 < TONES.length && v >= TONES[tone + 1].from) tone++;
        tones[i] = tone;
      }
    }
  };

  let intro = !still && root.classList.contains("intro") ? 0 : 1;
  let wordsOut = -1;

  const scrolled = () =>
    still ? 0 : clamp01((window.scrollY - hero.offsetTop) / hero.offsetHeight);

  const draw = () => {
    const out = scrolled();
    const gone = out / SCROLL_END;
    const toneAt = (i: number) =>
      introAt[i] > intro || scrollAt[i] <= gone ? -1 : tones[i];

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (gone < 1) {
      // Las celdas seguidas del mismo tono se pintan de una vez
      for (let y = 0; y < rows; y++) {
        let from = 0;
        let current = toneAt(y * cols);
        for (let x = 1; x <= cols; x++) {
          const next = x < cols ? toneAt(y * cols + x) : -2;
          if (next === current) continue;
          if (current >= 0) {
            const { fill, over } = TONES[current];
            for (const style of [fill, over && ditherOf(over)]) {
              if (!style) continue;
              ctx.fillStyle = style;
              ctx.fillRect(from * cell, y * cell, (x - from) * cell, cell);
            }
          }
          from = x;
          current = next;
        }
      }
    }

    if (out === wordsOut) return;
    wordsOut = out;
    words.forEach((word, i) => {
      const p = smooth(clamp01((out - 0.08 - i * 0.022) / 0.16));
      word.style.setProperty("--out", p.toFixed(3));
    });
  };

  layout();
  drift(0);

  new ResizeObserver(() => {
    layout();
    drift(still ? 0 : performance.now());
    draw();
  }).observe(hero);
  // La fuente definitiva cambia el hueco del titular
  document.fonts.ready.then(() => {
    layout();
    drift(still ? 0 : performance.now());
    draw();
  });

  if (still) {
    root.classList.remove("intro");
    draw();
    return;
  }

  // Página abierta a mitad (recarga o enlace a #contact): sin entrada
  if (intro === 0 && scrolled() > 0.3) {
    intro = 1;
    root.classList.remove("intro");
  }
  if (intro === 0) root.classList.add("intro-play");
  draw();

  let start = 0;
  let drifted = 0;
  let dirty = false;
  let raf = 0;

  const loop = (now: number) => {
    raf = 0;
    if (root.classList.contains("intro-play")) {
      start ||= now;
      const t = clamp01((now - start) / INTRO_MS);
      intro = t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
      dirty = true;
      if (now - start >= INTRO_END_MS) root.classList.remove("intro", "intro-play");
    }
    if (now - drifted >= DRIFT_MS) {
      drifted = now;
      drift(now);
      dirty = true;
    }
    if (dirty) draw();
    dirty = false;
    // Fuera de la vista se detiene; el scroll la vuelve a poner en marcha
    if (scrolled() < SCROLL_END) raf = requestAnimationFrame(loop);
  };

  window.addEventListener(
    "scroll",
    () => {
      dirty = true;
      raf ||= requestAnimationFrame(loop);
    },
    { passive: true }
  );
  raf = requestAnimationFrame(loop);
}
