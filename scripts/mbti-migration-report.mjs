#!/usr/bin/env node
// MBTI 콘텐츠 이전 검증 도구 (읽기 전용, 네트워크·DB 접속 없음)
// 사용:
//   node scripts/mbti-migration-report.mjs --cheongla cheongla.json [--cheongjae cheongjae.json] [--edu edu.json]
//        [--out report-dir]
//   cheongla.json : supabase/inspect/cheongla_mbti_export.sql 결과(jsonb 배열)
//   cheongjae.json: 같은 형식의 청재영어 이전 후보(선택, source 'cheongjae')
//   edu.json      : Edu 에 이미 있는 콘텐츠(선택). edu_admin_list_mbti 의 records 를 draft·published·trashed 모두 합친 배열
// 결과: report.md, report.json, batch-001.json … (edu_admin_import_mbti 에 그대로 넣을 300개 이하 묶음)
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {createHash} from 'node:crypto';

export const TYPES = ['ENFJ','ENFP','INFJ','INFP','ENTJ','ENTP','INTJ','INTP','ESTJ','ESFJ','ISTJ','ISFJ','ESTP','ESFP','ISTP','ISFP'];
export const TEMPERAMENTS = ['NF','NT','SJ','SP'];
export const ARTICLES = ['intro-learning','intro-letter','six-groups','parent-overview','parent-sj','parent-sp','parent-nf','parent-nt'];
const KINDS = ['introduction','group','type','parent','operation'];
const MAX_BYTES = 300000;

// Postgres jsonb::text 와 같은 구분자(", " / ": ")로 크기를 잰다.
export function jsonbBytes(value) {
  const text = JSON.stringify(value, null, 0).replace(/("(?:[^"\\]|\\.)*")|([,:])/g, (m, str, sep) => str ?? sep + ' ');
  return Buffer.byteLength(text, 'utf8');
}
const norm = s => String(s ?? '').replace(/\r\n/g, '\n').replace(/[ \t]+\n/g, '\n').trim();
export function sectionHashes(item) {
  const sections = Array.isArray(item?.content?.sections) ? item.content.sections : [];
  return sections.map(s => createHash('sha256').update(norm(s.title) + '\n' + norm(s.body)).digest('hex'));
}
const bodyHash = item => createHash('sha256').update(sectionHashes(item).join('|') || JSON.stringify(item.content ?? {})).digest('hex');

export function validate(item) {
  const e = [];
  if (!item || typeof item !== 'object' || Array.isArray(item)) return ['항목이 객체가 아님'];
  for (const k of Object.keys(item)) if (!['kind','slug','title','content','audience','sort_order','source','source_ref'].includes(k)) e.push('허용되지 않은 키 ' + k);
  if (!KINDS.includes(item.kind)) e.push('kind 오류');
  if (!/^[A-Za-z0-9_-]{1,60}$/.test(item.slug ?? '')) e.push('slug 형식 오류');
  if (item.kind === 'type' && !TYPES.includes(item.slug)) e.push('type slug 는 MBTI 4글자');
  if (item.kind === 'operation' && !TYPES.includes(item.slug) && !TEMPERAMENTS.includes(item.slug)) e.push('operation slug 는 MBTI 또는 NF·NT·SJ·SP');
  const title = String(item.title ?? '').trim();
  if (title.length < 1 || title.length > 200) e.push('제목 1~200자');
  if (!item.content || typeof item.content !== 'object' || Array.isArray(item.content)) e.push('content 는 객체');
  else if (jsonbBytes(item.content) > MAX_BYTES) e.push('content 300KB 초과 (' + jsonbBytes(item.content) + ')');
  if (item.audience != null && !['public','members','admin'].includes(item.audience)) e.push('audience 오류');
  if (item.kind === 'operation' && item.audience && item.audience !== 'admin') e.push('operation 은 admin 만');
  if (item.sort_order != null && !Number.isInteger(item.sort_order)) e.push('sort_order 정수');
  if (!['cheongla','cheongjae'].includes(item.source)) e.push('source 는 cheongla·cheongjae');
  if (!(typeof item.source_ref === 'string' && item.source_ref.length >= 1 && item.source_ref.length <= 200)) e.push('source_ref 1~200자');
  const sections = item.content?.sections;
  if (Array.isArray(sections)) sections.forEach((s, i) => {
    if (!s || typeof s.body !== 'string' || !s.body.trim()) e.push(`항목 ${i + 1} 본문 없음`);
    if (s && ('archived_at' in s || 'purged_at' in s) && (s.archived_at || s.purged_at)) e.push(`항목 ${i + 1} 휴지통 항목 포함`);
  });
  return e;
}

