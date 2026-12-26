import { createHash } from 'node:crypto';
import { globSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));

/** Lists the landing page and each game's page. */
export const pages = () => globSync('{index.html,*/index.html}', { cwd: root }).sort();

/** Sets the asset version in a page's HTML to a hash of the site's styles and scripts. */
export function stamp(html) {
  const files = globSync('{*.css,*.js,*/*.css,*/src/*.js}', { cwd: root }).sort();
  const hash = createHash('sha256');
  for (const file of files) hash.update(readFileSync(root + file));
  return html.replaceAll(/\?v=\w+/g, `?v=${hash.digest('hex').slice(0, 10)}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const page of pages()) writeFileSync(root + page, stamp(readFileSync(root + page, 'utf8')));
}
