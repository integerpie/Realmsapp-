import React, { useEffect, useRef, useState } from 'react';
import { Expand, LocateFixed, Maximize2, Minimize2, Minus, Plus } from 'lucide-react';
import { BRUSH_TOOLS, type RealmapSimulation } from '../engine/simulation';
import type { HoverInfo, MapLens, ToolId } from '../types/atlas';

interface WorldCanvasProps {
  sim: RealmapSimulation;
  tool: ToolId;
  brush: number;
  speed: number;
  lens: MapLens;
  darkMode: boolean;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  kingdomNameInput: string;
  focusRequest: { x: number; y: number; seq: number } | null;
  onStatePulse: () => void;
  onHintChange: (msg: string) => void;
}

const ANIMAL_EMOJI: Record<string, string> = {
  sheep: '🐑',
  deer: '🦌',
  wolf: '🐺',
  fish: '🐟',
};

const T = 3;

function drawShipVector(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  sailCol: string,
  kind: 'b' | 'ws' | 'wb',
  sc: number,
  tm: number
) {
  const s = sc;

  if (kind === 'wb') {
    // Pulsing blockade indicator ring around anchored warship
    const pulse = 0.72 + Math.sin(tm * 4.5) * 0.28;
    ctx.strokeStyle = `rgba(239, 68, 68, ${pulse.toFixed(2)})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(px, py, 6.2 * s, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Sleek dark hull
  const hw = (kind === 'b' ? 4.4 : 5.6) * s;
  const hh = (kind === 'b' ? 1.8 : 2.1) * s;
  ctx.fillStyle = '#3b2416';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(px - hw, py + 0.8 * s);
  ctx.lineTo(px + hw, py + 0.8 * s);
  ctx.lineTo(px + hw * 0.65, py + 0.8 * s + hh);
  ctx.lineTo(px - hw * 0.65, py + 0.8 * s + hh);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (kind === 'b') {
    // Single triangular lateen sail in kingdom color
    ctx.fillStyle = sailCol;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(px - 0.5 * s, py - 4.8 * s);
    ctx.lineTo(px + 3.4 * s, py + 0.4 * s);
    ctx.lineTo(px - 1.6 * s, py + 0.4 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Twin-masted warship / galleon sails
    ctx.fillStyle = sailCol;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 0.85;
    // Main sail
    ctx.beginPath();
    ctx.moveTo(px - 1.2 * s, py - 5.4 * s);
    ctx.lineTo(px + 1.8 * s, py - 5.4 * s);
    ctx.lineTo(px + 2.4 * s, py + 0.3 * s);
    ctx.lineTo(px - 1.6 * s, py + 0.3 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Foresail
    ctx.beginPath();
    ctx.moveTo(px + 2.3 * s, py - 3.7 * s);
    ctx.lineTo(px + 4.5 * s, py + 0.3 * s);
    ctx.lineTo(px + 2.1 * s, py + 0.3 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Crimson war pennant on mainmast
    ctx.fillStyle = kind === 'wb' ? '#ef4444' : '#fbbf24';
    ctx.fillRect(px - 0.6 * s, py - 6.6 * s, 2.4 * s, 1.1 * s);
  }
}

export const WorldCanvas: React.FC<WorldCanvasProps> = ({
  sim,
  tool,
  brush,
  speed,
  lens,
  darkMode,
  isFullscreen,
  onToggleFullscreen,
  kingdomNameInput,
  focusRequest,
  onStatePulse,
  onHintChange,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const terrainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const WORLD_W = sim.wd * T;
  const WORLD_H = sim.ht * T;

  const sizeRef = useRef({ cw: 960, ch: 376, dpr: 1, initialized: false });
  const viewRef = useRef({ vz: 1, vx: 0, vy: 0, hx: -9, hy: -9 });
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const gestureRef = useRef({
    mode: 'none' as 'none' | 'pan' | 'brush' | 'tap' | 'pinch',
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    moved: false,
    pinched: false,
    prevMidX: 0,
    prevMidY: 0,
    prevDist: 0,
  });

  const propsRef = useRef({ tool, brush, speed, lens, darkMode, kingdomNameInput });
  propsRef.current = { tool, brush, speed, lens, darkMode, kingdomNameInput };

  const [hover, setHover] = useState<HoverInfo | null>(null);
  const [zoomLabel, setZoomLabel] = useState('1.0×');

  const getMinZoom = () => {
    const { cw, ch } = sizeRef.current;
    return Math.min(cw / WORLD_W, ch / WORLD_H);
  };

  const clampView = () => {
    const v = viewRef.current;
    const { cw, ch } = sizeRef.current;
    const minZ = Math.min(cw / WORLD_W, ch / WORLD_H);
    const maxZ = Math.max(12, minZ * 14);
    v.vz = Math.max(minZ, Math.min(maxZ, v.vz));

    const W = WORLD_W * v.vz;
    const H = WORLD_H * v.vz;
    if (W <= cw) v.vx = (cw - W) / 2;
    else v.vx = Math.min(0, Math.max(cw - W, v.vx));
    if (H <= ch) v.vy = (ch - H) / 2;
    else v.vy = Math.min(0, Math.max(ch - H, v.vy));
  };

  const updateZoomLabel = () => {
    const minZ = getMinZoom();
    if (minZ > 0) {
      setZoomLabel(`${(viewRef.current.vz / minZ).toFixed(1)}×`);
    }
  };

  const applyZoom = (nz: number, mx: number, my: number) => {
    const v = viewRef.current;
    const minZ = getMinZoom();
    const maxZ = Math.max(12, minZ * 14);
    const clamped = Math.max(minZ, Math.min(maxZ, nz));
    const k = clamped / v.vz;
    v.vx = mx - (mx - v.vx) * k;
    v.vy = my - (my - v.vy) * k;
    v.vz = clamped;
    clampView();
    updateZoomLabel();
  };

  const resetView = () => {
    const v = viewRef.current;
    const { cw, ch } = sizeRef.current;
    const minZ = Math.min(cw / WORLD_W, ch / WORLD_H);
    v.vz = minZ;
    v.vx = 0;
    v.vy = 0;
    clampView();
    updateZoomLabel();
  };

  // Measure container dynamically for crisp phone portrait, landscape, & desktop canvas sizing
  useEffect(() => {
    const container = containerRef.current;
    const cv = canvasRef.current;
    if (!container || !cv) return;

    const syncSize = () => {
      const rect = container.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = rect.width;
      const ch = rect.height;

      const prevMinZ = Math.min(sizeRef.current.cw / WORLD_W, sizeRef.current.ch / WORLD_H);
      const rel = prevMinZ > 0 ? viewRef.current.vz / prevMinZ : 1;

      sizeRef.current.cw = cw;
      sizeRef.current.ch = ch;
      sizeRef.current.dpr = dpr;

      cv.width = Math.max(1, Math.round(cw * dpr));
      cv.height = Math.max(1, Math.round(ch * dpr));

      const minZ = Math.min(cw / WORLD_W, ch / WORLD_H);
      const coverZ = Math.max(cw / WORLD_W, ch / WORLD_H);
      const v = viewRef.current;

      if (!sizeRef.current.initialized) {
        sizeRef.current.initialized = true;
        if (cw < 700 && ch > cw * 0.6) {
          // On narrow portrait phones, start moderately zoomed so continents fill the frame cleanly
          v.vz = Math.min(coverZ, minZ * 2.1);
          const cap =
            sim.C.find((c) => c.k === sim.sel && c.cap) ||
            sim.C.find((c) => c.cap) ||
            sim.C[0];
          if (cap) {
            v.vx = cw / 2 - (cap.x + 0.5) * T * v.vz;
            v.vy = ch / 2 - (cap.y + 0.5) * T * v.vz;
          } else {
            v.vx = cw / 2 - WORLD_W * v.vz * 0.52;
            v.vy = ch / 2 - WORLD_H * v.vz * 0.45;
          }
        } else {
          v.vz = minZ;
          v.vx = 0;
          v.vy = 0;
        }
      } else {
        // Keep relative zoom consistent when rotating portrait <-> landscape or toggling fullscreen
        v.vz = Math.max(minZ, minZ * rel);
      }

      clampView();
      updateZoomLabel();
    };

    syncSize();
    const ro = new ResizeObserver(syncSize);
    ro.observe(container);
    return () => ro.disconnect();
  }, [WORLD_W, WORLD_H, sim, isFullscreen]);

  // Focus camera on a kingdom's capital when requested
  useEffect(() => {
    if (!focusRequest) return;
    const { cw, ch } = sizeRef.current;
    const minZ = Math.min(cw / WORLD_W, ch / WORLD_H);
    const v = viewRef.current;
    const targetZ = Math.max(v.vz, minZ * 3.0);
    v.vz = targetZ;
    v.vx = cw / 2 - (focusRequest.x + 0.5) * T * targetZ;
    v.vy = ch / 2 - (focusRequest.y + 0.5) * T * targetZ;
    clampView();
    updateZoomLabel();
  }, [focusRequest, WORLD_W, WORLD_H]);

  // Redraw terrain when darkMode toggles
  useEffect(() => {
    sim.dT = true;
  }, [darkMode, sim]);

  // Repaint overlay immediately when lens switches
  useEffect(() => {
    sim.lens = lens;
    sim.dO = true;
  }, [lens, sim]);

  // Main 60fps simulation & render loop (capped steps per frame for smooth mobile FPS)
  useEffect(() => {
    if (!terrainCanvasRef.current) {
      terrainCanvasRef.current = document.createElement('canvas');
    }
    if (!overlayCanvasRef.current) {
      overlayCanvasRef.current = document.createElement('canvas');
    }
    const tc = terrainCanvasRef.current;
    const oc = overlayCanvasRef.current;

    let raf = 0;
    let last = performance.now();
    let acc = 0;
    let uiT = 0;
    const subs = new Set<number>();

    const frame = (t: number) => {
      const dt = Math.min(t - last, 120);
      last = t;
      const cur = propsRef.current;

      acc = Math.min(acc + dt * cur.speed, 320);
      let steps = 0;
      while (acc >= 150 && steps < 2) {
        acc -= 150;
        sim.step();
        steps++;
      }

      if (sim.dT) {
        sim.renderTerrain(tc, cur.darkMode);
      }
      if (sim.dO || sim.sigOverlay() !== sim.ovSig) {
        sim.paintOverlay(oc);
        sim.dO = false;
      }

      const cv = canvasRef.current;
      if (cv) {
        const ctx = cv.getContext('2d');
        if (ctx) {
          const v = viewRef.current;
          const { cw, ch, dpr } = sizeRef.current;
          const minZ = Math.max(0.01, Math.min(cw / WORLD_W, ch / WORLD_H));
          const relZoom = v.vz / minZ;

          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, cw, ch);

          ctx.save();
          ctx.translate(v.vx, v.vy);
          ctx.scale(v.vz, v.vz);
          ctx.imageSmoothingEnabled = true;
          ctx.drawImage(tc, 0, 0, WORLD_W, WORLD_H);
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(oc, 0, 0, WORLD_W, WORLD_H);
          ctx.restore();

          const tm = t / 1000;
          subs.clear();
          if (sim.sel >= 0) {
            for (const z of sim.K) {
              if (z.over === sim.sel) subs.add(z.id);
            }
          }

          // Proportional compact city markers (no floating names cluttering the map)
          const zoomScale = Math.pow(Math.max(1, relZoom), 0.42);
          for (const c of sim.C) {
            const k = sim.kget(c.k);
            if (!k) continue;
            const isSelK = c.k === sim.sel;
            const isSubK = subs.has(c.k);
            if (!c.cap && !isSelK && !isSubK && relZoom < 1.55) continue;

            const px = (c.x + 0.5) * T * v.vz + v.vx;
            const py = (c.y + 0.5) * T * v.vz + v.vy;
            if (px < -16 || py < -16 || px > cw + 16 || py > ch + 16) continue;

            const baseR = c.cap
              ? 1.55 + Math.min(c.pop / 30, 1.35)
              : 1.05 + Math.min(c.pop / 36, 1.0);
            const s = Math.min(c.cap ? 5.8 : 4.2, Math.max(c.cap ? 2.0 : 1.4, baseR * zoomScale));

            if (isSelK) {
              ctx.fillStyle = 'rgba(255,255,255,0.34)';
              ctx.beginPath();
              ctx.arc(px, py, s * 1.9, 0, Math.PI * 2);
              ctx.fill();
            } else if (isSubK) {
              ctx.fillStyle = 'rgba(255,210,63,0.26)';
              ctx.beginPath();
              ctx.arc(px, py, s * 1.6, 0, Math.PI * 2);
              ctx.fill();
            }

            // Orbiting citizen sparks only when zoomed in
            if (relZoom >= 2.2) {
              for (let i = 0, n = Math.min((c.pop / 6) | 0, 4); i < n; i++) {
                const a = i * 2.1 + tm * (i % 2 ? 0.7 : -0.5);
                ctx.fillStyle = 'rgba(255,255,255,0.85)';
                ctx.fillRect(px + Math.cos(a) * (s + 3) - 0.8, py + Math.sin(a) * (s + 2.8) - 0.8, 1.6, 1.6);
              }
            }

            ctx.fillStyle = k.col;
            const isAl = sim.allianceSelection && sim.allianceSelection.includes(c.k);
            ctx.strokeStyle = isAl
              ? '#ffd23f'
              : isSelK
                ? '#ffffff'
                : isSubK
                  ? '#ffe9a8'
                  : '#151515';
            ctx.lineWidth = isAl || isSelK ? 1.8 : 0.9;
            ctx.fillRect(px - s, py - s, s * 2, s * 2);
            ctx.strokeRect(px - s, py - s, s * 2, s * 2);

            if (c.cap) {
              // Subtle gold crown pip instead of oversized star icon
              const cs = Math.max(1.2, s * 0.42);
              ctx.fillStyle = '#ffd23f';
              ctx.fillRect(px - cs, py - cs, cs * 2, cs * 2);
            }
          }

          // Wildlife (shown when zoomed moderately)
          if (sim.AN.length > 0 && relZoom >= 1.25) {
            ctx.font = '10px system-ui';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            for (const a of sim.AN) {
              const ax = (a.x + 0.5) * T * v.vz + v.vx;
              const ay = (a.y + 0.5) * T * v.vz + v.vy;
              if (ax < -14 || ay < -14 || ax > cw + 14 || ay > ch + 14) continue;
              ctx.fillText(ANIMAL_EMOJI[a.t] || '🐾', ax, ay);
            }
          }

          // Vector Ships & Units
          const shipScale = Math.min(1.35, Math.max(0.75, Math.pow(Math.max(1, relZoom), 0.28)));
          for (const u of sim.U) {
            const k = sim.kget(u.k);
            const px = (u.x + 0.5) * T * v.vz + v.vx;
            const py = (u.y + 0.5) * T * v.vz + v.vy;
            if (px < -18 || py < -18 || px > cw + 18 || py > ch + 18) continue;

            const col = k ? k.col : '#ffffff';
            if (u.t === 'b' || u.t === 'ws' || u.t === 'wb') {
              drawShipVector(ctx, px, py, col, u.t, shipScale, tm);
              continue;
            }

            if (u.t === 'w') {
              const r = 3.1 * shipScale;
              ctx.fillStyle = col;
              ctx.strokeStyle = '#ef4444';
              ctx.lineWidth = 1.4;
              ctx.beginPath();
              ctx.moveTo(px, py - r);
              ctx.lineTo(px + r, py);
              ctx.lineTo(px, py + r);
              ctx.lineTo(px - r, py);
              ctx.closePath();
              ctx.fill();
              ctx.stroke();
            } else {
              ctx.fillStyle = col;
              ctx.strokeStyle = '#ffffff';
              ctx.lineWidth = 1.2;
              ctx.beginPath();
              ctx.arc(px, py, 2.2 * shipScale, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
            }
          }

          // Brush preview circle
          if (sim.ok(v.hx, v.hy) && (BRUSH_TOOLS.has(cur.tool) || cur.tool === 'smite')) {
            const r = (cur.tool === 'smite' ? Math.max(cur.brush, 3) : cur.brush) * T * v.vz;
            ctx.strokeStyle = cur.darkMode ? 'rgba(255,255,255,0.6)' : 'rgba(15,23,42,0.55)';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc((v.hx + 0.5) * T * v.vz + v.vx, (v.hy + 0.5) * T * v.vz + v.vy, r, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
      }

      if (steps > 0 && t - uiT > 950) {
        onStatePulse();
        uiT = t;
      }

      raf = requestAnimationFrame(frame);
    };

    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [sim, WORLD_W, WORLD_H, onStatePulse]);

  const toGridCoords = (clientX: number, clientY: number) => {
    const cv = canvasRef.current;
    if (!cv) return { hx: -9, hy: -9 };
    const r = cv.getBoundingClientRect();
    const X = clientX - r.left;
    const Y = clientY - r.top;
    const v = viewRef.current;
    return {
      hx: Math.floor((X - v.vx) / v.vz / T),
      hy: Math.floor((Y - v.vy) / v.vz / T),
    };
  };

  const applyInteraction = (clientX: number, clientY: number, isInitialClick: boolean) => {
    const { hx, hy } = toGridCoords(clientX, clientY);
    viewRef.current.hx = hx;
    viewRef.current.hy = hy;
    setHover(sim.hoverInfoAt(hx, hy));

    if (!sim.ok(hx, hy)) return;
    if (sim.allianceSelection) {
      if (isInitialClick) {
        sim.handleClick(hx, hy, tool, brush, kingdomNameInput);
        onHintChange(sim.hintMessage);
        onStatePulse();
      }
      return;
    }

    if (BRUSH_TOOLS.has(tool)) {
      sim.paintBrush(hx, hy, tool, brush);
      if (isInitialClick) onStatePulse();
    } else if (isInitialClick) {
      sim.handleClick(hx, hy, tool, brush, kingdomNameInput);
      onHintChange(sim.hintMessage);
      onStatePulse();
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const cv = canvasRef.current;
    if (!cv) return;
    const r = cv.getBoundingClientRect();
    const mx = e.clientX - r.left;
    const my = e.clientY - r.top;
    applyZoom(viewRef.current.vz * (e.deltaY < 0 ? 1.25 : 1 / 1.25), mx, my);
  };

  const initPinchFromPointers = (rect: DOMRect) => {
    const pts = Array.from(pointersRef.current.values());
    if (pts.length < 2) return;
    const g = gestureRef.current;
    g.mode = 'pinch';
    g.pinched = true;
    g.prevMidX = (pts[0].x + pts[1].x) / 2 - rect.left;
    g.prevMidY = (pts[0].y + pts[1].y) / 2 - rect.top;
    g.prevDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
  };

  const selectedK = sim.kget(sim.sel);
  const selectedCap = selectedK
    ? sim.C.find((c) => c.k === selectedK.id && c.cap) || sim.C.find((c) => c.k === selectedK.id)
    : null;

  return (
    <div
      ref={containerRef}
      className={
        isFullscreen
          ? 'relative w-full h-full overflow-hidden bg-[#8dc0d4] dark:bg-[#122a3d]'
          : 'relative w-full aspect-[4/3] min-h-[240px] max-h-[45dvh] max-lg:landscape:aspect-auto max-lg:landscape:h-[calc(100dvh-146px)] max-lg:landscape:max-h-none md:aspect-[480/188] md:max-h-none overflow-hidden rounded-xl border border-stone-200 dark:border-stone-800 bg-[#8dc0d4] dark:bg-[#122a3d] shadow-sm'
      }
    >
      <canvas
        ref={canvasRef}
        onWheel={handleWheel}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          const rect = e.currentTarget.getBoundingClientRect();

          if (pointersRef.current.size >= 2) {
            initPinchFromPointers(rect);
            return;
          }

          const g = gestureRef.current;
          g.startX = e.clientX;
          g.startY = e.clientY;
          g.lastX = e.clientX;
          g.lastY = e.clientY;
          g.moved = false;
          g.pinched = false;

          if (tool === 'pan' || e.button === 1) {
            g.mode = 'pan';
          } else if (BRUSH_TOOLS.has(tool)) {
            g.mode = 'brush';
            applyInteraction(e.clientX, e.clientY, true);
          } else {
            g.mode = 'tap';
          }
        }}
        onPointerMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          if (pointersRef.current.has(e.pointerId)) {
            pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          }

          const g = gestureRef.current;
          const v = viewRef.current;

          if (pointersRef.current.size >= 2) {
            const pts = Array.from(pointersRef.current.values());
            const midX = (pts[0].x + pts[1].x) / 2 - rect.left;
            const midY = (pts[0].y + pts[1].y) / 2 - rect.top;
            const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);

            if (g.mode !== 'pinch' || g.prevDist <= 0) {
              initPinchFromPointers(rect);
              return;
            }

            v.vx += midX - g.prevMidX;
            v.vy += midY - g.prevMidY;
            applyZoom(v.vz * (dist / g.prevDist), midX, midY);

            g.prevMidX = midX;
            g.prevMidY = midY;
            g.prevDist = dist;
            return;
          }

          if (pointersRef.current.size === 1) {
            const distMoved = Math.hypot(e.clientX - g.startX, e.clientY - g.startY);
            if (distMoved > 6) g.moved = true;

            if (g.mode === 'pan') {
              v.vx += e.clientX - g.lastX;
              v.vy += e.clientY - g.lastY;
              g.lastX = e.clientX;
              g.lastY = e.clientY;
              clampView();
              return;
            }

            if (g.mode === 'tap' && tool === 'inspect' && g.moved) {
              g.mode = 'pan';
              v.vx += e.clientX - g.lastX;
              v.vy += e.clientY - g.lastY;
              g.lastX = e.clientX;
              g.lastY = e.clientY;
              clampView();
              return;
            }

            if (g.mode === 'brush') {
              applyInteraction(e.clientX, e.clientY, false);
            }
            g.lastX = e.clientX;
            g.lastY = e.clientY;
            return;
          }

          const { hx, hy } = toGridCoords(e.clientX, e.clientY);
          v.hx = hx;
          v.hy = hy;
          setHover(sim.hoverInfoAt(hx, hy));
        }}
        onPointerUp={(e) => {
          pointersRef.current.delete(e.pointerId);
          const g = gestureRef.current;

          if (pointersRef.current.size === 0) {
            if (g.mode === 'tap' && !g.pinched && !g.moved) {
              applyInteraction(e.clientX, e.clientY, true);
            }
            g.mode = 'none';
            g.pinched = false;
            g.moved = false;
          } else if (pointersRef.current.size === 1) {
            const rem = Array.from(pointersRef.current.values())[0];
            g.lastX = rem.x;
            g.lastY = rem.y;
            g.mode = 'pan';
          }
        }}
        onPointerCancel={(e) => {
          pointersRef.current.delete(e.pointerId);
          if (pointersRef.current.size === 0) {
            gestureRef.current.mode = 'none';
            gestureRef.current.pinched = false;
          }
        }}
        onPointerLeave={() => {
          if (pointersRef.current.size === 0) {
            viewRef.current.hx = -9;
            setHover(null);
          }
        }}
        className={`block w-full h-full touch-none select-none ${
          tool === 'pan' ? 'cursor-grab active:cursor-grabbing' : 'cursor-crosshair'
        }`}
      />

      {/* Landscape / Fullscreen Toggle */}
      <button
        type="button"
        onClick={onToggleFullscreen}
        title={isFullscreen ? 'Exit fullscreen landscape view' : 'Fullscreen / Landscape view'}
        className="absolute right-2.5 sm:right-3 top-2.5 sm:top-3 z-10 w-9 h-9 md:w-8 md:h-8 flex items-center justify-center rounded-lg border border-stone-200 dark:border-stone-700 bg-white/92 dark:bg-stone-900/92 text-stone-700 dark:text-stone-200 hover:bg-white dark:hover:bg-stone-800 shadow-sm transition-colors"
      >
        {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Expand className="w-4 h-4" />}
      </button>

      {/* Zoom & Camera Controls */}
      <div className="absolute right-2.5 sm:right-3 bottom-2.5 sm:bottom-3 flex flex-col gap-1.5 z-10">
        {selectedCap && (
          <button
            type="button"
            onClick={() => {
              const { cw, ch } = sizeRef.current;
              const minZ = Math.min(cw / WORLD_W, ch / WORLD_H);
              const v = viewRef.current;
              const nz = Math.max(v.vz, minZ * 3.0);
              v.vz = nz;
              v.vx = cw / 2 - (selectedCap.x + 0.5) * T * nz;
              v.vy = ch / 2 - (selectedCap.y + 0.5) * T * nz;
              clampView();
              updateZoomLabel();
            }}
            title={`Center on ${selectedK?.name}`}
            className="w-9 h-9 md:w-8 md:h-8 flex items-center justify-center rounded-lg border border-stone-200 dark:border-stone-700 bg-white/92 dark:bg-stone-900/92 text-stone-700 dark:text-stone-200 hover:bg-white dark:hover:bg-stone-800 shadow-sm transition-colors"
          >
            <LocateFixed className="w-4 h-4" />
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            const { cw, ch } = sizeRef.current;
            applyZoom(viewRef.current.vz * 1.4, cw / 2, ch / 2);
          }}
          title="Zoom in"
          className="w-9 h-9 md:w-8 md:h-8 flex items-center justify-center rounded-lg border border-stone-200 dark:border-stone-700 bg-white/92 dark:bg-stone-900/92 text-stone-700 dark:text-stone-200 hover:bg-white dark:hover:bg-stone-800 shadow-sm transition-colors"
        >
          <Plus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => {
            const { cw, ch } = sizeRef.current;
            applyZoom(viewRef.current.vz / 1.4, cw / 2, ch / 2);
          }}
          title="Zoom out"
          className="w-9 h-9 md:w-8 md:h-8 flex items-center justify-center rounded-lg border border-stone-200 dark:border-stone-700 bg-white/92 dark:bg-stone-900/92 text-stone-700 dark:text-stone-200 hover:bg-white dark:hover:bg-stone-800 shadow-sm transition-colors"
        >
          <Minus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={resetView}
          title={`Reset zoom (${zoomLabel})`}
          className="w-9 h-9 md:w-8 md:h-8 flex items-center justify-center rounded-lg border border-stone-200 dark:border-stone-700 bg-white/92 dark:bg-stone-900/92 text-stone-700 dark:text-stone-200 hover:bg-white dark:hover:bg-stone-800 shadow-sm transition-colors"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Live Cartographic Hover / Tap Readout */}
      {hover && (
        <div className="pointer-events-none absolute left-2.5 sm:left-3 bottom-2.5 sm:bottom-3 max-w-[calc(100%-60px)] rounded-lg border border-stone-200/90 dark:border-stone-700/90 bg-white/92 dark:bg-stone-900/92 px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs text-stone-700 dark:text-stone-200 shadow-sm backdrop-blur-sm">
          <div className="flex flex-wrap items-center gap-x-1.5 sm:gap-x-2 gap-y-0.5">
            <span className="font-semibold text-stone-900 dark:text-stone-50">
              {hover.city
                ? `${hover.city.name} (${hover.city.pop | 0}/${hover.city.cv | 0})`
                : hover.region
                  ? hover.region.name
                  : hover.isLand
                    ? 'Unmapped Land'
                    : 'Open Ocean'}
            </span>
            {hover.region && (
              <>
                <span className="text-stone-400" aria-hidden="true">·</span>
                <span className="text-stone-600 dark:text-stone-300">{hover.region.country}</span>
                <span className="hidden sm:inline text-stone-400" aria-hidden="true">·</span>
                <span className="hidden sm:inline text-stone-500 dark:text-stone-400">
                  {sim.atlas.branches[hover.region.b]?.[0]?.split('(')[0].trim() || hover.region.b}
                </span>
                <span className="hidden sm:inline text-stone-400" aria-hidden="true">·</span>
                <span className="hidden sm:inline text-stone-500 dark:text-stone-400">
                  {sim.atlas.religions[hover.region.r] || hover.region.r}
                </span>
              </>
            )}
            {hover.owner && (
              <>
                <span className="text-stone-400" aria-hidden="true">·</span>
                <span className="font-medium text-teal-700 dark:text-teal-300">
                  {hover.owner.name}
                </span>
              </>
            )}
            <span className="hidden md:inline text-stone-400" aria-hidden="true">·</span>
            <span className="hidden md:inline font-mono tabular-nums text-stone-400">
              {hover.lat.toFixed(1)}°, {hover.lon.toFixed(1)}°
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
