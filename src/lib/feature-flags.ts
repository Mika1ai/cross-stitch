/**
 * Features temporarily hidden from the UI (logic kept in code).
 * See PROJECT.md → "Technical debt".
 */

/** Navigator: raw UX — hidden until rework. */
export const NAVIGATOR_ENABLED = false

/**
 * TEMP — remove soon (see PROJECT.md → Technical debt).
 * Gallery only: hide these scheme slugs from the listed user ids.
 */
export const TEMP_HIDDEN_SCHEME_SLUGS_BY_USER: Readonly<
  Record<string, readonly string[]>
> = {
  '597381b4-366f-4e79-8847-0f202bbd301d': ['alien-vs-predator'],
}
