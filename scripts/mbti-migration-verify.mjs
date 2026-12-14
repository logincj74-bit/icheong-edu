#!/usr/bin/env node
// MBTI 이전 전후 대조 (읽기 전용, 네트워크·DB 접속 없음, 원문 본문을 출력하지 않음)
// 사용:
//   node scripts/mbti-migration-verify.mjs --counts cheongla-counts.json --manifest cheongla-manifest.json
//        [--cheongla cheongla.json] [--cheongjae cheongjae.json] [--edu-manifest edu-manifest.json] [--out 폴더]
//   cheongla-counts.json   : supabase/inspect/cheongla_mbti_counts.sql 결과
//   cheongla-manifest.json : supabase/inspect/cheongla_mbti_manifest.sql 결과 (청라 DB 가 계산한 지문)
//   cheongla.json          : 내보내기 결과. 저장 중 잘림·변형이 없는지 manifest 와 항목 지문으로 대조
//   cheongjae.json         : 청재 후보(선택). DB 지문이 없으므로 항목 지문만 계산해 Edu 와 대조
//   edu-manifest.json      : 가져온 뒤 supabase/inspect/edu_mbti_import_manifest.sql 결과
// 단계: 1) 원본 개수 ↔ manifest  2) 내보낸 파일 ↔ manifest  3) 가져온 뒤 Edu ↔ 원본 (개수·본문 지문·공개 범위)
// 하나라도 맞지 않으면 종료 코드 1.
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';

