import { createContext, useContext } from 'react';
import { config } from './config';

export type Accent = (typeof config.appAccents)[number];
export type Appearance = 'light' | 'dark';

export interface Look {
  accent: Accent;
  appearance: Appearance;
}

export const defaultAccent: Accent = config.appAccents[4];
export const defaultLook: Look = { accent: defaultAccent, appearance: 'light' };

/** Where the choice is kept, so the release page and the next visit look the same. */
export const LOOK_KEY = 'opengym-site-look';

export const AccentContext = createContext<Look & { setLook: (change: Partial<Look>) => void }>({
  ...defaultLook,
  setLook: () => {},
});

export const useAccent = () => useContext(AccentContext);
