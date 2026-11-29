/**
 * The gilded astrolabe: three concentric SVG rings of celestial glyphs.
 *
 * Drag a ring to rotate it; on release it snaps to the nearest 45-degree
 * segment, with one extra step of inertia on a fast flick. Tap the
 * chevrons under the instrument to nudge one step at a time, or focus a
 * ring and use the arrow keys. A ring that lands on its target glyph
 * locks with a gold shimmer and can no longer move.
 *
 * Geometry: glyph k sits at base angle -90 - k*45 degrees, so rotating a
 * ring by p*45 degrees clockwise brings glyph p under the top marker.
 * A ring's `position` is the glyph index under the marker.
 */
import { useRef, useState } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import type { GlyphId } from '../../shared/api';
import { GLYPHS, GLYPH_LABELS, RING_LABELS, STEPS_PER_RING } from '../../shared/game';
import { GlyphIcon, GlyphPaths } from './GlyphIcon';

export type AstrolabeProps = {
  positions: number[];
  target: GlyphId[];
  locked: boolean[];
  interactive: boolean;
  onRotate: (ring: number, newPosition: number, stepsMoved: number) => void;
  onNudge: (ring: number, direction: 1 | -1) => void;
};

const CENTER = 180;
const RADII = [150, 110, 70];
const SNAP_DEGREES = 360 / STEPS_PER_RING;
/** Flick faster than this (degrees per ms) earns one extra snap-step. */
const FLICK_VELOCITY = 0.45;

type DragState = {
  ring: number;
  pointerId: number;
  startAngle: number;
  samples: Array<{ angle: number; time: number }>;
};

type ActiveDrag = {
  ring: number;
  delta: number;
};

const angleFromEvent = (
  e: PointerEvent,
  svg: SVGSVGElement | null
): number => {
  if (svg === null) {
    return 0;
  }
  const rect = svg.getBoundingClientRect();
  const x = e.clientX - (rect.left + rect.width / 2);
  const y = e.clientY - (rect.top + rect.height / 2);
  return (Math.atan2(y, x) * 180) / Math.PI;
};

const normalizeDelta = (degrees: number): number =>
  ((degrees + 540) % 360) - 180;

const glyphPoint = (radius: number, glyphIndex: number): { x: number; y: number } => {
  const radians = ((-90 - glyphIndex * SNAP_DEGREES) * Math.PI) / 180;
  return {
    x: CENTER + radius * Math.cos(radians),
    y: CENTER + radius * Math.sin(radians),
  };
};

const glyphAtPosition = (position: number | undefined): GlyphId => {
  const glyph = GLYPHS[position ?? 0];
  return glyph ?? 'sun';
};

