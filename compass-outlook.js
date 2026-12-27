// 합격나침반: 작년 충원·이월·모집군과 2년간 합격선 변화 (순수 함수). 원문에 있는 값만 옮기고 예측하지 않는다.
import { publishedPercentile } from './compass-consult.js?v=compass52';

const GROUPS = { ga: '가', na: '나', da: '다' };
const num = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const signed = (v) => `${v > 0 ? '+' : ''}${v}`;

// 작년 모집·충원. 대학에 따라 충원 칸에 인원이 아니라 마지막 예비번호를 적으므로 둘을 섞지 않는다.
export function admits(row) {
  if (!row) return null;
  const note = String(row.note || '');
  const included = /모집인원은 수시 이월 포함/.test(note);
  const carry = num(row.carryover) ?? num(note.match(/수시 이월(?:인원)? (\d+)/)?.[1]);
  const final = num(row.final_quota) ?? num(note.match(/최종 모집 (\d+)명/)?.[1]) ?? (included ? num(row.quota) : null);
  const planned = included ? null : num(row.quota);
  const label = note.match(/충원 칸 = ([^(;]*)/)?.[1] || '';
  return { final, planned, carry, extra: num(row.extra_admits), extraKind: /순위|예비/.test(label) ? 'rank' : 'count' };
}

export function admitsText(row) {
  const a = admits(row);
  if (!a) return '';
  const parts = [];
  if (a.final != null) parts.push(`${a.final}명 모집${a.carry ? `(수시 이월 ${a.carry}명 포함)` : ''}`);
  else if (a.planned != null) parts.push(`${a.planned}명 모집`);
  if (a.extra != null) {
    if (a.extraKind === 'rank') parts.push(a.extra ? `예비 ${a.extra}번까지 합격` : '추가합격 없음');
    else parts.push(a.extra ? `추가합격 ${a.extra}명` : '추가합격 없음');
  }
  return parts.length ? `작년 ${parts.join(', ')}` : '';
}

// 올해와 작년 모집군이 다르면 지원자 층이 달라지므로 알린다.
export function groupChange(group, row) {
  const last = GROUPS[row?.csat_group];
  return last && group && last !== group ? `모집군이 작년 ${last}군에서 올해 ${group}군으로 바뀌었어요` : '';
}

// 두 해 합격선. 백분위끼리만 차이를 내고, 환산점수는 해마다 만점 분포가 달라 숫자만 나란히 둔다.
export function cutTrend(now, before) {
  if (!now || !before || now.broad || before.broad) return null;
  const years = [before.result_year, now.result_year];
  const a = publishedPercentile(before); const b = publishedPercentile(now);
  if (a && b && a.kind === b.kind) return { type: 'percentile', years, kind: b.kind, from: a.value, to: b.value, change: Math.round((b.value - a.value) * 10) / 10 };
  const x = num(before.final_cut_70); const y = num(now.final_cut_70);
  if (x != null && y != null && now.score_basis && now.score_basis === before.score_basis) return { type: 'score', years, kind: '70% 컷', from: x, to: y, change: null };
  return null;
}

export function trendText(trend) {
  if (!trend) return '두 해를 견줄 수 있는 합격선 자료가 없어요';
  const [from, to] = trend.years;
  if (trend.type === 'percentile') return `백분위 ${trend.kind} ${from}학년도 ${trend.from} → ${to}학년도 ${trend.to} (${trend.change ? signed(trend.change) : '변화 없음'})`;
  return `환산점수 ${trend.kind} ${from}학년도 ${trend.from} → ${to}학년도 ${trend.to} (시험이 달라 차이는 참고만 하세요)`;
}
