/** Lines of type on a flat ground, each landing with the beat it falls on. */
import * as THREE from 'three';
import { CAP, Line } from '../lettering.js';
import { INK, PAPER, TEAL } from '../parts.js';
import { ease, look, mix, ramp, ring, shake } from '../moves.js';

const GROUNDS = { teal: [TEAL, INK], ink: [INK, PAPER], paper: [PAPER, INK], inkTeal: [INK, TEAL] };

/**
 * `said` is [text, beat it lands] for each. Each comes in light and close, and takes
 * its load as it meets the wall.
 */
export const words = (said, { ground = 'teal', load = 0.92, from = 0.1, share = 0.86, left = false, weak = false } = {}) => (set) => {
  // An upright picture takes them a word to a line.
  const lines = set.wide ? said : said.flatMap(([text, hit]) => text.split(' ').map((word) => [word, hit]));
  const [paper, ink] = GROUNDS[ground];
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(paper);
  const camera = new THREE.PerspectiveCamera();
  const fov = 30;
  const far = 5 / Math.tan((fov * Math.PI) / 360);
  const width = 10 * set.aspect * (set.wide ? share : Math.max(share, 0.88));
  const set_ = lines.map(([text, hit]) => {
    const line = new Line(text, { align: left || !set.wide ? 'left' : 'middle', color: ink, load });
    scene.add(line);
    return { line, hit };
  });
  const widest = Math.max(...set_.map(({ line }) => line.width));
  const size = Math.min(width / widest, set.wide ? 6.4 / (lines.length * 0.95) : 5);
  const leading = 0.98 * size;
  const top = ((lines.length - 1) * leading) / 2 - (CAP * size) / 2;
  const x = left || !set.wide ? (-widest * size) / 2 : 0;
  return {
    stage(now) {
      set_.forEach(({ line, hit }, i) => {
        const t = ramp(now, hit - 0.08, hit + 0.28, weak ? ease.out3 : ease.outBack);
        line.visible = now > hit - 0.1;
        if (weak) line.visible &&= !(now > hit + 0.18 && now < hit + 0.26) && !(now > hit + 0.4 && now < hit + 0.44);
        line.load(mix(from, load, t));
        const s = size * mix(1.55, 1, ramp(now, hit - 0.1, hit + 0.12, ease.out4)) * (1 + 0.012 * ring(now, hit, 2, 4));
        line.scale.setScalar(s);
        line.position.set(x, top - i * leading - (s - size) * CAP * 0.5, 0);
      });
      const start = lines[0][1];
      look(camera, { far: far * mix(1, 0.955, ramp(now, start, start + 3, ease.line)), fov, near: 0.1, shaken: weak ? undefined : shake(now, said.map(([, hit]) => [hit, 1]), 0.07) });
      return { scene, camera, look: { samples: 40, shutter: 0.6, bloom: ground === 'inkTeal' ? 0.05 : 0 } };
    },
  };
};
