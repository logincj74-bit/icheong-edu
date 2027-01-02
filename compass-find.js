// 점수로 대학 찾기 (순수 함수, 네트워크 접근 없음). 게시(원문 대조 완료)한 작년 정시 결과만 쓴다.
// 작년 70% 컷 학생과 내 점수를 올해 대학별 계산 방식으로 견주고, 차이를 '백분위 약 몇'으로 통일한다.
// 합격 확률은 만들지 않는다. 비교할 작년 자료가 없으면 차이를 지어내지 않고 따로 센다.
import { calculateCompass } from './compass-engine.js?v=compass98';
import { PERCENTILE_YEAR, publishedPercentile } from './compass-consult.js?v=compass98';
import { LAST_YEAR_RULES } from './compass-rules-2027.js?v=compass98';
import { REFERENCE_BANDS } from './compass-reference.js?v=compass98';

export const REGION_NAMES = ['전북', '광주·전남', '충청', '서울', '경기·인천', '강원', '경상', '제주'];
const REGIONS = {
  전북: ['전북대학교', '원광대학교', '전주대학교', '국립군산대학교', '우석대학교', '전주교육대학교', '예수대학교', '호원대학교'],
  '광주·전남': ['전남대학교', '조선대학교', '국립목포대학교', '국립순천대학교', '동신대학교', '광주교육대학교'],
  충청: ['충남대학교', '충북대학교', '한국기술교육대학교', '고려대학교 세종캠퍼스', '건국대학교 글로컬캠퍼스', '건양대학교', '순천향대학교', '을지대학교', '대전대학교', '세명대학교', '공주교육대학교', '청주교육대학교', '한국교원대학교'],
  '경기·인천': ['가천대학교', '경기대학교', '가톨릭대학교', '아주대학교', '단국대학교', '인하대학교', '한국항공대학교', '차의과학대학교', '한양대학교 ERICA캠퍼스', '경인교육대학교'],
  강원: ['강원대학교', '연세대학교 미래캠퍼스', '가톨릭관동대학교', '한림대학교', '상지대학교', '춘천교육대학교'],
  경상: ['경상국립대학교', '부산대학교', '경북대학교', '동국대학교(WISE)', '경성대학교', '계명대학교', '고신대학교', '대구가톨릭대학교', '동아대학교', '영남대학교', '울산대학교', '인제대학교', '대구한의대학교', '동의대학교', '대구교육대학교', '진주교육대학교'],
  제주: ['제주대학교'],
};
// 작년 결과가 환산점수뿐인 대학 가운데 2026·2027 모집요강을 나란히 읽어 계산 방식이 같음을 확인한 곳.
const SAME_METHOD = ['전북대학교', '원광대학교', '국립군산대학교', '충남대학교', '충북대학교', '전남대학교', '가천대학교', '건국대학교', '건국대학교 글로컬캠퍼스', '세종대학교', '서강대학교'];
// 같은 대학이라도 방식이 바뀐 학과: 충남대 식품영양학과는 2027에 과탐 10% 가산이 새로 생겼다.
const METHOD_CHANGED = { 충남대학교: /식품영양/ };
// 전주대는 '최종등록자 수능 백분위'를 어떻게 셈했는지 밝히지 않아 미확인으로 둔다.
// 예수대는 작년에도 1,000점 만점이지만 작년 산출식을 확인하지 못해 미확인으로 둔다. 인제대도 작년 산출식과 탐구 백분위가 없어 미확인이다.
// 작년과 올해 산식이 같고 과목별 합격선은 발표하지 않는 교대의 수능 만점. 총점 도표에 쓴다.
// 춘천교대: 2026 정시요강 10쪽, 서울교대: 2026 정시요강 13~15쪽을 올해 요강과 대조했다.
const SAME_TOTAL = { 춘천교육대학교: 600, 서울교육대학교: 800 };
const RAW_SCORE = [...SAME_METHOD, ...Object.keys(SAME_TOTAL), '전주교육대학교', '청주교육대학교', '전주대학교', '예수대학교', '인제대학교', '상지대학교', '국립목포대학교', '대전대학교'];
// 과목별 컷으로 다시 계산한 점수가 발표 총점과 크게 다르면 원문의 과목 값이 잘못 적힌 것으로 보고, 발표 총점으로 참고만 견준다.
const TOTAL_IF_ODD = ['상지대학교'];
// 전국 최고점으로 나누는 대학(인하·서울과기·숙명 등)은 해마다 분모가 달라 이 목록에 넣지 않는다.
// 과목별 컷을 올해 방식으로 다시 계산하면 발표한 환산점수가 거의 그대로 나온 대학. 크게 어긋나는 학과만 미확인으로 돌린다.
const SAME_SCALE = ['상명대학교', '경기대학교', '강원대학교', '성신여자대학교', '제주대학교', '경북대학교', '단국대학교', '동덕여자대학교', '명지대학교', '한국기술교육대학교'];
const SPECIAL = /^학생부위주|농\s*[·.]?\s*어촌|기초생활|기회|특성화|저소득|재직|장애|배려|보훈|한마음|이웃|정원\s*외|서해|만학|지역(?!균형)|고른|국가|단원고|성신특별|실기/;
const PRACTICAL = /미술|음악|체육|무용|디자인|회화|조소|조각|조형|공예|연극|영화|연기|성악|피아노|건반|관현악|작곡|기악|국악|스포츠|뷰티|모델|연희|애니|만화|사진|실용|도예|패션|뮤지컬|예술|Fine Arts|동양화|서양화|판화|영상/;
const CAMPUS = /세종|ERICA|미래|글로컬|글로벌|국제|상주|천안|춘천|강릉|삼척|도계|원주|여수|다빈치/;
const METHOD = /교과우수|지역균형|지역인재|일반전형\s*[ⅠⅡ\d]|교차/;
const INQUIRY = { 사탐: 'social', 과탐: 'science', 직탐: 'vocational' };
const round1 = (v) => Math.round(v * 10) / 10;

