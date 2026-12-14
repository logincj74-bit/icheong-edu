import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {itemManifest, checkCounts, checkExport, checkImport, verify} from '../scripts/mbti-migration-verify.mjs';

const sha = t => createHash('sha256').update(t, 'utf8').digest('hex');
const cte = f => { const s = readFileSync(new URL('../supabase/inspect/' + f, import.meta.url), 'utf8');
  const a = s.indexOf('with lib as ('), b = s.indexOf('\nselect ', s.indexOf('items as (')); return s.slice(a, b); };

test('manifest SQL 은 내보내기 SQL 과 같은 후보 목록(CTE)을 쓴다', () => {
  assert.ok(cte('cheongla_mbti_export.sql').length > 200);
  assert.equal(cte('cheongla_mbti_manifest.sql'), cte('cheongla_mbti_export.sql'));
});

// 합성 자료(실제 원문 아님)
const item = (ref, n, extra = {}) => ({source: 'cheongla', source_ref: ref, kind: 'type', slug: ref.split(':').pop(), title: '합성 ' + ref,
  audience: 'members', content: {sections: Array.from({length: n}, (_, i) => ({title: 't' + i, body: 'b' + i}))}, ...extra});
const items = [item('cheongla:mbti_library:AAAA', 3), item('cheongla:mbti_article:x#12', 2), item('cheongla:mbti_article:x', 1, {kind: 'parent'})];
const manifest = items.map(itemManifest);

test('항목 지문은 title + 줄바꿈 + body 의 SHA-256', () => {
  assert.equal(manifest[0].section_sha256[1], sha('t1\nb1'));
  assert.equal(itemManifest({...items[0], kind: 'operation'}).audience, 'admin');
});

test('원본 개수: #12 분할은 같은 원문서로 센다', () => {
  const r = checkCounts({library_docs: 1, library_sections: 3, article_docs: 1, article_sections: 3}, manifest);
  assert.deepEqual([r.manifest_docs, r.manifest_sections, r.issues.length], [2, 6, 0]);
  assert.equal(checkCounts({library_docs: 1, library_sections: 4, article_docs: 1, article_sections: 3}, manifest).issues.length, 1);
  assert.equal(checkCounts({library_docs: 2, library_sections: 3, article_docs: 1, article_sections: 3}, manifest).issues.length, 1);
});

test('내보낸 파일의 잘림·변형·누락을 찾는다', () => {
  assert.equal(checkExport(items, manifest).issues.length, 0);
  const bad = structuredClone(items); bad[0].content.sections[2].body = '변형'; bad.pop();
  const r = checkExport(bad, manifest);
  assert.ok(r.issues.some(i => i.includes('항목 본문 지문')) && r.issues.some(i => i.includes('내보낸 파일에 없음')));
});

test('가져온 뒤: 누락·추가·휴지통·공개범위·content 지문 불일치', () => {
  const edu = manifest.map(m => ({...m, state: 'draft', content_sha256: 'x'}));
  const src = manifest.map(m => ({...m, content_sha256: 'x'}));
  assert.deepEqual([checkImport(src, edu).matched, checkImport(src, edu).issues.length], [3, 0]);
  const e2 = structuredClone(edu); e2[0].state = 'trashed'; e2[1].audience = 'public'; e2[2].content_sha256 = 'y';
  e2.push({...edu[0], source_ref: 'cheongla:extra'});
  const r = checkImport(src, e2.slice(0));
  assert.equal(r.matched, 0); assert.equal(r.extra.length, 1); assert.equal(r.issues.length, 4);
  assert.match(checkImport(src, edu.slice(1)).issues[0], /Edu 에 없음/);
});

test('청재 후보는 계산한 지문으로 대조하고 verify 가 전체 판정', () => {
  const cj = [item('cheongjae:t:BBBB', 2, {source: 'cheongjae'})];
  const edu = [...manifest, ...cj.map(itemManifest)].map(m => ({...m, state: 'draft'}));
  const r = verify({counts: {library_docs: 1, library_sections: 3, article_docs: 1, article_sections: 3}, manifest, cheongla: items, cheongjae: cj, eduManifest: edu});
  assert.equal(r.ok, true); assert.equal(r.import.matched, 4);
  edu[3].section_sha256 = ['0'];
  assert.equal(verify({manifest, cheongjae: cj, eduManifest: edu}).ok, false);
});
