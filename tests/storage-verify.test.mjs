import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, mkdirSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {verifyStorage} from '../scripts/storage-backup-verify.mjs';

const md5 = b => createHash('md5').update(b).digest('hex');

test('Storage 백업: 정상·누락·추가·크기·MD5 불일치', () => {
  const dir = mkdtempSync(join(tmpdir(), 'st-')); mkdirSync(join(dir, 'edu-materials', 'm1'), {recursive: true});
  const a = Buffer.from('합성 첨부 A'), b = Buffer.from('합성 B');
  writeFileSync(join(dir, 'edu-materials', 'm1', 'a.pdf'), a); writeFileSync(join(dir, 'edu-materials', 'm1', 'b.png'), b);
  const man = [{bucket: 'edu-materials', name: 'm1/a.pdf', size: a.length, etag: md5(a)},
               {bucket: 'edu-materials', name: 'm1/b.png', size: b.length, etag: 'multipart-3'}];
  const ok = verifyStorage(man, dir);
  assert.equal(ok.ok, true); assert.equal(ok.found, 2); assert.equal(ok.files[0].etag_checked, true); assert.equal(ok.files[1].etag_checked, false);
  assert.equal(ok.files[0].sha256, createHash('sha256').update(a).digest('hex'));
  writeFileSync(join(dir, 'edu-materials', 'm1', 'b.png'), Buffer.from('합성 C'));      // 크기는 같고 내용만 다름 → eTag 없으면 SHA 기록으로만 비교
  writeFileSync(join(dir, 'edu-materials', 'extra.txt'), 'x');
  const bad = verifyStorage([...man.slice(0, 1).map(m => ({...m, etag: md5('다름')})), {...man[1], size: 99},
                             {bucket: 'edu-materials', name: 'm2/missing.pdf', size: 1, etag: ''}], dir);
  assert.equal(bad.ok, false);
  for (const k of ['MD5 다름', '크기 99', '백업에 없음', '목록에 없는 파일 1개']) assert.ok(bad.issues.some(i => i.includes(k)), k);
});
