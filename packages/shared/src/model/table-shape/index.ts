// The entry point of the table-shape owner (@tally/shared/table-shape): what the DDL generators
// read.

export * from './column-case';
export * from './column-spec';
export * from './storage-of';
export * from './scalar-domain';
export * from './row-rules';
export * from './row-schemas';
export * from './table-facts';
export * from './catalog-tables';
export * from './wire-field';
export { BLANK_CHARACTERS } from '../storable-text';
export {
  ROW_CLOCK_FIELDS,
  ROW_CREATED_FIELD,
  rowCreatedShape,
  TIMESTAMP_FRACTION_DIGITS,
} from '../row-fields';
