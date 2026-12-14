#!/usr/bin/env node
// Storage 백업 파일 대조: storage_manifest.sql 결과(운영 목록) ↔ 내려받은 폴더(<폴더>/<bucket>/<name> 또는 <폴더>/<name>)
// 확인: 빠진 파일, 목록에 없는 파일, 크기 다름, eTag 가 32자 MD5 이면 MD5 다름. 파일별 SHA-256 을 기록해 이후 복원본과 다시 비교한다.
// 사용: node scripts/storage-backup-verify.mjs --manifest storage.json --dir ./edu-materials-backup [--out storage-verify.json]
import {readFileSync, writeFileSync, existsSync, statSync, readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join, relative} from 'node:path';

const walk = d => readdirSync(d, {withFileTypes: true}).flatMap(e => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);

export function verifyStorage(manifest, dir) {
  const files = [], issues = [], used = new Set();
  for (const m of manifest) {
    const cand = [join(dir, m.bucket, m.name), join(dir, m.name)].find(p => existsSync(p));
    if (!cand) { issues.push(`${m.bucket}/${m.name}: 백업에 없음`); continue; }
    used.add(cand);
    const buf = readFileSync(cand), md5 = createHash('md5').update(buf).digest('hex');
    const sha256 = createHash('sha256').update(buf).digest('hex');
    if (m.size != null && buf.length !== Number(m.size)) issues.push(`${m.bucket}/${m.name}: 크기 ${m.size} ↔ ${buf.length}`);
    if (/^[0-9a-f]{32}$/i.test(m.etag ?? '') && m.etag.toLowerCase() !== md5) issues.push(`${m.bucket}/${m.name}: MD5 다름`);
    files.push({bucket: m.bucket, name: m.name, size: buf.length, sha256, etag_checked: /^[0-9a-f]{32}$/i.test(m.etag ?? '')});
  }
  const extra = existsSync(dir) ? walk(dir).filter(p => !used.has(p)).map(p => relative(dir, p)) : [];
  if (extra.length) issues.push(`목록에 없는 파일 ${extra.length}개: ${extra.slice(0, 5).join(', ')}`);
  return {expected: manifest.length, found: files.length, extra, files, issues, ok: issues.length === 0};
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const a = Object.fromEntries(process.argv.slice(2).reduce((acc, v, i, arr) => v.startsWith('--') ? acc.concat([[v.slice(2), arr[i + 1]]]) : acc, []));
  if (!a.manifest || !a.dir) { console.error('사용: --manifest storage.json --dir 폴더 [--out 결과.json]'); process.exit(2); }
  const r = verifyStorage(JSON.parse(readFileSync(a.manifest, 'utf8')), a.dir);
  writeFileSync(a.out || 'storage-verify.json', JSON.stringify(r, null, 2));
  console.log(JSON.stringify({ok: r.ok, expected: r.expected, found: r.found, issues: r.issues}));
  process.exit(r.ok ? 0 : 1);
}
