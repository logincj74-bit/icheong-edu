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
 for(const entry of ['app.js','edu-sso.js']){const code=readFileSync('dist/'+entry,'utf8');assert(code.includes('./assets/supabase-sdk.js'));assert(!code.includes('https://cdn.jsdelivr.net/'));}
 for(const file of files.filter(x=>x.endsWith('.js')))assert(!readFileSync('dist/'+file,'utf8').includes('service_role'));
});

test('built application has every local module dependency',async()=>{
 const {existsSync}=await import('node:fs');const {resolve,dirname}=await import('node:path');
 for(const file of readdirSync('dist').filter(f=>f.endsWith('.js'))){const text=readFileSync('dist/'+file,'utf8');for(const match of text.matchAll(/(?:from\s*|import\s*\()(['"])(\.\/[^'"]+)\1/g)){const target=match[2].split('?')[0];assert(existsSync(resolve(dirname('dist/'+file),target)),file+' missing '+target);}}
});

test('offline worker excludes private API and authentication callback caching',async()=>{
 const {runInNewContext}=await import('node:vm');const events={},puts=[],matches=[];
 const context={self:{registration:{scope:'https://pilot.invalid/icheong-edu/'},addEventListener:(name,fn)=>events[name]=fn},URL,Response,caches:{open:async()=>({put:(req)=>puts.push(req.url)}),match:async url=>{matches.push(String(url));return new Response('offline');}},fetch:async()=>{throw Error('offline')}};
 runInNewContext(readFileSync('sw.js','utf8'),context);
 let response;events.fetch({request:{url:'https://atgduegsperebglquevq.supabase.co/rest/v1/edu_scores',method:'GET',mode:'cors'},respondWith:p=>response=p});assert.equal(response,undefined);
 events.fetch({request:{url:'https://pilot.invalid/icheong-edu/sso.html?code=synthetic-only',method:'GET',mode:'navigate'},respondWith:p=>response=p});await response;
 assert.deepEqual(puts,[]);assert(matches.every(url=>url.endsWith('/offline.html')));
});

test('material files validate allowed size, format signature and canonical MIME',async()=>{
 const {materialFile,filePath}=await import('../release-materials.js');
 assert.equal((await materialFile(new File(['%PDF-1.7 synthetic'], 'sample.pdf'))).mime,'application/pdf');
 await assert.rejects(materialFile(new File(['<script>bad</script>'],'renamed.pdf')));
 await assert.rejects(materialFile(new File(['data'],'program.exe')));
 await assert.rejects(materialFile(new File([],'empty.txt')));
 assert(filePath('materials/11111111-1111-4111-8111-111111111111/sample.pdf','11111111-1111-4111-8111-111111111111'));
 assert(!filePath('materials/11111111-1111-4111-8111-111111111111/../other.pdf','11111111-1111-4111-8111-111111111111'));
});
