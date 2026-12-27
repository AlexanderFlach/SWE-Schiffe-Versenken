import { mockMode } from '../api/mode';
import type { GameSummaryDto } from '../types/game';

type Settings = Pick<GameSummaryDto, 'gridSize' | 'maxPlayers' | 'stormEnabled'>;

interface RoomSettingsProps {
  value: Settings;
  playerCount: number;
  disabled: boolean;
  onChange: (settings: Settings) => void;
}

const gridSizes = [14, 18, 22];
const recommendedGrid = (players: number) => players <= 4 ? 14 : players <= 6 ? 18 : 22;
const capacities = import.meta.env.DEV ? [2, 3, 4, 5, 6, 7, 8] : [3, 4, 5, 6, 7, 8];
// CreateGameRequest and UpdateSettingsRequest still enforce the prototype limits.
const serverMaxGrid = mockMode ? 22 : 16;
const serverMaxPlayers = mockMode ? 8 : 6;

export function RoomSettings({ value, playerCount, disabled, onChange }: RoomSettingsProps) {
  const { gridSize, maxPlayers, stormEnabled } = value;
  return (
    <fieldset disabled={disabled} className="space-y-3 text-sm disabled:opacity-70">
      <div className="grid grid-cols-2 gap-3">
        <label className="text-xs font-medium text-slate-300">
          Spielfeldgröße
          <select
            value={gridSize}
            onChange={(e) => onChange({ ...value, gridSize: Number(e.target.value) })}
            className="mt-1.5 w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm text-white"
          >
            {!gridSizes.includes(gridSize) && (
              <option value={gridSize} disabled>{gridSize} × {gridSize} (Bestand)</option>
            )}
            {gridSizes.map((size) => (
              <option key={size} value={size} disabled={size > serverMaxGrid}>
                {size} × {size}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-slate-300">
          Max. Spieler
          <select
            value={maxPlayers}
            onChange={(e) => {
              const next = Number(e.target.value);
              const autoSize = mockMode && gridSize === recommendedGrid(maxPlayers);
              onChange({ ...value, maxPlayers: next, gridSize: autoSize ? recommendedGrid(next) : gridSize });
            }}
            className="mt-1.5 w-full rounded-xl bg-slate-950 border border-slate-700 px-3 py-2.5 text-sm text-white"
          >
            {!capacities.includes(maxPlayers) && (
              <option value={maxPlayers} disabled>{maxPlayers} (Bestand)</option>
            )}
            {capacities.map((n) => (
              <option key={n} value={n} disabled={n < playerCount || n > serverMaxPlayers}>
                {n === 2 ? '2 (Testmodus)' : n}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="text-xs text-slate-400">
        {mockMode
          ? 'Empfohlen: 14 × 14 bis 4, 18 × 18 bis 6 und 22 × 22 bis 8 Spieler.'
          : '18 × 18, 22 × 22 und mehr als 6 Spieler benötigen ein Server-Update.'}
      </p>
      <label className="flex items-center justify-between gap-3 rounded-xl bg-slate-950/70 border border-slate-800 px-4 py-3 cursor-pointer">
        <span>
          <span className="block font-medium text-slate-200">Sturm</span>
          <span className="text-xs text-slate-400">Die sichere Zone schrumpft alle zwei Runden.</span>
        </span>
        <input
          type="checkbox"
          checked={stormEnabled}
          onChange={(e) => onChange({ ...value, stormEnabled: e.target.checked })}
          className="h-5 w-5 shrink-0 accent-cyan-400 cursor-pointer"
        />
      </label>
    </fieldset>
  );
}
