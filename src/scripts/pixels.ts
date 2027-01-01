/** Utilidades comunes de los efectos de píxeles (banner, transición y pie). */

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export const smooth = (v: number) => v * v * (3 - 2 * v);

/** Pseudoaleatorio estable por celda, entre 0 y 1. */
export const hash = (x: number, y: number) => {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

/** Ruido suave: agrupa las celdas en manchas en vez de nieve. */
export const noise = (x: number, y: number) => {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = smooth(x - xi);
  const fy = smooth(y - yi);
  const top = hash(xi, yi) * (1 - fx) + hash(xi + 1, yi) * fx;
  const bottom = hash(xi, yi + 1) * (1 - fx) + hash(xi + 1, yi + 1) * fx;
  return top * (1 - fy) + bottom * fy;
};

/** Trama de puntos en damero; `dot` es el lado del punto en píxeles. */
export const ditherPattern = (
  ctx: CanvasRenderingContext2D,
  color: string,
  dot: number
): CanvasPattern | string => {
  const tile = document.createElement("canvas");
  tile.width = tile.height = dot * 2;
  const t = tile.getContext("2d");
  if (t) {
    t.fillStyle = color;
    t.fillRect(0, 0, dot, dot);
    t.fillRect(dot, dot, dot, dot);
  }
  return ctx.createPattern(tile, "repeat") ?? color;
};
