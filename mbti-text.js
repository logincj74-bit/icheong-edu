// MBTI 학습코칭 원문을 화면 구성으로 바꾼다(순수 함수). 원문 글자는 바꾸지 않고 표·소제목 기호만 해석한다.
export const TYPES = ['ISTJ', 'ISFJ', 'ESTJ', 'ESFJ', 'ISTP', 'ISFP', 'ESTP', 'ESFP', 'INFJ', 'INFP', 'ENFJ', 'ENFP', 'INTJ', 'INTP', 'ENTJ', 'ENTP'];
export const TEMPERAMENTS = ['SJ', 'SP', 'NF', 'NT'];
export const temperamentOf = (type) => (!TYPES.includes(type) ? '' : type[1] === 'S' ? `S${type[3]}` : `N${type[2]}`);

// 주제 → 자료 종류와 보여 줄 항목 번호. 원문에 있는 항목만 쓴다(12번은 원장 상담 가이드라 회원 화면에 내지 않는다).
export const TOPICS = [
  { id: 'type', label: '전체 보기', kind: 'type', mine: true },
  { id: 'subjects', label: '과목별 공부법', kind: 'type', mine: true, ids: ['5', '6', '7', '8', '9'] },
  { id: 'plan', label: '공부 계획', kind: 'type', mine: true, ids: ['4'] },
  { id: 'student', label: '학생에게', kind: 'type', mine: true, ids: ['10'] },
  { id: 'child', label: '부모님께', kind: 'type', mine: true, ids: ['11'] },
  { id: 'group', label: '기질별 학습성향', kind: 'group' },
  { id: 'parent', label: '부모 기질별 지도법', kind: 'parent' },
  { id: 'introduction', label: 'MBTI 학습법 소개', kind: 'introduction' },
];

// 원고를 옮길 때 폭에 맞춰 끊긴 줄을 잇는다. 글자는 빼거나 더하지 않고, 줄바꿈을 붙이거나 한 칸 띄우기만 한다.
const TOKEN = '[0-9A-Za-z가-힣Ⅰ-Ⅻ]+';
const lastWord = (text) => text.match(new RegExp(`${TOKEN}$`))?.[0] || '';
const firstWord = (text) => text.match(new RegExp(`^${TOKEN}`))?.[0] || '';
const HANGUL = /[가-힣]/;
// 혼자 쓰는 한 글자 낱말. 여기에 없는 한 글자로 줄이 끝나면 낱말이 잘린 것으로 본다.
const ALONE = new Set('수것때더잘못안한두세네그이저및등할될볼본새각후전중내나너왜꼭또글말시법답뜻점양매주일년월분권번개회큰곧즉단총약첫쉬운든듯만뒤앞옆위속밖안몸힘일을를은는의로에와과도'.split(''));
// 앞말에 붙여 쓰는 꼬리. 줄이 이것으로 시작하면 잘린 것으로 본다.
const TAIL = new Set(['다', '요', '니다', '습니다', '합니다', '됩니다', '도', '는', '은', '을', '를', '의', '에', '로', '으로', '지', '고', '며', '면', '게', '어', '아', '서', '에서', '하고', '하며', '하는', '하여', '되는', '집니다', '입니다', '적으로', '적인']);
export function vocabulary(sections) {
  return new Set(sections.map((s) => String(s?.body || '')).join('\n').split(/[^0-9A-Za-z가-힣Ⅰ-Ⅻ]+/).filter(Boolean));
}
/** 두 줄 사이에 넣을 글자: '' 붙임, ' ' 띄움 */
export function seam(before, after, words) {
  const a = lastWord(before); const b = firstWord(after);
  if (!a || !b || !HANGUL.test(a.at(-1)) || !HANGUL.test(b[0])) return ' ';
  return words.has(a + b) || TAIL.has(b) || (a.length === 1 && !ALONE.has(a)) ? '' : ' ';
}
const ends = /[.?!:;)\]”"’'…]$/; const starts = /^(\d{1,2}[.)]\s|[①-⑳※·•-]|[^:]{1,14}:)/;
/** 폭 때문에 끊긴 줄인가: 앞줄이 충분히 길고 문장이 끝나지 않았으며, 뒷줄이 새 항목이 아니다. */
const wrapped = (before, after, width) => before.length >= width && !ends.test(before) && !starts.test(after) && (after.length > 10 || /[.?!)]$/.test(after));

