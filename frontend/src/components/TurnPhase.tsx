import { useEffect, useState } from 'react';
import type { PlayerPublicDto, TurnStep } from '../types/game';

const phases = ['MOVEMENT', 'ABILITY_OR_ITEM', 'SHOOTING'] as const;
const labels = {
  MOVEMENT: 'Bewegen',
  ABILITY_OR_ITEM: 'Item oder Fähigkeit',
  SHOOTING: 'Basisschuss',
};

function PhaseIcon({ step }: { step: TurnStep }) {
  return (
    <svg viewBox="0 0 24 24" shapeRendering="crispEdges" aria-hidden="true">
      {step === 'MOVEMENT' && (
        <>
          <path fill="#092644" d="M10 2h2v1h2v2h2v2h2v2h2v3h-8v2h11v2h-2v2h-2v2H5v-2H3v-2H1v-2h9z"/>
          <path fill="#fff7db" d="M12 5h2v2h2v2h2v1h-6zM8 6v6H2v-2h2V8h2V6z"/>
          <path fill="#ff7183" d="M5 16h14v2H5z"/>
          <path fill="#087ba2" d="M2 21h5v1h3v-1h4v1h3v-1h5v2H2z"/>
        </>
      )}
      {step === 'ABILITY_OR_ITEM' && (
        <>
          <path fill="#092644" d="M4 3h6v2h4V3h6v5h3v6h-2v8H3v-8H1V8h3z"/>
          <path fill="#ff7183" d="M3 10h18v2H3zM5 14h14v6H5z"/>
          <path fill="#fff7db" d="M6 5h3v1h1v2H6zM14 6h1V5h3v3h-4zM10 10h4v10h-4z"/>
        </>
      )}
      {step === 'SHOOTING' && (
        <>
          <path fill="#092644" d="M8 1h8v2h3v3h1v7h-2v3h-3v2h-2v2h2v3h-2v-2h-2v-3H9v-2H6v-3H4V6h1V3h3z"/>
          <path fill="#ff527b" d="M9 3h6v2h2v2h1v5h-2v2h-2v2h-4v-2H8v-2H6V7h1V5h2z"/>
          <path fill="#fff7db" d="M9 5h4v2h-3v3H8V7h1z"/>
        </>
      )}
    </svg>
  );
}

export function TurnProgress({ step }: { step: TurnStep }) {
  return (
    <ol className="step-list" aria-label="Zugphasen">
      {phases.map((id, i) => (
        <li key={id} data-phase={id} aria-current={id === step ? 'step' : undefined}>
          <span>{i + 1}</span> {labels[id]}
        </li>
      ))}
    </ol>
  );
}

interface OwnerProps {
  player: PlayerPublicDto;
  mine: boolean;
}

export function TurnOwner({ player, mine }: OwnerProps) {
  return (
    <>
      <span className="size-2.5 rounded-full shrink-0" style={{ backgroundColor: player.color }} />
      <span className="truncate">{player.name}</span>
      <span className={mine ? 'shrink-0 text-teal-300' : 'shrink-0'}>{mine ? '· Dein Zug' : 'ist am Zug'}</span>
    </>
  );
}

interface PopupProps extends OwnerProps {
  step?: TurnStep;
  round: number;
}

export function TurnPopup({ player, mine, step, round }: PopupProps) {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const timeout = window.setTimeout(() => setVisible(false), 2000);
    return () => window.clearTimeout(timeout);
  }, []);

  if (!visible) return null;
  return (
    <div className="turn-popup" data-phase={step ?? 'MOVEMENT'}>
      <span className="phase-icon"><PhaseIcon step={step ?? 'MOVEMENT'} /></span>
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-sm font-bold">
          <TurnOwner player={player} mine={mine} />
        </p>
        <strong>{step ? labels[step] : 'Runde ' + round}</strong>
      </div>
      {step && <span className="phase-count">{phases.indexOf(step) + 1} / 3</span>}
    </div>
  );
}
