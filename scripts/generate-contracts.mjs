import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { openApi } from '../apps/api/src/platform/http-schema.ts';
function typeOf(s) {
  if (s.$ref) return s.$ref.split('/').at(-1);
  if (s.oneOf) return s.oneOf.map(typeOf).join(' | ');
  if (s.enum) return s.enum.map(v => JSON.stringify(v)).join(' | ');
  if (Array.isArray(s.type)) return s.type.map(t => typeOf({type:t})).join(' | ');
  if (s.type === 'null') return 'null';
  if (s.type === 'string') return 'string';
  if (s.type === 'integer' || s.type === 'number') return 'number';
  if (s.type === 'boolean') return 'boolean';
  if (s.type === 'array') return 'Array<' + typeOf(s.items) + '>';
  if (s.type === 'object' && !s.properties && s.additionalProperties && typeof s.additionalProperties === 'object') return 'Record<string, ' + typeOf(s.additionalProperties) + '>';
  if (s.type === 'object') return '{ ' + Object.entries(s.properties).map(([k,v]) =>
    k + (s.required.includes(k) ? '' : '?') + ': ' + typeOf(v) + ';').join(' ') + ' }';
  throw new Error('Unsupported schema type; extend generator and tests before use.');
}
const root = new URL('../packages/contracts/', import.meta.url);
const types = '// Generated from API-owned http-schema.ts. Do not edit.\n' +
  Object.entries(openApi.components.schemas).map(([n,s]) => 'export type ' + n + ' = ' + typeOf(s) + ';').join('\n') + '\n';
const files = [['openapi.json', JSON.stringify(openApi,null,2) + '\n'], ['src/index.ts', types]];
for (const [name, content] of files) {
  const target = new URL(name,root);
  if (process.argv.includes('--check')) {
    if (readFileSync(target,'utf8').replace(/\r\n/g, '\n') !== content.replace(/\r\n/g, '\n')) throw new Error('Generated HTTP contract drift: ' + name);
  } else {
    mkdirSync(fileURLToPath(new URL('.',target)), {recursive:true});
    writeFileSync(target,content);
  }
}
