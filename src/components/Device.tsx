import type { ReactNode } from 'react';
import { motion, type MotionStyle, type MotionValue } from 'framer-motion';
import './Device.css';

/** Slices that stack up to the phone's edge. */
const SLICES = Array.from({ length: 8 }, (_, i) => i + 1);

/**
 * A phone built in depth. `pose` moves its body, and `--lift` in it (0 to 1)
 * takes the screen apart: the parts of the app replica inside rise off the
 * glass on their own layers. `solid` adds the edge and the back, for a phone
 * that turns far enough to show them. Without a pose it is an ordinary flat screen.
 */
export function Device({ children, solid = false, pose, sheen, className = '' }: {
  children: ReactNode;
  solid?: boolean;
  pose?: MotionStyle;
  /** Where the light crosses the back, from -1 to 1. Not part of the pose, which every part of the screen inherits. */
  sheen?: MotionValue<number>;
  className?: string;
}) {
  return (
    <div className={`device ${pose ? 'device--deep' : ''} ${className}`}>
      <motion.div className="device-body" style={pose}>
        {solid && (
          <>
            <motion.div className="device-back" style={{ '--sheen': sheen } as MotionStyle} aria-hidden="true"><span>&gt;</span></motion.div>
            {SLICES.map((slice) => (
              <i key={slice} className="device-slice" style={{ transform: `translateZ(calc(${-slice} * var(--slice)))` }} />
            ))}
          </>
        )}
        <div className="device-face">
          <div className="device-screen">{children}</div>
          <i className="device-camera" />
        </div>
      </motion.div>
    </div>
  );
}
