// The clientTs corpus: strings a command's clientTs may or may not be, with the answer written
// by hand from the rule, never computed by either implementation. The phone's timestampSchema and
// the server's cmd_try_timestamptz both run it (decisions/deliberate-twins.md, Allowed,
// "clientTs acceptance"); a string on which they would disagree belongs here.

export type ClientTsCase = { readonly value: string; readonly accepted: boolean };

export const CLIENT_TS_CORPUS: readonly ClientTsCase[] = [
  // The canonical form: UTC `Z`, three fraction digits, a four-digit year from 0001.
  { value: '2026-01-01T00:00:00.000Z', accepted: true },
  { value: '1969-12-31T23:59:59.999Z', accepted: true },
  { value: '0001-01-01T00:00:00.000Z', accepted: true },
  { value: '9999-12-31T23:59:59.999Z', accepted: true },
  { value: '2024-02-29T23:59:59.999Z', accepted: true },
  { value: '2000-02-29T00:00:00.000Z', accepted: true },
  // Outside the supported years: PostgreSQL has no year 0; the year has four digits.
  { value: '0000-01-01T00:00:00.000Z', accepted: false },
  { value: '0000-12-31T23:59:59.999Z', accepted: false },
  { value: '10000-01-01T00:00:00.000Z', accepted: false },
  { value: '+012026-01-01T00:00:00.000Z', accepted: false },
  { value: '-2026-01-01T00:00:00.000Z', accepted: false },
  { value: '2026-01-01T00:00:00.000Z BC', accepted: false },
  // Another spelling of a valid instant.
  { value: '2026-01-01T00:00:00.000z', accepted: false },
  { value: '2026-01-01t00:00:00.000Z', accepted: false },
  { value: '2026-01-01 00:00:00.000Z', accepted: false },
  { value: '2026-01-01T00:00:00Z', accepted: false },
  { value: '2026-01-01T00:00:00.1Z', accepted: false },
  { value: '2026-01-01T00:00:00.12Z', accepted: false },
  { value: '2026-01-01T00:00:00.1234Z', accepted: false },
  { value: '2026-01-01T00:00:00.1230001Z', accepted: false },
  { value: '2026-01-01T00:00:00,000Z', accepted: false },
  { value: '2026-01-01T00:00:00.000+00:00', accepted: false },
  { value: '2026-01-01T01:00:00.000+01:00', accepted: false },
  { value: '2026-01-01T00:00:00.000', accepted: false },
  { value: '2026-1-01T00:00:00.000Z', accepted: false },
  { value: ' 2026-01-01T00:00:00.000Z', accepted: false },
  { value: '2026-01-01T00:00:00.000Z ', accepted: false },
  { value: '2026-01-01T00:00:00.000Z\n', accepted: false },
  { value: '２０２６-01-01T00:00:00.000Z', accepted: false },
  // Times and dates that do not exist as written.
  { value: '2026-01-01T24:00:00.000Z', accepted: false },
  { value: '2026-01-01T23:59:60.000Z', accepted: false },
  { value: '2026-02-29T00:00:00.000Z', accepted: false },
  { value: '2100-02-29T00:00:00.000Z', accepted: false },
  { value: '1900-02-29T00:00:00.000Z', accepted: false },
  { value: '2026-04-31T00:00:00.000Z', accepted: false },
  { value: '2026-13-01T00:00:00.000Z', accepted: false },
  // Words a timestamp cast reads as instants.
  { value: 'infinity', accepted: false },
  { value: '-infinity', accepted: false },
  { value: 'now', accepted: false },
  { value: 'today', accepted: false },
  { value: 'epoch', accepted: false },
  { value: '', accepted: false },
];
