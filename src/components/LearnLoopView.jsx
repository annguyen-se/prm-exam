import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  CheckCircle2,
  Eye,
  Layers,
  RotateCcw,
  Shuffle,
  Sparkles,
  Target,
  XCircle,
} from 'lucide-react';
import {
  buildDuplicateQuestionMap,
  dedupeQuestions,
  formatOptionsText,
  isAnswerMatch,
  isCorrectOption,
} from '../utils/questionUtils';

const BATCH_SIZES = [10, 20, 30];

export default function LearnLoopView({
  subject,
  allQuestions,
  bookmarks,
  toggleBookmark,
  onOpenImage,
}) {
  const storagePrefix = subject === 'PRM393' ? 'prm' : subject.toLowerCase();
  const learnedKey = `${storagePrefix}_learn_completed_ids`;
  const mistakesKey = `${storagePrefix}_learn_mistake_counts`;

  const [batchSize, setBatchSize] = useState(20);
  const [sourceFilter, setSourceFilter] = useState('UNLEARNED');
  const [orderMode, setOrderMode] = useState('sequential'); // 'sequential' | 'random'
  const [completedIds, setCompletedIds] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(learnedKey) || '[]');
    } catch {
      return [];
    }
  });
  const [mistakeCounts, setMistakeCounts] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(mistakesKey) || '{}');
    } catch {
      return {};
    }
  });
  const [isHardReviewMode, setIsHardReviewMode] = useState(false);

  // Session state: 'setup' | 'studying' | 'all_completed'
  const [phase, setPhase] = useState('setup');
  const [roundNumber, setRoundNumber] = useState(1);
  const [initialBatch, setInitialBatch] = useState([]);
  const [roundQueue, setRoundQueue] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [roundAnswers, setRoundAnswers] = useState({});
  const [roundWrongQuestions, setRoundWrongQuestions] = useState([]);
  const [roundCorrectCount, setRoundCorrectCount] = useState(0);
  const [totalMistakes, setTotalMistakes] = useState(0);
  const [sessionDoneIds, setSessionDoneIds] = useState([]);
  const [isAdvancing, setIsAdvancing] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);

  const advanceTimerRef = useRef(null);

  const dedupedAll = useMemo(() => dedupeQuestions(allQuestions), [allQuestions]);
  const duplicateMap = useMemo(() => buildDuplicateQuestionMap(dedupedAll), [dedupedAll]);
  const exams = useMemo(
    () => Array.from(new Set(allQuestions.map((q) => q.exam))),
    [allQuestions]
  );

  useEffect(() => {
    try {
      localStorage.setItem(learnedKey, JSON.stringify(completedIds));
    } catch {}
  }, [completedIds, learnedKey]);

  useEffect(() => {
    try {
      localStorage.setItem(mistakesKey, JSON.stringify(mistakeCounts));
    } catch {}
  }, [mistakeCounts, mistakesKey]);

  useEffect(() => {
    return () => {
      if (advanceTimerRef.current) {
        clearTimeout(advanceTimerRef.current);
      }
    };
  }, []);

  const completedSet = useMemo(() => new Set(completedIds), [completedIds]);

  const availablePool = useMemo(() => {
    if (sourceFilter === 'UNLEARNED') {
      const unlearned = dedupedAll.filter((q) => !completedSet.has(q.id));
      return unlearned.length > 0 ? unlearned : dedupedAll;
    }
    if (sourceFilter === 'BOOKMARKED') {
      return dedupedAll.filter((q) => bookmarks.includes(q.id));
    }
    if (sourceFilter === 'ALL') {
      return dedupedAll;
    }
    return dedupeQuestions(allQuestions.filter((q) => q.exam === sourceFilter));
  }, [dedupedAll, allQuestions, sourceFilter, completedSet, bookmarks]);

  const unlearnedCount = useMemo(
    () => dedupedAll.filter((q) => !completedSet.has(q.id)).length,
    [dedupedAll, completedSet]
  );

  const learnedCount = dedupedAll.length - unlearnedCount;
  const learnedPct = dedupedAll.length
    ? Math.round((learnedCount / dedupedAll.length) * 100)
    : 0;

  const hardQuestions = useMemo(
    () => dedupedAll.filter((q) => (mistakeCounts[q.id] || 0) > 2),
    [dedupedAll, mistakeCounts]
  );

  const startHardReviewBatch = (list) => {
    if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    const nextList = [...list];
    if (orderMode === 'random') {
      nextList.sort(() => 0.5 - Math.random());
    }
    setIsHardReviewMode(true);
    setInitialBatch(nextList);
    setRoundQueue(nextList);
    setRoundNumber(1);
    setCurrentIndex(0);
    setRoundAnswers({});
    setRoundWrongQuestions([]);
    setRoundCorrectCount(0);
    setTotalMistakes(0);
    setIsAdvancing(false);
    setPhase('studying');

    setToastMessage(`Tổng kết: Tự động ôn lại ${nextList.length} câu từng sai quá 2 lần`);
    setTimeout(() => {
      setToastMessage(null);
    }, 2600);
  };

  const startBatch = (customPool = null) => {
    if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    const base = customPool || availablePool;
    if (!base || base.length === 0) {
      alert('Không có câu hỏi nào trong bộ lọc này.');
      return;
    }
    let picked = [...base];
    if (orderMode === 'random') {
      picked.sort(() => 0.5 - Math.random());
    }
    const batch = picked.slice(0, Math.min(batchSize, picked.length));

    setIsHardReviewMode(false);
    setInitialBatch(batch);
    setRoundQueue(batch);
    setRoundNumber(1);
    setCurrentIndex(0);
    setRoundAnswers({});
    setRoundWrongQuestions([]);
    setRoundCorrectCount(0);
    setTotalMistakes(0);
    setSessionDoneIds([]);
    setIsAdvancing(false);
    setPhase('studying');
  };

  // Tự động load gói mới ngay lập tức khi hoàn thành sạch lỗi
  const startNextBatch = (updatedCompletedIds = null, updatedSessionDoneIds = null) => {
    if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    const effectiveCompleted = updatedCompletedIds || completedIds;
    const compSet = new Set(effectiveCompleted);
    const doneSet = new Set(updatedSessionDoneIds || sessionDoneIds);

    let pool = [];
    if (sourceFilter === 'UNLEARNED') {
      pool = dedupedAll.filter((q) => !compSet.has(q.id));
    } else if (sourceFilter === 'BOOKMARKED') {
      pool = dedupedAll.filter((q) => bookmarks.includes(q.id));
    } else if (sourceFilter === 'ALL') {
      pool = dedupedAll;
    } else {
      pool = dedupeQuestions(allQuestions.filter((q) => q.exam === sourceFilter));
    }

    const base = sourceFilter === 'UNLEARNED' ? pool : pool.filter((q) => !doneSet.has(q.id));
    if (base.length === 0) {
      // Sau khi hoàn thành 100% tổng tiến độ -> Tự động xuất hiện lại các câu làm sai quá 2 lần
      if (hardQuestions.length > 0) {
        startHardReviewBatch(hardQuestions);
      } else {
        setPhase('all_completed');
      }
      return;
    }

    let picked = [...base];
    if (orderMode === 'random') {
      picked.sort(() => 0.5 - Math.random());
    }
    const batch = picked.slice(0, Math.min(batchSize, picked.length));

    if (batch.length === 0) {
      setPhase('setup');
      return;
    }

    setInitialBatch(batch);
    setRoundQueue(batch);
    setRoundNumber(1);
    setCurrentIndex(0);
    setRoundAnswers({});
    setRoundWrongQuestions([]);
    setRoundCorrectCount(0);
    setTotalMistakes(0);
    setIsAdvancing(false);
    setPhase('studying');

    setToastMessage(`✓ Xong gói vừa rồi • Tiếp tục gói mới (${batch.length} câu)`);
    setTimeout(() => {
      setToastMessage(null);
    }, 2000);
  };

  // Tự động quay lại làm lại ngay các câu sai, không hỏi hay dừng lại
  const startWrongLoopRound = (wrongList = null) => {
    if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    const queueToUse = wrongList || roundWrongQuestions;
    if (!queueToUse || queueToUse.length === 0) return;
    const nextQueue = [...queueToUse];
    nextQueue.sort(() => 0.5 - Math.random());
    const nextRoundNum = roundNumber + 1;

    setRoundQueue(nextQueue);
    setRoundNumber(nextRoundNum);
    setCurrentIndex(0);
    setRoundAnswers({});
    setRoundWrongQuestions([]);
    setRoundCorrectCount(0);
    setIsAdvancing(false);
    setPhase('studying');

    setToastMessage(`Làm lại ngay ${nextQueue.length} câu chưa đúng (Vòng ${nextRoundNum})`);
    setTimeout(() => {
      setToastMessage(null);
    }, 2000);
  };

  const currQ = roundQueue[currentIndex];
  const requiredLen = currQ ? Math.max(1, (currQ.correctAnswer || '').length) : 1;
  const currentAnswerState = roundAnswers[currentIndex] || null;
  const isSubmitted = Boolean(currentAnswerState?.isSubmitted);
  const selectedAns = currentAnswerState?.selectedAns || '';
  const isCurrentCorrect = Boolean(currentAnswerState?.isCorrect);

  const finishOrNextRound = (currentWrongList) => {
    if (currentWrongList.length === 0) {
      if (isHardReviewMode) {
        // Đã ôn sạch lỗi các câu sai > 2 lần -> xóa số lần sai của các câu vừa chinh phục
        const clearedIds = new Set(initialBatch.map((q) => q.id));
        setMistakeCounts((prev) => {
          const next = { ...prev };
          clearedIds.forEach((id) => {
            delete next[id];
          });
          return next;
        });
        setIsHardReviewMode(false);
        setPhase('all_completed');
        return;
      }
      // Hoàn thành sạch lỗi -> Lưu tiến độ và NEXT LUÔN sang gói mới
      const batchIds = initialBatch.map((q) => q.id);
      const nextCompleted = Array.from(new Set([...completedIds, ...batchIds]));
      const nextSessionDone = Array.from(new Set([...sessionDoneIds, ...batchIds]));
      setCompletedIds(nextCompleted);
      setSessionDoneIds(nextSessionDone);
      startNextBatch(nextCompleted, nextSessionDone);
    } else {
      // Còn câu chưa đúng -> Làm lại luôn chứ không hỏi
      startWrongLoopRound(currentWrongList);
    }
  };

  const evaluateAnswer = (ansStr, question) => {
    const correct = isAnswerMatch(ansStr, question.correctAnswer);
    const targetIdx = currentIndex;
    const nextIdx = targetIdx + 1;
    const isLastInRound = nextIdx >= roundQueue.length;
    const wrongSnapshot = roundWrongQuestions;

    setRoundAnswers((prev) => ({
      ...prev,
      [targetIdx]: {
        selectedAns: ansStr,
        isSubmitted: true,
        isCorrect: correct,
      },
    }));

    if (correct) {
      setRoundCorrectCount((prev) => prev + 1);
      // Bấm đúng -> next luôn ngay lập tức
      setIsAdvancing(true);
      advanceTimerRef.current = setTimeout(() => {
        setIsAdvancing(false);
        if (!isLastInRound) {
          setCurrentIndex(nextIdx);
        } else {
          finishOrNextRound(wrongSnapshot);
        }
      }, 150);
    } else {
      setTotalMistakes((prev) => prev + 1);
      const prevCount = mistakeCounts[question.id] || 0;
      const twins = duplicateMap[question.id] || [];
      const twinMistakes = twins.reduce((sum, t) => sum + (mistakeCounts[t.id] || 0), 0);

      setMistakeCounts((prev) => ({
        ...prev,
        [question.id]: (prev[question.id] || 0) + 1,
      }));

      if (twins.length > 0 || prevCount > 0 || twinMistakes > 0) {
        const msg =
          twins.length > 0
            ? `⚠️ Câu lặp lại (có ${twins.length + 1} câu giống nhau) — chú ý kẻo sai tiếp!`
            : `⚠️ Câu này bạn đã làm sai ${prevCount + 1} lần rồi!`;
        setToastMessage(msg);
        setTimeout(() => {
          setToastMessage(null);
        }, 2800);
      }

      const nextWrong = wrongSnapshot.some((item) => item.id === question.id)
        ? wrongSnapshot
        : [...wrongSnapshot, question];
      setRoundWrongQuestions(nextWrong);
    }
  };

  const handleSelectOption = (optKey) => {
    if (!currQ || isSubmitted || isAdvancing) return;
    if (requiredLen > 1) {
      const nextVal = selectedAns.includes(optKey)
        ? selectedAns.replace(optKey, '')
        : (selectedAns + optKey).split('').sort().join('');
      if (nextVal.length >= requiredLen) {
        evaluateAnswer(nextVal, currQ);
      } else {
        setRoundAnswers((prev) => ({
          ...prev,
          [currentIndex]: {
            selectedAns: nextVal,
            isSubmitted: false,
            isCorrect: false,
          },
        }));
      }
    } else {
      evaluateAnswer(optKey, currQ);
    }
  };

  const handlePrev = () => {
    if (currentIndex > 0 && !isAdvancing) {
      if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
      setIsAdvancing(false);
      setCurrentIndex((prev) => prev - 1);
    }
  };

  const handleNext = () => {
    if (!isSubmitted || isAdvancing) return;
    if (currentIndex < roundQueue.length - 1) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      finishOrNextRound(roundWrongQuestions);
    }
  };

  const handleGiveUpQuestion = () => {
    if (!currQ || isSubmitted || isAdvancing) return;
    setRoundAnswers((prev) => ({
      ...prev,
      [currentIndex]: {
        selectedAns: '',
        isSubmitted: true,
        isCorrect: false,
      },
    }));
    setTotalMistakes((prev) => prev + 1);
    setMistakeCounts((prev) => ({
      ...prev,
      [currQ.id]: (prev[currQ.id] || 0) + 1,
    }));
    const nextWrong = roundWrongQuestions.some((item) => item.id === currQ.id)
      ? roundWrongQuestions
      : [...roundWrongQuestions, currQ];
    setRoundWrongQuestions(nextWrong);
  };

  const handleResetProgress = () => {
    if (window.confirm(`Đặt lại toàn bộ tiến độ học cuốn chiếu môn ${subject}?`)) {
      setCompletedIds([]);
      setMistakeCounts({});
      setIsHardReviewMode(false);
    }
  };

  // Keyboard shortcuts
  useEffect(() => {
    if (phase !== 'studying' || !currQ) return;
    const onKeyDown = (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;

      if (e.code === 'ArrowLeft') {
        e.preventDefault();
        handlePrev();
        return;
      }

      const upper = e.key.toUpperCase();
      const numMap = { 1: 'A', 2: 'B', 3: 'C', 4: 'D' };
      const mapped = numMap[e.key] || upper;

      if (!isSubmitted && ['A', 'B', 'C', 'D'].includes(mapped) && currQ.options[mapped]) {
        e.preventDefault();
        handleSelectOption(mapped);
        return;
      }

      if ((e.code === 'Space' || e.code === 'Enter' || e.code === 'ArrowRight') && isSubmitted) {
        e.preventDefault();
        handleNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, currQ, isSubmitted, isAdvancing, currentIndex, roundQueue, roundWrongQuestions]);

  // 1. SETUP VIEW
  if (phase === 'setup') {
    const actualBatchCount = Math.min(batchSize, availablePool.length);

    return (
      <div className="max-w-4xl mx-auto space-y-7 py-4 sm:py-8 animate-enter">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="font-mono text-xs px-2.5 py-1 rounded-md border"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--line)',
                color: 'var(--ink)',
              }}
            >
              Học cuốn chiếu • {subject}
            </span>
            <span className="text-sm" style={{ color: 'var(--muted)' }}>
              Đúng là next luôn • Sai tự động lặp lại ngay không cần hỏi
            </span>
          </div>

          <h1
            className="text-3xl sm:text-4xl font-medium tracking-tight leading-[1.1]"
            style={{ color: 'var(--ink)' }}
          >
            Học từng gói 10–30 câu.{' '}
            <span style={{ color: 'var(--muted)' }}>
              Đúng tự qua, sai tự làm lại liền, hết gói tự nhảy tiếp.
            </span>
          </h1>
        </div>

        {/* Overall Mastery Progress */}
        <div
          className="rounded-2xl p-5 sm:p-6 border space-y-3"
          style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--line)' }}
        >
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="space-y-0.5">
              <div className="text-sm font-medium" style={{ color: 'var(--ink)' }}>
                Tiến độ thuộc toàn bộ {subject}
              </div>
              <div className="font-mono text-xs" style={{ color: 'var(--muted)' }}>
                Đã chinh phục {learnedCount} / {dedupedAll.length} câu không trùng (còn {unlearnedCount} câu mới)
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-mono text-lg font-medium tabular-nums" style={{ color: 'var(--ink)' }}>
                {learnedPct}%
              </span>
              {learnedCount > 0 && (
                <button
                  type="button"
                  onClick={handleResetProgress}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-medium btn-secondary"
                >
                  Đặt lại
                </button>
              )}
            </div>
          </div>
          <div className="w-full h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--surface)' }}>
            <div
              className="h-full transition-all duration-300 bg-emerald-500"
              style={{ width: `${learnedPct}%` }}
            />
          </div>
          {hardQuestions.length > 0 && (
            <div className="flex items-center justify-between gap-2 pt-1 text-xs">
              <span className="font-mono text-rose-600 dark:text-rose-400">
                Có {hardQuestions.length} câu sai quá 2 lần (sẽ tự động ôn lại khi đạt 100%)
              </span>
              <button
                type="button"
                onClick={() => startHardReviewBatch(hardQuestions)}
                className="font-medium underline hover:opacity-80 shrink-0"
                style={{ color: 'var(--ink)' }}
              >
                Ôn ngay
              </button>
            </div>
          )}
        </div>

        {/* Config Card */}
        <div
          className="rounded-2xl p-6 sm:p-8 border space-y-6"
          style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--line)' }}
        >
          {/* Step 1: Batch Size */}
          <div className="space-y-3">
            <label className="text-sm font-medium block" style={{ color: 'var(--ink)' }}>
              1. Chọn số câu mỗi lượt học
            </label>
            <div className="grid grid-cols-3 gap-3">
              {BATCH_SIZES.map((size) => {
                const active = batchSize === size;
                return (
                  <button
                    key={size}
                    type="button"
                    onClick={() => setBatchSize(size)}
                    className="p-4 rounded-xl border text-left transition-all"
                    style={
                      active
                        ? {
                            backgroundColor: 'var(--inv-bg)',
                            color: 'var(--inv-ink)',
                            borderColor: 'var(--inv-bg)',
                          }
                        : {
                            backgroundColor: 'var(--surface)',
                            color: 'var(--ink)',
                            borderColor: 'var(--line)',
                          }
                    }
                  >
                    <div className="font-mono text-2xl font-semibold">{size} câu</div>
                    <div
                      className="text-xs mt-1"
                      style={{ color: active ? 'var(--inv-muted)' : 'var(--muted)' }}
                    >
                      {size === 10
                        ? 'Nhanh gọn (~3 phút)'
                        : size === 20
                        ? 'Vừa sức (~6 phút)'
                        : 'Chuyên sâu (~10 phút)'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: Source & Order */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-sm font-medium block" style={{ color: 'var(--ink)' }}>
                2. Nguồn câu hỏi
              </label>
              <select
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
                className="w-full px-3.5 min-h-[44px] rounded-xl text-sm border focus:outline-none"
                style={{
                  backgroundColor: 'var(--surface)',
                  borderColor: 'var(--line)',
                  color: 'var(--ink)',
                }}
              >
                <option value="UNLEARNED">
                  Câu chưa thuộc ({unlearnedCount > 0 ? unlearnedCount : `Hết — ôn lại ${dedupedAll.length}`} câu)
                </option>
                <option value="ALL">Tất cả không trùng ({dedupedAll.length} câu)</option>
                {bookmarks.length > 0 && (
                  <option value="BOOKMARKED">Câu đã đánh dấu ({bookmarks.length} câu)</option>
                )}
                {exams.map((ex) => (
                  <option key={ex} value={ex}>
                    Mã đề: {ex}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium block" style={{ color: 'var(--ink)' }}>
                3. Thứ tự lấy câu
              </label>
              <div
                className="grid grid-cols-2 p-1 rounded-xl border min-h-[44px]"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--line)' }}
              >
                <button
                  type="button"
                  onClick={() => setOrderMode('sequential')}
                  className="rounded-lg text-xs sm:text-sm font-medium transition-colors flex items-center justify-center gap-1.5"
                  style={
                    orderMode === 'sequential'
                      ? { backgroundColor: 'var(--bg)', color: 'var(--ink)' }
                      : { color: 'var(--muted)' }
                  }
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Cuốn chiếu</span>
                </button>
                <button
                  type="button"
                  onClick={() => setOrderMode('random')}
                  className="rounded-lg text-xs sm:text-sm font-medium transition-colors flex items-center justify-center gap-1.5"
                  style={
                    orderMode === 'random'
                      ? { backgroundColor: 'var(--bg)', color: 'var(--ink)' }
                      : { color: 'var(--muted)' }
                  }
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  <span>Ngẫu nhiên</span>
                </button>
              </div>
            </div>
          </div>

          {/* Start CTA */}
          <div
            className="pt-4 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            style={{ borderColor: 'var(--line)' }}
          >
            <div className="text-xs sm:text-sm" style={{ color: 'var(--muted)' }}>
              Sẵn sàng học <strong style={{ color: 'var(--ink)' }}>{actualBatchCount} câu</strong>. Chế độ học liền mạch: đúng tự qua, sai tự làm lại liền, hết gói tự sang gói mới.
            </div>
            <button
              type="button"
              onClick={() => startBatch()}
              disabled={actualBatchCount === 0}
              className="group w-full sm:w-auto px-6 min-h-[48px] rounded-xl font-medium text-sm sm:text-base inline-flex items-center justify-center gap-2 btn-primary shrink-0 disabled:opacity-40"
            >
              <span>Bắt đầu gói {actualBatchCount} câu</span>
              <ArrowRight className="w-4 h-4 m-arrow" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 2. STUDYING VIEW
  if (phase === 'studying' && currQ) {
    const isBookmarked = bookmarks.includes(currQ.id);
    const progressPct = Math.round(((currentIndex + (isSubmitted ? 1 : 0)) / roundQueue.length) * 100);

    return (
      <div className="max-w-2xl mx-auto space-y-4 py-2 sm:py-6 animate-enter relative">
        {/* Toast thông báo chuyển gói / làm lại câu sai nhẹ nhàng */}
        {toastMessage && (
          <div className="sticky top-20 z-40 w-full flex justify-center pointer-events-none">
            <div className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs sm:text-sm font-medium shadow-lg animate-enter flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              <span>{toastMessage}</span>
            </div>
          </div>
        )}

        {/* Overall Tracking Bar across all questions */}
        <div
          className="rounded-xl px-3.5 py-2.5 border space-y-1.5"
          style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--line)' }}
        >
          <div className="flex items-center justify-between gap-2 font-mono text-xs">
            <span style={{ color: 'var(--muted)' }}>
              Tổng tiến độ {subject}:{' '}
              <strong style={{ color: 'var(--ink)' }}>
                {learnedCount}/{dedupedAll.length} câu
              </strong>
            </span>
            <span className="font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
              {learnedPct}%
            </span>
          </div>
          <div
            className="w-full h-1.5 rounded-full overflow-hidden"
            style={{ backgroundColor: 'var(--surface)' }}
          >
            <div
              className="h-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${learnedPct}%` }}
            />
          </div>
        </div>

        {/* Top Navigation & Status Bar */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentIndex === 0}
                onClick={handlePrev}
                className="px-2.5 min-h-[32px] rounded-lg text-xs font-medium inline-flex items-center gap-1 btn-secondary disabled:opacity-30"
                title="Quay lại câu trước (Phím ←)"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Câu trước</span>
              </button>

              <span
                className={`font-mono text-xs px-2.5 py-1 rounded-md font-medium ${
                  isHardReviewMode
                    ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                    : roundNumber === 1
                    ? 'bg-[var(--inv-bg)] text-[var(--inv-ink)]'
                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                }`}
              >
                {isHardReviewMode
                  ? `Ôn câu sai > 2 lần (Vòng ${roundNumber})`
                  : roundNumber === 1
                  ? 'Vòng 1'
                  : `Vòng ${roundNumber} (Làm lại câu sai)`}
              </span>

              <span className="font-mono text-xs" style={{ color: 'var(--muted)' }}>
                {currentIndex + 1}/{roundQueue.length}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <span className="font-mono text-xs text-emerald-600 dark:text-emerald-400">
                Đúng: {roundCorrectCount}
              </span>
              <span className="font-mono text-xs text-rose-600 dark:text-rose-400">
                Sai: {roundWrongQuestions.length}
              </span>
              <button
                type="button"
                onClick={() => setPhase('setup')}
                className="text-xs font-medium hover:underline"
                style={{ color: 'var(--muted)' }}
              >
                Thoát
              </button>
            </div>
          </div>

          <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--surface)' }}>
            <div
              className="h-full transition-all duration-300"
              style={{
                width: `${progressPct}%`,
                backgroundColor: roundNumber > 1 ? '#f59e0b' : 'var(--action)',
              }}
            />
          </div>
        </div>

        {/* Question Card */}
        <div
          className="rounded-2xl border p-5 sm:p-7 space-y-5"
          style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--line)' }}
        >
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
              {requiredLen > 1 && (
                <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 shrink-0">
                  Chọn {requiredLen} ý
                </span>
              )}
              {isSubmitted && isCurrentCorrect && (
                <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 shrink-0">
                  Đã làm đúng
                </span>
              )}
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

          <h2 className="text-base sm:text-lg font-medium leading-relaxed" style={{ color: 'var(--ink)' }}>
            {currQ.question}
          </h2>

          {/* Options */}
          <div className="space-y-2.5">
            {['A', 'B', 'C', 'D'].map((k) => {
              const text = currQ.options[k];
              if (!text) return null;
              const isChosen = isCorrectOption(selectedAns, k);
              const isRight = isCorrectOption(currQ.correctAnswer, k);

              let rowClass = 'border-[var(--line)] bg-[var(--bg)] hover:border-[var(--line-strong)]';
              let badgeClass = 'bg-[var(--surface)] text-[var(--muted)]';

              if (!isSubmitted && isChosen) {
                rowClass = 'border-[var(--ink)] bg-[var(--surface)]';
                badgeClass = 'bg-[var(--action)] text-[var(--action-ink)]';
              } else if (isSubmitted) {
                if (isRight) {
                  rowClass = 'border-emerald-500 bg-emerald-500/10 font-medium';
                  badgeClass = 'bg-emerald-600 text-white';
                } else if (isChosen && !isRight) {
                  rowClass = 'border-rose-500 bg-rose-500/10';
                  badgeClass = 'bg-rose-600 text-white';
                } else {
                  rowClass = 'border-[var(--line)] opacity-40';
                }
              }

              return (
                <button
                  key={k}
                  type="button"
                  disabled={isSubmitted}
                  onClick={() => handleSelectOption(k)}
                  className={`w-full p-3.5 rounded-xl border transition-all flex items-start gap-3 text-left min-h-[48px] ${rowClass}`}
                >
                  <span
                    className={`w-7 h-7 rounded-md font-mono text-xs font-medium flex items-center justify-center shrink-0 ${badgeClass}`}
                  >
                    {k}
                  </span>
                  <span className="text-sm sm:text-base leading-snug pt-0.5 flex-1" style={{ color: 'var(--ink)' }}>
                    {text}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Error Feedback only if wrong */}
          {isSubmitted && !isCurrentCorrect && (() => {
            const twins = duplicateMap[currQ.id] || [];
            const selfMistakes = mistakeCounts[currQ.id] || 0;
            const twinMistakes = twins.reduce((sum, t) => sum + (mistakeCounts[t.id] || 0), 0);
            const isRepeatedWrong = twins.length > 0 || selfMistakes > 1 || twinMistakes > 0;

            return (
              <div className="pt-4 border-t space-y-3" style={{ borderColor: 'var(--line)' }}>
                {isRepeatedWrong && (
                  <div className="p-3.5 rounded-xl border border-amber-500/50 bg-amber-500/15 space-y-1">
                    <div className="flex items-center gap-2 text-sm font-semibold text-amber-800 dark:text-amber-200">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>
                        {twins.length > 0
                          ? `Thông báo: Đây là câu lặp lại (${twins.length + 1} câu giống nhau trong bộ đề)`
                          : `Thông báo: Bạn đã làm sai câu này ${selfMistakes} lần`}
                      </span>
                    </div>
                    {twins.length > 0 && (
                      <div className="text-xs text-amber-800/90 dark:text-amber-300">
                        Trùng với:{' '}
                        {twins
                          .slice(0, 3)
                          .map((t) => `#${t.questionNumber} (${t.exam})`)
                          .join(', ')}
                        {twins.length > 3 ? ` và ${twins.length - 3} câu khác` : ''}
                        {twinMistakes > 0 ? ` • Đã từng sai câu trùng ${twinMistakes} lần` : ''}
                      </div>
                    )}
                  </div>
                )}

                <div className="p-3.5 rounded-xl border border-rose-500/40 bg-rose-500/10 space-y-1">
                  <div className="flex items-center gap-2 text-sm font-medium text-rose-800 dark:text-rose-200">
                    <XCircle className="w-4 h-4 shrink-0" />
                    <span>
                      {selectedAns ? `Chưa đúng (chọn ${selectedAns})` : 'Đã xem đáp án'} — Sẽ lặp lại ở vòng sau
                    </span>
                  </div>
                  <div className="text-xs text-rose-700 dark:text-rose-300">
                    Đáp án đúng: <strong>{currQ.correctAnswer}</strong> —{' '}
                    {formatOptionsText(currQ.options, currQ.correctAnswer)}
                  </div>
                </div>

                {currQ.explanation && (
                  <div
                    className="p-3.5 rounded-xl border space-y-1"
                    style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--line)' }}
                  >
                    <div className="font-mono text-xs uppercase tracking-wider" style={{ color: 'var(--muted)' }}>
                      Giải thích
                    </div>
                    <p className="text-sm leading-relaxed whitespace-pre-line" style={{ color: 'var(--ink)' }}>
                      {currQ.explanation}
                    </p>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Action Footer */}
          <div
            className="pt-3 border-t flex items-center justify-between gap-3"
            style={{ borderColor: 'var(--line)' }}
          >
            <button
              type="button"
              disabled={currentIndex === 0}
              onClick={handlePrev}
              className="px-3.5 min-h-[42px] rounded-xl text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 btn-secondary disabled:opacity-30"
              title="Quay lại câu trước"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Câu trước</span>
            </button>

            {!isSubmitted ? (
              <button
                type="button"
                onClick={handleGiveUpQuestion}
                className="px-3.5 min-h-[42px] rounded-xl text-xs font-medium btn-secondary"
              >
                Không nhớ (xem đáp án)
              </button>
            ) : (
              <button
                type="button"
                onClick={handleNext}
                className="group px-5 min-h-[42px] rounded-xl font-medium text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 btn-primary"
              >
                <span>
                  {currentIndex < roundQueue.length - 1
                    ? 'Câu tiếp theo'
                    : roundWrongQuestions.length > 0
                    ? 'Tiếp tục (ôn câu sai)'
                    : 'Sang gói tiếp theo'}
                </span>
                <ArrowRight className="w-4 h-4 m-arrow" />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // 3. ALL COMPLETED VIEW (Chỉ xuất hiện khi toàn bộ câu hỏi của môn đã được chinh phục 100%)
  return (
    <div className="max-w-2xl mx-auto space-y-6 py-4 sm:py-8 animate-enter">
      <div
        className="rounded-2xl p-6 sm:p-8 border space-y-4 text-center"
        style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--line)' }}
      >
        <div className="w-12 h-12 rounded-2xl mx-auto flex items-center justify-center bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
          <Sparkles className="w-6 h-6" />
        </div>
        <div className="space-y-1">
          <h2 className="text-xl sm:text-2xl font-medium tracking-tight" style={{ color: 'var(--ink)' }}>
            Đã hoàn thành toàn bộ {dedupedAll.length} câu {subject}
          </h2>
          <p className="text-sm" style={{ color: 'var(--muted)' }}>
            Không còn câu nào chưa thuộc trong ngân hàng câu hỏi.
          </p>
        </div>
        <div className="flex justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={handleResetProgress}
            className="px-5 min-h-[44px] rounded-xl text-sm font-medium btn-primary"
          >
            Luyện lại từ đầu
          </button>
          <button
            type="button"
            onClick={() => setPhase('setup')}
            className="px-5 min-h-[44px] rounded-xl text-sm font-medium btn-secondary"
          >
            Về menu cấu hình
          </button>
        </div>
      </div>
    </div>
  );
}
