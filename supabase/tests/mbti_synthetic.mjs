// 합성 MBTI 문서 (학원 원문 아님). 청라 현행 구조(문서 JSON + sections[{id,title,body}])만 흉내 낸다.
import {TYPES, TEMPERAMENTS} from '../../scripts/mbti-migration-report.mjs';
const section = (id, extra = {}) => ({id, title: '합성 항목 ' + id, body: '합성 본문 ' + id + '\n\n| 구분 | 확인 |\n| --- | --- |\n| 테스트 | 안전 |', ...extra});
const doc = (code, n, kind) => ({code, kind, title: code + ' 합성 문서', frontmatter: '합성', curriculum: '2022 개정',
  source: {filename: code + '-synthetic.pdf', sha256: '0'.repeat(64), pages: 1}, sections: Array.from({length: n}, (_, i) => section(i + 1))});
const q = v => "'" + JSON.stringify(v).replace(/'/g, "''") + "'::jsonb";
const lib = [...TYPES.map(t => doc(t, 12, 'type')), ...TEMPERAMENTS.map(t => doc(t, 12, 'temperament'))];
lib[0].sections[3].archived_at = '2026-12-01T00:00:00Z';           // 휴지통 항목 1개 (내보내지 않아야 함)
const articles = [['intro_learning', 7], ['intro_letter', 6], ['groups', 10], ['parent_overview', 7],
  ['parent_sj', 6], ['parent_sp', 6], ['parent_nf', 6], ['parent_nt', 6]].map(([c, n]) => doc(c, n, 'article'));
const sql = [
  'create schema cheongla_private;',
  'create table cheongla_private.mbti_library(code text primary key, content jsonb, archived_at timestamptz, purged_at timestamptz);',
  'create table cheongla_private.mbti_articles(code text primary key, content jsonb, archived_at timestamptz, purged_at timestamptz);',
  ...lib.map(d => `insert into cheongla_private.mbti_library(code, content) values ('${d.code}', ${q(d)});`),
  `insert into cheongla_private.mbti_library(code, content, archived_at) values ('XX', ${q(doc('XX', 12, 'type'))}, now());`,
  ...articles.map(d => `insert into cheongla_private.mbti_articles(code, content) values ('${d.code}', ${q(d)});`),
  `insert into cheongla_private.mbti_articles(code, content, purged_at) values ('gone', null, now());`,
];
console.log(sql.join('\n'));
