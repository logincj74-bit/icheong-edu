export const curricula = [['selective', '선택형 수능 (2027학년도까지)'], ['integrated', '통합형 수능 (2028학년도부터)']];
export const curriculumOf = exam => exam?.curriculum ?? 'selective';
export const curriculumLabel = value => value === 'integrated' ? '통합형' : '선택형';
export const subjectsFor = value => ['국어', '수학', '영어', '한국사', ...(value === 'integrated' ? ['통합사회', '통합과학', '성공적인 직업생활'] : ['탐구 1', '탐구 2']), '제2외국어·한문'];
export const allowsElective = (subject, curriculum) => curriculum === 'integrated' ? subject === '제2외국어·한문' : !['영어', '한국사'].includes(subject);
export const metricsFor = (subject, curriculum) => curriculum === 'integrated' && ['영어', '한국사', '제2외국어·한문'].includes(subject) ? ['raw_score', 'grade'] : ['raw_score', 'standard_score', 'percentile', 'grade'];
