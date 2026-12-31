// 2027 정시 최종 모집인원(수시 이월 반영). 대학 공고에 적힌 숫자만 옮긴다. 요강의 이월 전 인원(compass-rules-2027.js)은 그대로 둔다.
// asOf: 공고에 적힌 기준 시각. mayChange: 공고가 '추후 변동될 수 있음'이라고 밝힌 경우.
import { COMPASS_UNITS_2027 } from './compass-rules-2027.js?v=compass73';

export const FINAL_2027 = {
  원광대학교: {
    asOf: '12월 30일 오전 11시 20분', mayChange: true,
    source: { title: '2027학년도 원광대학교 정시 모집인원(수시 이월인원 포함)', url: 'https://ipsi.wku.ac.kr/detail.do?menuurl=wvOt10B5et6zMa%2FM59G%2BxQ%3D%3D&ord=1&board_seq=24091&pageNo=1&categoryid=6' },
    // 수능위주 일반전형 [모집단위, 군, 최종 인원, 요강에 없던 학과의 계산 방식]. 새 학과는 요강 인쇄 28쪽 '그 외 학과'로 계산한다.
    units: [
      ['간호학과', '가', 42], ['디자인융합계열', '가', 8], ['체육교육과', '가', 9], ['자율전공학부', '가', 3, 'general'],
      ['의예과', '나', 10], ['응급구조학과', '나', 3], ['치의예과(자연)', '나', 9], ['치의예과(인문)', '나', 4], ['한의예과(자연)', '나', 7], ['한의예과(인문)', '나', 2],
      ['약학과', '나', 4], ['한약학과', '나', 4], ['작업치료학과', '나', 5], ['물리치료학과', '나', 15], ['방사선학과', '나', 9], ['경찰·공공행정계열', '나', 11], ['소방행정·방재계열', '나', 7],
      ['원불교학과', '나', 10, 'general'], ['의생명공학계열', '나', 19, 'general'], ['치위생학과', '나', 4, 'general'], ['안경광학과', '나', 1, 'general'], ['언어재활학과', '나', 1, 'general'],
      ['식품영양학과', '나', 1, 'general'], ['뷰티디자인학과', '나', 1, 'general'], ['공학2계열', '나', 10, 'general'], ['AI공학계열', '나', 47, 'general'], ['경제금융·회계세무계열', '나', 3, 'general'],
      ['창의문화융합계열', '나', 11, 'general'], ['국어교육과', '나', 1, 'general'], ['영어교육과', '나', 1, 'general'], ['일어교육과', '나', 1, 'general'], ['한문교육과', '나', 2, 'general'], ['역사교육과', '나', 1, 'general'],
      ['유아교육과', '나', 4, 'general'], ['중등특수교육과', '나', 2, 'general'], ['가정교육과', '나', 2, 'general'], ['수학교육과', '나', 3, 'general'],
      ['건축학과(5년제)', '다', 5], ['그린바이오계열', '다', 13, 'general'], ['스마트농업계열', '다', 25, 'general'], ['푸드테크계열', '다', 26, 'general'], ['치기공학과', '다', 2, 'general'],
      ['사회복지학과', '다', 1, 'general'], ['의료상담학과', '다', 8, 'general'], ['공학1계열', '다', 35, 'general'],
    ],
  },
  예수대학교: {
    asOf: '12월 30일 오후 10시', mayChange: true,
    source: { title: '2027학년도 신입학 정시(다군) 모집인원 안내(수시 이월인원 포함)', url: 'https://jesus.ac.kr/enter/?menu=190&mode=view&no=702' },
    units: [['간호학부', '다', 17]],
  },
};

// 요강 목록에 최종 인원을 얹는다. 공고에 없는 학과는 건드리지 않고, 짝이 안 맞으면 바로 알린다.
export function withFinal(units, finals = FINAL_2027) {
  const out = { ...units };
  for (const [name, { asOf, mayChange, units: list }] of Object.entries(finals)) {
    const next = units[name].map((u) => ({ ...u }));
    for (const [unit, group, quota, track] of list) {
      const now = next.find((u) => u.unit === unit && u.group === group); const mark = { quota, final: { asOf, mayChange: !!mayChange } };
      if (!!now === !!track) throw new Error(`최종 인원의 학과를 확인하세요: ${name} ${unit}`);
      if (now) { Object.assign(now, mark, now.quota == null ? {} : { planned: now.quota }); delete now.carry; } else next.push({ unit, group, track, ...mark });
    }
    out[name] = next;
  }
  return out;
}
export const UNITS_2027 = withFinal(COMPASS_UNITS_2027);

/** 짧게: 42명(이월 포함) */
export const quotaShort = (u) => (u?.quota ? `${u.quota}명${u.final ? '(이월 포함)' : ''}` : '');
/** 자세히: 올해 42명 모집 (수시 이월 포함, 이월 전 30명). 12월 30일 … 공고 기준이고 바뀔 수 있어요 */
export const quotaFull = (u) => (!u?.quota ? '' : !u.final ? `올해 ${u.quota}명 모집 (수시 이월 전)`
  : `올해 ${u.quota}명 모집 (수시 이월 포함${u.planned && u.planned !== u.quota ? `, 이월 전 ${u.planned}명` : ''}). ${u.final.asOf} 공고 기준${u.final.mayChange ? '이고 바뀔 수 있어요' : '이에요'}`);
