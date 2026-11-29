/**
 * The eight celestial glyphs, drawn as SVG line art (gold stroke, 1.5px
 * at 24px). No emoji anywhere — these are the game's only glyphs.
 */
import type { GlyphId } from '../../shared/api';

export type GlyphIconProps = {
  glyph: GlyphId;
  className?: string;
};

const Sun = () => (
  <>
    <circle cx="12" cy="12" r="4" />
    <line x1="12" y1="1.5" x2="12" y2="4" />
    <line x1="12" y1="20" x2="12" y2="22.5" />
    <line x1="1.5" y1="12" x2="4" y2="12" />
    <line x1="20" y1="12" x2="22.5" y2="12" />
    <line x1="4.6" y1="4.6" x2="6.4" y2="6.4" />
    <line x1="17.6" y1="17.6" x2="19.4" y2="19.4" />
    <line x1="19.4" y1="4.6" x2="17.6" y2="6.4" />
    <line x1="6.4" y1="17.6" x2="4.6" y2="19.4" />
  </>
);

const Moon = () => (
  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
);

const Star = () => (
  <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
);

const Comet = () => (
  <>
    <circle cx="16.5" cy="7.5" r="2.8" />
    <line x1="14" y1="10" x2="5" y2="19" />
    <line x1="15.5" y1="11.5" x2="8.5" y2="18.5" />
    <line x1="12.5" y1="12.5" x2="7" y2="18" />
  </>
);

const Planet = () => (
  <>
    <circle cx="12" cy="12" r="5" />
    <ellipse cx="12" cy="12" rx="9.5" ry="3.2" transform="rotate(-20 12 12)" />
  </>
);

const Eclipse = () => (
  <>
    <circle cx="12" cy="12" r="8.5" />
    <circle cx="12" cy="12" r="5" />
    <line x1="12" y1="1" x2="12" y2="2.5" />
    <line x1="12" y1="21.5" x2="12" y2="23" />
    <line x1="1" y1="12" x2="2.5" y2="12" />
    <line x1="21.5" y1="12" x2="23" y2="12" />
  </>
);

const Meteor = () => (
  <>
    <line x1="4" y1="6" x2="15" y2="17" />
    <line x1="7" y1="3.5" x2="14" y2="10.5" />
    <path d="M18 14.5v5M15.5 17h5" />
  </>
);

const Constellation = () => (
  <>
    <polyline points="6,6 12,5 18,8 16,15 10,13 7,18" />
    <g fill="currentColor" stroke="none">
      <circle cx="6" cy="6" r="1.2" />
      <circle cx="12" cy="5" r="1.2" />
      <circle cx="18" cy="8" r="1.2" />
      <circle cx="16" cy="15" r="1.2" />
      <circle cx="10" cy="13" r="1.2" />
      <circle cx="7" cy="18" r="1.2" />
    </g>
  </>
);

export const GlyphPaths = ({ glyph }: { glyph: GlyphId }) => (
  <>
    {glyph === 'sun' ? <Sun /> : undefined}
    {glyph === 'moon' ? <Moon /> : undefined}
    {glyph === 'star' ? <Star /> : undefined}
    {glyph === 'comet' ? <Comet /> : undefined}
    {glyph === 'planet' ? <Planet /> : undefined}
    {glyph === 'eclipse' ? <Eclipse /> : undefined}
    {glyph === 'meteor' ? <Meteor /> : undefined}
    {glyph === 'constellation' ? <Constellation /> : undefined}
  </>
);

export const GlyphIcon = ({ glyph, className }: GlyphIconProps) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.5}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <GlyphPaths glyph={glyph} />
  </svg>
);
