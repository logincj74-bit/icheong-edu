// 정시 상담 '대학 골라 비교': '서울대 연세대 경영'처럼 적은 대학·학과를 넣은 성적으로 한꺼번에 견준다.
// 계산은 '대학 찾기'와 같은 findPlaces를 쓴다. 비교할 작년 자료가 없으면 차이를 지어내지 않고 이유를 적는다.
import { departmentKeywords, resultSource } from './compass-consult.js?v=compass95';
import { gapText, scoreText, toPick } from './compass-combo.js?v=compass95';
import { quotaShort } from './compass-final-2027.js?v=compass95';
import { findPlaces, findPlacesNext, regionOf } from './compass-find.js?v=compass95';
import { campusText } from './compass-campus.js?v=compass95';
import { admitsText, groupChange } from './compass-outlook.js?v=compass95';
import { buildPicker, reportActions, shortSchool } from './pick-report.js?v=compass95';
import { pickSchools } from './school-search.js?v=cmp133';
import { chartBox, drawGaps, gapLimit } from './susi-chart.js?v=compass95';
import { NICK, familyOf, matchUnit } from './susi-units.js?v=compass95';

const el = (tag, text, cls) => { const n = document.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; };
const AREA = { 서울: '서울', 경기: '경기·인천', 인천: '경기·인천', 강원: '강원', 대전: '충청', 세종: '충청', 충북: '충청', 충남: '충청', 광주: '광주·전남', 전남: '광주·전남', 전북: '전북', 대구: '경상', 경북: '경상', 부산: '경상', 울산: '경상', 경남: '경상', 제주: '제주' };
// 본교와 따로 뽑는 캠퍼스. 대학 이름 바로 뒤에 적은 캠퍼스 이름만 읽는다.
const BRANCHES = [[/(?:고려대학교|고려대|고대)\s*\(?세종(?:캠퍼스|캠)?\)?(?=\s|,|$)/g, '고려대학교 세종캠퍼스'], [/(?:연세대학교|연세대|연대)\s*\(?미래(?:캠퍼스|캠)?\)?(?=\s|,|$)/g, '연세대학교 미래캠퍼스'],
  [/(?:건국대학교|건국대|건대)\s*\(?글로컬(?:캠퍼스|캠)?\)?(?=\s|,|$)/g, '건국대학교 글로컬캠퍼스'], [/(?:한양대학교|한양대)\s*\(?(?:ERICA|에리카)(?:캠퍼스|캠)?\)?(?=\s|,|$)/gi, '한양대학교 ERICA캠퍼스']];

/** 적은 말 → { schools: 대학 이름들, field: 학과, areas: 지역들, missing: 없는 대학 } */
export function pickPlaces(names, input) {
  let text = String(input || ''); const schools = []; const missing = [];
  for (const [pattern, name] of BRANCHES) text = text.replace(pattern, () => { (names.includes(name) ? schools : missing).push(name); return ' '; });
  // '교대'는 학과가 아니라 교육대학교 전체를 부르는 말이다.
  text = text.replace(/(^|[\s,])(?:교대|교육대|교육대학교)(?=$|[\s,])/g, (_, a) => { schools.push(...names.filter((n) => n.endsWith('교육대학교'))); return `${a} `; });
  const rest = pickSchools(names.filter((n) => !n.includes(' ')).map((name) => ({ name })), text);
  return { schools: [...new Set([...rest.schools.map((u) => u.name), ...schools])], field: rest.field, areas: [...new Set(rest.areas.map((a) => AREA[a]))], missing: [...missing, ...rest.missing] };
}

/** 고른 대학·지역·학과에 맞는 모집단위. 같은 학과가 없을 때만 관련 학과를 보여 준다. */
export function unitsFor(units, { schools, field, areas }) {
  const keywords = departmentKeywords(NICK[field] || field); const family = field ? familyOf(field) : null;
  const same = {}; const related = {}; const members = new Map();
  for (const name of schools.length ? schools : Object.keys(units)) for (const u of units[name] || []) {
    if (!schools.length && areas.length && !areas.includes(regionOf(name, u.unit))) continue;
    const hit = field ? matchUnit(name.split(' ')[0], u.unit, keywords, family) : { same: true, members: [] };
    if (!hit) continue;
    ((hit.same ? same : related)[name] ||= []).push(u); if (hit.members.length) members.set(`${name}|${u.unit}`, hit.members);
  }
  const only = !Object.keys(same).length && Object.keys(related).length > 0;
  return { units: only ? related : same, related: only, members };
}
export const countUnits = (units) => Object.values(units).reduce((n, list) => n + list.length, 0);

const fmt = (v) => (Math.round(v * 100) / 100).toLocaleString('ko-KR');
const signed = (v) => (v > 0 ? `+${v}` : `${v}`.replace('-', '−'));
const CHART_ROWS = 40;

