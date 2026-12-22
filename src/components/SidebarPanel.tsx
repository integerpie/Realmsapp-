import React, { useMemo, useState } from 'react';
import { LocateFixed, Search } from 'lucide-react';
import { computeRegionContinuity } from '../engine/continuity';
import type { RealmapSimulation } from '../engine/simulation';

interface SidebarPanelProps {
  sim: RealmapSimulation;
  pulse: number;
  kingdomNameInput: string;
  onKingdomNameChange: (v: string) => void;
  allianceNameInput: string;
  onAllianceNameChange: (v: string) => void;
  onCenterCity: (x: number, y: number) => void;
  onMutate: () => void;
}

type SideTab = 'realms' | 'statecraft' | 'ethnosphere';

export const SidebarPanel: React.FC<SidebarPanelProps> = ({
  sim,
  pulse,
  kingdomNameInput,
  onKingdomNameChange,
  allianceNameInput,
  onAllianceNameChange,
  onCenterCity,
  onMutate,
}) => {
  const [tab, setTab] = useState<SideTab>('realms');
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'pop' | 'mil' | 'cities'>('pop');

  const selected = sim.kget(sim.sel);

  // Aggregate kingdom stats
  const kingdomRows = useMemo(() => {
    void pulse;
    const rows = sim.K.map((k) => {
      let pop = 0;
      let cities = 0;
      let capName = '';
      let capX = 0;
      let capY = 0;
      for (const c of sim.C) {
        if (c.k === k.id) {
          pop += c.pop;
          cities++;
          if (c.cap) {
            capName = c.name;
            capX = c.x;
            capY = c.y;
          }
        }
      }
      const boatsInTransit = sim.U.filter((u) => u.k === k.id && u.t === 'b').length;
      const shipsInTransit = sim.U.filter((u) => u.k === k.id && (u.t === 'ws' || u.t === 'wb')).length;
      return {
        k,
        pop,
        cities,
        capName,
        capX,
        capY,
        totalBoats: (k.boats | 0) + boatsInTransit,
        totalShips: (k.ships | 0) + shipsInTransit,
      };
    });

    const q = query.trim().toLowerCase();
    const filtered = q
      ? rows.filter(
          (r) =>
            r.k.name.toLowerCase().includes(q) ||
            r.capName.toLowerCase().includes(q) ||
            (sim.atlas.branches[r.k.br]?.[0] || '').toLowerCase().includes(q)
        )
      : rows;

    filtered.sort((a, b) => {
      if (sortBy === 'mil') return b.k.mil - a.k.mil;
      if (sortBy === 'cities') return b.cities - a.cities || b.pop - a.pop;
      return b.pop - a.pop;
    });

    return filtered;
  }, [sim, pulse, query, sortBy]);

  // Language family summary for active kingdoms
  const familyStats = useMemo(() => {
    void pulse;
    const counts: Record<string, { n: number; color: string; label: string }> = {};
    for (const k of sim.K) {
      const br = sim.atlas.branches[k.br];
      if (!br) continue;
      if (!counts[k.br]) {
        counts[k.br] = { n: 0, color: br[1], label: br[0].split('(')[0].trim() };
      }
      counts[k.br].n++;
    }
    return Object.values(counts)
      .sort((a, b) => b.n - a.n)
      .slice(0, 10);
  }, [sim, pulse]);

  // Selected kingdom cities with provincial continuity
  const selectedCities = useMemo(() => {
    void pulse;
    if (!selected) return [];
    return sim.C.filter((c) => c.k === selected.id)
      .map((c) => {
        const reg = c.regId != null ? sim.atlas.regions[c.regId] : null;
        const cont = reg ? computeRegionContinuity(reg, selected, sim.atlas) : 75;
        return { c, reg, cont };
      })
      .sort((a, b) => (b.c.cap ? 1 : 0) - (a.c.cap ? 1 : 0) || b.c.pop - a.c.pop);
  }, [sim, selected, pulse]);

  // Diplomacy & cultural affinity list for selected kingdom
  const diplomacyRows = useMemo(() => {
    void pulse;
    if (!selected) return [];
    return sim.K.filter((k) => k.id !== selected.id)
      .map((other) => {
        const r = sim.peekRel(selected.id, other.id);
        const aff = sim.getAffinity(selected, other);
        return { other, r, aff };
      })
      .sort((a, b) => {
        // Wars first, then allies, then highest cultural affinity
        const prio = (s: string) => (s === 'war' ? 0 : s === 'ally' ? 1 : 2);
        const d = prio(a.r.s) - prio(b.r.s);
        if (d !== 0) return d;
        return b.aff.score - a.aff.score;
      });
  }, [sim, selected, pulse]);

  const handleAllianceButton = () => {
    if (!sim.allianceSelection) {
      sim.allianceSelection = [];
      sim.hintMessage = 'Alliance mode: click kingdoms in the list or on the map, then click Confirm';
      onMutate();
      return;
    }
    if (sim.allianceSelection.length >= 2) {
      sim.mkAlliance(sim.allianceSelection, allianceNameInput);
      sim.allianceSelection = null;
      onAllianceNameChange('');
      sim.dO = true;
      onMutate();
    } else {
      sim.hintMessage = 'Select at least 2 kingdoms first';
      onMutate();
    }
  };

  const milRank = selected
    ? sim.K.filter((z) => z.mil > selected.mil).length + 1
    : 0;

  return (
    <aside className="w-full lg:w-[375px] xl:w-[400px] shrink-0 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 flex flex-col max-h-[calc(100dvh-148px)] lg:max-h-[820px]">
      {/* Tab Header */}
      <div className="flex items-center gap-1 p-2 border-b border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950/50 rounded-t-xl">
        {(
          [
            ['realms', `Realms (${sim.K.length})`],
            ['statecraft', 'Statecraft'],
            ['ethnosphere', 'Ethnosphere'],
          ] as Array<[SideTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`flex-1 px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
              tab === id
                ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-50 shadow-sm'
                : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Selected Kingdom Summary Banner */}
      {selected && (
        <div className="px-4 py-3 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                className="w-3 h-3 rounded-sm shrink-0 border border-black/15"
                style={{ background: selected.col }}
              />
              <h2 className="font-display text-base font-bold text-stone-900 dark:text-stone-50 truncate">
                {selected.emp ? `Empire of ${selected.name}` : selected.name}
              </h2>
            </div>
            <div className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 flex flex-wrap items-center gap-x-1.5 tabular-nums">
              <span>{sim.atlas.branches[selected.br]?.[0]?.split('(')[0].trim() || 'Custom'}</span>
              {selected.rel && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{sim.atlas.religions[selected.rel] || selected.rel}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>Rank #{milRank}/{sim.K.length}</span>
            </div>
          </div>
          {selectedCities[0] && (
            <button
              type="button"
              onClick={() => onCenterCity(selectedCities[0].c.x, selectedCities[0].c.y)}
              title="Center map on capital"
              className="p-1.5 rounded-lg border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 shrink-0"
            >
              <LocateFixed className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* Scrollable Body */}
      <div className="p-4 overflow-y-auto atlas-scroll space-y-5 flex-1">
        {/* TAB 1: REALMS */}
        {tab === 'realms' && (
          <>
            {/* Search + Sort */}
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter kingdoms or languages..."
                  className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-stone-800 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
              </div>
              <select
                aria-label="Sort kingdoms"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'pop' | 'mil' | 'cities')}
                className="px-2 py-1.5 text-xs rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-stone-700 dark:text-stone-200"
              >
                <option value="pop">By Pop</option>
                <option value="mil">By Military</option>
                <option value="cities">By Cities</option>
              </select>
            </div>

            {/* Alliance Builder */}
            <div className="space-y-2 pb-3 border-b border-stone-200 dark:border-stone-800">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={allianceNameInput}
                  onChange={(e) => onAllianceNameChange(e.target.value)}
                  placeholder="Alliance name..."
                  className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-stone-800 dark:text-stone-100"
                />
                <button
                  type="button"
                  onClick={handleAllianceButton}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border whitespace-nowrap transition-colors ${
                    sim.allianceSelection
                      ? 'bg-amber-600 text-white border-amber-600'
                      : 'bg-white dark:bg-stone-800 text-stone-700 dark:text-stone-200 border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-700'
                  }`}
                >
                  {sim.allianceSelection
                    ? `Confirm (${sim.allianceSelection.length})`
                    : 'Create Alliance'}
                </button>
                {sim.allianceSelection && (
                  <button
                    type="button"
                    onClick={() => {
                      sim.allianceSelection = null;
                      onMutate();
                    }}
                    className="px-2 py-1.5 text-xs rounded-lg border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300"
                  >
                    Cancel
                  </button>
                )}
              </div>

              {sim.BL.length > 0 && (
                <div className="space-y-2 pt-1">
                  {sim.BL.map((B) => (
                    <div key={B.id} className="text-xs py-1.5 border-t border-stone-100 dark:border-stone-800/80">
                      <div className="font-semibold text-stone-800 dark:text-stone-100">{B.name}</div>
                      <div className="text-stone-500 dark:text-stone-400 mt-0.5">
                        {B.m.map((id) => sim.kn(id)).join(', ')}
                      </div>
                      <div className="flex items-center gap-1.5 mt-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            sim.act(B.id, sim.sel, 'bx+');
                            onMutate();
                          }}
                          className="px-2 py-0.5 text-[11px] rounded border border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800"
                        >
                          Add selected
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            sim.act(B.id, sim.sel, 'bx-');
                            onMutate();
                          }}
                          className="px-2 py-0.5 text-[11px] rounded border border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800"
                        >
                          Remove
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            sim.act(B.id, 0, 'bxd');
                            onMutate();
                          }}
                          className="px-2 py-0.5 text-[11px] rounded border border-stone-200 dark:border-stone-700 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                        >
                          Dissolve
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Kingdoms List */}
            {kingdomRows.length === 0 ? (
              <p className="text-xs text-stone-500 dark:text-stone-400 py-4 text-center">
                No kingdoms match. Use 👑 Found to crown a new ruler on free land.
              </p>
            ) : (
              <div className="divide-y divide-stone-100 dark:divide-stone-800/80">
                {kingdomRows.map(({ k, pop, cities, capName, capX, capY, totalBoats, totalShips }) => {
                  const isSelected =
                    k.id === sim.sel ||
                    (sim.allianceSelection && sim.allianceSelection.includes(k.id));
                  return (
                    <div
                      key={k.id}
                      onClick={() => {
                        if (sim.allianceSelection) {
                          sim.toggleAllianceMember(k.id);
                        } else {
                          sim.sel = k.id;
                          sim.dO = true;
                        }
                        onMutate();
                      }}
                      className={`py-2.5 px-2.5 -mx-2.5 rounded-lg cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-teal-50/90 dark:bg-teal-950/40'
                          : 'hover:bg-stone-50 dark:hover:bg-stone-800/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-sm shrink-0"
                            style={{ background: k.col }}
                          />
                          <span className="text-xs font-semibold text-stone-900 dark:text-stone-100 truncate">
                            {k.emp ? `Empire of ${k.name}` : k.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-xs font-mono tabular-nums text-stone-600 dark:text-stone-300 shrink-0">
                          <span>👥 {pop | 0}</span>
                          <span>🏙 {cities}</span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              sim.sel = k.id;
                              onCenterCity(capX, capY);
                              onMutate();
                            }}
                            title="Zoom to capital"
                            className="p-0.5 text-stone-400 hover:text-teal-700 dark:hover:text-teal-300"
                          >
                            <LocateFixed className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-1 pl-4 tabular-nums">
                        ★ {capName} · ⚔ {k.mil | 0} · 💰 {k.gold | 0} ·{' '}
                        {(k.hap ?? 55) > 66 ? '😊' : (k.hap ?? 55) > 40 ? '😐' : '😡'} {k.hap | 0} ·{' '}
                        ⛵{totalBoats} 🚢{totalShips} · ⚠ {k.risk | 0}%
                        {k.over != null && sim.kget(k.over) ? ` · vassal of ${sim.kn(k.over)}` : ''}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Active Language Families Legend */}
            {familyStats.length > 0 && (
              <div className="pt-3 border-t border-stone-200 dark:border-stone-800">
                <h3 className="text-xs font-semibold text-stone-700 dark:text-stone-300 mb-2">
                  Active Language Families
                </h3>
                <div className="space-y-1">
                  {familyStats.map((fs) => (
                    <div key={fs.label} className="flex items-center justify-between text-xs text-stone-600 dark:text-stone-400">
                      <span className="flex items-center gap-2 truncate">
                        <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: fs.color }} />
                        <span className="truncate">{fs.label}</span>
                      </span>
                      <span className="font-mono tabular-nums font-medium text-stone-800 dark:text-stone-200">
                        {fs.n}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {/* TAB 2: STATECRAFT & DIPLOMACY */}
        {tab === 'statecraft' && (
          <>
            {!selected ? (
              <p className="text-xs text-stone-500 dark:text-stone-400 py-4">
                Select a kingdom on the map or in the Realms tab to manage statecraft and diplomacy.
              </p>
            ) : (
              <>
                {/* Rename & Stance */}
                <div className="space-y-2.5 pb-4 border-b border-stone-200 dark:border-stone-800">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={kingdomNameInput}
                      onChange={(e) => onKingdomNameChange(e.target.value)}
                      placeholder="New kingdom name..."
                      className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-stone-800 dark:text-stone-100"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        sim.act(selected.id, 0, 'rn', kingdomNameInput);
                        onKingdomNameChange('');
                        onMutate();
                      }}
                      className="px-3 py-1.5 text-xs font-medium rounded-lg border border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800"
                    >
                      Rename
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        ['st0', '🕊 Peaceful', 'peaceful'],
                        ['st1', '⚖ Neutral', 'neutral'],
                        ['st2', '⚔ Aggressive', 'aggressive'],
                      ] as const
                    ).map(([actId, label, st]) => (
                      <button
                        key={actId}
                        type="button"
                        onClick={() => {
                          sim.act(selected.id, 0, actId);
                          onMutate();
                        }}
                        className={`px-2.5 py-1 text-xs rounded-lg border transition-colors ${
                          (selected.stance || 'neutral') === st
                            ? 'bg-teal-700 dark:bg-teal-600 text-white border-teal-700'
                            : 'border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        sim.act(selected.id, 0, 'all');
                        onMutate();
                      }}
                      title="Clear single-city target focus"
                      className="px-2.5 py-1 text-xs rounded-lg border border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800"
                    >
                      🌐 All-out
                    </button>
                  </div>

                  {/* God-Mode Interventions */}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {[
                      ['tr', '⚔ +10'],
                      ['untr', '⚔ −10'],
                      ['bt', '+⛵ Boat'],
                      ['sh', '+🚢 Ship'],
                      ['g+', '💰 +50'],
                      ['g-', '💰 −50'],
                      ['h+', '😊 +10'],
                      ['h-', '😡 −10'],
                      ['frz', selected.fz ? '🔥 Thaw' : '🧊 Freeze'],
                      ['rev', '✊ Revolt'],
                    ].map(([actId, label]) => (
                      <button
                        key={actId}
                        type="button"
                        onClick={() => {
                          sim.act(selected.id, 0, actId);
                          onMutate();
                        }}
                        className="px-2 py-1 text-[11px] rounded-md border border-stone-200 dark:border-stone-700 bg-stone-50/60 dark:bg-stone-950/60 hover:bg-stone-100 dark:hover:bg-stone-800"
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Diplomacy Roster */}
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                    Foreign Relations &amp; Cultural Affinity
                  </h3>
                  {diplomacyRows.length === 0 ? (
                    <p className="text-xs text-stone-500">Found another kingdom to open diplomacy.</p>
                  ) : (
                    <div className="divide-y divide-stone-100 dark:divide-stone-800/80">
                      {diplomacyRows.map(({ other, r, aff }) => (
                        <div key={other.id} className="py-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="w-2.5 h-2.5 rounded-sm shrink-0"
                                style={{ background: other.col }}
                              />
                              <span className="text-xs font-semibold text-stone-900 dark:text-stone-100 truncate">
                                {other.name}
                              </span>
                            </div>
                            <span
                              className={`text-[11px] font-medium whitespace-nowrap ${
                                r.s === 'war'
                                  ? 'text-rose-600 dark:text-rose-400'
                                  : r.s === 'ally'
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-stone-500 dark:text-stone-400'
                              }`}
                            >
                              {r.s === 'war' ? '⚔ War' : r.s === 'ally' ? '🤝 Allied' : 'Peace'}
                            </span>
                          </div>
                          <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5 tabular-nums">
                            Opinion {r.v | 0} · Cultural Affinity {aff.score}% (Lang {(aff.linguistic * 100) | 0}% · Rel {(aff.religious * 100) | 0}%)
                          </div>
                          <div className="flex flex-wrap gap-1 mt-1.5">
                            {[
                              ['war', '⚔', 'Declare war'],
                              ['peace', '🕊', 'Make peace'],
                              ['ally', '🤝', 'Ally'],
                              ['brk', '✂', 'Break alliance'],
                              ['gift', '🎁', 'Send gift (+opinion)'],
                              ['ins', '😠', 'Insult (-opinion)'],
                              ['vas', '🏰', 'Make vassal'],
                              ['rls', '🆓', 'Release vassal'],
                            ].map(([actId, icon, title]) => (
                              <button
                                key={actId}
                                type="button"
                                title={title}
                                onClick={() => {
                                  sim.act(selected.id, other.id, actId);
                                  onMutate();
                                }}
                                className="px-2 py-0.5 text-xs rounded border border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800"
                              >
                                {icon}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </>
        )}

        {/* TAB 3: ETHNOSPHERE PROFILE & CONTINUITY */}
        {tab === 'ethnosphere' && (
          <>
            {!selected ? (
              <p className="text-xs text-stone-500 dark:text-stone-400 py-4">
                Select a kingdom to explore its ethnolinguistic, historical polity, and provincial continuity profile.
              </p>
            ) : (
              <div className="space-y-5">
                {/* Identity & Historical Polities */}
                <div className="space-y-2 pb-4 border-b border-stone-200 dark:border-stone-800">
                  <h3 className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                    Ethnolinguistic &amp; Ecological Anchor
                  </h3>
                  <div className="text-xs text-stone-600 dark:text-stone-300 space-y-1">
                    <div>
                      <span className="text-stone-400">Language Branch: </span>
                      <span>{sim.atlas.branches[selected.br]?.[0] || 'Mixed / Custom'}</span>
                    </div>
                    <div>
                      <span className="text-stone-400">Majority Tradition: </span>
                      <span>{sim.atlas.religions[selected.rel] || 'Syncretic / Custom'}</span>
                    </div>
                    <div>
                      <span className="text-stone-400">Homeland Zone: </span>
                      <span>{sim.atlas.zones[selected.z] || 'Varied Terrain'}</span>
                    </div>
                    {selected.po.length > 0 && (
                      <div>
                        <span className="text-stone-400">Historical Continuity: </span>
                        <span>
                          {selected.po
                            .slice(0, 6)
                            .map((pid) => sim.atlas.polities[pid])
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Provincial Cities & Cultural Cohesion */}
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                    Cities &amp; Provincial Continuity ({selectedCities.length})
                  </h3>
                  <div className="divide-y divide-stone-100 dark:divide-stone-800/80">
                    {selectedCities.map(({ c, reg, cont }) => (
                      <div
                        key={c.id}
                        onClick={() => onCenterCity(c.x, c.y)}
                        className="py-2 flex items-center justify-between gap-2 cursor-pointer hover:bg-stone-50 dark:hover:bg-stone-800/40 rounded px-1 -mx-1"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-stone-900 dark:text-stone-100 truncate">
                            {c.cap ? '★ ' : ''}
                            {c.name}
                          </div>
                          <div className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                            {reg ? `${reg.name} (${reg.country})` : 'Frontier settlement'}
                            {c.blk > 0 ? ' · Blockaded' : ''}
                          </div>
                        </div>
                        <div className="text-right shrink-0 font-mono tabular-nums">
                          <div className="text-xs text-stone-800 dark:text-stone-200">
                            {c.pop | 0}/{c.cv | 0}
                          </div>
                          <div
                            className={`text-[11px] ${
                              cont >= 65
                                ? 'text-teal-700 dark:text-teal-400'
                                : cont >= 40
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {cont}% fit
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  );
};
