import {
    objectEntries,
    objectKeys,
} from 'ts-extras';
import type { UnknownRecord } from 'type-fest';

/**
 * Input field for updates checked against concurrent changes: the `updatedAt` the client read, passed to
 * `document.assertUpdateIfUnmodified` (`@kikiutils/mongoose`) so a stale update is rejected with `conflict`.
 */
export const notModifiedInputShape = { updatedAt: z.strictIsoDateString() };

/**
 * Update query that sets `data` and unsets the listed optional fields left absent (e.g. a cleared optional input), so
 * clearing a field removes it instead of keeping the old value: Mongoose skips `undefined` keys in updates. Without
 * fields to unset, use `{ $set: data }` directly.
 *
 * Nested `undefined` values (e.g. a blank optional field inside a mixed `config`) are removed: Mongoose keeps them
 * inside mixed paths and the driver stores them as `null`, which the input schemas then reject on the next edit.
 */
export function buildUpdateQuery<T extends object>(data: T, unsetFieldsWhenAbsent: ReadonlyArray<keyof T>) {
    const $unset: Partial<Record<keyof T, true>> = {};
    for (const field of unsetFieldsWhenAbsent) {
        if (data[field] === undefined) $unset[field] = true;
    }

    return {
        $set: omitUndefinedDeep(data),
        ...objectKeys($unset).length ? { $unset } : {},
    };
}

function omitUndefinedDeep<T>(value: T): T {
    if (!isPlainObject(value)) return value;
    const result: UnknownRecord = {};
    for (const [key, item] of objectEntries(value)) {
        if (item !== undefined) result[key] = omitUndefinedDeep(item);
    }

    return result as T;
}
