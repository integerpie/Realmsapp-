import React from 'react';
import type { MapLens, ScenarioPreset } from '../types/atlas';

interface TopBarProps {
  lens: MapLens;
  onLensChange: (lens: MapLens) => void;
  preset: ScenarioPreset;
  onPresetChange: (preset: ScenarioPreset) => void;
  onNewWorld: (preset: ScenarioPreset) => void;
}

const LENS_OPTIONS: Array<{ id: MapLens; label: string }> = [
  { id: 'realms', label: 'Realms' },
  { id: 'terrain', label: 'Terrain' },
];

export const TopBar: React.FC<TopBarProps> = ({
  lens,
  onLensChange,
  preset,
  onPresetChange,
  onNewWorld,
}) => {
  return (
    <header className="flex items-center justify-between gap-2 sm:gap-6 px-3 sm:px-6 py-2.5 max-lg:landscape:py-1.5 sm:py-3 border-b border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-950">
      {/* Zone 1: Single-line Brand Title */}
      <h1 className="font-display text-base sm:text-xl font-bold tracking-tight text-stone-900 dark:text-stone-100 truncate min-w-0">
        <span className="sm:hidden">Realms</span>
        <span className="hidden sm:inline">Realms of the Ethnosphere</span>
      </h1>

      {/* Zone 2: Single-line Map Lens Selector */}
      <nav aria-label="Map Lenses" className="hidden md:flex items-center gap-1 p-1 rounded-lg bg-stone-100 dark:bg-stone-900 border border-stone-200/80 dark:border-stone-800">
        {LENS_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => onLensChange(opt.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              lens === opt.id
                ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-50 shadow-sm'
                : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </nav>

      {/* Zone 3: Primary Action (Scenario + New World) */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <select
          aria-label="World Region Preset"
          value={preset}
          onChange={(e) => onPresetChange(e.target.value as ScenarioPreset)}
          className="max-w-[132px] sm:max-w-none px-2 sm:px-2.5 py-1.5 text-xs font-medium rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-stone-800 dark:text-stone-200 focus:outline-none focus:ring-2 focus:ring-teal-600"
        >
          <option value="global">Full World</option>
          <option value="old_world">Old World Classic</option>
          <option value="asia">Asia &amp; Indo-Pacific</option>
          <option value="europe">Europe &amp; Mediterranean</option>
          <option value="africa">Africa &amp; Red Sea</option>
          <option value="americas">The Americas</option>
          <option value="empty">Empty Earth</option>
        </select>
        <button
          type="button"
          onClick={() => onNewWorld(preset)}
          className="px-3 sm:px-4 py-1.5 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white transition-colors whitespace-nowrap shrink-0"
        >
          New World
        </button>
      </div>
    </header>
  );
};