export function regionOf(university, unit = '') {
  if (/\((천안|세종)/.test(unit)) return '충청';
  return Object.keys(REGIONS).find((r) => REGIONS[r].includes(university)) || '서울';
}

const strip = (name) => String(name || '').replace(/\([^)]*\)|\[[^\]]*\]/g, '').replace(/[\s·・,ㆍ/-]/g, '').replace(/통합선발$/, '');
const stem = (name) => strip(name).replace(/(학과|학부|전공|과|부)$/, '');
// 괄호 안까지 살린 이름. '간호학과(인문)'과 '간호학과(자연)'을 서로 다른 학과로 본다. 캠퍼스·전형 표기만 뺀다.
const exact = (name) => String(name || '').replace(/\((?:교과우수전형|지역균형)\)/g, '')
  .replace(/\(([^)]*)\)/g, (all, inner) => (campusOf(inner) && !/(전공|계열|학과)/.test(inner) ? '' : all))
  .replace(/[\s·・‧ᆞㆍ.,/()[\]-]/g, '').replace(/전공$/, '');
const parent = /^\S*(?:대학|대학원|학부) (?=\S)/;
// 이름은 달라도 같은 모집단위: 단과대학에 학과가 하나뿐이거나 과정 이름만 다르다.
const ALIAS = {
  고려대학교: { 경영학과: '경영대학', 간호학과: '간호대학', 의학과: ['의예과', '의과대학'] },
  서울대학교: { 의학과: '의예과' },
  전남대학교: { 치의학전문대학원학석사통합과정: '치의학과' },
  // 2027학년도 학과 개편 안내에서 '명칭 변경'을 확인한 짝(2027-01-02, PR #397 대조)
  전북대학교: { 사회과교육계열: '사회과교육학부' },
  국립군산대학교: { AI융합계열: '컴퓨터소프트웨어특성화대학' },
  원광대학교: { AI공학계열: '공학3계열' },
  전주대학교: { 첨단신소재공학과: '신소재화학공학과' },
  강원대학교: { 바이오시스템공학과: '스마트팜융합바이오시스템공학과' },
  경상국립대학교: { 에너지시스템공학과: '에너지공학과', '해양식품공학·수산생명의학부(해양식품공학전공/수산생명의학전공)': '해양식품생명의학부' },
  부산대학교: { 'AI컴퓨터공학부 컴퓨터공학전공': '정보의생명공학대학 정보컴퓨터공학부(컴퓨터공학전공)', 'AI컴퓨터공학부 인공지능전공': '정보의생명공학대학 정보컴퓨터공학부(인공지능전공)', 'AI컴퓨터공학부 인터랙티브컴퓨팅전공': '정보의생명공학대학 정보컴퓨터공학부(디자인테크놀로지전공)', 'AX융합학부(스마트시티전공)': '공과대학 스마트시티전공' },
  가천대학교: { 정보보호학과: '스마트보안학과' },
  아주대학교: { 첨단스마트산업공학과: '산업공학과', AI컴퓨터공학부: '소프트웨어학과' },
  건국대학교: { 환경생태과학부: '환경보건·산림조경학부', 생명과학과: '생명과학특성학과' },
  // 아래는 2027 정시 모집요강의 학과 개편·명칭 변경 안내에 적힌 짝이다.
  인하대학교: { '화공에너지공학부(화학공학전공)': '화학공학과', '화공에너지공학부(이차전지공학전공)': '이차전지융합학과', '경영학부(경영학과)': '경영학과', '경영학부(파이낸스경영학과)': '파이낸스경영학과' },
  광운대학교: { '반도체시스템공학부반도체시스템공학전공': '반도체시스템공학부', 영어영문학과: '영어산업학과' },
  서울과학기술대학교: {
    ICT융합공학과: '스마트ICT융합공학과', 미래에너지학과: '미래에너지융합학과', '산업공학부(산업정보시스템전공)자연': '산업공학과 산업정보시스템전공(자연)', '산업공학부(ITM전공)자연': '산업공학과 ITM전공(자연)',
    '경영학과(글로벌테크노경영전공)인문': '경영학과(글로벌테크노경영전공)_인문',
  },
  성균관대학교: { 컴퓨터공학과: '소프트웨어학과', 전자전기정보공학부: '전자전기공학부', 글로벌AI융합학부: '글로벌융합학부' },
  가톨릭관동대학교: { '의학과(의예과)': '의학과' },
  차의과학대학교: { 약학과: '약학대학' },
  // 아래 둘은 같은 모집단위를 다르게 적은 것이다(통합선발 인문계열·자연계열, 괄호 표기).
  이화여자대학교: { '계열별 통합선발(인문)': '인문계열', '계열별 통합선발(자연)': '자연계열' },
  중앙대학교: { '경영학부 글로벌금융': '경영학부(글로벌금융)', '국어국문학부 국어국문학': '국어국문학부', '[전공개방모집]창의ICT공과대학': '[전공개방모집]' },
  전주교육대학교: { 초등교육과: '전체 모집단위(전형 합계)' }, // 학과가 하나뿐이라 전형 합계가 곧 이 학과다
  '동국대학교(WISE)': { 자동차소재부품공학과: '자동차소재부품공학전공', 글로벌무역학과: '항공서비스무역학과', '한의예과(유형Ⅰ)': '한의예과(자연)', '한의예과(유형Ⅱ)': '한의예과(인문)' },
};
const campusOf = (text) => (String(text || '').match(CAMPUS) || [''])[0];

