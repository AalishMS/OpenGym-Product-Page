import { useMedia } from './useMedia';

/** Match static HTML on hydration, then apply and follow the device preference. */
export const useReducedMotion = () => useMedia('(prefers-reduced-motion: reduce)');
