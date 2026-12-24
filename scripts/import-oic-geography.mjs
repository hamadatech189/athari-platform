#!/usr/bin/env node
/**
 * Build an additive SQL seed for OIC registration geography.
 *
 * Source: Open Admin Data static API, https://openadmindata.org/
 * Data licence: CC BY 4.0. Attribution is included in the generated SQL.
 * No remote data is committed by this script; run it in a network-enabled
 * development environment and review the generated SQL before applying it.
 *
 * Usage:
 *   node scripts/import-oic-geography.mjs
 *   node scripts/import-oic-geography.mjs --output supabase/migrations/20261216001400_oic_geography_import.sql
 */
import {readFile, writeFile} from 'node:fs/promises';
import {resolve, dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {mkdir} from 'node:fs/promises';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const COUNTRY_FILE = resolve(ROOT, 'apps/public/lib/islamic-countries.ts');
const DEFAULT_OUTPUT = resolve(ROOT, 'supabase/migrations/20261216001400_oic_geography_import.sql');
const API_BASE = 'https://api.openadmindata.org/api/v1/countries';
const USER_AGENT = 'AthariPlatform-GeographyImporter/1.0 (CC-BY-4.0 data attribution included)';

export function parseCountryCodes(source) {
  const codes = [...source.matchAll(/\['([A-Z]{2})','[^']+','\+\d+'\]/g)].map(match => match[1]);
  if (codes.length !== 57 || new Set(codes).size !== 57) {
    throw new Error(`Expected 57 unique country codes in shared country list; found ${codes.length}.`);
  }
  return codes;
}

function cleanName(value) {
  if (typeof value !== 'string') return '';
  return value.normalize('NFC').trim().replace(/\s+/g, ' ').slice(0, 160);
}
function sqlString(value) {
  return `'${String(value).replace(/'/g, "''").replace(/\u0000/g, '')}'`;
}
function recordsFrom(value) {
  if (Array.isArray(value)) return value.filter(item => item && typeof item === 'object');
  if (value && typeof value === 'object') return Object.values(value).filter(item => item && typeof item === 'object');
  return [];
}

export function normalizeCountryPayload(code, payload) {
  if (!payload || typeof payload !== 'object' || !payload.data || typeof payload.data !== 'object') {
    throw new Error(`${code}: response does not contain data object.`);
  }
  const levels = Object.entries(payload.data)
    .map(([key, value]) => ({key, rows: recordsFrom(value)}))
    .filter(level => level.rows.length);
  if (!levels.length) throw new Error(`${code}: no administrative records returned.`);

  const top = levels.find(level => level.rows.some(row => row.parent_id == null))
    ?? levels[0];
  const topRows = top.rows.filter(row => row.parent_id == null || row.parent_id === '');
  if (!topRows.length) throw new Error(`${code}: could not identify top-level divisions.`);
  const areas = topRows.map(row => ({
    name: cleanName(row.name_local) || cleanName(row.name_en),
    sourceId: String(row.id ?? row.slug ?? ''),
  })).filter(row => row.name);
  if (!areas.length) throw new Error(`${code}: top-level divisions have no usable names.`);

  const areaIds = new Set(topRows.map(row => String(row.id ?? '')));
  const areaNamesById = new Map(topRows.map(row => [String(row.id ?? ''), cleanName(row.name_local) || cleanName(row.name_en)]));
  const areaNamesByLocal = new Map(topRows.map(row => [cleanName(row.name_local) || cleanName(row.name_en), cleanName(row.name_local) || cleanName(row.name_en)]));
  const childLevels = levels.filter(level => level.key !== top.key);
  let childRows = [];
  for (const level of childLevels) {
    const matched = level.rows.filter(row =>
      (row.parent_id != null && areaIds.has(String(row.parent_id))) ||
      (row.parent_name_local && areaNamesByLocal.has(cleanName(row.parent_name_local))) ||
      (row.parent_name_en && topRows.some(parent => cleanName(parent.name_en) === cleanName(row.parent_name_en)))
    );
    if (matched.length > childRows.length) childRows = matched;
  }
  const localities = [];
  for (const row of childRows) {
    const parentId = row.parent_id == null ? '' : String(row.parent_id);
    const parentName = areaNamesById.get(parentId)
      || areaNamesByLocal.get(cleanName(row.parent_name_local))
      || (topRows.find(parent => cleanName(parent.name_en) === cleanName(row.parent_name_en))
        ? (cleanName(topRows.find(parent => cleanName(parent.name_en) === cleanName(row.parent_name_en)).name_local)
          || cleanName(topRows.find(parent => cleanName(parent.name_en) === cleanName(row.parent_name_en)).name_en))
        : '');
    const name = cleanName(row.name_local) || cleanName(row.name_en);
    if (parentName && name) localities.push({areaName: parentName, name});
  }
  return {areas, localities};
}

export function buildSql(countryData, generatedAt = new Date().toISOString()) {
  const areas = [];
  const localities = [];
  for (const [code, data] of countryData) {
    for (const row of data.areas) areas.push({code, name: row.name});
    for (const row of data.localities) localities.push({code, ...row});
  }
  if (!areas.length) throw new Error('No administrative areas to import.');
  const areaValues = areas.map(row => `(${sqlString(row.code)}, ${sqlString(row.name)})`).join(',\n');
  const localityValues = localities.map(row => `(${sqlString(row.code)}, ${sqlString(row.areaName)}, ${sqlString(row.name)})`).join(',\n');
  return `-- Generated ${generatedAt} by scripts/import-oic-geography.mjs
-- Source: Open Admin Data (https://openadmindata.org/)
-- Data licence: Creative Commons Attribution 4.0 International (CC BY 4.0).
-- The source's local-script names are stored in the existing name_ar columns;
-- they may be Arabic or another country's local writing system.
-- Only first-level divisions and their direct second-level children are imported.
-- This is additive/upsert-only. Review source freshness and names before applying.

begin;

insert into public.geo_admin_areas(country_code, name_ar)
values
${areaValues}
on conflict(country_code, name_ar) do nothing;

${localities.length ? `insert into public.geo_localities(admin_area_id, name_ar, locality_type)
select a.id, src.locality_name, 'locality'
from (values
${localityValues}
) as src(country_code, area_name, locality_name)
join public.geo_admin_areas a
  on a.country_code = src.country_code and a.name_ar = src.area_name
on conflict(admin_area_id, name_ar) do nothing;
` : '-- Source contained no second-level localities for the selected countries.\n'}
notify pgrst, 'reload schema';
commit;
`;
}

async function main() {
  const args = process.argv.slice(2);
  const outputIndex = args.indexOf('--output');
  const output = outputIndex >= 0 && args[outputIndex + 1]
    ? resolve(process.cwd(), args[outputIndex + 1])
    : DEFAULT_OUTPUT;
  const countrySource = await readFile(COUNTRY_FILE, 'utf8');
  const codes = parseCountryCodes(countrySource);
  const inputIndex = args.indexOf('--input-dir');
  const inputDir = inputIndex >= 0 && args[inputIndex + 1] ? resolve(args[inputIndex+1]) : null;
  const imported = new Map();
  const failures = [];
  for (const code of codes) {
    try {
      let payload;
      if(inputDir) payload=JSON.parse(await readFile(resolve(inputDir,code.toLowerCase()+'.json'),'utf8'));
      else {
        const response=await fetch(`${API_BASE}/${code.toLowerCase()}.json`,{
          headers:{'user-agent':USER_AGENT,'accept':'application/json'},signal:AbortSignal.timeout(30000)
        });
        if(!response.ok)throw new Error(`HTTP ${response.status}`);
        payload=await response.json();
      }
      if(String(payload?.meta?.country??'').toUpperCase()!==code)throw new Error('Country metadata mismatch');
      const normalized=normalizeCountryPayload(code,payload);
      if(!normalized.localities.length)throw new Error('No verified direct second-level divisions');
      imported.set(code,normalized);
      console.log(`${code}: ${imported.get(code).areas.length} divisions, ${imported.get(code).localities.length} second-level places`);
    } catch (error) {
      failures.push(`${code}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (failures.length) {
    throw new Error(`Import aborted; no SQL file written because ${failures.length} countries failed:\n${failures.join('\n')}`);
  }
  if (imported.size !== 57) throw new Error(`Expected 57 countries, imported ${imported.size}.`);
  const sql = buildSql(imported);
  await mkdir(dirname(output), {recursive: true});
  await writeFile(output, sql, 'utf8');
  console.log(`\nGenerated ${output}`);
  console.log(`Countries: ${imported.size}; first-level divisions: ${[...imported.values()].reduce((n, x) => n + x.areas.length, 0)}; second-level localities: ${[...imported.values()].reduce((n, x) => n + x.localities.length, 0)}.`);
  console.log('Review the generated SQL and run it on DEVELOPMENT only. It has not been applied to any database.');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch(error => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  });
}
