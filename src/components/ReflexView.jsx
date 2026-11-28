import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  ArrowRight,
  Bookmark,
  Check,
  Eye,
  Flame,
  RotateCcw,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import {
  dedupeQuestions,
  formatOptionsText,
  isCorrectOption,
} from '../utils/questionUtils';

/**
 * Generates a True/False reflex card from a multiple-choice question.
 * ~50% chance to show the actual correct answer, ~50% chance to show a wrong distractor.
 */
function buildReflexCard(question) {
  const keys = ['A', 'B', 'C', 'D'].filter((k) => question.options?.[k]);
  const wrongKeys = keys.filter((k) => !isCorrectOption(question.correctAnswer, k));
  const correctText = formatOptionsText(question.options, question.correctAnswer);

  // If no distractors exist, always show true
  const showTrue = wrongKeys.length === 0 ? true : Math.random() < 0.5;

  if (showTrue) {
    return {
      question,
      shownText: correctText,
      isStatementTrue: true,
      correctText,
    };
  }

  const pickedWrongKey = wrongKeys[Math.floor(Math.random() * wrongKeys.length)];
  return {
    question,
    shownText: question.options[pickedWrongKey],
    isStatementTrue: false,
    correctText,
  };
}

export default function ReflexView({
  subject,
  allQuestions,
  bookmarks,
  toggleBookmark,
  onOpenImage,
}) {
  const storagePrefix = subject === 'PRM393' ? 'prm' : subject.toLowerCase();
  const bestStreakKey = `${storagePrefix}_reflex_best_streak`;

  const dedupedAll = useMemo(() => dedupeQuestions(allQuestions), [allQuestions]);
  const exams = useMemo(
    () => Array.from(new Set(allQuestions.map((q) => q.exam))),
    [allQuestions]
  );

  const [filterExam, setFilterExam] = useState('ALL');
  const [queue, setQueue] = useState([]);
  const [currentCard, setCurrentCard] = useState(null);
  const [answerResult, setAnswerResult] = useState(null); // null | { userSaidTrue, isCorrect }
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(() => {
    try {
      return parseInt(localStorage.getItem(bestStreakKey) || '0', 10) || 0;
    } catch {
      return 0;
    }
  });
  const [sessionStats, setSessionStats] = useState({ right: 0, wrong: 0 });
  const [requeueNotice, setRequeueNotice] = useState(false);

  const filteredPool = useMemo(() => {
    if (filterExam === 'BOOKMARKED') {
      return dedupedAll.filter((q) => bookmarks.includes(q.id));
    }
    if (filterExam !== 'ALL') {
      return dedupeQuestions(allQuestions.filter((q) => q.exam === filterExam));
    }
    return dedupedAll;
  }, [dedupedAll, allQuestions, filterExam, bookmarks]);

  const initSession = useCallback((pool) => {
    if (!pool || pool.length === 0) {
      setQueue([]);
      setCurrentCard(null);
      return;
    }
    const shuffled = [...pool].sort(() => 0.5 - Math.random());
    const [first, ...rest] = shuffled;
    setQueue(rest);
    setCurrentCard(buildReflexCard(first));
    setAnswerResult(null);
    setRequeueNotice(false);
  }, []);

  useEffect(() => {
    initSession(filteredPool);
    setStreak(0);
    setSessionStats({ right: 0, wrong: 0 });
  }, [filterExam, subject]);

  const handleJudge = (userSaidTrue) => {
    if (!currentCard || answerResult) return;
    const isCorrect = userSaidTrue === currentCard.isStatementTrue;
    setAnswerResult({ userSaidTrue, isCorrect });

    if (isCorrect) {
      setSessionStats((prev) => ({ ...prev, right: prev.right + 1 }));
      setStreak((prev) => {
        const next = prev + 1;
        if (next > bestStreak) {
          setBestStreak(next);
          try {
            localStorage.setItem(bestStreakKey, next.toString());
          } catch {}
        }
        return next;
      });
      setRequeueNotice(false);
    } else {
      setSessionStats((prev) => ({ ...prev, wrong: prev.wrong + 1 }));
      setStreak(0);
      // Mini spaced repetition: re-insert this question 3 cards later so the brain locks it in
      setQueue((prev) => {
        const next = [...prev];
        const insertAt = Math.min(3, next.length);
        next.splice(insertAt, 0, currentCard.question);
        return next;
      });
      setRequeueNotice(true);
    }
  };

  const handleNextCard = () => {
    if (!answerResult) return;
    if (queue.length > 0) {
      const [nextQ, ...rest] = queue;
      setQueue(rest);
      setCurrentCard(buildReflexCard(nextQ));
      setAnswerResult(null);
      setRequeueNotice(false);
    } else {
      // Refill & keep going
      initSession(filteredPool);
    }
  };

  useEffect(() => {
    const onKeyDown = (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      if (!answerResult) {
        if (e.code === 'ArrowLeft' || e.key === '1' || e.key.toLowerCase() === 's') {
          e.preventDefault();
          handleJudge(false);
        } else if (e.code === 'ArrowRight' || e.key === '2' || e.key.toLowerCase() === 'd') {
          e.preventDefault();
          handleJudge(true);
        }
      } else if (e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowRight') {
        e.preventDefault();
        handleNextCard();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentCard, answerResult, queue, bestStreak, filteredPool]);

  const totalAnswered = sessionStats.right + sessionStats.wrong;
  const accuracy = totalAnswered ? Math.round((sessionStats.right / totalAnswered) * 100) : 0;

  if (!currentCard) {
    return (
      <div className="max-w-xl mx-auto text-center py-16 space-y-4 animate-enter">
        <p className="text-base" style={{ color: 'var(--muted)' }}>
          Không có câu hỏi nào trong bộ lọc này.
        </p>
        <button
          type="button"
          onClick={() => setFilterExam('ALL')}
          className="px-5 min-h-[44px] rounded-lg text-sm font-medium btn-primary"
        >
          Học tất cả câu hỏi
        </button>
      </div>
    );
  }

  const currQ = currentCard.question;
  const isBookmarked = bookmarks.includes(currQ.id);

  return (
    <div className="max-w-2xl mx-auto space-y-5 py-2 sm:py-6 animate-enter">
      {/* Intro & Stats Bar */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <span
              className="inline-flex items-center gap-1.5 font-mono text-xs px-2.5 py-1 rounded-md font-medium"
              style={{ backgroundColor: 'var(--inv-bg)', color: 'var(--inv-ink)' }}
            >
              <Zap className="w-3.5 h-3.5 text-[#a1ffcb]" />
              Phản xạ Đúng / Sai
            </span>
            <select
              value={filterExam}
              onChange={(e) => setFilterExam(e.target.value)}
              aria-label="Lọc bộ đề phản xạ"
              className="px-3 min-h-[34px] rounded-lg text-xs font-medium border focus:outline-none max-w-[180px] sm:max-w-[240px]"
              style={{
                backgroundColor: 'var(--bg)',
                borderColor: 'var(--line)',
                color: 'var(--ink)',
              }}
            >
              <option value="ALL">Tất cả ({dedupedAll.length} câu)</option>
              {exams.map((ex) => (
                <option key={ex} value={ex}>
                  {ex}
                </option>
              ))}
              {bookmarks.length > 0 && (
                <option value="BOOKMARKED">Đã đánh dấu ({bookmarks.length})</option>
              )}
            </select>
          </div>

          <div className="flex items-center gap-3 font-mono text-xs">
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium ${
                streak >= 3
                  ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                  : 'bg-[var(--surface)] text-[var(--ink)]'
              }`}
            >
              <Flame className={`w-3.5 h-3.5 ${streak >= 3 ? 'fill-amber-500 text-amber-500' : ''}`} />
              Chuỗi: {streak}
            </span>
            <span style={{ color: 'var(--muted)' }}>Kỷ lục: {bestStreak}</span>
            {totalAnswered > 0 && (
              <span style={{ color: 'var(--muted)' }}>{accuracy}% đúng</span>
            )}
          </div>
        </div>

        <p className="text-xs leading-relaxed" style={{ color: 'var(--muted)' }}>
          Giảm tải 75% chữ phải đọc: chỉ ghép <strong style={{ color: 'var(--ink)' }}>1 câu hỏi + 1 đáp án</strong> để não phản xạ cực nhanh. Câu nào sai sẽ tự động quay lại sau 3 lượt để ghim vào trí nhớ.
        </p>
      </div>

      {/* Main Reflex Card */}
      <div
        className="rounded-2xl border p-5 sm:p-7 space-y-5 transition-colors"
        style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--line)' }}
      >
        {/* Card Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="font-mono text-xs px-2.5 py-1 rounded-md font-medium shrink-0"
              style={{ backgroundColor: 'var(--surface)', color: 'var(--ink)' }}
            >
              #{currQ.questionNumber}
            </span>
            <span className="font-mono text-xs truncate" style={{ color: 'var(--muted)' }}>
              {currQ.exam}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => toggleBookmark(currQ.id)}
              className="w-9 h-9 rounded-lg flex items-center justify-center btn-secondary"
              title="Đánh dấu câu hỏi"
            >
              <Bookmark className={`w-4 h-4 ${isBookmarked ? 'text-amber-500 fill-amber-500' : ''}`} />
            </button>
            {currQ.image && (
              <button
                type="button"
                onClick={() => onOpenImage(currQ.image)}
                className="w-9 h-9 rounded-lg flex items-center justify-center btn-secondary"
                title="Xem ảnh gốc"
              >
                <Eye className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Question */}
        <div className="space-y-2">
          <div className="font-mono text-[11px] uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
            Câu hỏi
          </div>
          <h2 className="text-base sm:text-lg font-medium leading-relaxed" style={{ color: 'var(--ink)' }}>
            {currQ.question}
          </h2>
        </div>

        {/* Proposed Answer Box */}
        <div
          className={`p-4 sm:p-5 rounded-xl border-2 space-y-1.5 transition-all ${
            !answerResult
              ? 'border-[var(--line-strong)] bg-[var(--surface)]'
              : answerResult.isCorrect
              ? 'border-emerald-500 bg-emerald-500/10'
              : 'border-rose-500 bg-rose-500/10'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[11px] uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
              Đáp án đề xuất — Đúng hay Sai?
            </span>
            {answerResult && (
              <span
                className={`font-mono text-xs font-medium px-2 py-0.5 rounded ${
                  currentCard.isStatementTrue
                    ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                    : 'bg-rose-500/20 text-rose-700 dark:text-rose-300'
                }`}
              >
                {currentCard.isStatementTrue ? 'Đây là đáp án ĐÚNG' : 'Đây là đáp án NHIỄU (SAI)'}
              </span>
            )}
          </div>
          <p className="text-base sm:text-lg font-medium leading-snug" style={{ color: 'var(--ink)' }}>
            “{currentCard.shownText}”
          </p>
        </div>

        {/* Action Buttons (Before Answer) */}
        {!answerResult ? (
          <div className="space-y-2.5 pt-1">
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleJudge(false)}
                className="min-h-[56px] rounded-xl border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 font-semibold text-base inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
              >
                <X className="w-5 h-5" />
                <span>SAI</span>
              </button>
              <button
                type="button"
                onClick={() => handleJudge(true)}
                className="min-h-[56px] rounded-xl border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-semibold text-base inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
              >
                <Check className="w-5 h-5" />
                <span>ĐÚNG</span>
              </button>
            </div>
            <div className="text-center font-mono text-[11px] hidden sm:block" style={{ color: 'var(--muted)' }}>
              Phím tắt: ← hoặc 1 (SAI) • → hoặc 2 (ĐÚNG)
            </div>
          </div>
        ) : (
          /* Feedback & Next (After Answer) */
          <div className="space-y-3 pt-1">
            <div
              className={`p-4 rounded-xl border space-y-1.5 ${
                answerResult.isCorrect
                  ? 'border-emerald-500/40 bg-emerald-500/10'
                  : 'border-rose-500/40 bg-rose-500/10'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`text-sm font-semibold ${
                    answerResult.isCorrect
                      ? 'text-emerald-800 dark:text-emerald-200'
                      : 'text-rose-800 dark:text-rose-200'
                  }`}
                >
                  {answerResult.isCorrect
                    ? 'Phản xạ chuẩn xác!'
                    : 'Nhầm rồi — ghi nhớ đáp án đúng bên dưới nhé:'}
                </span>
                {requeueNotice && (
                  <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-amber-500/20 text-amber-800 dark:text-amber-300 inline-flex items-center gap-1 shrink-0">
                    <RotateCcw className="w-3 h-3" /> Lặp lại sau 3 câu
                  </span>
                )}
              </div>

              <div className="text-sm leading-relaxed" style={{ color: 'var(--ink)' }}>
                <span className="font-mono text-xs px-1.5 py-0.5 rounded bg-emerald-600 text-white mr-1.5">
                  Đáp án {currQ.correctAnswer}
                </span>
                <strong>{currentCard.correctText}</strong>
              </div>
            </div>

            {currQ.explanation && (
              <div
                className="p-3.5 rounded-xl border text-sm leading-relaxed"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--line)', color: 'var(--ink)' }}
              >
                <span className="font-mono text-xs uppercase tracking-wider mr-2" style={{ color: 'var(--muted)' }}>
                  Giải thích:
                </span>
                {currQ.explanation}
              </div>
            )}

            <button
              type="button"
              onClick={handleNextCard}
              className="group w-full min-h-[48px] rounded-xl font-medium text-sm sm:text-base inline-flex items-center justify-center gap-2 btn-primary"
            >
              <span>Câu tiếp theo</span>
              <ArrowRight className="w-4 h-4 m-arrow" />
            </button>
            <div className="text-center font-mono text-[11px] hidden sm:block" style={{ color: 'var(--muted)' }}>
              Nhấn Space / Enter / → để sang câu tiếp
            </div>
          </div>
        )}
      </div>

      {/* Footer Tip */}
      <div
        className="rounded-xl p-3.5 border flex items-center justify-between gap-3 text-xs"
        style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--line)', color: 'var(--muted)' }}
      >
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 shrink-0" style={{ color: 'var(--ink)' }} />
          <span>
            Mẹo: Học <strong style={{ color: 'var(--ink)' }}>Phản xạ</strong> 5 phút trước khi vào{' '}
            <strong style={{ color: 'var(--ink)' }}>Học cuốn chiếu</strong> sẽ giúp nhớ mặt đáp án nhanh gấp đôi.
          </span>
        </div>
        <button
          type="button"
          onClick={() => initSession(filteredPool)}
          className="px-2.5 py-1.5 rounded-lg font-medium btn-secondary shrink-0"
        >
          Trộn lại
        </button>
      </div>
    </div>
  );
}
