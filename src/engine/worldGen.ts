import type { AtlasDataset } from '../types/atlas';
import { ZB, ZB_DEFAULT } from './zones';

export const SS = 3; // Supersampling factor for smooth coastlines

function makeNoise(wd: number, ht: number, scale: number) {
  const gw = Math.ceil(wd / scale) + 3;
  const gh = Math.ceil(ht / scale) + 3;
  const g = new Float32Array(gw * gh);
  for (let i = 0; i < g.length; i++) g[i] = Math.random();
  return (px: number, py: number) => {
    const fx = px / scale;
    const fy = py / scale;
    const ix = fx | 0;
    const iy = fy | 0;
    const s = (t: number) => t * t * (3 - 2 * t);
    const u = s(fx - ix);
    const v = s(fy - iy);
    const a = g[iy * gw + ix];
    const b = g[iy * gw + ix + 1];
    const c = g[(iy + 1) * gw + ix];
    const d = g[(iy + 1) * gw + ix + 1];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}

export function generateTerrain(
  wd: number,
  ht: number,
  lat0: number,
  res: number,
  regId: Int16Array,
  atlas: AtlasDataset,
  hh: Float32Array,
  ff: Uint8Array
): void {
  const N = wd * ht;
  const raw = new Uint8Array(N);
  for (let i = 0; i < N; i++) raw[i] = regId[i] >= 0 ? 1 : 0;

  // Distance inland from sea (BFS up to 26 cells)
  const d = new Int16Array(N).fill(-1);
  const q: number[] = [];
  for (let i = 0; i < N; i++) {
    if (!raw[i]) {
      d[i] = 0;
      q.push(i);
    }
  }
  for (let h = 0; h < q.length; h++) {
    const i = q[h];
    if (d[i] >= 26) continue;
    const a = i % wd;
    const c = (i / wd) | 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const p = a + dx;
        const r = c + dy;
        if (p < 0 || r < 0 || p >= wd || r >= ht) continue;
        const j = r * wd + p;
        if (d[j] < 0) {
          d[j] = d[i] + 1;
          q.push(j);
        }
      }
    }
  }

  // Distance offshore from land (Chamfer 2-pass distance transform for bathymetry)
  const dw = new Float32Array(N);
  for (let i = 0; i < N; i++) dw[i] = raw[i] ? 0 : 1e4;
  for (let j = 0; j < ht; j++) {
    for (let a = 0; a < wd; a++) {
      const i = j * wd + a;
      let m = dw[i];
      if (a > 0) m = Math.min(m, dw[i - 1] + 1);
      if (j > 0) {
        m = Math.min(m, dw[i - wd] + 1);
        if (a > 0) m = Math.min(m, dw[i - wd - 1] + 1.414);
        if (a < wd - 1) m = Math.min(m, dw[i - wd + 1] + 1.414);
      }
      dw[i] = m;
    }
  }
  for (let j = ht - 1; j >= 0; j--) {
    for (let a = wd - 1; a >= 0; a--) {
      const i = j * wd + a;
      let m = dw[i];
      if (a < wd - 1) m = Math.min(m, dw[i + 1] + 1);
      if (j < ht - 1) {
        m = Math.min(m, dw[i + wd] + 1);
        if (a < wd - 1) m = Math.min(m, dw[i + wd + 1] + 1.414);
        if (a > 0) m = Math.min(m, dw[i + wd - 1] + 1.414);
      }
      dw[i] = m;
    }
  }

  const nA = makeNoise(wd, ht, 28);
  const nB = makeNoise(wd, ht, 12);
  const nC = makeNoise(wd, ht, 5);
  const nD = makeNoise(wd, ht, 3);

  for (let j = 0; j < ht; j++) {
    const lat = lat0 - (j + 0.5) * res;
    const isArctic = lat > 67 || lat < -60;
    for (let i = 0; i < wd; i++) {
      const k = j * wd + i;
      if (!raw[k]) {
        hh[k] = 0.135 + 0.25 * Math.min(1, dw[k] / 30) + 0.01 * nC(i, j);
        ff[k] = 0;
        continue;
      }
      const rid = regId[k];
      const reg = rid >= 0 ? atlas.regions[rid] : null;
      const z = reg ? ZB[reg.z] || ZB_DEFAULT : ZB_DEFAULT;
      const t = Math.min(1, (d[k] < 0 ? 26 : d[k]) / 18);
      const n = 0.58 * nA(i, j) + 0.3 * nB(i, j) + 0.12 * nC(i, j);

      let e =
        0.46 +
        0.048 * t +
        (n - 0.5) * 0.12 +
        z.h * Math.max(0.35, t) +
        Math.max(0, nC(i, j) - 0.56) * 0.85 * t;

      // River basin lowlands stay fertile and traversable
      if (reg && reg.wb.length > 0 && z.h < 0.15 && e > 0.72) {
        e = 0.62 + (e - 0.72) * 0.4;
      }

      if (z.a > 0.58) e = Math.min(e, 0.445);
      else if (z.a > 0.32) e = Math.min(e, 0.51);

      // Arctic glaciers / high polar caps
      if (isArctic && lat > 71 && n > 0.45) {
        e = Math.max(e, 0.91);
      }

      if (e < 0.405) e = 0.405;
      if (e > 0.995) e = 0.995;
      hh[k] = e;
      ff[k] = e >= 0.465 && e < 0.82 && nD(i, j) < z.f * 0.64 ? 1 : 0;
    }
  }
}