// 작년에는 계열로 묶어 뽑은 학과. 2026 정시 모집요강 5쪽 '계열(유형2) 선발 안내'의 선택 가능 전공 그대로다.
const BROAD = {
  세종대학교: {
    인문사회계열: ['국어국문학과', '국제학부', '역사학과', '교육학과', '행정학과', '미디어커뮤니케이션학과', '법학과'],
    경상호텔관광계열: ['경영학부', '경제학과', '호텔관광외식경영학부'],
    자연생명계열: ['수학통계학과', '물리천문학과', '화학과', '생명시스템학부'],
    IT계열: ['AI융합전자공학과', '반도체시스템공학과', '컴퓨터공학과', '정보보호학과'],
    첨단융합계열: ['인공지능데이터사이언스학과', 'AI로봇학과', '지능정보융합학과', '콘텐츠소프트웨어학과'],
    공과계열: ['건축공학과', '건축학과', '건설환경공학과', '환경융합공학과', '에너지자원공학과', '기계공학과', '나노신소재공학과', '양자원자력공학과', '우주항공시스템공학부 우주항공공학전공'],
  },
  // 아래는 2027 요강의 개편 표에 '분리'로 적힌 학과다. 작년에는 한 모집단위였다.
  전남대학교: {
    '공학계열': ['전기전자컴퓨터공학계열(전자통신공학과, 전기및반도체공학과, 컴퓨터공학과) (여수)', '기계공학계열(기계설계공학과, 기계시스템공학과, 메카트로닉스공학과, 냉동공조공학과) (여수)', '기계설계공학과 (여수)', '기계시스템공학과 (여수)', '메카트로닉스공학과 (여수)', '냉동공조공학과 (여수)', '화공환경공학계열(환경시스템공학과, 융합생명공학과, 화공생명공학과) (여수)', '환경시스템공학과 (여수)', '융합생명공학과 (여수)', '화공생명공학과 (여수)'],
    '해양수산광역': ['해양수산자율전공계열(양식생물학과, 해양생산관리학과, 해양융합과학과, 해양바이오식품학과, 해양경찰학과) (여수)', '양식생물학과 (여수)', '해양생산관리학과 (여수)', '해양융합과학과 (여수)', '해양바이오식품학과 (여수)', '해양경찰학과 (여수)'],
  },
  충남대학교: {
    농생명융합학부: ['농업경제학과', '식물자원학과', '원예학과', '산림환경자원학과', '환경소재공학과', '동물자원생명과학과', '동물바이오시스템과학과', '응용생물학과', '생물환경화학과', '식품공학과', '지역환경토목학과', '스마트농업시스템기계공학과'],
    인문사회융합학부: ['인문대학 자율전공', '사회과학대학 자율전공', '경상대학 자율전공', '지식융합학부 자율전공'],
    자연과학융합학부: ['자연과학대학 자율전공', '생활과학대학 자율전공', '생명시스템과학대학 자율전공'],
    공학융합학부: ['공과대학 자율전공'],
  },
  국립군산대학교: { 법행정경찰학부: ['법경찰학과', '행정학과'], 첨단에너지대학: ['이차전지·에너지학과', '스마트오션모빌리티공학과', '스마트시티학과', '바이오헬스학과'] },
  전주대학교: { 반려동물산업학부: ['동물보건학과', '펫산업학과'] },
  부산대학교: { '정보의생명공학대학 의생명융합공학부': ['바이오메디컬공학과', '데이터사이언스학부'], '공과대학 첨단IT자율전공': ['AI컴퓨팅자율전공'] },
  건국대학교: { '동물자원·식품과학·유통학부': ['식품융합학부', '동물자원과학과'] },
  연세대학교: { 첨단컴퓨팅학부: ['컴퓨터과학과', '인공지능학과', '인공지능시스템학과'] },
  서울과학기술대학교: { ST자유전공학부: ['ST자유전공학부 자연'] },
};
// 작년의 여러 모집단위가 하나로 합쳐진 곳. 너무 후하게 나오지 않게 그중 합격선이 가장 높은 곳과 견주고 '참고만'으로 적는다.
const JOINED = {
  전남대학교: { '에너지공학계열(에너지자원공학과, 토목공학과, 신소재공학부, 화학공학부, 전기공학과, 에너지공학부)': ['에너지자원공학과', '토목공학과', '신소재공학부', '화학공학부', '전기공학과'] },
  충남대학교: { '농업생명과학대학 자율전공': ['자연과학융합학부', '농생명융합학부'] },
  경상국립대학교: { '영어영문학부(영어영문학전공/영어전공)': ['영어영문학부 영어영문학전공', '영어영문학부 영어전공'], 'AI컴퓨터공학부(컴퓨터공학전공/인공지능전공)': ['컴퓨터공학부', '소프트웨어공학과', 'AI정보공학과'] },
  부산대학교: { 'X-모빌리티융합학부': ['공과대학 첨단IT자율전공', '공과대학 첨단모빌리티자율전공'] },
  아주대학교: { 첨단에코에너지공학과: ['환경안전공학과', '응용화학과'] },
  숭실대학교: { 지능전자공학부: ['전자정보공학부(전자공학)', '전자정보공학부(IT융합)'] },
  건국대학교: { 생명공학부: ['시스템생명공학과', '융합생명공학과'] },
};
// 괄호 속 구분(인문/자연, 서울/수원 등)이 서로 다르면 같은 학과가 아니다.
const SPLIT = /인문|자연|이공|예체능|서울|수원|야간|\(야\)/g;
const splitOf = (name) => [...new Set((String(name).match(/[([][^)\]]*[)\]]/g) || []).join(' ').match(SPLIT) || [])].sort().join();
const clash = (a, b) => { const x = splitOf(a); const y = splitOf(b); return Boolean(x && y && x !== y); };

