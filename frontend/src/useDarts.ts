import { useLayoutEffect, useRef, useState } from 'react';
import { key } from './geometry';
import { newVolleys, type DartTarget, type Volley } from './throws';
import type { GameStateResponse } from './types/game';

// Keep the board interactive. Only the visual change at the affected cells
// waits for the dart, and each quick consecutive throw gets its own lifetime.
export function useDarts(state: GameStateResponse, playerId: string, selectedShipId: string | null) {
  const previous = useRef(state);
  const [volleys, setVolleys] = useState<Volley[]>([]);
  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = state;
    if (before === state || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const added = newVolleys(before, state, playerId, selectedShipId);
    if (added.length) setVolleys((list) => [...list, ...added]);
  }, [state, playerId, selectedShipId]);

  const incoming = new Map<string, DartTarget>();
  const retiring = new Set<string>();
  const throwing = new Set<string>();
  for (const volley of volleys) {
    if (volley.landed) continue;
    if (volley.launcherId) throwing.add(volley.launcherId);
    for (const target of volley.targets) {
      const cell = key(target.marker);
      if (!incoming.has(cell)) incoming.set(cell, target);
      if (target.shipId && target.marker.outcome === 'SUNK') retiring.add(target.shipId);
    }
  }

  return { incoming, retiring, throwing, volleys, setVolleys };
}
