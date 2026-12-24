import { useCallback, useImperativeHandle, useLayoutEffect, useRef, type ReactNode, type Ref } from 'react';
import { cancelFrame, frame } from 'framer-motion';
import './Device.css';

/** How a phone stands. Angles in degrees, lengths in the replica's own pixels, of which the screen is 432 wide. */
export interface Pose {
  /** Tipped back, turned to its left and leaning over, in that order. */
  rx?: number;
  ry?: number;
  rz?: number;
  /** Towards the viewer. */
  z?: number;
  /** 0 to 1: how far the parts of the screen have risen off the glass. */
  lift?: number;
}

export interface DeviceHandle {
  /** Stands the phone some other way, from the next frame on. */
  pose: (pose: Pose) => void;
}

/** How far away the viewer is. */
const EYE = 2300;

/** Slices that stack up to the phone's edge. */
const SLICES = Array.from({ length: 8 }, (_, i) => i + 1);

const stand = ({ rx = 0, ry = 0, rz = 0, z = 0 }: Pose) =>
  `perspective(calc(${EYE} * var(--u))) translateZ(calc(${z.toFixed(2)} * var(--u))) rotateX(${rx.toFixed(3)}deg) rotateY(${ry.toFixed(3)}deg) rotateZ(${rz.toFixed(3)}deg)`;

/**
 * A phone built in depth around a live replica of the app. `lift` in its pose
 * takes the screen apart: the parts inside rise off the glass on their own
 * layers. Without a pose it is an ordinary flat screen.
 */
export function Device({ children, pose, ref, className = '' }: {
  children: ReactNode;
  /** How it stands until it is told otherwise. */
  pose?: Pose;
  ref?: Ref<DeviceHandle>;
  className?: string;
}) {
  const body = useRef<HTMLDivElement>(null);
  const now = useRef<Pose>(pose ?? {});
  const told = useRef(false);
  const last = useRef({ transform: '', lift: '' });

  const paint = useCallback(() => {
    const transform = stand(now.current);
    const lift = (now.current.lift ?? 0).toFixed(3);
    if (transform !== last.current.transform) body.current!.style.transform = transform;
    // Every part of the screen inherits this one, so it is only touched while it changes.
    if (lift !== last.current.lift) body.current!.style.setProperty('--lift', lift);
    last.current = { transform, lift };
  }, []);

  useImperativeHandle(ref, () => ({
    pose: (next) => {
      now.current = next;
      told.current = true;
      frame.render(paint);
    },
  }), [paint]);
  useLayoutEffect(() => {
    if (pose && !told.current) now.current = pose;
    if (pose) paint();
    return () => cancelFrame(paint);
  });

  return (
    <div className={`device ${pose ? 'device--deep' : ''} ${className}`}>
      <div className="device-body" ref={body} style={pose && { transform: stand(pose) }}>
        {pose && (
          <>
            <div className="device-back" aria-hidden="true"><span>&gt;</span></div>
            {SLICES.map((slice) => (
              <i key={slice} className="device-slice" style={{ transform: `translateZ(calc(${-slice} * var(--slice)))` }} />
            ))}
          </>
        )}
        <div className="device-face">
          <div className="device-screen">{children}</div>
          <i className="device-camera" />
        </div>
      </div>
    </div>
  );
}