function choose(rows, unit) {
  let hit = rows;
  // 상지대 한의예과는 결과에 학과가 아니라 전형 이름으로 A·B형을 적는다.
  const form = unit.unit.match(/\(([AB])형\)$/)?.[1];
  if (form) hit = hit.filter((r) => r.unit.includes(`${form}형`) || new RegExp(`한의대\\s*${form}`).test(r.program_name));
  const group = hit.filter((r) => ({ ga: '가', na: '나', da: '다' })[r.csat_group] === unit.group);
  if (group.length) hit = group;
  // 같은 이름이 여러 줄이면 '일반' 전형 하나만 남을 때만 쓴다.
  if (hit.length > 1) { const plain = hit.filter((r) => /일반/.test(r.program_name)); if (plain.length) hit = plain; }
  if (hit.length > 1) { const open = hit.filter((r) => !/지역(인재|의료|의사)/.test(r.program_name)); if (open.length) hit = open; }
  if (hit.length > 1) { const first = hit.filter((r) => /일반전형1/.test(r.program_name)); if (first.length) hit = first; }
  return hit.length === 1 ? hit[0] : null;
}

// 70% 컷 대신 최종 입학자의 80% 컷만 발표한 대학(전주교대)의 환산점수.
export function cut80(row) {
  if (row?.final_cut_70 != null || !/^수능 환산점수 80% cut/.test(row?.score_basis || '')) return null;
  const m = String(row.note || '').match(/수능 환산점수 80% cut\(최종 입학자\) (\d+(?:\.\d+)?)/);
  return m ? Number(m[1]) : null;
}