// edu_admin_import_mbti 와 같은 규칙으로 결과를 예측한다(같은 묶음 안의 앞 항목도 반영).
export function predict(items, existing = []) {
  const bySource = new Set(existing.filter(r => r.source_ref).map(r => r.source + '\u0000' + r.source_ref));
  const active = new Set(existing.filter(r => r.state !== 'trashed').map(r => r.kind + '\u0000' + r.slug));
  return items.map(it => {
    const src = it.source + '\u0000' + it.source_ref, key = it.kind + '\u0000' + String(it.slug).trim();
    let status;
    if (bySource.has(src)) status = 'skipped';
    else if (active.has(key)) status = 'conflict';
    else { status = 'imported'; bySource.add(src); active.add(key); }
    return {source: it.source, source_ref: it.source_ref, kind: it.kind, slug: it.slug, status};
  });
}

export function coverage(items) {
  const has = (kind, slug) => items.some(i => i.kind === kind && i.slug === slug);
  return {
    missing_types: TYPES.filter(t => !has('type', t)),
    missing_temperaments: TEMPERAMENTS.filter(t => !has('group', 'temperament-' + t)),
    missing_articles: ARTICLES.filter(a => !items.some(i => i.slug === a)),
    missing_operation: [...TYPES, ...TEMPERAMENTS].filter(t => !has('operation', t)),
    sections: items.reduce((n, i) => n + (Array.isArray(i.content?.sections) ? i.content.sections.length : 0), 0),
  };
}

// 두 출처 비교: 같은 kind·slug 의 본문 동일/차이, 한쪽에만 있는 항목, 출처 간 동일 본문(다른 주소)
export function compare(a, b) {
  const key = i => i.kind + ':' + i.slug, mb = new Map(b.map(i => [key(i), i])), ma = new Map(a.map(i => [key(i), i]));
  const same = [], different = [], onlyA = [], onlyB = [];
  for (const [k, i] of ma) {
    const j = mb.get(k);
    if (!j) onlyA.push(k);
    else if (bodyHash(i) === bodyHash(j)) same.push(k);
    else {
      const ha = sectionHashes(i), hb = new Set(sectionHashes(j));
      different.push({key: k, sections_a: ha.length, sections_b: hb.size, shared_sections: ha.filter(h => hb.has(h)).length});
    }
  }
  for (const k of mb.keys()) if (!ma.has(k)) onlyB.push(k);
  const hashA = new Map(a.map(i => [bodyHash(i), key(i)]));
  const movedSame = b.filter(j => !ma.has(key(j)) && hashA.has(bodyHash(j))).map(j => ({b: key(j), a: hashA.get(bodyHash(j))}));
  return {same, different, only_cheongla: onlyA, only_cheongjae: onlyB, same_body_other_key: movedSame};
}

export function duplicatesWithin(items) {
  const seen = new Map(), dup = [];
  for (const i of items) { const k = i.kind + ':' + i.slug; if (seen.has(k)) dup.push(k); else seen.set(k, 1); }
  const refs = new Map(), dupRef = [];
  for (const i of items) { if (refs.has(i.source_ref)) dupRef.push(i.source_ref); else refs.set(i.source_ref, 1); }
  return {kind_slug: dup, source_ref: dupRef};
}

