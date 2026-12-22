import type { CSSProperties } from 'react';
import { typeAxes } from '../stage/plates';
import './RollingFigure.css';

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

/**
 * A figure whose digits roll into place like a counter. With `kg`, it is set
 * in the weight of the load it names. Decorative: pair it with real text.
 */
export function RollingFigure({ value, kg, axes = kg === undefined ? undefined : typeAxes(kg), className = '' }: {
  value: string;
  kg?: number;
  /** Sets the face directly, for figures on a scale of their own. */
  axes?: string;
  className?: string;
}) {
  const point = value.includes('.') ? value.indexOf('.') : value.length;
  return (
    <span
      className={`rolling figure ${className}`}
      aria-hidden="true"
      style={axes === undefined ? undefined : { fontVariationSettings: axes } as CSSProperties}
    >
      {[...value].map((character, i) => {
        // Keyed by place, so the units roll as units when a figure gains a digit.
        const place = `p${point - i}`;
        return DIGITS.includes(character) ? (
          <span className="rolling-digit" key={place}>
            <span className="rolling-strip" style={{ transform: `translateY(${-10 * Number(character)}%)` }}>
              {DIGITS.map((digit) => <span key={digit}>{digit}</span>)}
            </span>
          </span>
        ) : <span key={place}>{character}</span>;
      })}
    </span>
  );
}
