import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, type ReactNode, type Ref } from 'react';
import { cancelFrame, frame, inView } from 'framer-motion';
import { useAccent } from '../accentContext';
import type { PhoneStudio } from '../stage/phone';
import { EYE, ROOM, type Stance } from '../stage/phoneRoom';
import './Device.css';

/** How a phone stands. Angles in degrees, lengths in the replica's own pixels, of which the screen is 432 wide. */
export interface Pose extends Partial<Stance> {
  /** Whether the parts of the screen have risen off the glass. Left out, they never do, and the screen stays one layer. */
  apart?: boolean;
}

export interface DeviceHandle {
  /** Stands the phone some other way, from the next frame on. */
  pose: (pose: Pose) => void;
}

/** Slices that stack up to the phone's edge while its body is not drawn. */
const SLICES = Array.from({ length: 8 }, (_, i) => i + 1);

const whole = ({ rx = 0, ry = 0, rz = 0, z = 0 }: Pose): Stance => ({ rx, ry, rz, z });

const stand = ({ rx, ry, rz, z }: Stance) =>
  `perspective(calc(${EYE} * var(--u))) translateZ(calc(${z.toFixed(2)} * var(--u))) rotateX(${rx.toFixed(3)}deg) rotateY(${ry.toFixed(3)}deg) rotateZ(${rz.toFixed(3)}deg)`;

/** 1 for a phone that faces the viewer, 0 for one seen edge on, below 0 for its back. */
const facing = ({ rx, ry }: Stance) => Math.cos((rx * Math.PI) / 180) * Math.cos((ry * Math.PI) / 180);

/** Starts loading once the opening has had the graphics card to itself, and serves every phone on the page. */
let studio: Promise<PhoneStudio | null> | undefined;
const openStudio = () => (studio ??= new Promise<void>((resolve) => {
  window.setTimeout(resolve, Math.max(0, 1900 - performance.now()));
}).then(() => import('../stage/phone')).then(({ PhoneStudio: Studio }) => Studio.create()).catch(() => null));

/**
 * A phone around a live replica of the app. The screen is part of the page; the
 * body is drawn behind it by stage/phone.ts from the same angles, so the two
 * turn as one. Until it is, and where it cannot be, a plain black one built of
 * page elements stands in. With `apart` in its pose the screen can come apart:
 * its parts rise off the glass, each on its own layer. Without a pose it is flat.
 */
