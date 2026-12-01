import prmQuestions from '../data/questions.json';
import ite302cQuestions from '../data/ite302c_questions.json';
import mln122Questions from '../data/mln122_questions.json';
import mln131Questions from '../data/mln131_questions.json';
import hcm202Questions from '../data/hcm202_questions.json';

export const SUBJECTS = {
  PRM393: {
    code: 'PRM393',
    subtitle: 'Flutter & Android Cross-Platform Mobile',
    placeholder: 'Tìm kiếm theo từ khóa (Dart, Flutter, BLoC, SQLite...)...',
    questions: prmQuestions,
  },
  ITE302c: {
    code: 'ITE302c',
    subtitle: 'Ethics in IT & AI Governance',
    placeholder: 'Tìm kiếm theo từ khóa (privacy, fairness, risk, GDPR...)...',
    questions: ite302cQuestions,
  },
  MLN122: {
    code: 'MLN122',
    subtitle: 'Kinh tế chính trị Mác - Lênin',
    placeholder: 'Tìm kiếm theo từ khóa (hàng hóa, giá trị, tư bản...)...',
    questions: mln122Questions,
  },
  MLN131: {
    code: 'MLN131',
    subtitle: 'Chủ nghĩa xã hội khoa học',
    placeholder: 'Tìm kiếm theo từ khóa (giai cấp công nhân, dân tộc, tôn giáo, gia đình...)...',
    questions: mln131Questions,
  },
  HCM202: {
    code: 'HCM202',
    subtitle: 'Tư tưởng Hồ Chí Minh',
    placeholder: 'Tìm kiếm theo từ khóa (độc lập dân tộc, đại đoàn kết, đạo đức, văn hóa...)...',
    questions: hcm202Questions,
  },
};

export const isCorrectOption = (answerStr, optKey) =>
  Boolean(answerStr && answerStr.includes(optKey));

export const isAnswerMatch = (userAns, correctAnswer) => {
  if (!userAns || !correctAnswer) return false;
  const sortLetters = (s) => s.split('').sort().join('');
  return sortLetters(userAns) === sortLetters(correctAnswer);
};

export const formatOptionsText = (options, answerStr) =>
  (answerStr || '')
    .split('')
    .map((k) => options?.[k])
    .filter(Boolean)
    .join(' | ');

export const dedupeQuestions = (list) => {
  const norm = (s) => (s || '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const seen = new Set();
  return list.filter((q) => {
    const optSig = Object.values(q.options || {}).map(norm).sort().join('|');
    const key = `${norm(q.question)}__${optSig}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

export const buildDuplicateQuestionMap = (list) => {
  const norm = (s) => (s || '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const getAnsSig = (q) =>
    (q.correctAnswer || '')
      .split('')
      .map((k) => q.options?.[k])
      .filter(Boolean)
      .map(norm)
      .sort()
      .join('|');

  const parent = new Map(list.map((q) => [q.id, q.id]));
  const find = (id) => {
    let cur = id;
    while (parent.get(cur) !== cur) cur = parent.get(cur);
    let p = id;
    while (p !== cur) {
      const nxt = parent.get(p);
      parent.set(p, cur);
      p = nxt;
    }
    return cur;
  };
  const union = (a, b) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(rb, ra);
  };

  const byQuestion = new Map();
  const byPrefixAns = new Map();

  list.forEach((q) => {
    const qNorm = norm(q.question);
    if (!qNorm) return;

    if (byQuestion.has(qNorm)) {
      union(byQuestion.get(qNorm), q.id);
    } else {
      byQuestion.set(qNorm, q.id);
    }

    const ansSig = getAnsSig(q);
    if (qNorm.length >= 30 && ansSig.length >= 10) {
      const prefKey = `${qNorm.slice(0, 45)}__${ansSig}`;
      if (byPrefixAns.has(prefKey)) {
        union(byPrefixAns.get(prefKey), q.id);
      } else {
        byPrefixAns.set(prefKey, q.id);
      }
    }
  });

  const groups = new Map();
  list.forEach((q) => {
    const root = find(q.id);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root).push(q);
  });

  const dupMap = {};
  groups.forEach((items) => {
    if (items.length > 1) {
      items.forEach((q) => {
        dupMap[q.id] = items.filter((other) => other.id !== q.id);
      });
    }
  });
  return dupMap;
};
