/** What the page and the drawing behind it have to agree on, in the replica's own pixels, of which the screen is 432 wide. */

/** Angles in degrees, turned in the order of CSS's rotateX(rx) rotateY(ry) rotateZ(rz), then moved towards the viewer. */
export interface Stance {
  rx: number;
  ry: number;
  rz: number;
  z: number;
}

/** How far away the viewer is. */
export const EYE = 2300;
/** The picture reaches this far around the phone, enough for it to turn in. Device.css lays it out by the same numbers. */
export const ROOM = { width: 700, height: 1200 };