const sha = t => createHash('sha256').update(t, 'utf8').digest('hex');
const baseRef = r => String(r).replace(/#\d+$/, '');

// SQL 과 같은 계산: 항목마다 SHA-256(title + "\n" + body). JSON 문자열은 그대로 오가므로 DB 와 같은 값이 나온다.
export function itemManifest(item) {
  const sections = Array.isArray(item?.content?.sections) ? item.content.sections : [];
  return {source: item.source, source_ref: item.source_ref, kind: item.kind, slug: String(item.slug ?? '').trim(),
    audience: item.kind === 'operation' ? 'admin' : (item.audience ?? 'members'),
    title_sha256: sha(String(item.title ?? '').trim()), sections: sections.length,
    section_sha256: sections.map(s => sha((s?.title ?? '') + '\n' + (s?.body ?? '')))};
}

export function checkCounts(counts, manifest) {
  const issues = [];
  const docs = new Set(manifest.filter(m => m.source === 'cheongla').map(m => baseRef(m.source_ref))).size;
  const sections = manifest.filter(m => m.source === 'cheongla').reduce((n, m) => n + m.sections, 0);
  const wantDocs = counts.library_docs + counts.article_docs, wantSections = counts.library_sections + counts.article_sections;
  for (const k of ['library_docs', 'library_sections', 'article_docs', 'article_sections'])
    if (!Number.isInteger(counts[k])) issues.push(`counts.${k} 없음`);
  if (docs !== wantDocs) issues.push(`원본 문서 ${wantDocs}개 ↔ 이전 후보 원문서 ${docs}개`);
  if (sections !== wantSections) issues.push(`원본 항목 ${wantSections}개 ↔ 이전 후보 항목 ${sections}개`);
  return {source_docs: wantDocs, source_sections: wantSections, manifest_docs: docs, manifest_sections: sections,
          candidates: manifest.length, issues};
}

export function checkExport(items, manifest) {
  const issues = [], byRef = new Map(manifest.map(m => [m.source_ref, m]));
  const seen = new Set();
  for (const it of items) {
    const m = byRef.get(it.source_ref), mine = itemManifest(it);
    seen.add(it.source_ref);
    if (!m) { issues.push(`${it.source_ref}: manifest 에 없음`); continue; }
    for (const k of ['kind', 'slug', 'audience', 'sections', 'title_sha256'])
      if (m[k] !== mine[k]) issues.push(`${it.source_ref}: ${k} 다름`);
    if (JSON.stringify(m.section_sha256) !== JSON.stringify(mine.section_sha256)) issues.push(`${it.source_ref}: 항목 본문 지문 다름`);
  }
  for (const m of manifest) if (!seen.has(m.source_ref)) issues.push(`${m.source_ref}: 내보낸 파일에 없음`);
  return {items: items.length, issues};
}

// 가져온 뒤: 원본(청라 DB manifest + 청재 계산 manifest) ↔ Edu manifest
export function checkImport(sources, edu) {
  const issues = [], byKey = new Map(edu.map(e => [e.source + '\u0000' + e.source_ref, e]));
  let matched = 0;
  for (const s of sources) {
    const e = byKey.get(s.source + '\u0000' + s.source_ref);
    if (!e) { issues.push(`${s.source_ref}: Edu 에 없음(가져오기 누락 또는 conflict)`); continue; }
    byKey.delete(s.source + '\u0000' + s.source_ref);
    const diff = [];
    for (const k of ['kind', 'slug', 'audience', 'sections', 'title_sha256']) if (s[k] !== e[k]) diff.push(k);
    if (JSON.stringify(s.section_sha256) !== JSON.stringify(e.section_sha256)) diff.push('항목 본문');
    if (s.content_sha256 && s.content_sha256 !== e.content_sha256) diff.push('content 지문');
    if (e.state === 'trashed') diff.push('휴지통 상태');
    if (diff.length) issues.push(`${s.source_ref}: ${diff.join(', ')} 다름`); else matched++;
  }
  const extra = [...byKey.values()].map(e => e.source_ref);
  if (extra.length) issues.push(`원본 목록에 없는 이전 콘텐츠 ${extra.length}개: ${extra.join(', ')}`);
  return {sources: sources.length, edu: edu.length, matched, extra, issues,
    states: edu.reduce((a, e) => ({...a, [e.state]: (a[e.state] ?? 0) + 1}), {}),
    admin_only: edu.filter(e => e.audience === 'admin').length};
}

export function verify({counts, manifest, cheongla, cheongjae = [], eduManifest}) {
  const r = {};
  if (counts && manifest) r.counts = checkCounts(counts, manifest);
  if (cheongla && manifest) r.export = checkExport(cheongla, manifest);
  if (eduManifest) r.import = checkImport([...(manifest ?? []), ...cheongjae.map(itemManifest)], eduManifest);
  r.ok = Object.values(r).every(x => !x.issues?.length);
  return r;
}

function md(r) {
  const L = ['# MBTI 이전 전후 대조 보고서', '', '원문 본문은 싣지 않습니다(지문·개수만).', ''];
  if (r.counts) L.push('## 1. 원본 개수 ↔ 이전 후보', '',
    `- 원본 문서 ${r.counts.source_docs} / 항목 ${r.counts.source_sections}`,
    `- 이전 후보 ${r.counts.candidates}개 (원문서 ${r.counts.manifest_docs} / 항목 ${r.counts.manifest_sections})`, '');
  if (r.export) L.push('## 2. 내보낸 파일 ↔ 청라 DB 지문', '', `- 항목 ${r.export.items}`, '');
  if (r.import) L.push('## 3. 가져온 뒤 Edu ↔ 원본', '', `- 원본 ${r.import.sources} / Edu ${r.import.edu} / 일치 ${r.import.matched}`,
    `- 상태: ${JSON.stringify(r.import.states)} / 원장 전용 ${r.import.admin_only}`, '');
  const all = Object.entries(r).flatMap(([k, v]) => (v?.issues ?? []).map(i => `- [${k}] ${i}`));
  L.push('## 불일치', '', ...(all.length ? all : ['없음']), '', `판정: ${r.ok ? '통과' : '불일치 있음 — 가져오기·게시 중단'}`);
  return L.join('\n') + '\n';
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const a = Object.fromEntries(process.argv.slice(2).reduce((acc, v, i, arr) => (v.startsWith('--') ? acc.concat([[v.slice(2), arr[i + 1]]]) : acc), []));
  const rd = f => { if (!f) return undefined; const d = JSON.parse(readFileSync(f, 'utf8')); return Array.isArray(d?.records) ? d.records : d; };
  if (!a.manifest && !a['edu-manifest']) { console.error('사용: --counts c.json --manifest m.json [--cheongla x.json] [--cheongjae y.json] [--edu-manifest e.json] [--out 폴더]'); process.exit(2); }
  const r = verify({counts: rd(a.counts), manifest: rd(a.manifest), cheongla: rd(a.cheongla), cheongjae: rd(a.cheongjae) ?? [],
                    eduManifest: rd(a['edu-manifest'])});
  const out = a.out || 'mbti-verify';
  mkdirSync(out, {recursive: true});
  writeFileSync(out + '/verify.json', JSON.stringify(r, null, 2));
  writeFileSync(out + '/verify.md', md(r));
  console.log(JSON.stringify({ok: r.ok, issues: Object.values(r).reduce((n, v) => n + (v?.issues?.length ?? 0), 0)}));
  process.exit(r.ok ? 0 : 1);
}
