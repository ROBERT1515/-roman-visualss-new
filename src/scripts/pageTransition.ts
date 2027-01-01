/**
 * Transición entre secciones al pulsar un enlace interno (#contact…).
 *
 * La vista actual se encoge como una tarjeta sobre un fondo de píxeles verdes
 * y la sección de destino sube por encima hasta llenar la pantalla. La
 * animación está en src/styles/transition.css (View Transitions API); sin esa
 * API, o con "reducir movimiento", el enlace funciona como siempre.
 */

import { ditherPattern, hash, noise } from "./pixels";

const SKY = ["#12291f", "#2f5b41", "#4c7a5c", "#9fc3a9"];

let skyKey = "";

/** Pinta el fondo de píxeles y lo deja en --vt-sky. */
const prepareSky = async () => {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.round(window.innerWidth * dpr);
  const h = Math.round(window.innerHeight * dpr);
  const key = `${w}x${h}`;
  if (key === skyKey) return;

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const dot = Math.max(1, Math.round(2 * dpr));
  const cell = Math.max(2, Math.round((w / dpr / 48) * dpr / (dot * 2))) * dot * 2;
  const dithers = SKY.map((color) => ditherPattern(ctx, color, dot));
  ctx.fillStyle = SKY[0];
  ctx.fillRect(0, 0, w, h);

  for (let y = 0; y * cell < h; y++) {
    for (let x = 0; x * cell < w; x++) {
      // De 0 a 3,99: el entero elige el verde y la mitad alta añade trama
      const v =
        Math.min(0.999, noise(x / 8 + 40, y / 3 + 9) * 0.85 + hash(x, y) * 0.15) * 4;
      const tone = Math.max(0, Math.floor(v - 0.4));
      ctx.fillStyle = SKY[tone];
      ctx.fillRect(x * cell, y * cell, cell, cell);
      if ((v - 0.4) % 1 > 0.55 && tone < SKY.length - 1) {
        ctx.fillStyle = dithers[tone + 1];
        ctx.fillRect(x * cell, y * cell, cell, cell);
      }
    }
  }

  const url = canvas.toDataURL("image/png");
  const img = new Image();
  img.src = url;
  await img.decode().catch(() => {});
  document.documentElement.style.setProperty("--vt-sky", `url(${url})`);
  skyKey = key;
};

export function startPageTransitions(): void {
  if (!("startViewTransition" in document)) return;
  const root = document.documentElement;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  let running = false;

  // El fondo se prepara al acercarse a un enlace, no durante la carga
  const warm = (event: Event) => {
    const link = (event.target as Element | null)?.closest?.('a[href^="#"]');
    if (link && !reduce.matches) void prepareSky();
  };
  document.addEventListener("pointerover", warm, { passive: true });
  document.addEventListener("focusin", warm);

  document.addEventListener("click", async (event) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey ||
      reduce.matches
    )
      return;
    const link = (event.target as Element | null)?.closest<HTMLAnchorElement>(
      'a[href^="#"]'
    );
    const target = link && document.getElementById(link.hash.slice(1));
    if (!link || !target) return;

    event.preventDefault();
    if (running) return;
    running = true;
    const { hash: destination } = link;

    try {
      await prepareSky();
      root.classList.add("page-turn");
      const transition = document.startViewTransition(() => {
        target.scrollIntoView({ behavior: "instant", block: "start" });
        if (location.hash !== destination) history.pushState(null, "", destination);
        // El teclado y los lectores de pantalla continúan desde la sección
        target.setAttribute("tabindex", "-1");
        target.focus({ preventScroll: true });
      });
      await transition.finished;
    } catch {
      target.scrollIntoView({ behavior: "instant", block: "start" });
    } finally {
      root.classList.remove("page-turn");
      running = false;
    }
  });
}
