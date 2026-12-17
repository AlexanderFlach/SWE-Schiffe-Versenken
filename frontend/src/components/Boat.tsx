import type { Orientation } from '../types/game';

interface SegmentProps {
  index: number;
  length: number;
  orientation: Orientation;
  popped: boolean;
  color: string;
  retired?: boolean;
  throwing?: boolean;
}

// One 16-unit square per cell. The balloon on the captain's tile is offset
// toward the rail so the monkey and the empty string both remain readable.
export function Balloon({ color = 'var(--state-balloon-popped)' }: { color?: string }) {
  return (
    <g className="balloon">
      <path fill="var(--border-pixel-navy)" d="M-2-4h4v1h1v1h1v4H3v1H2v1h-4V3h-1V2h-1v-4h1v-1h1z"/>
      <path fill={color} d="M-2-3h4v1h1v4H2v1h-4V2h-1v-4h1z"/>
      <path fill="white" d="M-2-2h3v1h-2v1h-1z"/>
      <path fill="var(--border-pixel-navy)" opacity=".22" d="M2 0h1v2H2v1h-4V2h3V1h1z"/>
    </g>
  );
}

function Monkey({ sitting, throwing }: { sitting: boolean; throwing: boolean }) {
  return (
    <g className={sitting ? 'monkey sitting' : throwing ? 'monkey throwing' : 'monkey'}
      fill="var(--border-pixel-navy)">
      {/* Curled tail, feet and a striped vest. */}
      <path d="M4 13H1v-1H0V9h3v2H2v1h2zm1-3h6v2h1v3h-2v1H6v-1H4v-3h1z" />
      <path fill="var(--monkey-fur)" d="M5 13h6v2H5z" />
      <path fill="var(--accent-yellow)" d="M5 11h6v2H5z" />
      <path fill="var(--state-balloon-popped)" d="M5 12h6v1H5z" />
      {sitting ? (
        <path d="M2 13h4v3H2zm8 0h4v3h-4zM4 10h8v4H4z" />
      ) : (
        <g className="throw-arm">
          <path d="M10 10h2V8h4v4h-3v1h-3z" />
          <path fill="var(--monkey-face)" d="M13 9h2v2h-2z"/>
        </g>
      )}
      <path fill="var(--monkey-face)" d={sitting ? 'M3 14h2v1H3zm8 0h2v1h-2z' : 'M5 14h2v1H5zm4 0h2v1H9z'}/>
      <g className="monkey-head" transform={sitting ? 'translate(0 2)' : undefined}>
        <path d="M6 0h4v1h2v1h1v2h2v1h1v4h-1v1h-3v1h-2v1H6v-1H4v-1H1V9H0V5h1V4h2V2h1V1h2z"/>
        <path fill="var(--monkey-fur)" d="M6 1h4v1h2v2h1v5H3V4h1V2h2zM1 5h2v4H1zm12 0h2v4h-2z"/>
        <path fill="var(--monkey-face)" d="M1 6h2v2H1zm12 0h2v2h-2zM5 4h2v1h2V4h2v1h1v4h-2v2H6V9H4V5h1z"/>
        <path d={sitting ? 'M5 7h2v1H5zm4 0h2v1H9z' : 'M5 6h2v2H5zm4 0h2v2H9z'}/>
        <path d="M7 9h2v1H7z" />
      </g>
    </g>
  );
}

export function BoatSegment({ index, length, orientation, popped, color, retired = false, throwing = false }: SegmentProps) {
  const start = index === 0;
  const end = index === length - 1;
  const vertical = orientation === 'VERTICAL';
  const captain = index === Math.floor(length / 2);
  const x = captain ? 4 : 8;
  const paint = retired ? 'var(--state-ship-retired)' : color;
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" shapeRendering="crispEdges" className="boat-segment">
      <g transform={vertical ? 'rotate(90 8 8)' : undefined} fill="var(--border-pixel-navy)">
        <path d={start ? 'M0 7h1V5h15v11H1v-2H0z' : end
          ? 'M0 5h10v1h2v1h2v2h2v3h-2v2h-2v1h-2v1H0z' : 'M0 5h16v11H0z'}/>
        <path fill={paint} d={start ? 'M1 8h1V6h14v9H2v-2H1z' : end
          ? 'M0 6h10v1h2v1h1v2h2v1h-2v2h-1v1h-2v1H0z' : 'M0 6h16v9H0z'}/>
        <path fill="var(--bg-panel-cream)" d={start ? 'M3 8h13v5H3z' : end
          ? 'M0 8h9v1h2v1h1v1h-1v1H9v1H0z' : 'M0 8h16v5H0z'}/>
        {!captain && <path d="M4 9h2v3H4zm6 0h2v3h-2z"/>}
        <g transform={`translate(${x} 4)`}>
          {popped ? (
            <g className="empty-string">
              <path d="M-2-2h3v4H0v2h1v4h-3V3h1V1h-1z"/>
              <path fill="white" d="M-1-1h1v2h-1v3h1v3h-1V4h-1V1h1z"/>
            </g>
          ) : (
            <>
              <path d="M-1 3h2v4h-2z" />
              <Balloon color={['var(--state-balloon-popped)', 'var(--accent-yellow)', 'var(--accent-mint)'][index % 3]} />
            </>
          )}
        </g>
      </g>
      {captain && (
        <g transform={`translate(${vertical ? 0 : 5} 5) scale(.6875)`}>
          <Monkey sitting={retired} throwing={throwing} />
        </g>
      )}
    </svg>
  );
}

export function Wordmark() {
  return (
    <span className="wordmark">
      <span className="toy" aria-hidden="true">
        {[0, 1, 2].map((i) => <BoatSegment key={i} index={i} length={3} orientation="HORIZONTAL"
          popped={false} color="var(--state-ship)" />)}
      </span>
      <span>Friend<span className="text-cyan-300">ships</span></span>
    </span>
  );
}
