import { localSchemaStatements } from './local-tables';

// The text of the committed local migration (GENERATED_SCHEMA_FILE, next to this file), rendered
// from the row schemas. How it is regenerated: .claude/rules/state-model.md, "Local table shapes
// are generated"; local-schema.test.ts compares it with the committed file and never writes.

export const GENERATED_SCHEMA_FILE = 'local-schema-v1.generated.ts';

const HEADER = ['// Generated from the Zod row schemas. Never edit by hand.'];

const templateOf = (statement: string): string => {
  if (/[`\\]|\$\{/.test(statement)) throw new Error(`Cannot embed the statement: ${statement}`);
  return `  \`${statement}\`,`;
};

export const localSchemaModuleText = (): string =>
  [
    ...HEADER,
    '',
    'export const LOCAL_SCHEMA_V1: readonly string[] = [',
    ...localSchemaStatements().map(templateOf),
    '];',
    '',
  ].join('\n');
