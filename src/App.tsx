import { useCallback, useEffect, useRef, useState } from 'react';
import { Crown, Globe2, Moon, ScrollText, Sun } from 'lucide-react';
import { SidebarPanel } from './components/SidebarPanel';
import { ToolPalette } from './components/ToolPalette';
import { TopBar } from './components/TopBar';
import { WorldCanvas } from './components/WorldCanvas';
import { RealmapSimulation, TOOL_DEFS } from './engine/simulation';
import type {
  AtlasDataset,
  MapLens,
  ScenarioPreset,
  ToolId,
  WorldGridData,
} from './types/atlas';

const STORAGE_KEY = 'realms_ethnosphere_save_v1';

type MobileTab = 'map' | 'realms' | 'world';

export default function App() {
  const [sim, setSim] = useState<RealmapSimulation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pulse, setPulse] = useState(0);

  const [mobileTab, setMobileTab] = useState<MobileTab>('map');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [tool, setTool] = useState<ToolId>('inspect');
  const [hint, setHint] = useState(
    'Tap any city or territory to inspect. Drag to pan, pinch to zoom.'
  );
  const [brush, setBrush] = useState(3);
  const [speed, setSpeed] = useState(1);
  const [lens, setLens] = useState<MapLens>('realms');
  const [preset, setPreset] = useState<ScenarioPreset>('global');

  const [autoColonize, setAutoColonize] = useState(true);
  const [autoDiplo, setAutoDiplo] = useState(true);
  const [noWar, setNoWar] = useState(false);
  const [noRevolt, setNoRevolt] = useState(false);

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem('realms_theme');
      if (stored === 'dark') return true;
      if (stored === 'light') return false;
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    } catch {
      return false;
    }
  });

  const [kingdomNameInput, setKingdomNameInput] = useState('');
  const [allianceNameInput, setAllianceNameInput] = useState('');
  const [ioOpen, setIoOpen] = useState(false);
  const [ioText, setIoText] = useState('');
  const [focusRequest, setFocusRequest] = useState<{
    x: number;
    y: number;
    seq: number;
  } | null>(null);

  const focusSeqRef = useRef(0);

  // Apply dark class to <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem('realms_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  // Keep fullscreen state synced if user exits via system Back / Esc
  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement && isFullscreen) {
        try {
          (screen.orientation as unknown as { unlock?: () => void })?.unlock?.();
        } catch {
          // ignore
        }
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, [isFullscreen]);

  const toggleFullscreen = useCallback(async () => {
    const next = !isFullscreen;
    setIsFullscreen(next);
    if (next) {
      setMobileTab('map');
      try {
        if (document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen();
        }
      } catch {
        // Fallback smoothly to in-page fullscreen layout
      }
      try {
        const ori = screen.orientation as unknown as { lock?: (m: string) => Promise<void> };
        if (ori?.lock) await ori.lock('landscape');
      } catch {
        // Desktop browsers or locked webviews ignore orientation lock gracefully
      }
    } else {
      try {
        (screen.orientation as unknown as { unlock?: () => void })?.unlock?.();
      } catch {
        // ignore
      }
      try {
        if (document.fullscreenElement) {
          await document.exitFullscreen();
        }
      } catch {
        // ignore
      }
    }
  }, [isFullscreen]);

  // Load AtlasDataset + WorldGridData and boot simulation
  useEffect(() => {
    let cancelled = false;
    async function boot() {
      try {
        const embedded = window as unknown as {
          __EMBEDDED_ATLAS__?: AtlasDataset;
          __EMBEDDED_GRID__?: WorldGridData;
        };

        let atlas: AtlasDataset;
        let grid: WorldGridData;

        if (embedded.__EMBEDDED_ATLAS__ && embedded.__EMBEDDED_GRID__) {
          atlas = embedded.__EMBEDDED_ATLAS__;
          grid = embedded.__EMBEDDED_GRID__;
        } else {
          const base = import.meta.env.BASE_URL || './';
          const [atlasRes, gridRes] = await Promise.all([
            fetch(`${base}data/atlas.json`),
            fetch(`${base}data/world-grid.json`),
          ]);
          if (!atlasRes.ok || !gridRes.ok) {
            throw new Error('Failed to load Ethnosphere world data');
          }
          [atlas, grid] = (await Promise.all([
            atlasRes.json(),
            gridRes.json(),
          ])) as [AtlasDataset, WorldGridData];
        }

        if (cancelled) return;
        const engine = new RealmapSimulation(atlas, grid);
        engine.world('global');
        setSim(engine);
        setHint(engine.hintMessage);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Initialization failed');
        }
      }
    }
    boot();
    return () => {
      cancelled = true;
    };
  }, []);

  // Periodic autosave every 30 seconds
  useEffect(() => {
    if (!sim) return;
    const id = window.setInterval(() => {
      try {
        localStorage.setItem(STORAGE_KEY, sim.snap());
      } catch {
        // ignore quota limits
      }
    }, 30000);
    return () => window.clearInterval(id);
  }, [sim]);

  const bumpPulse = useCallback(() => {
    setPulse((p) => (p + 1) % 1000000);
  }, []);

  const handleNewWorld = (targetPreset: ScenarioPreset) => {
    if (!sim) return;
    sim.world(targetPreset);
    setHint(sim.hintMessage);
    setMobileTab('map');
    bumpPulse();
  };

  const handleSave = () => {
    if (!sim) return;
    try {
      localStorage.setItem(STORAGE_KEY, sim.snap());
      setHint('💾 World saved to browser storage');
    } catch {
      setHint('Saving failed here — use Export instead');
    }
  };

  const handleLoad = () => {
    if (!sim) return;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        setHint('No saved world found yet');
        return;
      }
      if (sim.restore(raw)) {
        setAutoColonize(sim.auto);
        setAutoDiplo(sim.aid);
        setNoWar(sim.nowar);
        setNoRevolt(sim.norev);
        setHint('📂 Saved world loaded');
        bumpPulse();
      } else {
        setHint(sim.hintMessage);
      }
    } catch {
      setHint('Load failed');
    }
  };

  const handleExport = () => {
    if (!sim) return;
    setIoOpen(true);
    setIoText(sim.snap());
    setHint('Copy the save text below to archive or share your world');
  };

  const handleImport = () => {
    if (!sim) return;
    setIoOpen(true);
    if (ioText.trim() && sim.restore(ioText.trim())) {
      setHint('📥 World imported successfully');
      bumpPulse();
    } else {
      setHint('Paste a valid world export JSON into the box below, then click Import');
    }
  };

  const handleCenterCity = (x: number, y: number) => {
    focusSeqRef.current += 1;
    setFocusRequest({ x, y, seq: focusSeqRef.current });
    setMobileTab('map');
  };

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100 p-6">
        <div className="max-w-md rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 space-y-2">
          <h2 className="font-display text-lg font-bold">Unable to load world atlas</h2>
          <p className="text-sm text-stone-600 dark:text-stone-400">{error}</p>
        </div>
      </div>
    );
  }

  if (!sim) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-stone-50 dark:bg-stone-950 text-stone-800 dark:text-stone-200 p-6">
        <div className="text-center space-y-2">
          <h1 className="font-display text-xl font-bold">Realms of the Ethnosphere</h1>
          <p className="text-sm text-stone-500 dark:text-stone-400">
            Generating global terrain across 1,994 regions...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100">
      {!isFullscreen && (
        <TopBar
          lens={lens}
          onLensChange={(nextLens) => {
            setLens(nextLens);
            sim.lens = nextLens;
            sim.dO = true;
            bumpPulse();
          }}
          preset={preset}
          onPresetChange={setPreset}
          onNewWorld={handleNewWorld}
        />
      )}

      <main
        className={
          isFullscreen
            ? 'fixed inset-0 z-50 bg-[#8dc0d4] dark:bg-[#122a3d]'
            : 'flex-1 w-full max-w-[1640px] mx-auto px-2.5 sm:px-5 pt-2 sm:py-3 pb-16 max-lg:landscape:pb-12 lg:pb-4 flex flex-col lg:flex-row gap-3 sm:gap-4 items-start'
        }
      >
        {/* Main Interactive Stage */}
        <section className={isFullscreen ? 'w-full h-full relative' : 'flex-1 min-w-0 w-full space-y-2 sm:space-y-3'}>
          <div
            className={
              isFullscreen
                ? 'w-full h-full relative'
                : mobileTab === 'map'
                  ? 'block space-y-2 sm:space-y-3'
                  : 'hidden lg:block lg:space-y-3'
            }
          >
            {isFullscreen ? (
              /* Floating Compact HUD for Fullscreen / Landscape Play */
              <>
                <div className="absolute top-2.5 left-2.5 right-14 z-20 flex items-center gap-1.5 overflow-x-auto atlas-scroll rounded-xl border border-stone-200/80 dark:border-stone-700/80 bg-white/90 dark:bg-stone-900/90 backdrop-blur-md p-1.5 shadow-sm">
                  <button
                    type="button"
                    onClick={() => {
                      const next = lens === 'realms' ? 'terrain' : 'realms';
                      setLens(next);
                      sim.lens = next;
                      sim.dO = true;
                      bumpPulse();
                    }}
                    className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-stone-100 dark:bg-stone-800 text-stone-800 dark:text-stone-100 shrink-0"
                  >
                    {lens === 'realms' ? 'Realms' : 'Terrain'}
                  </button>
                  {TOOL_DEFS.map((t, index) => {
                    if (t.id === 'sep') return null;
                    const active = tool === t.id;
                    return (
                      <button
                        key={`fs-${t.id}-${index}`}
                        type="button"
                        onClick={() => {
                          setTool(t.id as ToolId);
                          setHint(t.desc);
                        }}
                        className={`inline-flex items-center gap-1 px-2 py-1 text-xs rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                          active
                            ? 'bg-teal-700 dark:bg-teal-600 text-white'
                            : 'text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800'
                        }`}
                      >
                        <span>{t.icon}</span>
                        <span>{t.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="absolute top-14 left-2.5 z-20 flex items-center gap-1 rounded-xl border border-stone-200/80 dark:border-stone-700/80 bg-white/90 dark:bg-stone-900/90 backdrop-blur-md px-2 py-1 text-xs shadow-sm">
                  {(
                    [
                      [0, '⏸'],
                      [1, '1×'],
                      [3, '3×'],
                      [8, '8×'],
                    ] as const
                  ).map(([sVal, label]) => (
                    <button
                      key={`fs-sp-${sVal}`}
                      type="button"
                      onClick={() => setSpeed(sVal)}
                      className={`px-2 py-0.5 rounded-md font-medium ${
                        speed === sVal
                          ? 'bg-teal-700 dark:bg-teal-600 text-white'
                          : 'text-stone-700 dark:text-stone-300'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                  <span className="font-mono tabular-nums text-[11px] text-stone-500 dark:text-stone-400 px-1.5">
                    Y{(sim.tick / 70) | 0} · {sim.C.length}
                  </span>
                </div>
              </>
            ) : (
              <ToolPalette
                tool={tool}
                onToolSelect={(nextTool, desc) => {
                  setTool(nextTool);
                  setHint(desc);
                }}
                hint={hint}
                lens={lens}
                onLensChange={(nextLens) => {
                  setLens(nextLens);
                  sim.lens = nextLens;
                  sim.dO = true;
                  bumpPulse();
                }}
              />
            )}

            <WorldCanvas
              sim={sim}
              tool={tool}
              brush={brush}
              speed={speed}
              lens={lens}
              darkMode={darkMode}
              isFullscreen={isFullscreen}
              onToggleFullscreen={toggleFullscreen}
              kingdomNameInput={kingdomNameInput}
              focusRequest={focusRequest}
              onStatePulse={bumpPulse}
              onHintChange={setHint}
            />

            {/* Compact Speed & Brush Bar (hidden inside fullscreen where floating pill is shown) */}
            {!isFullscreen && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 px-3 py-1.5 sm:py-2 text-xs">
                <div className="flex items-center gap-1">
                  {(
                    [
                      [0, '⏸'],
                      [1, '1×'],
                      [3, '3×'],
                      [8, '8×'],
                    ] as const
                  ).map(([sVal, label]) => (
                    <button
                      key={sVal}
                      type="button"
                      onClick={() => setSpeed(sVal)}
                      className={`min-w-[34px] min-h-[30px] lg:min-h-0 px-2.5 py-1 rounded-md font-medium transition-colors ${
                        speed === sVal
                          ? 'bg-teal-700 dark:bg-teal-600 text-white'
                          : 'bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <label className="inline-flex items-center gap-2 text-stone-600 dark:text-stone-300 px-1">
                  <span className="whitespace-nowrap">Brush {brush}</span>
                  <input
                    type="range"
                    min={1}
                    max={8}
                    value={brush}
                    onChange={(e) => setBrush(Number(e.target.value))}
                    className="w-16 sm:w-20 accent-teal-700"
                  />
                </label>

                <div className="flex items-center gap-2 ml-auto">
                  <span className="font-mono tabular-nums text-stone-500 dark:text-stone-400">
                    Y{(sim.tick / 70) | 0} · {sim.C.length} cities
                  </span>
                  <button
                    type="button"
                    onClick={() => setDarkMode((d) => !d)}
                    aria-label="Toggle light or dark theme"
                    className="p-1.5 rounded-md border border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800"
                  >
                    {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* World Rules, Save/Export & Chronicle */}
          {!isFullscreen && (
            <div className={mobileTab === 'world' ? 'block space-y-3' : 'hidden lg:block lg:space-y-3'}>
              <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 px-3 py-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <label className="inline-flex items-center gap-1.5 text-stone-600 dark:text-stone-300 cursor-pointer min-h-[28px]">
                    <input
                      type="checkbox"
                      checked={autoColonize}
                      onChange={(e) => {
                        const v = e.target.checked;
                        setAutoColonize(v);
                        sim.auto = v;
                      }}
                      className="accent-teal-700"
                    />
                    <span>Auto colonize</span>
                  </label>

                  <label className="inline-flex items-center gap-1.5 text-stone-600 dark:text-stone-300 cursor-pointer min-h-[28px]">
                    <input
                      type="checkbox"
                      checked={autoDiplo}
                      onChange={(e) => {
                        const v = e.target.checked;
                        setAutoDiplo(v);
                        sim.aid = v;
                      }}
                      className="accent-teal-700"
                    />
                    <span>Auto diplomacy</span>
                  </label>

                  <label
                    title="Stops all wars and blocks automatic ones. Manual war declarations still work."
                    className="inline-flex items-center gap-1.5 text-stone-600 dark:text-stone-300 cursor-pointer min-h-[28px]"
                  >
                    <input
                      type="checkbox"
                      checked={noWar}
                      onChange={(e) => {
                        const v = e.target.checked;
                        setNoWar(v);
                        sim.nowar = v;
                        if (v) sim.peaceAll();
                        else sim.say('⚔ War is possible again');
                        bumpPulse();
                      }}
                      className="accent-teal-700"
                    />
                    <span>No war</span>
                  </label>

                  <label className="inline-flex items-center gap-1.5 text-stone-600 dark:text-stone-300 cursor-pointer min-h-[28px]">
                    <input
                      type="checkbox"
                      checked={noRevolt}
                      onChange={(e) => {
                        const v = e.target.checked;
                        setNoRevolt(v);
                        sim.norev = v;
                        sim.say(
                          v
                            ? '🛑 No-revolt mode: cities and vassals stay loyal'
                            : '✊ Revolts are possible again'
                        );
                        bumpPulse();
                      }}
                      className="accent-teal-700"
                    />
                    <span>No revolt</span>
                  </label>
                </div>

                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={handleSave}
                    className="px-2.5 py-1.5 lg:py-1 rounded-md border border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800"
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={handleLoad}
                    className="px-2.5 py-1.5 lg:py-1 rounded-md border border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800"
                  >
                    Load
                  </button>
                  <button
                    type="button"
                    onClick={handleExport}
                    className="px-2.5 py-1.5 lg:py-1 rounded-md border border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800"
                  >
                    Export
                  </button>
                  <button
                    type="button"
                    onClick={handleImport}
                    className="px-2.5 py-1.5 lg:py-1 rounded-md border border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800"
                  >
                    Import
                  </button>
                </div>
              </div>

              {ioOpen && (
                <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-stone-700 dark:text-stone-300">
                      World Snapshot JSON
                    </span>
                    <button
                      type="button"
                      onClick={() => setIoOpen(false)}
                      className="text-stone-500 hover:text-stone-800 dark:hover:text-stone-200"
                    >
                      Close
                    </button>
                  </div>
                  <textarea
                    value={ioText}
                    onChange={(e) => setIoText(e.target.value)}
                    placeholder="Paste exported save JSON here, then click Import..."
                    className="w-full h-24 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 p-2 font-mono text-[11px] text-stone-800 dark:text-stone-200"
                  />
                </div>
              )}

              {/* Chronicle */}
              <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-3">
                <h3 className="text-xs font-semibold text-stone-700 dark:text-stone-300 mb-2">
                  Chronicle
                </h3>
                <div className="max-h-60 lg:max-h-40 overflow-y-auto atlas-scroll space-y-1 text-xs">
                  {sim.LOG.map((entry, idx) => (
                    <div
                      key={`${idx}-${entry.slice(0, 16)}`}
                      className={
                        idx === 0
                          ? 'text-stone-900 dark:text-stone-100 font-medium'
                          : 'text-stone-500 dark:text-stone-400'
                      }
                    >
                      {entry}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>

        {/* Right Sidebar Inspector (desktop side-by-side, mobile Realms tab) */}
        {!isFullscreen && (
          <div className={mobileTab === 'realms' ? 'w-full block' : 'hidden lg:block'}>
            <SidebarPanel
              sim={sim}
              pulse={pulse}
              kingdomNameInput={kingdomNameInput}
              onKingdomNameChange={setKingdomNameInput}
              allianceNameInput={allianceNameInput}
              onAllianceNameChange={setAllianceNameInput}
              onCenterCity={handleCenterCity}
              onMutate={bumpPulse}
            />
          </div>
        )}
      </main>

      {/* Mobile Bottom Navigation Bar */}
      {!isFullscreen && (
        <nav
          aria-label="Mobile View Switcher"
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-stone-200 dark:border-stone-800 bg-white/95 dark:bg-stone-950/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
        >
          <div className="grid grid-cols-3 h-13 max-lg:landscape:h-11 max-w-lg mx-auto">
            <button
              type="button"
              onClick={() => setMobileTab('map')}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                mobileTab === 'map'
                  ? 'text-teal-700 dark:text-teal-400'
                  : 'text-stone-500 dark:text-stone-400'
              }`}
            >
              <Globe2 className="w-4 h-4" />
              <span>Map</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileTab('realms')}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                mobileTab === 'realms'
                  ? 'text-teal-700 dark:text-teal-400'
                  : 'text-stone-500 dark:text-stone-400'
              }`}
            >
              <Crown className="w-4 h-4" />
              <span>Realms ({sim.K.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileTab('world')}
              className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                mobileTab === 'world'
                  ? 'text-teal-700 dark:text-teal-400'
                  : 'text-stone-500 dark:text-stone-400'
              }`}
            >
              <ScrollText className="w-4 h-4" />
              <span>Rules &amp; Log</span>
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}