export function Device({ children, pose, ref, className = '' }: {
  children: ReactNode;
  /** How it stands until it is told otherwise. */
  pose?: Pose;
  ref?: Ref<DeviceHandle>;
  className?: string;
}) {
  const device = useRef<HTMLDivElement>(null);
  const picture = useRef<HTMLCanvasElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const face = useRef<HTMLDivElement>(null);
  const shade = useRef<HTMLElement>(null);
  const sheen = useRef<HTMLElement>(null);
  const now = useRef<Pose>(pose ?? {});
  const told = useRef(false);
  const seen = useRef(true);
  const last = useRef('');
  /** The color of the page around it, looked up again when that may have changed. */
  const ground = useRef('');
  /** What draws the body, and how many of the canvas's pixels one of the replica's takes. */
  const drawn = useRef<{ studio: PhoneStudio | null; u: number }>({ studio: null, u: 0 });
  const { accent, appearance } = useAccent();
  const deep = Boolean(pose);
  const parts = pose?.apart !== undefined;

  const paint = useCallback(() => {
    const stance = whole(now.current);
    const transform = stand(stance);
    const { dataset } = device.current!;
    if (Boolean(now.current.apart) !== ('apart' in dataset)) {
      if (now.current.apart) dataset.apart = '';
      else delete dataset.apart;
    }
    if (!seen.current || transform === last.current) return;
    last.current = transform;
    body.current!.style.transform = transform;

    // Glass seen from the side shows less of the screen and more of the room.
    const front = facing(stance);
    face.current!.style.visibility = front > 0 ? '' : 'hidden';
    shade.current!.style.opacity = (0.55 * (1 - Math.max(0, front)) ** 1.5).toFixed(3);
    sheen.current!.style.transform = `translate3d(${(-stance.ry * 1.9 - stance.rx * 0.6).toFixed(2)}%, 0, 0)`;

    const { studio: open, u } = drawn.current;
    if (!open || !u) return;
    const onto = picture.current!.getContext('2d');
    ground.current ||= getComputedStyle(device.current!).getPropertyValue('--ground').trim();
    if (!onto || !open.draw(onto, u, stance, { ground: ground.current, accent: accent.seed })) {
      // The graphics card is gone, and the plain phone takes over again.
      drawn.current.studio = null;
      delete dataset.drawn;
    } else if (!('drawn' in dataset)) dataset.drawn = '';
  }, [accent]);

  useImperativeHandle(ref, () => ({
    pose: (next) => {
      now.current = next;
      told.current = true;
      frame.render(paint);
    },
  }), [paint]);
  useLayoutEffect(() => {
    if (pose && !told.current) now.current = pose;
    if (deep) paint();
    return () => cancelFrame(paint);
  });

  // The body mirrors the page around it, so it is drawn again when that changes color.
  useEffect(() => {
    last.current = ground.current = '';
    if (deep) frame.render(paint);
  }, [accent, appearance, deep, paint]);

  useEffect(() => {
    if (!deep) return;
    const element = device.current!;
    const canvas = picture.current!;
    let gone = false;
    const again = () => {
      last.current = '';
      frame.render(paint);
    };
    const size = new ResizeObserver(() => {
      const wide = canvas.clientWidth;
      if (!wide) return;
      // Steel edges are thin and bright, so an ordinary screen gets more pixels than it asks for.
      const ratio = Math.min(2, Math.max(1.5, window.devicePixelRatio || 1));
      canvas.width = Math.round(wide * ratio);
      canvas.height = Math.round((canvas.width * ROOM.height) / ROOM.width);
      drawn.current.u = canvas.width / ROOM.width;
      // Resizing wiped it, so it is drawn again before anyone sees that.
      last.current = '';
      paint();
    });
    size.observe(canvas);
    openStudio().then((open) => {
      if (gone || !open) return;
      drawn.current.studio = open;
      again();
    });
    // Every raised part is a layer of its own. Out of sight they would still be sorted and drawn, frame after frame.
    seen.current = false;
    element.style.visibility = 'hidden';
    const sight = inView(element, () => {
      seen.current = true;
      element.style.visibility = '';
      again();
      return () => {
        seen.current = false;
        element.style.visibility = 'hidden';
      };
    }, { margin: '30% 0px' });
    return () => {
      gone = true;
      size.disconnect();
      sight();
      element.style.visibility = '';
      seen.current = true;
    };
  }, [deep, paint]);

  return (
    <div className={`device ${deep ? 'device--deep' : ''} ${parts ? 'device--parts' : ''} ${className}`} ref={device}>
      {deep && <canvas className="device-picture" ref={picture} width={1} height={1} aria-hidden="true" />}
      <div className="device-body" ref={body} style={pose && { transform: stand(whole(pose)) }}>
        {deep && (
          <>
            <div className="device-back" aria-hidden="true"><span>&gt;</span></div>
            {SLICES.map((slice) => (
              <i key={slice} className="device-slice" style={{ transform: `translateZ(calc(${-slice} * var(--slice)))` }} />
            ))}
          </>
        )}
        <div className="device-face" ref={face}>
          <div className="device-screen">{children}</div>
          <i className="device-camera" />
          <div className="device-glass" aria-hidden="true">
            <i className="device-shade" ref={shade} />
            <i className="device-sheen" ref={sheen} />
          </div>
        </div>
      </div>
    </div>
  );
}
