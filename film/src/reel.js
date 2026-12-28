/** Film of the app itself, one picture for every sixtieth of a second (see takes/README.md). */
import * as THREE from 'three';

const pictures = new Map();
const LIMIT = 60;

async function picture(url) {
  if (!pictures.has(url)) {
    pictures.set(url, fetch(url).then(async (answer) => {
      if (!answer.ok) throw new Error(`No take at ${url}`);
      return createImageBitmap(await answer.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    }));
    if (pictures.size > LIMIT) {
      const [oldest, bitmap] = pictures.entries().next().value;
      pictures.delete(oldest);
      bitmap.then((b) => b.close());
    }
  }
  return pictures.get(url);
}

export class Reel {
  constructor() {
    this.map = new THREE.Texture();
    Object.assign(this.map, {
      colorSpace: THREE.SRGBColorSpace, flipY: false, generateMipmaps: true, anisotropy: 16,
      minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
    });
  }

  /** Shows one picture; the same one twice costs nothing. */
  async show(url) {
    if (url === this.url) return;
    this.url = url;
    this.map.image = await picture(url);
    this.map.needsUpdate = true;
  }

  strike() { this.map.dispose(); }
}

/** The picture a clip shows at `now`, when its tap falls on `tap`: still before it, and after it ends. */
export const frameOf = (now, tap, length) => String(Math.min(length - 1, Math.max(0, Math.floor((now - tap) * 30 + 1e-6)))).padStart(4, '0');
