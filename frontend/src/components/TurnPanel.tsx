import { useEffect, useState } from 'react';
import { coord, footprint, key, shipCells } from '../geometry';
import type { GameStateResponse, ItemType, Orientation, Point, ShipAbility, TurnAction, TurnDto } from '../types/game';

export interface Draft {
  tool?: ItemType | ShipAbility;
  target?: Point;
  orientation: Orientation;
}

interface Props {
  state: GameStateResponse;
  turn: TurnDto;
  mine: boolean;
  busy: boolean;
  draft: Draft;
  update: (draft: Draft) => void;
  play: (action: TurnAction) => void;
}

const steps = { MOVEMENT: 'Bewegen', ABILITY_OR_ITEM: 'Extras', SHOOTING: 'Feld wählen' };
const items = { SONAR_PING: 'Sonar', SHIELD: 'Schutzboje', SALVO: 'Salve' };
const abilities = { EXTRA_SHOT: 'Doppelwahl', FULL_REPAIR: 'Auffüllen', EXTENDED_MOVE: 'Späherfahrt' };
const hints = {
  SONAR_PING: 'Wähle eine Reihe oder Spalte. Nur du siehst die Kontakte bis zum Zugende.',
  SHIELD: 'Wähle ein Feld für die Schutzboje. Sie schützt 2 × 2 Felder vor zwei Treffern.',
  SALVO: 'Deine nächste Feldwahl wirkt auf 3 × 3 Felder.',
  EXTRA_SHOT: 'Mit dem Träger darfst du in diesem Zug zweimal wählen.',
  FULL_REPAIR: 'Fülle einmal pro Partie alle Ballons eines aktiven Boots auf.',
  EXTENDED_MOVE: 'Der Späher fährt zusätzlich drei Felder geradeaus. Wähle die Richtung.',
};

export function Countdown({ deadline }: { deadline: number }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, []);
  const seconds = Math.max(0, Math.ceil((deadline - now) / 1000));
  return <span role="timer" className={seconds <= 10 ? 'clock urgent' : 'clock'}>{seconds} s</span>;
}

export function TurnPanel({ state, turn, mine, busy, draft, update, play }: Props) {
  const { step, shotsLeft, salvo } = turn;
  const { tool, target, orientation } = draft;
  const equipment = state.equipment!;
  const choose = (choice: Draft['tool']) =>
    update({ tool: choice === tool ? undefined : choice, orientation: 'HORIZONTAL' });
  const direction = orientation === 'HORIZONTAL' ? 'Zeile' : 'Spalte';
  const selection = new Set(step === 'SHOOTING' && target
    ? (salvo ? footprint('SALVO', target, state.gridSize, orientation) : [target]).map(key)
    : []);
  const self = state.myShips.some((ship) => !ship.sunk &&
    shipCells(ship).some((cell) => selection.has(key(cell))));

  return (
    <section className="turn-panel">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h2 className="font-bold text-base">{mine ? 'Dein Zug' : 'Am Zug: ' + state.currentTurnPlayerName}</h2>
        <ol className="step-list">
          {Object.entries(steps).map(([id, label], i) => (
            <li key={id} aria-current={id === step ? 'step' : undefined}>{i + 1} {label}</li>
          ))}
        </ol>
      </div>
      {mine && (
        <fieldset disabled={busy} className="space-y-2">
          {step === 'MOVEMENT' && <p>Wähle ein Boot und einen Pfeil für ein Feld Bewegung.</p>}
          {step === 'ABILITY_OR_ITEM' && (
            <>
              <div className="tools">
                {(Object.keys(items) as ItemType[]).map((id) => (
                  <button type="button" key={id} disabled={!equipment.inventory[id]}
                    aria-pressed={tool === id} onClick={() => choose(id)} title={hints[id]}>
                    {items[id]} · {equipment.inventory[id]}
                  </button>
                ))}
                {(Object.keys(abilities) as ShipAbility[]).map((id) => (
                  <button type="button" key={id} disabled={!equipment.abilities.includes(id)}
                    aria-pressed={tool === id} onClick={() => choose(id)} title={hints[id]}>
                    {abilities[id]}
                  </button>
                ))}
              </div>
              <p>{tool ? hints[tool] : 'Nutze ein Item (oben) oder eine Bootsfähigkeit (unten).'}</p>
            </>
          )}
          <div className="flex items-center gap-2 flex-wrap">
            {step !== 'SHOOTING' && (
              <button type="button" className="skip" onClick={() => play({ kind: 'SKIP' })}>Überspringen</button>
            )}
            {tool === 'SONAR_PING' && (
              <button type="button" onClick={() => update({ ...draft,
                orientation: orientation === 'HORIZONTAL' ? 'VERTICAL' : 'HORIZONTAL' })}>
                ↻ {direction}
              </button>
            )}
            {(tool === 'SONAR_PING' || tool === 'SHIELD') && (
              <button type="button" className="confirm" disabled={!target}
                onClick={() => target && play({ kind: 'ITEM', item: tool, target, orientation })}>
                {target ? items[tool] + ' · ' + coord(target) + ' bestätigen' : 'Feld auf der Karte wählen'}
              </button>
            )}
            {tool === 'SALVO' && <button className="confirm" type="button"
              onClick={() => play({ kind: 'ITEM', item: tool })}>Salve aktivieren</button>}
            {tool === 'EXTRA_SHOT' && <button className="confirm" type="button"
              onClick={() => play({ kind: 'ABILITY', ability: tool })}>Doppelwahl aktivieren</button>}
            {tool === 'FULL_REPAIR' && state.myShips.filter((b) => !b.sunk && b.damaged.includes(true)).map((boat) => (
              <button key={boat.id} className="confirm" type="button"
                onClick={() => play({ kind: 'ABILITY', ability: tool, shipId: boat.id })}>{boat.name} auffüllen</button>
            ))}
            {tool === 'EXTENDED_MOVE' && (['LEFT', 'UP', 'DOWN', 'RIGHT'] as const).map((dir, i) => (
              <button type="button" key={dir} aria-label={'Späher ' + ['links', 'hoch', 'runter', 'rechts'][i]}
                onClick={() => play({ kind: 'ABILITY', ability: tool, direction: dir })}>{['◄', '▲', '▼', '►'][i]}</button>
            ))}
            {step === 'SHOOTING' && (
              <>
                <p>{salvo ? 'Salve · 3 × 3' : shotsLeft === 2 ? 'Zwei Felder nacheinander wählen' : 'Wähle ein Feld'}</p>
                {self && <strong className="text-amber-300">Eigenes Boot!</strong>}
                <button type="button" className="confirm ml-auto" disabled={!target}
                  onClick={() => target && play({ kind: 'SHOOT', target })}>
                  {target ? coord(target) + ' bestätigen' : 'Bestätigen'}
                </button>
              </>
            )}
          </div>
        </fieldset>
      )}
    </section>
  );
}
