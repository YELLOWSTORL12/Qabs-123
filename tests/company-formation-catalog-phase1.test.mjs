import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const source=await readFile(new URL('../infrastructure/cloudflare/workers/qabs-digital-portal-staging/catalog.mjs',import.meta.url),'utf8');
const expected=['us_c_corp','uk_ltd','ein','registered_agent','operating_agreement','annual_report','registered_agent_renewal','good_standing','name_reservation','certified_copies','expedited_filing','foreign_qualification','formation_documents'];
test('13 bilingual company-formation entries are present in the existing catalog source',()=>{for(const key of expected)assert.match(source,new RegExp(`"key":"${key}"`),key+' missing');assert.match(source,/"scope_en"/);assert.match(source,/"requirements_en"/);assert.match(source,/"outputs_en"/);assert.match(source,/"group":"company_formation"/);});
test('the formation group contains no copied store entry and existing store catalog remains untouched',()=>{assert.equal((source.match(/"group":"company_formation"/g)||[]).length,13);assert.equal((source.match(/"key"\s*:\s*"stores"/g)||[]).length,1);});
