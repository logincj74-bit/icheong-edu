import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {scoreSeries} from '../score-chart.js';
import {safeSource} from '../release-content.js';
test('series keeps zero/null, chronological dates and curriculum/provider boundaries',()=>{
 const exams=[{id:'a',exam_date:'2026-12-02',curriculum:'integrated',provider:'A'},{id:'b',exam_date:'2026-12-01',curriculum:'selective',provider:'A'},{id:'c',exam_date:'2026-12-01',curriculum:'integrated',provider:'B'},{id:'d',exam_date:'2026-12-03',curriculum:'integrated',provider:'A'}];
 const scores=[{exam_id:'a',subject:'국어',raw_score:0},{exam_id:'b',subject:'국어',raw_score:100}];
 const rows=scoreSeries(exams,scores,{curriculum:'integrated',provider:'A',subject:'국어',metric:'raw_score'});assert.deepEqual(rows.map(r=>[r.id,r.value]),[['a',0],['d',null]]);
});
test('official source links reject active content, credentials and malformed URLs',()=>{
 for(const url of ['javascript:alert(1)','data:text/html,foo','http://example.com','https://u:p@example.com','not a link'])assert.equal(safeSource(url),null);
 assert.equal(safeSource('https://www.moe.go.kr/'),'https://www.moe.go.kr/');
});
test('native web bundle contains no tests, SQL, fixture SDK or secret keys',()=>{
 const files=readdirSync('dist');assert(!files.includes('supabase'));assert(!files.includes('tests'));assert(!files.some(p=>p.includes('fixture')));
 const app=readFileSync('dist/app.js','utf8');assert(app.includes('./assets/supabase-sdk.js'));assert(!app.includes('https://cdn.jsdelivr.net/'));
 for(const file of files.filter(x=>x.endsWith('.js')))assert(!readFileSync('dist/'+file,'utf8').includes('service_role'));
});
