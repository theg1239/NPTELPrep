import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

/** The address of the icons, which changes with them so browsers can keep the file for good. */
export function iconsAddress() {
  const file = readFileSync(new URL('../public/icons.svg', import.meta.url));
  return '/icons.svg?v=' + createHash('sha256').update(file).digest('hex').slice(0, 8);
}