// 같은 대학·캠퍼스·학과의 작년 일반전형 결과 한 줄. 이름이 애매하면 붙이지 않는다.
// needCut: false면 합격선이 없는 결과(모집·충원 인원만 발표)도 찾는다.
// 70% 컷 없이 최종등록자의 평균과 최저만 발표한 대학(춘천교대)의 환산점수.
export function meanCut(row) {
  if (!row || row.final_cut_70 != null) return null;
  // 합격자가 3명 이하라 컷 없이 평균만 발표한 학과(충북대·경상국립대)
  const only = (/^수능 환산점수 평균\(/.test(row.score_basis || '') && String(row.note || '').match(/수능 환산점수\(최종등록자\) 평균 (\d+(?:\.\d+)?)/))
    || (row.university === '경상국립대학교' && String(row.note || '').match(/원문 지표: 수능 환산점수 평균 (\d+(?:\.\d+)?)/));
  if (only) return { mean: Number(only[1]), few: true };
  if (!/^수능 환산점수 평균·최저/.test(row.score_basis || '')) return null;
  const m = String(row.note || '').match(/수능 환산점수\(최종등록자\) 평균 (\d+(?:\.\d+)?) · 최저 (\d+(?:\.\d+)?)/);
  return m ? { mean: Number(m[1]), lowest: Number(m[2]) } : null;
}
export function lastYearRow(rows, university, unit, year = PERCENTILE_YEAR, needCut = true) {
  if (unit.unit === '언더우드학부(생명과학공학)') return null; // 작년 발표는 '언더우드학부'뿐이라 어느 전공인지 알 수 없다
  const [school, campusName] = university.split(' ');
  const home = /국제|글로벌|다빈치/;
  const campus = campusOf(campusName) || campusOf((unit.unit.match(/\([^)]*\)/g) || []).join(' '));
  const method = unit.unit.match(METHOD)?.[0].replace(/\s/g, '');
  const usable = rows.filter((r) => r.state === 'published' && r.round === 'jeongsi' && r.result_year === year && r.university === school
    && !SPECIAL.test(r.program_name) && !/지역인재/.test(r.unit)
    && (campusOf(r.campus) === campus || (!campus && school === '경북대학교' && campusOf(r.campus) === '상주') || (!campus && (home.test(campusOf(r.campus)) || (school === '강원대학교' && campusOf(r.campus) === '춘천'))) || (campus && !r.campus && new RegExp(campus).test(r.unit)))
    && (method ? String(r.program_name).replace(/\s/g, '').includes(method) : !/교과우수|지역균형/.test(r.program_name))
    && (!needCut || r.final_cut_70 != null || cut80(r) != null || meanCut(r) || publishedPercentile(r) || areaCuts(r)));
  const own = exact(unit.unit);
  const tail = exact(unit.unit.replace(parent, ''));
  const named = [Object.entries(ALIAS[school] || {}).find(([name]) => exact(name) === own)?.[1] || []].flat(); const alias = named.map(exact);
  const picks = [
    (r) => named.includes(r.unit), // 적어 둔 이름 그대로가 먼저다('글로벌금융'을 캠퍼스 표기로 지우면 경영학부와 섞인다)
    (r) => (alias.length ? alias.includes(exact(r.unit)) : exact(r.unit) === own),
    (r) => exact(r.unit.replace(parent, '')) === own,
    (r) => tail !== own && tail.length >= 3 && exact(r.unit) === tail,
  ];
  for (const pick of picks) {
    const row = choose(usable.filter(pick), unit);
    if (row) return row;
  }
  for (const key of [strip, stem]) {
    const wanted = key(unit.unit);
    const last = (name) => key(String(name).replace(/\([^)]*\)/g, '').trim().split(/\s+/).pop());
    const pool = usable.filter((r) => !clash(r.unit, unit.unit));
    let hit = pool.filter((r) => key(r.unit) === wanted);
    if (!hit.length) hit = pool.filter((r) => /대학 /.test(r.unit) && last(r.unit) === wanted);
    if (!hit.length && /학부 /.test(unit.unit) && last(unit.unit).length >= 4) hit = pool.filter((r) => key(r.unit) === last(unit.unit));
    if (!hit.length) continue;
    return choose(hit, unit);
  }
  if (year !== PERCENTILE_YEAR) return null; // 계열 구성은 작년 요강에서만 확인했다
  const broad = Object.entries(BROAD[school] || {}).find(([, list]) => list.includes(unit.unit))?.[0];
  const row = broad && choose(usable.filter((r) => r.unit === broad), { ...unit, group: '' });
  if (row) return { ...row, broad };
  const parts = JOINED[school]?.[unit.unit] || [];
  // 하나라도 합격선이 없으면 어느 쪽이 높은지 알 수 없어 견주지 않는다.
  const before = parts.map((name) => choose(usable.filter((r) => exact(r.unit) === exact(name)), { ...unit, group: '' }));
  if (!parts.length || before.some((r) => r?.final_cut_70 == null)) return null;
  const top = before.reduce((a, b) => (Number(b.final_cut_70) > Number(a.final_cut_70) ? b : a));
  return { ...top, broad: top.unit, joined: parts };
}

// 2026 정시 합격선을 공개하지 않은 대학. 2025학년도(재작년) 결과와 견주고 '참고만'으로 적는다.
export const OLDER_CUT = ['서울교육대학교', '대구교육대학교', '춘천교육대학교'];

// 국어·수학만 70% 컷이 있고 탐구는 과목 종류별로 흩어져 합격선을 알 수 없는 대학
function partCuts(row) {
  const text = String(row?.note || '').match(/백분위 70% (국어 [^;]*)/)?.[1]; if (!text) return null;
  const read = (name) => Number(text.match(new RegExp(`${name} ([\\d.]+)`))?.[1]) || null;
  const korean = read('국어'); const math = read('수학');
  return korean > 1 && math > 1 ? { korean, math, inquiry: null, english: read('영어등급') } : null;
}