function gapChart(cards) {
  const groups = cards.map((c) => ({ name: c.name, note: c.region, rows: c.items.filter((x) => x.compare).map((x) => ({ name: x.unit, sub: [`${x.group}군`, x.compare.unsure && '참고만'].filter(Boolean).join(' · '), quota: x.quota || null, closed: x.closed, diff: x.diff, band: x.compare.band, unsure: x.compare.unsure })) })).filter((g) => g.rows.length);
  const total = groups.reduce((n, g) => n + g.rows.length, 0); const without = cards.reduce((n, c) => n + c.items.length, 0) - total;
  if (!total) return null;
  if (total > CHART_ROWS || cards.length > 8) {
    const box = el('section', null, 'susi-chart'); box.append(el('h4', '내 점수와 작년 합격선'), el('small', `학과가 ${total}개라 그래프로 그리기에는 많아요. 대학을 8곳 이하로 고르거나 학과를 함께 적어 주세요.`)); return box;
  }
  const limit = gapLimit(groups);
  return chartBox('내 점수와 작년 합격선', { groups, draw: (g, w) => drawGaps(g, w, limit), label: `학과 ${total}개의 작년 합격선과 내 점수의 차이. 같은 숫자가 아래 대학별 표에 있어요.`,
    note: `점이 가운데 선보다 오른쪽이면 작년 합격선보다 높고, 왼쪽이면 낮아요. 대학마다 만점이 달라 백분위 차이로 맞춘 어림값이고 합격 확률이 아니에요.${without ? ` 견줄 수 없는 학과 ${without}개는 아래 표에만 있어요.` : ''}` });
}

function compareTable(cards) {
  const table = el('table', null, 'data-table'); const head = el('tr'); for (const t of ['대학', '학과·인원', '모집군', '차이']) head.append(el('th', t)); table.append(head);
  for (const c of cards) {
    const diffs = c.items.filter((x) => x.compare).map((x) => x.diff).sort((a, b) => a - b); const known = c.items.filter((x) => x.quota);
    const tr = el('tr'); const cell = (main, small) => { const td = el('td', main); if (small) td.append(el('small', small)); tr.append(td); };
    cell(shortSchool(c.name), c.region);
    cell(`${c.items.length}개`, known.length ? `${known.reduce((n, x) => n + x.quota, 0)}명${known.length < c.items.length ? ' + 인원 미정' : ''}` : '인원 요강 확인');
    cell(['가', '나', '다'].filter((g) => c.items.some((x) => x.group === g)).map((g) => `${g}군`).join(', '));
    cell(!diffs.length ? '견줄 자료 없음' : diffs[0] === diffs.at(-1) ? signed(diffs[0]) : `${signed(diffs[0])} ~ ${signed(diffs.at(-1))}`);
    table.append(tr);
  }
  const box = el('section', null, 'susi-compare'); const wrap = el('div', null, 'data-table-wrap'); wrap.append(table); box.append(el('h4', '대학 비교'), wrap); return box;
}

function schoolCard(c, members) {
  const card = el('article', null, 'susi-card'); const title = el('h4', c.name); title.append(el('small', ` ${c.region}`)); card.append(title);
  const table = el('table', null, 'data-table'); const head = el('tr'); for (const t of ['모집단위', '나 / 작년', '차이']) head.append(el('th', t)); table.append(head);
  for (const x of c.items) {
    const tr = el('tr'); const first = el('td', x.unit); const list = members.get(`${c.name}|${x.unit}`);
    first.append(el('small', [`${x.group}군`, x.quota || x.closed ? quotaShort(x) : x.carry ? '수시 이월이 있을 때만 모집' : '인원 요강 확인'].join(' · ')));
    const campus = campusText(c.name, x.unit); if (campus) first.append(el('small', campus, 'unit-campus'));
    if (list) first.append(el('small', `${list.join(', ')} 포함 (2028 시행계획 기준)`));
    const last = x.row && !x.broad ? [admitsText(x.row), groupChange(x.group, x.row)] : []; for (const t of last) if (t) first.append(el('small', t));
    const mid = el('td'); const end = el('td');
    if (x.compare) {
      const p = x.compare.points; const about = p?.rough ? '약 ' : '';
      if (p) mid.append(el('strong', `${fmt(p.mine)} / ${about.trim()}${about && '\u00a0'}${fmt(p.cut)}`), el('small', `${p.unit === '점' ? '환산점수' : '백분위'}${p.mean ? ' · 작년은 합격자 평균' : ''}`), el('small', gapText(p)));
      else if (x.total != null) mid.append(el('strong', `내 점수 ${fmt(x.total)}`));
      else mid.append(el('small', '과목별 백분위로 견줌'));
      for (const t of x.compare.lines) { const short = p ? t.replace(/내 \S+ \/ 작년 \S+/, '').replace(/^ · | · $/g, '') : t; if (short) mid.append(el('small', short)); }
      end.append(el('strong', signed(x.diff)), el('small', x.compare.band));
    } else {
      if (x.total != null) mid.append(el('strong', `내 점수 ${fmt(x.total)}`));
      mid.append(el('small', x.why)); end.append(el('small', '견줄 수 없음'));
    }
    tr.append(first, mid, end); table.append(tr);
  }
  const wrap = el('div', null, 'data-table-wrap'); wrap.append(table); card.append(wrap); return card;
}

