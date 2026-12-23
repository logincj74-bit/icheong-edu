import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdtemp} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';

// 브라우저용 ?v= 가져오기를 떼고 화면 없는 부분만 읽는다.
const code=(await readFile(new URL('../release-results-import.js',import.meta.url),'utf8')).replace(/^import .*$/m,'const node=()=>{},resultBox=()=>{},unavailable=()=>false;');
const file=join(await mkdtemp(join(tmpdir(),'edu-')),'m.mjs');await writeFile(file,code);
const {CHUNK,parseResultsFile,sendRows,summarize}=await import(file);
const rows=n=>Array.from({length:n},(_,i)=>({university:'가상대학교',result_year:2026,unit:'학과'+i}));

test('입결 파일 형식이 아니면 거절한다',()=>{
 for(const bad of ['x','{}','[]','[{"unit":"a"}]'])assert.throws(()=>parseResultsFile(bad));
 assert.equal(parseResultsFile(JSON.stringify(rows(2))).length,2);
 assert.deepEqual(summarize(rows(3)),[{name:'가상대학교',count:3}]);
});
test('나누어 보내고 행 번호를 전체 기준으로 돌려준다',async()=>{
 const sizes=[];
 const t=await sendRows(async(p,dry)=>{sizes.push(p.length);return {data:{status:'dry_run',counts:{created:p.length-1,unchanged:0,conflict:1},errors:[],conflicts:[{row:1,key:'k'}]}};},rows(CHUNK+5),true);
 assert.deepEqual(sizes,[CHUNK,5]);assert.equal(t.created,CHUNK+3);assert.deepEqual(t.conflicts.map(c=>c.row),[1,CHUNK+1]);
});
test('저장 중 오류가 나면 다음 묶음을 보내지 않는다',async()=>{
 let calls=0;
 const t=await sendRows(async()=>{calls++;return {data:{status:'invalid',counts:{},errors:[{row:2,message:'m'}],conflicts:[]}};},rows(CHUNK*3),false);
 assert.equal(calls,1);assert.equal(t.done,0);
 await assert.rejects(sendRows(async()=>({error:{code:'42501',message:'x'}}),rows(1),false),e=>e.code==='42501'&&e.total.done===0);
});
