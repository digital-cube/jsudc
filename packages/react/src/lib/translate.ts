// The translator the headless helpers and hooks take as an argument: `useI18n().t` on the web, a
// native host's own. The headless graph imports no i18n module, so it is passed in.

/**
 * `t(section, term, vars)`: a term in the reader's language.
 * @experimental
 */
export type Translate = (
  section: string,
  term: string,
  vars?: Record<string, string | number>,
) => string;
