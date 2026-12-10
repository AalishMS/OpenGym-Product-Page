import { v4, v5 } from 'uuid';

/**
 * Identities shared with the Android app and the server. Every formula here
 * mirrors `lib/utils/training_block_identity.dart`, `split_identity.dart`,
 * `ExerciseCatalog.legacyId` and the `training_internal` SQL functions, so
 * two devices that create the same thing independently choose one ID.
 */
const URL_NAMESPACE = v5.URL;

export const newId = (): string => v4();

/** Trimmed, single-spaced, lower-cased: how exercise names are compared. */
export const normalizeName = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();

/** The account's first split. The app derives the same ID on first sign-in. */
export const defaultSplitId = (userId: string) =>
  v5(`https://opengym.app/users/${userId}/default-split`, URL_NAMESPACE);

export const legacyBlockId = (splitId: string) =>
  v5(`https://opengym.app/splits/${splitId.toLowerCase()}/training-blocks/legacy-v1`, URL_NAMESPACE);

export const legacyWeekId = (splitId: string, number: number) => v5(String(number), legacyBlockId(splitId));

export const progressId = (splitId: string, planId: string) =>
  v5(
    `https://opengym.app/splits/${splitId.toLowerCase()}/plans/${planId.toLowerCase()}/progress-v1`,
    URL_NAMESPACE,
  );

/** The revision of a progress row nobody has moved yet. The server never lets it overwrite a stored row. */
export const initialRevision = (splitId: string, planId: string) => v5('initial-v1', progressId(splitId, planId));

/** A week of a block that is planned but not stored yet. */
export const lazyWeekId = (splitId: string, blockId: string, number: number) =>
  v5(
    `https://opengym.app/splits/${splitId.toLowerCase()}/blocks/${blockId.toLowerCase()}/lazy-weeks/${number}`,
    URL_NAMESPACE,
  );

/** The identity of an exercise known only by name. */
export const legacyExerciseId = (name: string) =>
  v5(`https://opengym.app/legacy-exercises/${normalizeName(name)}`, URL_NAMESPACE);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (value: string) => UUID.test(value);
