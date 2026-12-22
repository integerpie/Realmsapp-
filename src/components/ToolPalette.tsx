import React from 'react';
import { TOOL_DEFS } from '../engine/simulation';
import type { MapLens, ToolId } from '../types/atlas';

interface ToolPaletteProps {
  tool: ToolId;
  onToolSelect: (tool: ToolId, desc: string) => void;
  hint: string;
  lens: MapLens;
  onLensChange: (lens: MapLens) => void;
}

const MOBILE_LENS_OPTIONS: Array<{ id: MapLens; label: string }> = [
  { id: 'realms', label: 'Realms' },
  { id: 'terrain', label: 'Terrain' },
];

export const ToolPalette: React.FC<ToolPaletteProps> = ({
  tool,
  onToolSelect,
  hint,
  lens,
  onLensChange,
}) => {
  return (
    <div className="space-y-2">
      {/* Mobile Lens Switcher (hidden on md+ where TopBar shows it) */}
      <div className="flex md:hidden items-center gap-1 overflow-x-auto p-1 rounded-lg bg-stone-100 dark:bg-stone-900 border border-stone-200 dark:border-stone-800">
        {MOBILE_LENS_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => onLensChange(opt.id)}
            className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
              lens === opt.id
                ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-stone-50 shadow-sm'
                : 'text-stone-600 dark:text-stone-400'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* Interactive Tool Buttons */}
      <div className="flex flex-wrap items-center gap-1.5">
        {TOOL_DEFS.map((t, index) => {
          if (t.id === 'sep') {
            return (
              <span
                key={`sep-${index}`}
                className="text-[11px] font-medium text-stone-400 dark:text-stone-500 px-1.5 select-none whitespace-nowrap"
              >
                {t.group}
              </span>
            );
          }
          const active = tool === t.id;
          return (
            <button
              key={t.id}
              type="button"
              title={t.desc}
              onClick={() => onToolSelect(t.id as ToolId, t.desc)}
              className={`inline-flex items-center gap-1 px-2 py-1 text-xs rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-teal-700 dark:bg-teal-600 text-white border-teal-700 dark:border-teal-600 shadow-sm'
                  : 'bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200 border-stone-200 dark:border-stone-800 hover:bg-stone-50 dark:hover:bg-stone-800'
              }`}
            >
              <span>{t.icon}</span>
              <span className="hidden sm:inline">{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Active Tool Hint */}
      <p className="text-xs text-stone-600 dark:text-stone-400 min-h-[18px] px-0.5">
        {hint}
      </p>
    </div>
  );
};