function terrainColor(
  i: number,
  wd: number,
  lat0: number,
  res: number,
  hh: Float32Array,
  ff: Uint8Array,
  darkMode: boolean
): [number, number, number] {
  const h = hh[i];
  const j = (i / wd) | 0;
  const lat = Math.abs(lat0 - (j + 0.5) * res);

  if (h < 0.3) {
    const t = Math.max(0, h / 0.3);
    return darkMode
      ? [Math.round(30 - 10 * t), Math.round(62 - 14 * t), Math.round(84 - 16 * t)]
      : [Math.round(196 - 52 * t), Math.round(224 - 44 * t), Math.round(238 - 34 * t)];
  }
  if (h < 0.4) {
    const t = (h - 0.3) / 0.1;
    return darkMode
      ? [Math.round(22 - 8 * t), Math.round(52 - 14 * t), Math.round(74 - 14 * t)]
      : [Math.round(154 - 44 * t), Math.round(192 - 40 * t), Math.round(212 - 32 * t)];
  }
  if (h < 0.45) {
    return darkMode ? [168, 149, 98] : [226, 208, 152];
  }
  if (h < 0.78) {
    if (lat > 65) {
      return ff[i] ? [74, 108, 86] : [162, 174, 156];
    }
    if (ff[i]) return darkMode ? [46, 98, 54] : [56, 120, 64];
    const t = h - 0.45;
    return darkMode
      ? [Math.round(92 + t * 55), Math.round(128 - t * 32), Math.round(68)]
      : [Math.round(122 + t * 68), Math.round(168 - t * 44), Math.round(88)];
  }
  if (h < 0.9) {
    const t = (h - 0.78) / 0.12;
    return darkMode
      ? [Math.round(108 + 46 * t), Math.round(102 + 44 * t), Math.round(94 + 44 * t)]
      : [Math.round(142 + 60 * t), Math.round(134 + 58 * t), Math.round(120 + 58 * t)];
  }
  return darkMode ? [216, 224, 232] : [242, 245, 249];
}

function waterDepthColor(h: number, darkMode: boolean): [number, number, number] {
  const t = Math.min(1, Math.max(0, (h - 0.12) / 0.27));
  const u = Math.sqrt(t);
  if (darkMode) {
    return [14 + 28 * u, 36 + 44 * u, 56 + 42 * u];
  }
  return [168 - 116 * u, 218 - 114 * u, 228 - 68 * u];
}