const cells = (line) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
const isRule = (line) => /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?$/.test(line.trim());
const plain = (text) => text.replace(/\*\*(.+?)\*\*/g, '$1');
function cellText(text, words) {
  const parts = text.split(/<br\s*\/?>/i).map((x) => x.trim()); let out = parts[0];
  for (let i = 1; i < parts.length; i += 1) {
    const [a, b] = [parts[i - 1], parts[i]]; const cut = seam(a, b, words) === '' && !ends.test(a);
    out += cut ? b : /,$/.test(a) ? ` ${b}` : a.length >= 12 && !ends.test(a) && !starts.test(b) ? ` ${b}` : `\n${b}`;
  }
  return plain(out);
}

/** 본문 → [{ type: 'heading' | 'text' | 'table', … }] */
export function parseBody(body, words = new Set()) {
  const lines = String(body ?? '').replace(/\r\n?/g, '\n').split('\n'); const out = []; let para = []; let last = '';
  const flush = () => { if (para.length) out.push({ type: 'text', text: plain(para.join('\n')) }); para = []; };
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!line) { flush(); continue; }
    const head = line.match(/^#{1,6}\s+(.+)$/);
    if (head) { flush(); out.push({ type: 'heading', text: plain(head[1]).replace(/^\d+-\d+\.\s*/, '') }); continue; }
    if (line.startsWith('|') && isRule(lines[i + 1] || '')) {
      flush(); const header = cells(line).map((c) => cellText(c, words)); const rows = [];
      for (i += 2; i < lines.length && lines[i].trim().startsWith('|'); i += 1) {
        const row = cells(lines[i]).map((c) => cellText(c, words));
        while (row.length < header.length) row.push('');
        rows.push(row);
      }
      i -= 1; out.push({ type: 'table', header, rows }); continue;
    }
    // 번호로 시작하는 줄은 새 문단으로 나눠 읽기 쉽게 한다.
    if (/^(\d{1,2}[.)]\s|[①-⑳]\s?)/.test(line)) flush();
    if (para.length && wrapped(last, line, 46)) para[para.length - 1] += seam(last, line, words) + line; else para.push(line);
    last = line;
  }
  flush();
  return out;
}

/** '국어 (2022 개정)' → '국어' */
export const shortTitle = (title) => { const t = String(title ?? '').trim(); return t.replace(/\s*\([^()]*\)\s*$/, '') || t; };

/** 자료 하나를 보여 줄 항목 목록으로 맞춘다. 원장 화면에서 직접 쓴 예전 형식(body·overview·coaching·subjects)도 받는다. */
export function sectionsOf(record, topic = {}) {
  const c = record?.content || {};
  if (Array.isArray(c.sections) && c.sections.length) {
    const open = c.sections.filter((s) => s && (String(s.id) !== '12' || !['type', 'group'].includes(record.kind)));
    return topic.ids ? open.filter((s) => topic.ids.includes(String(s.id))) : open;
  }
  const out = []; const add = (title, value) => {
    if (!value) return;
    if (typeof value === 'string') out.push({ title, body: value });
    else if (Array.isArray(value)) for (const x of value) typeof x === 'string' ? out.push({ title, body: x }) : x && out.push({ title: x.title || title, body: x.body || '' });
    else for (const [k, v] of Object.entries(value)) add(k, v);
  };
  if (topic.id !== 'subjects') { add('내용', c.body); add('학습성향', c.overview); add('학습코칭', c.coaching); }
  add('과목별 학습전략', c.subjects);
  if (topic.id !== 'subjects') add('그룹 안내', c.groupIntroductions);
  return out;
}
