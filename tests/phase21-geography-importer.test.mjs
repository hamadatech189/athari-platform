import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {parseCountryCodes, normalizeCountryPayload, buildSql} from '../scripts/import-oic-geography.mjs';

test('geography importer uses the shared 57-country list without duplicates', async()=>{
 const source=await readFile(new URL('../apps/public/lib/islamic-countries.ts',import.meta.url),'utf8');
 const codes=parseCountryCodes(source);
 assert.equal(codes.length,57);
 assert.equal(new Set(codes).size,57);
});

test('normalizes top-level and direct child divisions using local-script names',()=>{
 const result=normalizeCountryPayload('ZZ',{data:{
  province:[
   {id:'p1',name_local:'إقليم أول',name_en:'Region One',parent_id:null},
   {id:'p2',name_local:'إقليم ثان',name_en:'Region Two',parent_id:null}
  ],
  district:[
   {id:'d1',name_local:'مدينة أولى',name_en:'First City',parent_id:'p1'},
   {id:'d2',name_local:'مدينة ثانية',name_en:'Second City',parent_id:'p2'}
  ],
  village:[
   {id:'v1',name_local:'قرية',name_en:'Village',parent_id:'d1'}
  ]
 }});
 assert.deepEqual(result.areas.map(x=>x.name),['إقليم أول','إقليم ثان']);
 assert.deepEqual(result.localities,[
  {areaName:'إقليم أول',name:'مدينة أولى'},
  {areaName:'إقليم ثان',name:'مدينة ثانية'}
 ]);
});

test('normalizes API records that expose parent names instead of parent IDs',()=>{
 const result=normalizeCountryPayload('ZZ',{data:{
  region:[{id:'r1',name_local:'منطقة',name_en:'Region',parent_id:null}],
  municipality:[{id:'m1',name_local:'بلدية',name_en:'Municipality',parent_name_local:'منطقة'}]
 }});
 assert.deepEqual(result.localities,[{areaName:'منطقة',name:'بلدية'}]);
});

test('refuses malformed or empty country payloads rather than generating partial data',()=>{
 assert.throws(()=>normalizeCountryPayload('ZZ',{}),/does not contain data object/);
 assert.throws(()=>normalizeCountryPayload('ZZ',{data:{}}),/no administrative records/);
 assert.throws(()=>normalizeCountryPayload('ZZ',{data:{province:[{id:'x',name_local:'',name_en:''}]}}),/no usable names/);
});

test('generated geography SQL is additive, attributed and safely escaped',()=>{
 const sql=buildSql(new Map([['EG',{
  areas:[{name:"محافظة 'أ"}],
  localities:[{areaName:"محافظة 'أ",name:'مدينة'}]
 }]]),'2026-12-16T00:00:00.000Z');
 assert.match(sql,/Open Admin Data/);
 assert.match(sql,/CC BY 4\.0/);
 assert.match(sql,/محافظة ''أ/);
 assert.match(sql,/on conflict\(country_code, name_ar\) do nothing/i);
 assert.match(sql,/on conflict\(admin_area_id, name_ar\) do nothing/i);
 assert.doesNotMatch(sql,/\b(drop table|truncate|delete from)\b/i);
});

test('empty imports cannot create an empty migration',()=>{
 assert.throws(()=>buildSql(new Map()),/No administrative areas/);
});
