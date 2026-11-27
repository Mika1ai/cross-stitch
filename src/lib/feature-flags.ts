/**
 * Features temporarily hidden from the UI (logic kept in code).
 * See PROJECT.md → "Technical debt".
 */

/** Navigator: raw UX — hidden until rework. */
export const NAVIGATOR_ENABLED = false

/**
 * TEMP — remove soon (see PROJECT.md → Technical debt).
 * Gallery only: these slugs are hidden from everyone except the listed user ids.
 */
export const TEMP_SCHEME_SLUGS_VISIBLE_ONLY_TO_USERS: Readonly<
  Record<string, readonly string[]>
> = {
  'alien-vs-predator': ['f47f5193-ec48-4388-9a23-298c083fc6fe'],
}
