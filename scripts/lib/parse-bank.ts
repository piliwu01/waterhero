import { createHash } from 'node:crypto';
import { parseBankRows, type RawRow } from '../../src/core/bank';
export * from '../../src/core/bank';

export function parseRows(rows: RawRow[]){
  return parseBankRows(rows,s=>createHash('sha1').update(s).digest('hex').slice(0,12));
}
