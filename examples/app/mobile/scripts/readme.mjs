/*
 * The README's first section, as the web's /about cuts it (frontend/src/shell/AboutPage.tsx):
 * everything above the first `##` heading. A relative link points into the repository, not at a
 * screen of the app, so it is kept as text; an image under `frontend/public/` is one the web app
 * serves, so on the phone it points at the public demo, which serves it.
 */

export const PUBLIC_SITE = "https://examples.jsudc.dev";

/** @param {string} markdown @param {string} [site] @returns {string} */
export function readmeIntro(markdown, site = PUBLIC_SITE) {
  const cut = markdown.search(/^## /m);
  const intro = cut === -1 ? markdown : markdown.slice(0, cut);
  return intro
    .replace(/!\[([^\]]*)\]\(frontend\/public\//g, `![$1](${site}/`)
    .replace(/(?<!!)\[([^\]]+)\]\((?!https?:|\/)[^)]*\)/g, "$1")
    .trim();
}
