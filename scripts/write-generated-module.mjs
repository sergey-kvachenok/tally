// The one way a generator script writes its committed module: only when the rendered text
// differs from the committed one, and it says which. A read failure other than a missing file
// stops the script.
import { readFileSync, writeFileSync } from 'node:fs';
import { relative } from 'node:path';

/** The committed text, or null when the file is missing. */
const committedText = (target) => {
  try {
    return readFileSync(target, 'utf8');
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return null;
    throw error;
  }
};

/** Writes `text` to `target` when it changed, and reports the path relative to `root`. */
export const writeGeneratedModule = (root, target, text) => {
  const changed = committedText(target) !== text;
  if (changed) writeFileSync(target, text);
  process.stdout.write(`${relative(root, target)} ${changed ? 'written' : 'unchanged'}\n`);
};