export const Astrolabe = ({
  positions,
  target,
  locked,
  interactive,
  onRotate,
  onNudge,
}: AstrolabeProps) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<DragState | undefined>(undefined);
  const [drag, setDrag] = useState<ActiveDrag | undefined>(undefined);

  const rotationFor = (ring: number): number => {
    const position = positions[ring] ?? 0;
    const base = position * SNAP_DEGREES;
    if (drag?.ring === ring) {
      return base + drag.delta;
    }
    return base;
  };

  const handlePointerDown = (ring: number) => (e: PointerEvent) => {
    if (!interactive || locked[ring] === true) {
      return;
    }
    e.preventDefault();
    const angle = angleFromEvent(e, svgRef.current);
    dragRef.current = {
      ring,
      pointerId: e.pointerId,
      startAngle: angle,
      samples: [{ angle, time: e.timeStamp }],
    };
    setDrag({ ring, delta: 0 });
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: PointerEvent) => {
    const current = dragRef.current;
    if (current === undefined || e.pointerId !== current.pointerId) {
      return;
    }
    const angle = angleFromEvent(e, svgRef.current);
    const delta = normalizeDelta(angle - current.startAngle);
    const now = e.timeStamp;
    const samples = [
      ...current.samples.filter((sample) => now - sample.time < 120),
      { angle, time: now },
    ];
    dragRef.current = { ...current, samples };
    setDrag({ ring: current.ring, delta });
  };

  const finishDrag = (e: PointerEvent) => {
    const current = dragRef.current;
    if (current === undefined || e.pointerId !== current.pointerId) {
      return;
    }
    dragRef.current = undefined;
    setDrag(undefined);
    const angle = angleFromEvent(e, svgRef.current);
    const delta = normalizeDelta(angle - current.startAngle);
    let steps = Math.round(delta / SNAP_DEGREES);
    // Inertia: a fast flick in the drag direction earns one extra step.
    const samples = current.samples;
    const first = samples[0];
    const last = samples[samples.length - 1];
    if (first !== undefined && last !== undefined && last.time > first.time) {
      const velocity =
        normalizeDelta(last.angle - first.angle) / (last.time - first.time);
      if (Math.abs(velocity) > FLICK_VELOCITY) {
        const direction = velocity > 0 ? 1 : -1;
        if (steps === 0 || Math.sign(steps) === direction) {
          steps += direction;
        }
      }
    }
    if (steps === 0) {
      return;
    }
    const startPosition = positions[current.ring] ?? 0;
    const newPosition =
      (((startPosition + steps) % STEPS_PER_RING) + STEPS_PER_RING) %
      STEPS_PER_RING;
    onRotate(current.ring, newPosition, Math.abs(steps));
  };

  const cancelDrag = (e: PointerEvent) => {
    const current = dragRef.current;
    if (current === undefined || e.pointerId !== current.pointerId) {
      return;
    }
    dragRef.current = undefined;
    setDrag(undefined);
  };

  const handleKeyDown = (ring: number) => (e: KeyboardEvent) => {
    if (!interactive || locked[ring] === true) {
      return;
    }
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      onNudge(ring, 1);
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      onNudge(ring, -1);
    }
  };

  return (
    <div className="w-full">
      <svg
        ref={svgRef}
        viewBox="0 0 360 360"
        data-testid="astrolabe"
        role="group"
        aria-label="Gilded astrolabe with three rotating rings"
        className="mx-auto w-full max-w-[340px] touch-none select-none sm:max-w-[420px] lg:max-w-[520px]"
      >
        {/* Decorative outer rim and hub */}
        <circle
          cx={CENTER}
          cy={CENTER}
          r={168}
          fill="none"
          stroke="#c9a227"
          strokeWidth={1.5}
          opacity={0.6}
        />
        <circle
          cx={CENTER}
          cy={CENTER}
          r={48}
          fill="#141a33"
          stroke="#c9a227"
          strokeWidth={1.5}
          opacity={0.9}
        />
        <circle
          cx={CENTER}
          cy={CENTER}
          r={6}
          fill="#d4af37"
        />

        {RADII.map((radius, ring) => {
          const isLocked = locked[ring] === true;
          const rotation = rotationFor(ring);
          const currentGlyph = glyphAtPosition(positions[ring]);
          return (
            <g
              key={ring}
              data-ring={ring}
              data-testid={`ring-${ring}`}
              tabIndex={interactive && !isLocked ? 0 : -1}
              role="slider"
              aria-label={`${RING_LABELS[ring] ?? `Ring ${ring + 1}`} — ${GLYPH_LABELS[currentGlyph]} under the marker. Drag to rotate, or use arrow keys to nudge.`}
              aria-valuemin={0}
              aria-valuemax={STEPS_PER_RING - 1}
              aria-valuenow={positions[ring] ?? 0}
              aria-valuetext={`${GLYPH_LABELS[currentGlyph]} under the marker`}
              onPointerDown={handlePointerDown(ring)}
              onPointerMove={handlePointerMove}
              onPointerUp={finishDrag}
              onPointerCancel={cancelDrag}
              onKeyDown={handleKeyDown(ring)}
              className={isLocked ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'}
            >
              {/* Ring track */}
              <circle
                cx={CENTER}
                cy={CENTER}
                r={radius}
                fill="none"
                stroke={isLocked ? '#d4af37' : '#232b4d'}
                strokeWidth={30}
                opacity={isLocked ? 0.85 : 0.7}
                className={isLocked ? 'ring-locked-glow' : undefined}
              />
              <circle
                cx={CENTER}
                cy={CENTER}
                r={radius}
                fill="none"
                stroke={isLocked ? '#f2d57e' : '#c9a227'}
                strokeWidth={1}
                opacity={0.55}
              />
              {/* One-shot gold shimmer when the ring locks */}
              {isLocked ? (
                <circle
                  key="shimmer"
                  cx={CENTER}
                  cy={CENTER}
                  r={radius}
                  fill="none"
                  stroke="#f2d57e"
                  strokeWidth={30}
                  className="animate-lock-shimmer"
                />
              ) : undefined}
              {/* Rotating glyphs */}
              <g
                style={{
                  transform: `rotate(${rotation}deg)`,
                  transformOrigin: '180px 180px',
                  transition:
                    drag?.ring === ring
                      ? 'none'
                      : 'transform 120ms ease-out',
                }}
              >
                {GLYPHS.map((glyph, k) => {
                  const point = glyphPoint(radius, k);
                  const isTop = positions[ring] === k && drag?.ring !== ring;
                  return (
                    <g
                      key={glyph}
                      style={{
                        transform: `translate(${point.x}px, ${point.y}px) rotate(${-rotation}deg)`,
                        transition:
                          drag?.ring === ring
                            ? 'none'
                            : 'transform 120ms ease-out',
                      }}
                    >
                      <g transform="translate(-12 -12)">
                        <g
                          fill="none"
                          stroke={
                            isLocked
                              ? '#0B1026'
                              : isTop
                                ? '#f2d57e'
                                : '#d4af37'
                          }
                          strokeWidth={1.5}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          opacity={isLocked || isTop ? 1 : 0.75}
                        >
                          <GlyphPaths glyph={glyph} />
                        </g>
                      </g>
                    </g>
                  );
                })}
              </g>
            </g>
          );
        })}

        {/* Fixed golden marker at 12 o'clock */}
        <polygon
          points="180,4 171,20 189,20"
          fill="#d4af37"
          stroke="#f2d57e"
          strokeWidth={1}
        />
      </svg>

      {/* Tap-to-nudge controls, one row per ring. Shown only while the
          instrument is interactive — the finished screen shows the
          completed astrolabe with no disabled controls. */}
      {interactive ? (
        <div className="mx-auto mt-2 flex w-full max-w-[340px] flex-col gap-2 sm:max-w-[420px]">
          {RADII.map((_, ring) => {
            const isLocked = locked[ring] === true;
            const currentGlyph = glyphAtPosition(positions[ring]);
            const targetGlyph = target[ring] ?? 'sun';
            return (
              <div
                key={ring}
                className="flex items-center justify-between gap-2 rounded-xl border border-track bg-panel px-2 py-1.5"
              >
                <button
                  type="button"
                  data-testid={`nudge-${ring}-left`}
                  aria-label={`Rotate ${RING_LABELS[ring] ?? `ring ${ring + 1}`} one step counter-clockwise`}
                  disabled={!interactive || isLocked}
                  onClick={() => onNudge(ring, -1)}
                  className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-brass text-gold transition hover:bg-track active:scale-95 disabled:cursor-default disabled:opacity-30"
                >
                  <svg
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                    className="h-6 w-6"
                  >
                    <path
                      d="M15 5l-7 7 7 7"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
                <span className="flex min-w-0 flex-1 items-center justify-center gap-2 text-center">
                  <GlyphIcon
                    glyph={currentGlyph}
                    className="h-6 w-6 shrink-0 text-gold"
                  />
                  <span className="truncate font-body text-lg leading-tight text-ivory">
                    {RING_LABELS[ring] ?? `Ring ${ring + 1}`}
                    {isLocked ? (
                      <span className="text-bright-gold"> · Locked</span>
                    ) : (
                      <span className="text-muted">
                        {' '}
                        → {GLYPH_LABELS[targetGlyph]}
                      </span>
                    )}
                  </span>
                </span>
                <button
                  type="button"
                  data-testid={`nudge-${ring}-right`}
                  aria-label={`Rotate ${RING_LABELS[ring] ?? `ring ${ring + 1}`} one step clockwise`}
                  disabled={!interactive || isLocked}
                  onClick={() => onNudge(ring, 1)}
                  className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-brass text-gold transition hover:bg-track active:scale-95 disabled:cursor-default disabled:opacity-30"
                >
                  <svg
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                    className="h-6 w-6"
                  >
                    <path
                      d="M9 5l7 7-7 7"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </button>
              </div>
            );
          })}
        </div>
      ) : undefined}
    </div>
  );
};
