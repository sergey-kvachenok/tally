import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
  GENERATED_SCHEMA_FILE,
  localSchemaModuleText,
  GENERATOR_SCRIPT,
} from './local-schema-module';

// Read-only: the committed migration against what the row schemas render now. It fails in CI
// when the file has left them; only GENERATOR_SCRIPT writes the file.

const committedFile = fileURLToPath(new URL(`./${GENERATED_SCHEMA_FILE}`, import.meta.url));

describe('the generated local schema', () => {
  it('is the one the row schemas give', () => {
    const committed = readFileSync(committedFile, 'utf8');
    expect(committed, `${committedFile} is stale: regenerate it with ${GENERATOR_SCRIPT}`).toBe(
      localSchemaModuleText(),
    );
  });
});