/** 결과 화면. rows: 작년 정시 결과, missed: 불러오지 못한 대학 */
export function showPlaces(result, { year, wanted, place, plan, scores, rules, next, rows, missed }) {
  const { units, related, members } = plan;
  const found = year === '2028' ? findPlacesNext(scores, { rules: next.rules, units }, next.now, rows) : findPlaces(scores, rules, units, rows);
  const order = Object.keys(units); const failed = (u) => missed.includes(u.split(' ')[0]);
  const items = [
    ...found.found.map((x) => ({ ...x, compare: toPick(x, year, '', scores).compare })),
    ...found.noData.map((x) => ({ ...x, why: failed(x.university) ? '작년 결과를 불러오지 못했어요. 다시 비교해 주세요.' : '견줄 수 있는 작년 합격선이 없어요' })),
    ...found.held.map((x) => ({ ...x, why: `계산 보류: ${x.reason}` })),
  ];
  const cards = order.map((name) => ({ name, region: regionOf(name), items: items.filter((x) => x.university === name) })).filter((c) => c.items.length);
  if (!place.schools.length) cards.sort((a, b) => Math.max(...b.items.map((x) => x.diff ?? -99)) - Math.max(...a.items.map((x) => x.diff ?? -99)) || a.name.localeCompare(b.name, 'ko'));
  const names = cards.map((c) => c.name);
  const title = el('h3'); const intro = el('div', null, 'susi-intro'); const view = el('div', null, 'susi-view'); const scope = el('p');
  result.replaceChildren(title, intro); intro.append(scope, el('p', scoreText(scores)));
  if (year === '2028') intro.append(el('p', '2028학년도부터 수능이 통합형으로 바뀌어 작년 합격선과 바로 견줄 수 없어요. 모든 결과를 참고만 하세요.', 'compass-warn'));
  title.textContent = `${wanted} 정시 상담`; scope.textContent = `${year}학년도`;
  if (!names.length) { result.append(el('p', found.practical ? '실기가 있는 학과라 수능 점수만으로 견주지 않아요.' : '견줄 학과를 찾지 못했어요.', 'empty-state')); return; }
  const { box: picker, picked, on } = buildPicker(names, () => draw());
  const draw = () => {
    const shown = cards.filter((c) => on(c.name)); const only = shown.map((c) => c.name);
    title.textContent = picked.size ? `${only.length <= 3 ? only.map(shortSchool).join('·') : `${only.length}개 대학`}${place.field ? ` ${place.field}` : ''} 정시 상담` : `${wanted} 정시 상담`;
    scope.textContent = `${year}학년도 / ${picked.size || place.schools.length ? `대학 ${only.join('·')}` : `지역 ${place.areas.join('·') || '전국'}`}`;
    view.replaceChildren(el('p', `${shown.length}개 대학, 학과 ${shown.reduce((n, c) => n + c.items.length, 0)}개`, 'source-note'));
    if (related) view.append(el('p', `'${place.field}'라는 이름의 학과가 없어 관련 학과를 보여 줘요.`, 'compass-warn'));
    const chart = gapChart(shown); if (chart) view.append(chart);
    if (shown.length > 1 && shown.length <= 8) view.append(compareTable(shown));
    view.append(...shown.map((c) => schoolCard(c, members)));
    const notes = ['‘나 / 작년’은 내 점수와 작년 합격선이에요. 작년 합격선은 최종등록자의 70% 컷(따로 적은 곳은 80% 컷이나 평균)이에요. 차이는 백분위로 바꾼 어림값이에요. ‘약’이 붙은 합격선은 발표된 과목별 백분위를 올해 계산 방식에 넣은 값이에요.', '‘참고만’은 작년 계산 방식이 다르거나 확인하지 못한 학과예요.', '모집인원은 수시 이월에 따라 늘어날 수 있어요. 원서를 내기 전에 입학처에서 최종 인원을 확인하세요.', '지역인재·농어촌 같은 특별전형과 실기가 있는 학과는 빼고 보여 줘요.'];
    for (const t of notes) view.append(el('p', `· ${t}`, 'source-note'));
    const used = shown.flatMap((c) => c.items.map((x) => x.row).filter(Boolean)); if (used.length) view.append(el('p', resultSource(used), 'source-note'));
  };
  if (names.length > 1) result.append(picker);
  result.append(view); draw();
  result.append(reportActions({ intro, view, kind: '정시 상담', scope: () => ({ only: names.filter(on), department: place.field, label: picked.size ? title.textContent.replace(/ 정시 상담$/, '') : wanted }) }));
}