// 공개된 70% 컷의 과목별 백분위·등급. 대학 자료마다 적는 방법이 셋이다.
export function areaCuts(row) {
  const note = String(row?.note || '');
  let m = note.match(/70% 학생 ([\d.]+)\/([\d.]+)\/(사|과)([\d.]+)\/(사|과)([\d.]+)\/(\d)\/(\d)/);
  if (m) return { korean: +m[1], math: +m[2], inquiry: [[INQUIRY[`${m[3]}탐`], +m[4]], [INQUIRY[`${m[5]}탐`], +m[6]]], english: +m[7], history: +m[8] };
  m = note.match(/백분위 70% cut 국어 ([\d.]+).*?백분위 70% cut 수학 ([\d.]+).*?백분위 70% cut 탐구\(평균\) ([\d.]+)/);
  if (m) return { korean: +m[1], math: +m[2], inquiry: [[null, +m[3]], [null, +m[3]]], english: Math.round(+note.match(/영어 평균등급 ([\d.]+)/)?.[1]) || null, history: null };
  const text = note.match(/백분위 70% (국어 [^;]*)/)?.[1];
  if (!text) return null;
  const read = (name) => { const v = text.match(new RegExp(`${name} ([\\d.]+)`)); return v ? Number(v[1]) : null; };
  // 탐구1이 사탐·과탐으로 나뉘어 있으면(학과 전체 컷) 순서마다 첫 값만 쓴다.
  const inquiry = [];
  // 2025학년도 자료에는 탐구 종류가 없다. 재작년과 견줄 때만 쓴다.
  // 대구교대는 2026 입학처 발표에도 탐구 종류를 적지 않았고, 사탐·과탐을 똑같이 계산해 종류가 없어도 된다.
  if (row.older || row.university === '대구교육대학교') for (const [, n, value] of text.matchAll(/탐구(\d) ([\d.]+)/g)) inquiry[n - 1] = [null, Number(value)];
  for (const [, n, type, value] of text.matchAll(/탐구(\d) (사탐|과탐|직탐) ([\d.]+)/g)) if (!inquiry[n - 1]) inquiry[n - 1] = [INQUIRY[type], Number(value)];
  const list = inquiry.filter(Boolean);
  if (list.length === 1) list.push(list[0]);
  const korean = read('국어'); const math = read('수학');
  if (!(korean > 1) || !(math > 1) || list.length < 2) return null;
  return { korean, math, inquiry: list, english: read('영어등급'), history: read('한국사등급') };
}

