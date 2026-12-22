import React, { useEffect, useRef, useState } from 'react';
import { LocateFixed, Maximize2, Minus, Plus } from 'lucide-react';
import { BRUSH_TOOLS, type RealmapSimulation } from '../engine/simulation';
import type { HoverInfo, MapLens, ToolId } from '../types/atlas';

interface WorldCanvasProps {
  sim: RealmapSimulation;
  tool: ToolId;
  brush: number;
  speed: number;
  lens: MapLens;
  darkMode: boolean;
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

export const WorldCanvas: React.FC<WorldCanvasProps> = ({
  sim,
  tool,
  brush,
  speed,
  lens,
  darkMode,
  kingdomNameInput,
  focusRequest,
  onStatePulse,
  onHintChange,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const terrainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const viewRef = useRef({ vz: 1, vx: 0, vy: 0, panX: 0, panY: 0, down: 0, hx: -9, hy: -9 });
  const propsRef = useRef({ tool, brush, speed, lens, darkMode, kingdomNameInput });
  propsRef.current = { tool, brush, speed, lens, darkMode, kingdomNameInput };

  const [hover, setHover] = useState<HoverInfo | null>(null);
  const [zoomLabel, setZoomLabel] = useState('1.0×');

  // Logical canvas pixel dimensions: 480 * 3 = 1440, 188 * 3 = 564
  const T = 3;
  const CW = sim.wd * T;
  const CH = sim.ht * T;

  const clampView = () => {
    const v = viewRef.current;
    const W = CW * v.vz;
    const H = CH * v.vz;
    if (W <= CW) v.vx = (CW - W) / 2;
    else v.vx = Math.min(0, Math.max(CW - W, v.vx));
    if (H <= CH) v.vy = (CH - H) / 2;
    else v.vy = Math.min(0, Math.max(CH - H, v.vy));
  };

  const applyZoom = (nz: number, mx: number, my: number) => {
    const v = viewRef.current;
    const clamped = Math.max(1, Math.min(12, nz));
    const k = clamped / v.vz;
    v.vx = mx - (mx - v.vx) * k;
    v.vy = my - (my - v.vy) * k;
    v.vz = clamped;
    clampView();
    setZoomLabel(`${clamped.toFixed(1)}×`);
  };

  const resetView = () => {
    const v = viewRef.current;
    v.vz = 1;
    v.vx = 0;
    v.vy = 0;
    clampView();
    setZoomLabel('1.0×');
  };

  // Focus camera on a kingdom's capital when requested
  useEffect(() => {
    if (!focusRequest) return;
    const v = viewRef.current;
    const targetZ = Math.max(v.vz, 3.2);
    v.vz = targetZ;
    v.vx = CW / 2 - (focusRequest.x + 0.5) * T * targetZ;
    v.vy = CH / 2 - (focusRequest.y + 0.5) * T * targetZ;
    clampView();
    setZoomLabel(`${targetZ.toFixed(1)}×`);
  }, [focusRequest, CW, CH]);

  // Redraw terrain when darkMode toggles
  useEffect(() => {
    sim.dT = true;
  }, [darkMode, sim]);

  // Repaint overlay immediately when lens switches
  useEffect(() => {
    sim.lens = lens;
    sim.dO = true;
  }, [lens, sim]);

  // Main 60fps simulation & render loop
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

    const frame = (t: number) => {
      const dt = Math.min(t - last, 200);
      last = t;
      const cur = propsRef.current;

      acc += dt * cur.speed;
      let stepped = false;
      while (acc >= 150) {
        acc -= 150;
        sim.step();
        stepped = true;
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
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.clearRect(0, 0, CW, CH);

          ctx.setTransform(v.vz, 0, 0, v.vz, v.vx, v.vy);
          ctx.imageSmoothingEnabled = true;
          ctx.drawImage(tc, 0, 0, CW, CH);
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(oc, 0, 0, CW, CH);
          ctx.setTransform(1, 0, 0, 1, 0, 0);

          const tm = t / 1000;
          const sc = v.vz > 1.3 ? 1 : 0.82;
          const bigs = new Set(
            sim.C.filter((c) => c.cap)
              .sort((a, b) => b.pop - a.pop)
              .slice(0, 22)
              .map((c) => c.id)
          );
          const subs = new Set(sim.K.filter((z) => z.over === sim.sel).map((z) => z.id));

          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';

          for (const c of sim.C) {
            const k = sim.kget(c.k);
            if (!k) continue;
            if (!c.cap && c.k !== sim.sel && !subs.has(c.k) && v.vz < 1.55) continue;

            const px = (c.x + 0.5) * T * v.vz + v.vx;
            const py = (c.y + 0.5) * T * v.vz + v.vy;
            if (px < -50 || py < -50 || px > CW + 50 || py > CH + 50) continue;

            const s = (2.8 + Math.min(c.pop / 10, 3.8) + (c.cap ? 1.2 : 0)) * sc;

            // Orbiting citizen sparks
            for (let i = 0, n = Math.min((c.pop / 5) | 0, 5); i < n; i++) {
              const a = i * 2.1 + tm * (i % 2 ? 0.7 : -0.5);
              ctx.fillStyle = 'rgba(255,255,255,0.88)';
              ctx.fillRect(px + Math.cos(a) * (s + 4) - 1, py + Math.sin(a) * (s + 3.5) - 1, 2, 2);
            }

            if (c.k === sim.sel) {
              ctx.fillStyle = 'rgba(255,255,255,0.34)';
              ctx.beginPath();
              ctx.arc(px, py, s * 1.85, 0, Math.PI * 2);
              ctx.fill();
            } else if (subs.has(c.k)) {
              ctx.fillStyle = 'rgba(255,210,63,0.28)';
              ctx.beginPath();
              ctx.arc(px, py, s * 1.55, 0, Math.PI * 2);
              ctx.fill();
            }

            ctx.fillStyle = k.col;
            const isAl = sim.allianceSelection && sim.allianceSelection.includes(c.k);
            ctx.strokeStyle = isAl
              ? '#ffd23f'
              : c.k === sim.sel
                ? '#ffffff'
                : subs.has(c.k)
                  ? '#ffe9a8'
                  : '#151515';
            ctx.lineWidth = isAl || c.k === sim.sel ? 2.2 : subs.has(c.k) ? 1.6 : 1.1;
            ctx.beginPath();
            ctx.rect(px - s, py - s, s * 2, s * 2);
            ctx.fill();
            ctx.stroke();

            if (c.cap) {
              ctx.fillStyle = '#ffd23f';
              ctx.font = 'bold 9px "Plus Jakarta Sans", system-ui';
              ctx.fillText('★', px, py + 0.5);
            }

            if (
              c.k === sim.sel ||
              subs.has(c.k) ||
              v.vz >= 2.25 ||
              (c.cap && (v.vz >= 1.35 || bigs.has(c.id)))
            ) {
              ctx.font = '600 10px "Plus Jakarta Sans", system-ui';
              ctx.lineWidth = 3;
              ctx.strokeStyle = 'rgba(15, 23, 42, 0.8)';
              ctx.fillStyle = '#f8fafc';
              ctx.strokeText(c.name, px, py - s - 7);
              ctx.fillText(c.name, px, py - s - 7);
            }
          }

          // Wildlife
          ctx.font = '10px system-ui';
          for (const a of sim.AN) {
            const ax = (a.x + 0.5) * T * v.vz + v.vx;
            const ay = (a.y + 0.5) * T * v.vz + v.vy;
            if (ax < -16 || ay < -16 || ax > CW + 16 || ay > CH + 16) continue;
            ctx.fillText(ANIMAL_EMOJI[a.t] || '🐾', ax, ay);
          }

          // Units & Ships
          ctx.font = 'bold 11px system-ui';
          for (const u of sim.U) {
            const k = sim.kget(u.k);
            const px = (u.x + 0.5) * T * v.vz + v.vx;
            const py = (u.y + 0.5) * T * v.vz + v.vy;
            if (px < -20 || py < -20 || px > CW + 20 || py > CH + 20) continue;

            if (u.t === 'b' || u.t === 'ws' || u.t === 'wb') {
              ctx.fillStyle = '#ffffff';
              ctx.fillText(u.t === 'b' ? '⛵' : u.t === 'wb' ? '⚓' : '🚢', px, py);
              ctx.fillStyle = k ? k.col : '#ffffff';
              ctx.fillRect(px - 3, py + 5.5, 6, 2);
              continue;
            }

            ctx.fillStyle = k ? k.col : '#ffffff';
            ctx.strokeStyle = u.t === 'w' ? '#ef4444' : '#ffffff';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.arc(px, py, u.t === 'w' ? 3.5 : 2.6, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }

          // Brush preview circle
          if (sim.ok(v.hx, v.hy) && (BRUSH_TOOLS.has(cur.tool) || cur.tool === 'smite')) {
            const r = (cur.tool === 'smite' ? Math.max(cur.brush, 3) : cur.brush) * T * v.vz;
            ctx.strokeStyle = cur.darkMode ? 'rgba(255,255,255,0.6)' : 'rgba(15,23,42,0.55)';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.arc((v.hx + 0.5) * T * v.vz + v.vx, (v.hy + 0.5) * T * v.vz + v.vy, r, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
      }

      if (stepped || t - uiT > 650) {
        if (t - uiT > 650) {
          onStatePulse();
          uiT = t;
        }
      }

      raf = requestAnimationFrame(frame);
    };

    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [sim, CW, CH, onStatePulse]);

  const toGridCoords = (clientX: number, clientY: number) => {
    const cv = canvasRef.current;
    if (!cv) return { hx: -9, hy: -9 };
    const r = cv.getBoundingClientRect();
    const X = ((clientX - r.left) * CW) / r.width;
    const Y = ((clientY - r.top) * CH) / r.height;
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
    const mx = ((e.clientX - r.left) * CW) / r.width;
    const my = ((e.clientY - r.top) * CH) / r.height;
    applyZoom(viewRef.current.vz * (e.deltaY < 0 ? 1.25 : 1 / 1.25), mx, my);
  };

  const selectedK = sim.kget(sim.sel);
  const selectedCap = selectedK ? sim.C.find((c) => c.k === selectedK.id && c.cap) || sim.C.find((c) => c.k === selectedK.id) : null;

  return (
    <div className="relative overflow-hidden rounded-xl border border-stone-200 dark:border-stone-800 bg-sky-100 dark:bg-slate-950 shadow-sm">
      <canvas
        ref={canvasRef}
        width={CW}
        height={CH}
        onWheel={handleWheel}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          const v = viewRef.current;
          if (tool === 'pan' || e.button === 1) {
            v.down = 2;
            v.panX = e.clientX;
            v.panY = e.clientY;
            return;
          }
          v.down = 1;
          applyInteraction(e.clientX, e.clientY, true);
        }}
        onPointerMove={(e) => {
          const v = viewRef.current;
          if (v.down === 2) {
            const r = e.currentTarget.getBoundingClientRect();
            v.vx += ((e.clientX - v.panX) * CW) / r.width;
            v.vy += ((e.clientY - v.panY) * CH) / r.height;
            v.panX = e.clientX;
            v.panY = e.clientY;
            clampView();
            return;
          }
          if (v.down === 1) {
            applyInteraction(e.clientX, e.clientY, false);
          } else {
            const { hx, hy } = toGridCoords(e.clientX, e.clientY);
            v.hx = hx;
            v.hy = hy;
            setHover(sim.hoverInfoAt(hx, hy));
          }
        }}
        onPointerUp={() => {
          viewRef.current.down = 0;
        }}
        onPointerLeave={() => {
          viewRef.current.hx = -9;
          viewRef.current.down = 0;
          setHover(null);
        }}
        className={`block w-full h-auto touch-none select-none ${
          tool === 'pan' ? 'cursor-grab active:cursor-grabbing' : 'cursor-crosshair'
        }`}
      />

      {/* Zoom & Camera Controls */}
      <div className="absolute right-3 bottom-3 flex flex-col gap-1.5 z-10">
        {selectedCap && (
          <button
            type="button"
            onClick={() => {
              const v = viewRef.current;
              const nz = Math.max(v.vz, 3.2);
              v.vz = nz;
              v.vx = CW / 2 - (selectedCap.x + 0.5) * T * nz;
              v.vy = CH / 2 - (selectedCap.y + 0.5) * T * nz;
              clampView();
              setZoomLabel(`${nz.toFixed(1)}×`);
            }}
            title={`Center on ${selectedK?.name}`}
            className="w-8 h-8 flex items-center justify-center rounded-lg border border-stone-200 dark:border-stone-700 bg-white/90 dark:bg-stone-900/90 text-stone-700 dark:text-stone-200 hover:bg-white dark:hover:bg-stone-800 shadow-sm transition-colors"
          >
            <LocateFixed className="w-4 h-4" />
          </button>
        )}
        <button
          type="button"
          onClick={() => applyZoom(viewRef.current.vz * 1.4, CW / 2, CH / 2)}
          title="Zoom in"
          className="w-8 h-8 flex items-center justify-center rounded-lg border border-stone-200 dark:border-stone-700 bg-white/90 dark:bg-stone-900/90 text-stone-700 dark:text-stone-200 hover:bg-white dark:hover:bg-stone-800 shadow-sm transition-colors"
        >
          <Plus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => applyZoom(viewRef.current.vz / 1.4, CW / 2, CH / 2)}
          title="Zoom out"
          className="w-8 h-8 flex items-center justify-center rounded-lg border border-stone-200 dark:border-stone-700 bg-white/90 dark:bg-stone-900/90 text-stone-700 dark:text-stone-200 hover:bg-white dark:hover:bg-stone-800 shadow-sm transition-colors"
        >
          <Minus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={resetView}
          title={`Reset zoom (${zoomLabel})`}
          className="w-8 h-8 flex items-center justify-center rounded-lg border border-stone-200 dark:border-stone-700 bg-white/90 dark:bg-stone-900/90 text-stone-700 dark:text-stone-200 hover:bg-white dark:hover:bg-stone-800 shadow-sm transition-colors"
        >
          <Maximize2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Live Cartographic Hover Readout */}
      {hover && (
        <div className="pointer-events-none absolute left-3 bottom-3 max-w-[78%] rounded-lg border border-stone-200/90 dark:border-stone-700/90 bg-white/92 dark:bg-stone-900/92 px-3 py-1.5 text-xs text-stone-700 dark:text-stone-200 shadow-sm backdrop-blur-sm">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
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
                <span className="text-stone-400" aria-hidden="true">·</span>
                <span className="text-stone-500 dark:text-stone-400">
                  {sim.atlas.branches[hover.region.b]?.[0]?.split('(')[0].trim() || hover.region.b}
                </span>
                <span className="text-stone-400" aria-hidden="true">·</span>
                <span className="text-stone-500 dark:text-stone-400">
                  {sim.atlas.religions[hover.region.r] || hover.region.r}
                </span>
              </>
            )}
            {hover.owner && (
              <>
                <span className="text-stone-400" aria-hidden="true">·</span>
                <span className="font-medium text-teal-700 dark:text-teal-300">
                  Realm: {hover.owner.name}
                </span>
              </>
            )}
            <span className="text-stone-400" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-stone-400">
              {hover.lat.toFixed(1)}°, {hover.lon.toFixed(1)}°
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
