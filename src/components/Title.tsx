import { useRef, type CSSProperties } from 'react';
import { useInView } from 'framer-motion';
import { useMedia } from '../useMedia';

/**
 * A section's title, one line to a span. It comes up the screen empty and takes
 * its load once, when it is well in view. The server sends it loaded, and with
 * reduced motion it stays that way. `held` keeps it empty while it is on the
 * screen but something still hides it.
 */
export function Title({ as: Tag = 'h2', id, lines, className = '', style, held = false }: {
  as?: 'h2' | 'h3';
  id?: string;
  lines: readonly string[];
  className?: string;
  style?: CSSProperties;
  held?: boolean;
}) {
  const title = useRef<HTMLHeadingElement>(null);
  const plays = useMedia('(prefers-reduced-motion: no-preference)');
  const seen = useInView(title, { once: true, margin: '0px 0px -18% 0px' });
  return (
    <Tag id={id} className={`title title--loads ${className}`} style={style} data-empty={(plays && (held || !seen)) || undefined} ref={title}>
      {lines.map((line) => <span key={line} data-line={line}>{line}</span>)}
    </Tag>
  );
}
