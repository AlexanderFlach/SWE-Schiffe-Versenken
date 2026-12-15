import type { Orientation } from '../types/game';

interface SegmentProps {
  index: number;
  length: number;
  orientation: Orientation;
  popped: boolean;
  color: string;
}

// Each segment stays inside its logical cell, even on a vertical boat.
export function BoatSegment({ index, length, orientation, popped, color }: SegmentProps) {
  const start = index === 0;
  const end = index === length - 1;
  const vertical = orientation === 'VERTICAL';
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" shapeRendering="crispEdges" className="boat-segment">
      <g transform={vertical ? 'rotate(90 16 16)' : undefined}>
        <path fill="#092b49" d={`M${start ? 3 : 0} 17H${end ? 29 : 32}v7l${end ? -5 : 0} 5H${start ? 8 : 0}Z`} />
        <path fill={color} d={`M${start ? 5 : 0} 19H${end ? 27 : 32}v4l${end ? -4 : 0} 4H${start ? 9 : 0}Z`} />
        <rect x={start ? 5 : 0} y="19" width={start || end ? 27 : 32} height="2" fill="#fff3c9"/>
        <path d="M12 23h8v2h-8z" fill="#092b49"/>
      </g>
      <path d={vertical ? 'M10 15h2v3h-2v2H8v-4h2z' : 'M15 14h2v6h-2z'} fill="#092b49"/>
      {popped ? (
        <path d={vertical ? 'M6 13h8v2H6z' : 'M12 13h8v2h-8z'} fill="#fff8d8"/>
      ) : (
        <g transform={vertical ? 'translate(-5 0)' : undefined}>
          <path fill="#092b49" d="M12 1h8v2h3v3h1v6h-2v3h-3v2h-6v-2h-3v-3H8V6h1V3h3z"/>
          <path fill={['#ff6183','#ffce46','#a7f3b2'][index % 3]}
            d="M13 3h6v2h2v2h1v4h-2v2h-2v2h-4v-2h-2v-2h-2V7h1V5h2z"/>
          <path fill="#fff" d="M13 5h4v2h-2v2h-3V7h1z"/>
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
          popped={false} color="#ff6d61" />)}
      </span>
      <span>Friend<span className="text-cyan-300">ships</span></span>
    </span>
  );
}
