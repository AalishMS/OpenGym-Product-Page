import './BarStage.css';

const STACKED = '(max-aspect-ratio: 1 / 1), (max-width: 859px) and (min-height: 500px)';
/** The layouts that show just the bar and place it themselves. The others show the whole scene. */
const ALONE = { hero: `${STACKED}, (max-height: 499px)`, finale: STACKED };

/** A picture of the bar for browsers that cannot draw it live, taken by scripts/render-stills.mjs. */
export function BarStill({ name }: { name: keyof typeof ALONE }) {
  return (
    <picture className="bar-picture">
      <source media={ALONE[name]} srcSet="/stage/bar.webp" />
      <img className="bar-still" src={`/stage/${name}.webp`} alt="" />
    </picture>
  );
}