export function batches(items, size = 300) {
  const out = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

function load(path) {
  const data = JSON.parse(readFileSync(path, 'utf8'));
  const rows = Array.isArray(data) ? data : Array.isArray(data?.records) ? data.records : null;
  if (!rows) throw new Error(path + ': JSON 배열이 아닙니다');
  return rows;
}

export function buildReport({cheongla, cheongjae = [], edu = []}) {
  const all = [...cheongla, ...cheongjae];
  const invalid = all.map(i => ({ref: i?.source_ref, errors: validate(i)})).filter(r => r.errors.length);
  const predicted = predict(all, edu);
  const count = s => predicted.filter(p => p.status === s).length;
  return {
    totals: {cheongla: cheongla.length, cheongjae: cheongjae.length, edu_existing: edu.length,
             imported: count('imported'), skipped: count('skipped'), conflict: count('conflict'), invalid: invalid.length},
    coverage_cheongla: coverage(cheongla),
    duplicates: {cheongla: duplicatesWithin(cheongla), cheongjae: duplicatesWithin(cheongjae)},
    compare: cheongjae.length ? compare(cheongla, cheongjae) : null,
    invalid, predicted,
  };
}

function markdown(r) {
  const L = [];
  L.push('# MBTI 콘텐츠 이전 검증 보고서', '', `생성: ${new Date().toISOString()}`, '');
  L.push('| 구분 | 개수 |', '|---|---:|');
  for (const [k, v] of Object.entries(r.totals)) L.push(`| ${k} | ${v} |`);
  const c = r.coverage_cheongla;
  L.push('', '## 청라 포함 범위', '', `- 항목 수(section): ${c.sections}`,
    `- 빠진 16유형: ${c.missing_types.join(', ') || '없음'}`, `- 빠진 기질 종합편: ${c.missing_temperaments.join(', ') || '없음'}`,
    `- 빠진 소개·그룹·학부모 문서: ${c.missing_articles.join(', ') || '없음'}`,
    `- 원장 상담 가이드(operation)가 없는 문서: ${c.missing_operation.join(', ') || '없음'}`);
  L.push('', '## 같은 출처 안의 중복', '');
  for (const [src, d] of Object.entries(r.duplicates))
    L.push(`- ${src}: kind·slug ${d.kind_slug.join(', ') || '없음'} / source_ref ${d.source_ref.join(', ') || '없음'}`);
  if (r.compare) {
    L.push('', '## 청라 ↔ 청재영어 비교', '', `- 본문 동일: ${r.compare.same.length}`, `- 본문 다름(충돌): ${r.compare.different.length}`);
    for (const d of r.compare.different) L.push(`  - ${d.key}: 청라 ${d.sections_a}항목 / 청재 ${d.sections_b}항목 / 같은 항목 ${d.shared_sections}`);
    L.push(`- 청라에만 있음: ${r.compare.only_cheongla.join(', ') || '없음'}`, `- 청재영어에만 있음: ${r.compare.only_cheongjae.join(', ') || '없음'}`,
      `- 주소는 다르나 본문 동일: ${r.compare.same_body_other_key.map(x => x.b + '=' + x.a).join(', ') || '없음'}`);
  }
  L.push('', '## 형식 오류', '');
  if (!r.invalid.length) L.push('없음');
  for (const i of r.invalid) L.push(`- ${i.ref}: ${i.errors.join(' / ')}`);
  L.push('', '## 예상 결과 (edu_admin_import_mbti)', '', '| 상태 | kind | slug | source_ref |', '|---|---|---|---|');
  for (const p of r.predicted) L.push(`| ${p.status} | ${p.kind} | ${p.slug} | ${p.source_ref} |`);
  L.push('', '학생별 MBTI·처방·비공개 원문은 내보내기 SQL 단계에서 제외된다. 가져온 콘텐츠는 모두 초안이며 원장이 게시한다.');
  return L.join('\n') + '\n';
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, arr) => (v.startsWith('--') ? a.concat([[v.slice(2), arr[i + 1]]]) : a), []));
  if (!args.cheongla) { console.error('사용: --cheongla 파일 [--cheongjae 파일] [--edu 파일] [--out 폴더]'); process.exit(2); }
  const report = buildReport({cheongla: load(args.cheongla), cheongjae: args.cheongjae ? load(args.cheongjae) : [],
                              edu: args.edu ? load(args.edu) : []});
  const out = args.out || 'mbti-migration-report';
  mkdirSync(out, {recursive: true});
  writeFileSync(out + '/report.json', JSON.stringify(report, null, 2));
  writeFileSync(out + '/report.md', markdown(report));
  const valid = [...load(args.cheongla), ...(args.cheongjae ? load(args.cheongjae) : [])].filter(i => !validate(i).length);
  batches(valid).forEach((b, n) => writeFileSync(`${out}/batch-${String(n + 1).padStart(3, '0')}.json`, JSON.stringify(b)));
  console.log(JSON.stringify(report.totals));
  const dup = Object.values(report.duplicates).some(d => d.kind_slug.length || d.source_ref.length);
  process.exit(report.invalid.length || dup ? 1 : 0);
}