// 정규분포에서 백분위에 해당하는 위치. 백분위만 공개된 컷을 표준점수 산식에 넣을 때 쓴다.
function spot(percentile) {
  const p = Math.min(99.7, Math.max(0.3, percentile)) / 100;
  let low = -4; let high = 4;
  for (let i = 0; i < 40; i++) {
    const z = (low + high) / 2;
    const t = 1 / (1 + 0.2316419 * Math.abs(z));
    const tail = (Math.exp((-z * z) / 2) / 2.506628) * t * (0.319381530 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
    if ((z > 0 ? 1 - tail : tail) < p) low = z; else high = z;
  }
  return (low + high) / 2;
}
function moved(x, percentile, spread) {
  const p = Math.min(100, Math.max(0, Math.round(percentile)));
  const standard = x.standard + spread * (spot(p) - spot(x.percentile));
  return { ...x, percentile: p, standard: Math.max(0, x.maxStandard > 0 ? Math.min(x.maxStandard, standard) : standard) };
}
// top: 그해 국어·수학 전국 최고 표준점수. 어림한 표준점수가 이보다 높아져 계산이 막히지 않게 한다.
function cutScores(mine, cut, top) {
  const cap = (x) => (top && x.standard > top ? { ...x, standard: top } : x);
  return {
    ...mine,
    korean: cap(moved(mine.korean, cut.korean, 20)),
    math: cap(moved(mine.math, cut.math, 20)),
    english: { grade: cut.english || mine.english.grade },
    history: { grade: cut.history || mine.history.grade },
    inquiry: cut.inquiry.map(([type, value], i) => ({ ...moved(mine.inquiry[i], value, 10), type: type || mine.inquiry[i].type, subject: '' })),
  };
}

// 국어·수학·탐구 백분위가 모두 1씩 바뀔 때 총점이 바뀌는 정도
function perPercentile(scores, rule, total) {
  const step = 4;
  const down = (x, spread) => moved(x, x.percentile > step ? x.percentile - step : x.percentile + step, spread);
  const next = calculateCompass({ ...scores, korean: down(scores.korean, 20), math: down(scores.math, 20), inquiry: scores.inquiry.map((x) => down(x, 10)) }, rule);
  const change = next.status === 'ok' ? Math.abs(total - next.rawTotal) / step : 0;
  return change > 0 ? change : null;
}

function plainAverage(scores) {
  return (scores.korean.percentile + scores.math.percentile + (scores.inquiry[0].percentile + scores.inquiry[1].percentile) / 2) / 3;
}

// how: area 과목별 백분위 / average 평균 백분위 / same 환산점수(작년과 같은 방식) / old 작년 방식으로 다시 계산 / score 환산점수(방식 미확인) / changed 작년과 계산 방식이 달라 보임
// nextYear: 2028 통합형 수능. 작년 사탐·과탐 컷은 두 과목 평균으로 견주고, 산식이 바뀌었으므로 발표 점수와는 맞춰 보지 않는다.
export function compareUnit(scores, rule, calculation, row, nextYear = false) {
  if (!row || calculation?.status !== 'ok') return null;
  const slope = perPercentile(scores, rule, calculation.rawTotal);
  const area = areaCuts(row);
  if (area && nextYear) { const mean = (area.inquiry[0][1] + area.inquiry[1][1]) / 2; area.inquiry = [[null, mean], [null, mean]]; }
  if (area && slope) {
    const cut = calculateCompass(cutScores(scores, area, rule.topStandard), rule);
    const odd = cut.status === 'ok' && !nextYear && TOTAL_IF_ODD.includes(rule.university) && row.final_cut_70 != null && Math.abs(cut.rawTotal - Number(row.final_cut_70)) / slope > 4;
    if (cut.status === 'ok' && !odd) {
      const gap = !nextYear && SAME_SCALE.includes(rule.university) && row.final_cut_70 != null ? Math.abs(cut.rawTotal - Number(row.final_cut_70)) / slope : 0;
      return { how: gap > 4 ? 'changed' : 'area', diff: round1((calculation.rawTotal - cut.rawTotal) / slope), ...(nextYear ? {} : { points: { mine: calculation.total, cut: cut.total, unit: '점', rough: true }, subjects: area }) };
    }
  }
  const low = cut80(row); const mean = meanCut(row);
  // 재작년 산식은 대조하지 않았으므로 SAME_TOTAL 대학의 재작년 점수는 그대로 견주지 않는다.
  if ((RAW_SCORE.includes(rule.university) || mean?.few) && !(row.older && SAME_TOTAL[rule.university]) && (row.final_cut_70 != null || low != null || mean) && slope) {
    const cut = mean?.mean ?? low ?? Number(row.final_cut_70);
    if (row.score_basis === '최종등록자 수능 백분위') {
      if (!Number.isFinite(calculation.weightedPercentile)) return null;
      return { how: 'score', diff: round1(calculation.weightedPercentile - cut), mine: calculation.weightedPercentile, cut, scale: '백분위' };
    }
    // 방식이 바뀐 대학은 내 점수를 작년 방식으로 계산해 작년 합격선과 견준다.
    const past = LAST_YEAR_RULES[rule.university]?.[rule.track];
    const mine = past ? calculateCompass(scores, past) : calculation;
    const each = past && mine.status === 'ok' ? perPercentile(scores, past, mine.rawTotal) : slope;
    if (mine.status !== 'ok' || !each) return null;
    // 가산점 일부를 넣지 못한 계산(partial)은 같은 방식이어도 참고만 한다.
    const whole = nextYear ? null : SAME_TOTAL[rule.university];
    // 서울교대의 부분 계산은 면접만 뺀 것이고 발표한 점수도 수능 점수라 그대로 견준다.
    const same = whole || (SAME_METHOD.includes(rule.university) && !METHOD_CHANGED[rule.university]?.test(row.unit) && !mine.partial);
    return { how: past ? 'old' : same ? 'same' : 'score', diff: round1((mine.rawTotal - cut) / each), mine: mine.total, cut, ...(past?.full ? { full: past.full, parts: mine.components.map((c) => [c.label, c.points, past.full * c.weight]), subjects: partCuts(row), past: past.note } : {}), ...(whole ? { full: whole, parts: calculation.components.filter((c) => c.weight > 0).map((c) => [c.label, c.points, whole * c.weight]) } : {}), ...(mean ? { kind: '평균', ...(mean.few ? { few: true } : { lowest: mean.lowest }) } : low != null ? { kind: '80% 컷' } : {}) };
  }
  return averageGap(scores, row);
}
function averageGap(scores, row) {
  const found = publishedPercentile(row);
  if (!found) return null;
  const mine = plainAverage(scores);
  return { how: 'average', diff: round1(mine - found.value), mine: round1(mine), cut: found.value, kind: found.kind };
}

export function bandOf(diff) { return REFERENCE_BANDS.find((b) => diff >= b.min).label; }

// 모든 학과를 계산해 구간별로 나눈다. 가까운 순서로 정렬한다.
export function findPlaces(scores, rules, units, rows) {
  const bySchool = Map.groupBy ? Map.groupBy(rows, (r) => r.university) : rows.reduce((m, r) => m.set(r.university, [...(m.get(r.university) || []), r]), new Map());
  const found = []; const noData = []; const held = []; let practical = 0;
  for (const [university, list] of Object.entries(units)) {
    const own = bySchool.get(university.split(' ')[0]) || [];
    const done = new Map();
    for (const unit of list) {
      if (PRACTICAL.test(unit.unit)) { practical += 1; continue; }
      const rule = rules.find((r) => r.university === university && r.track === unit.track);
      if (!done.has(unit.track)) done.set(unit.track, calculateCompass(scores, rule));
      const calculation = done.get(unit.track);
      const item = { university, unit: unit.unit, group: unit.group, quota: unit.quota, ...(unit.final ? { final: unit.final } : {}), ...(unit.carry ? { carry: true } : {}), ...(unit.closed ? { closed: true } : {}), region: regionOf(university, unit.unit), track: unit.track };
      if (calculation.status !== 'ok') { held.push({ ...item, reason: calculation.reasons.join(' ') }); continue; }
      let row = lastYearRow(own, university, unit);
      let compared = compareUnit(scores, rule, calculation, row);
      if (!compared && OLDER_CUT.includes(university)) {
        const before = lastYearRow(own, university, unit, PERCENTILE_YEAR - 1);
        compared = before && compareUnit(scores, rule, calculation, { ...before, older: true });
        if (compared) {
          // 평균 백분위만 발표한 대학(서울교대)은 과목별 합격선이 없어 내 백분위만 도표에 둔다.
          const mean = compared.how === 'average' ? { full: 100, parts: [['국어', scores.korean.percentile, 100], ['수학', scores.math.percentile, 100], ['탐구', (scores.inquiry[0].percentile + scores.inquiry[1].percentile) / 2, 100]] } : {};
          compared = { ...compared, ...mean, older: PERCENTILE_YEAR - 1 }; row = lastYearRow(own, university, unit, PERCENTILE_YEAR, false) || before; }
      }
      if (compared) found.push({ ...item, total: calculation.total, ...compared, row, broad: row.broad, joined: row.joined, band: bandOf(compared.diff) });
      else noData.push({ ...item, total: calculation.total });
    }
  }
  found.sort((a, b) => b.diff - a.diff || a.university.localeCompare(b.university, 'ko'));
  return { found, noData, held, practical };
}

// 2028학년도(통합형 수능) 찾기. 시행계획에 학과별 계열이 없는 대학이 많아 아래 순서로 견준다.
// ① 2028 산식과 작년 과목별 컷이 모두 있으면 다시 계산 ② 작년 평균 백분위와 비교
// ③ 작년 환산점수만 있으면 같은 학과의 2027 산식으로 내 점수를 계산해 비교(how: 'score')
export function findPlacesNext(scores, next, now, rows) {
  const found = []; const noData = []; const held = []; let practical = 0;
  // 통합사회·통합과학은 모두가 함께 보므로, 2027의 과탐·미적분 지원 조건에 걸리면 채운 것으로 보고 다시 계산한다.
  const asNow = { ...scores, math: { ...scores.math, type: 'calculus' }, inquiry: scores.inquiry.map((x) => ({ ...x, type: 'science' })) };
  for (const [university, list] of Object.entries(next.units)) {
    const own = rows.filter((r) => r.university === university.split(' ')[0]);
    for (const unit of list) {
      if (PRACTICAL.test(unit.unit)) { practical += 1; continue; }
      const item = { university, unit: unit.unit, group: unit.group, quota: unit.quota, region: regionOf(university, unit.unit), track: unit.track };
      const row = lastYearRow(own, university, unit);
      if (!row) { noData.push(item); continue; }
      const track = university === '전주대학교' ? (unit.mathRequired ? 'mathRequired' : 'general') : unit.track;
      const rule = track && next.rules.find((r) => r.university === university && r.track === track);
      let compared = null; let reason = '';
      if (rule && (areaCuts(row) || row.score_basis === '최종등록자 수능 백분위')) compared = compareUnit(scores, rule, calculateCompass(scores, rule), row, true);
      if (!compared && row.score_basis !== '최종등록자 수능 백분위') compared = averageGap(scores, row);
      if (!compared && RAW_SCORE.includes(university)) {
        const same = (now.units[university] || []).filter((u) => strip(u.unit) === strip(unit.unit));
        const old = same.length === 1 && now.rules.find((r) => r.university === university && r.track === same[0].track);
        if (old) {
          let used = scores; let calculation = calculateCompass(used, old);
          if (calculation.status !== 'ok') { used = asNow; calculation = calculateCompass(used, old); }
          if (calculation.status === 'ok') compared = compareUnit(used, old, calculation, row);
          if (['same', 'old'].includes(compared?.how)) compared.how = 'score'; // 통합형 수능 점수라 같은 방식이어도 참고만
          else reason = calculation.reasons.join(' ');
        }
      }
      if (compared) found.push({ ...item, ...compared, row, broad: row.broad, joined: row.joined, band: bandOf(compared.diff) });
      else if (reason) held.push({ ...item, reason });
      else noData.push(item);
    }
  }
  found.sort((a, b) => b.diff - a.diff || a.university.localeCompare(b.university, 'ko'));
  return { found, noData, held, practical };
}
