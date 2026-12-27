import { useLayoutEffect, type CSSProperties, type Dispatch, type SetStateAction } from 'react';
import { key } from '../geometry';
import type { DartTarget, Volley } from '../throws';
import type { Point } from '../types/game';
import { Balloon } from './Boat';

const windup = 240;
const flight = 560;
const celebration = 800;

function ToyDart() {
  return (
    <g transform="translate(-13 -4)">
      <path fill="var(--border-pixel-navy)" d="M0 0h4l3 2h3V1h3v1h1v4h-1v1h-3V6H7L4 8H0l2-4z"/>
      <path fill="var(--accent-yellow)" d="M2 1h2l3 2v2L4 7H2l1-3z"/>
      <path fill="white" d="M4 3h7v2H4z"/>
      <path fill="var(--state-balloon-popped)" d="M11 2h2v4h-2z"/>
    </g>
  );
}

function Dart({ from, end, size }: { from: Point; end: Point; size: number }) {
  // Bend toward the playfield, including short throws along the top row.
  const height = Math.min(42, 18 + Math.hypot(end.x - from.x, end.y - from.y) / 5);
  const midY = (from.y + end.y) / 2;
  const midX = (from.x + end.x) / 2;
  const side = Math.abs(end.x - from.x) < 20 ? (midX < size / 2 ? height : -height) : 0;
  const path = `M${from.x} ${from.y} Q${midX + side} ${midY < height ? midY + height : midY - height} ${end.x} ${end.y}`;
  return (
    <g className="dart">
      <path d={path} fill="none" stroke="white" opacity=".65" strokeDasharray="1 4"/>
      <g>
        <animateMotion path={path} rotate="auto" dur={flight + 'ms'} begin={windup + 'ms'} fill="freeze"/>
        <ToyDart />
      </g>
    </g>
  );
}

const colors = ['var(--state-balloon-popped)', 'var(--accent-yellow)', 'white', 'var(--accent-mint)'];
const pieces = Array.from({ length: 16 }, (_, i) => {
  const angle = i * Math.PI / 8;
  const distance = i % 2 ? 13 : 20;
  return {
    '--dx': Math.round(Math.cos(angle) * distance) + 'px',
    '--dy': Math.round(Math.sin(angle) * distance) + 'px',
    '--spin': (i % 3 ? 180 : -270) + 'deg',
  } as CSSProperties;
});

function Impact({ target }: { target: DartTarget }) {
  if (target.pop) {
    return (
      <g className="confetti">
        {pieces.map((style, i) => (
          <rect key={i} x="-1" y="-1" width="2" height="3" fill={colors[i % colors.length]} style={style} />
        ))}
      </g>
    );
  }
  return (
    <path className="splash" fill="none" stroke={target.marker.outcome === 'BLOCKED' ? 'var(--accent-yellow)' : 'white'}
      strokeWidth="1.5" d="M-3-7h6v1h2v1h1v2h1v6H6v2H5v1H3v1h-6V6h-2V5h-1V3h-1v-6h1v-2h1v-1h2z"/>
  );
}

interface LayerProps {
  volley: Volley;
  gridSize: number;
  setVolleys: Dispatch<SetStateAction<Volley[]>>;
}

export function DartLayer({ volley, gridSize, setVolleys }: LayerProps) {
  const { id, from, targets, landed } = volley;
  const size = gridSize * 16;
  useLayoutEffect(() => {
    // Start the confetti clock when the impact actually renders, even on a busy board.
    const timer = window.setTimeout(() => {
      setVolleys((list) => landed
        ? list.filter((v) => v.id !== id)
        : list.map((v) => v.id === id ? { ...v, landed: true } : v));
    }, landed ? celebration : windup + flight);
    return () => window.clearTimeout(timer);
  }, [id, landed, setVolleys]);

  return (
    <svg className="dart-layer" viewBox={`0 0 ${size} ${size}`} aria-hidden="true" shapeRendering="crispEdges"
      style={{ '--windup': windup + 'ms', '--celebration': celebration + 'ms' } as CSSProperties}>
      {!landed && volley.launcherId && (
        <g transform={`translate(${from.x} ${from.y})`}>
          <g className="held-dart"><ToyDart /></g>
        </g>
      )}
      {targets.map((target) => (
        <g key={key(target.marker)}>
          <g transform={`translate(${target.end.x} ${target.end.y})`}>
            {landed ? <Impact target={target} /> : target.pop && !target.shipId && <Balloon />}
          </g>
          {!landed && <Dart from={from} end={target.end} size={size} />}
        </g>
      ))}
    </svg>
  );
}
