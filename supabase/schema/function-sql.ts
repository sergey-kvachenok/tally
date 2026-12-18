import { CLIENT_ROLES } from './client-roles';

// How the server's generators write a function (.claude/rules/supabase.md, "Functions"): its
// search_path pinned and, since no generated function is an entry point, every right taken from
// PUBLIC and the client roles. The one rendering of that preamble for every generated function.

/** PostgreSQL's pseudo-role of every role, which holds EXECUTE on a new function by default. */
const PUBLIC_ROLE = 'public';

/** A parameter: its name and its SQL type. */
type Parameter = readonly [name: string, type: string];

export type FunctionSpec = {
  /** The qualified name. */
  readonly name: string;
  readonly parameters: readonly Parameter[];
  /** The text after `returns`: a type, or `table (…)`. */
  readonly returns: string;
  readonly language: 'sql' | 'plpgsql';
  readonly volatility: 'immutable' | 'stable';
  /** The definition after the attributes: `as $$ … $$;` or an SQL-standard `return …;`. */
  readonly body: string;
};

/** A private generated function: its definition, then the revoke of every right on it. */
export const privateFunctionSql = (spec: FunctionSpec): string => {
  const named = spec.parameters.map(([name, type]) => `${name} ${type}`).join(', ');
  const types = spec.parameters.map(([, type]) => type).join(', ');
  return [
    `create function ${spec.name}(${named})`,
    `returns ${spec.returns}`,
    `language ${spec.language}`,
    spec.volatility,
    "set search_path = ''",
    spec.body,
    `revoke all on function ${spec.name}(${types}) from ${[PUBLIC_ROLE, ...CLIENT_ROLES].join(', ')};`,
  ].join('\n');
};
