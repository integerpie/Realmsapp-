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
    <div className="space-y-1.5 sm:space-y-2">
      {/* Mobile Lens Switcher + Compact Hint */}
      <div className="flex md:hidden items-center justify-between gap-2">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-stone-100 dark:bg-stone-900 border border-stone-200 dark:border-stone-800 shrink-0">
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
        <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
          Pinch to zoom · Drag to pan
        </p>
      </div>

      {/* Interactive Tool Buttons: horizontal swipe rail on phone, wrapped on md+ */}
      <div className="flex md:flex-wrap items-center gap-1.5 overflow-x-auto md:overflow-visible pb-1 md:pb-0 atlas-scroll -mx-1 px-1">
        {TOOL_DEFS.map((t, index) => {
          if (t.id === 'sep') {
            return (
              <span
                key={`sep-${index}`}
                className="text-[11px] font-medium text-stone-400 dark:text-stone-500 px-1.5 select-none whitespace-nowrap shrink-0"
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
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 md:px-2 md:py-1 text-xs rounded-lg border transition-colors whitespace-nowrap shrink-0 min-h-[34px] md:min-h-0 ${
                active
                  ? 'bg-teal-700 dark:bg-teal-600 text-white border-teal-700 dark:border-teal-600 shadow-sm'
                  : 'bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-200 border-stone-200 dark:border-stone-800 hover:bg-stone-50 dark:hover:bg-stone-800'
              }`}
            >
              <span>{t.icon}</span>
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Active Tool Hint */}
      <p className="text-xs text-stone-600 dark:text-stone-400 min-h-[18px] px-0.5 truncate sm:whitespace-normal max-lg:landscape:hidden">
        {hint}
      </p>
    </div>
  );
};