export function drawTerrainToCanvas(
  tc: HTMLCanvasElement,
  wd: number,
  ht: number,
  lat0: number,
  res: number,
  hh: Float32Array,
  ff: Uint8Array,
  darkMode: boolean
): void {
  const w = wd * SS;
  const H2 = ht * SS;
  if (tc.width !== w || tc.height !== H2) {
    tc.width = w;
    tc.height = H2;
  }
  const ctx = tc.getContext('2d');
  if (!ctx) return;

  const N = wd * ht;
  const im = ctx.createImageData(w, H2);
  const D = im.data;
  const sg = new Float32Array(N);
  const bl = new Float32Array(N);
  const hw = new Float32Array(N);

  for (let i = 0; i < N; i++) {
    sg[i] = hh[i] >= 0.4 ? 1 : -1;
    hw[i] = hh[i] < 0.4 ? hh[i] : 0.12;
  }

  for (let j = 0; j < ht; j++) {
    for (let a = 0; a < wd; a++) {
      let t = 0;
      let m = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const p = a + dx;
          const r = j + dy;
          if (p < 0 || r < 0 || p >= wd || r >= ht) continue;
          const k = dx && dy ? 1 : dx || dy ? 2 : 4;
          t += sg[r * wd + p] * k;
          m += k;
        }
      }
      bl[j * wd + a] = 0.5 * sg[j * wd + a] + (0.5 * t) / m;
    }
  }

  for (let py = 0; py < H2; py++) {
    const v = (py + 0.5) / SS - 0.5;
    const j0 = Math.max(0, Math.min(ht - 2, Math.floor(v)));
    const fy = Math.min(1, Math.max(0, v - j0));
    for (let px = 0; px < w; px++) {
      const u = (px + 0.5) / SS - 0.5;
      const a0 = Math.max(0, Math.min(wd - 2, Math.floor(u)));
      const fx = Math.min(1, Math.max(0, u - a0));
      const i0 = j0 * wd + a0;

      const s2 =
        (bl[i0] * (1 - fx) + bl[i0 + 1] * fx) * (1 - fy) +
        (bl[i0 + wd] * (1 - fx) + bl[i0 + wd + 1] * fx) * fy;
      const land = s2 >= 0;

      let n = (fy < 0.5 ? j0 : j0 + 1) * wd + (fx < 0.5 ? a0 : a0 + 1);
      if (land !== (hh[n] >= 0.4)) {
        let bd = 9;
        let bi = n;
        const ci = n % wd;
        const cj = (n / wd) | 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const p = ci + dx;
            const r = cj + dy;
            if (p < 0 || r < 0 || p >= wd || r >= ht) continue;
            const k = r * wd + p;
            if (hh[k] >= 0.4 !== land) continue;
            const dist = Math.hypot(p - u, r - v);
            if (dist < bd) {
              bd = dist;
              bi = k;
            }
          }
        }
        n = bi;
      }

      let c = land
        ? terrainColor(n, wd, lat0, res, hh, ff, darkMode)
        : waterDepthColor(
            (hw[i0] * (1 - fx) + hw[i0 + 1] * fx) * (1 - fy) +
              (hw[i0 + wd] * (1 - fx) + hw[i0 + wd + 1] * fx) * fy,
            darkMode
          );

      if (!land && s2 > -0.2) {
        const f = 0.5 * (1 + s2 / 0.2);
        const surf: [number, number, number] = darkMode ? [52, 98, 122] : [236, 246, 250];
        c = [
          c[0] + (surf[0] - c[0]) * f,
          c[1] + (surf[1] - c[1]) * f,
          c[2] + (surf[2] - c[2]) * f,
        ];
      }

      const o = (py * w + px) * 4;
      D[o] = c[0];
      D[o + 1] = c[1];
      D[o + 2] = c[2];
      D[o + 3] = 255;
    }
  }

  ctx.putImageData(im, 0, 0);
}
