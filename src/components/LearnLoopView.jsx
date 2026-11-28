import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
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

  // Session state: 'setup' | 'studying' | 'round_summary' | 'all_completed'
  const [phase, setPhase] = useState('setup');
  const [roundNumber, setRoundNumber] = useState(1);
  const [initialBatch, setInitialBatch] = useState([]);
  const [roundQueue, setRoundQueue] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [roundAnswers, setRoundAnswers] = useState({});
  const [roundWrongQuestions, setRoundWrongQuestions] = useState([]);
  const [roundCorrectCount, setRoundCorrectCount] = useState(0);
  const [totalMistakes, setTotalMistakes] = useState(0);
  const [isAdvancing, setIsAdvancing] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);

  const advanceTimerRef = useRef(null);

  const dedupedAll = useMemo(() => dedupeQuestions(allQuestions), [allQuestions]);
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
  };

  // Next luôn sang gói mới mà không hiển thị màn hình chúc mừng hay đã hoàn thành
  const startNextBatch = (updatedCompletedIds = null) => {
    if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    const effectiveCompleted = updatedCompletedIds || completedIds;
    const compSet = new Set(effectiveCompleted);

    let base = [];
    if (sourceFilter === 'UNLEARNED') {
      base = dedupedAll.filter((q) => !compSet.has(q.id));
      if (base.length === 0) {
        setPhase('all_completed');
        return;
      }
    } else if (sourceFilter === 'BOOKMARKED') {
      base = dedupedAll.filter((q) => bookmarks.includes(q.id));
    } else if (sourceFilter === 'ALL') {
      base = dedupedAll;
    } else {
      base = dedupeQuestions(allQuestions.filter((q) => q.exam === sourceFilter));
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
    }, 2200);
  };

  const startWrongLoopRound = () => {
    if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    const nextQueue = [...roundWrongQuestions];
    if (nextQueue.length === 0) return;
    nextQueue.sort(() => 0.5 - Math.random());
    setRoundQueue(nextQueue);
    setRoundNumber((prev) => prev + 1);
    setCurrentIndex(0);
    setRoundAnswers({});
    setRoundWrongQuestions([]);
    setRoundCorrectCount(0);
    setIsAdvancing(false);
    setPhase('studying');
  };

  const currQ = roundQueue[currentIndex];
  const requiredLen = currQ ? Math.max(1, (currQ.correctAnswer || '').length) : 1;
  const currentAnswerState = roundAnswers[currentIndex] || null;
  const isSubmitted = Boolean(currentAnswerState?.isSubmitted);
  const selectedAns = currentAnswerState?.selectedAns || '';
  const isCurrentCorrect = Boolean(currentAnswerState?.isCorrect);

  const finishOrNextRound = (currentWrongList) => {
    if (currentWrongList.length === 0) {
      // Làm xong sạch lỗi -> Lưu tiến độ và NEXT LUÔN sang gói tiếp theo, không hiện chúc mừng
      const batchIds = initialBatch.map((q) => q.id);
      const nextCompleted = Array.from(new Set([...completedIds, ...batchIds]));
      setCompletedIds(nextCompleted);
      startNextBatch(nextCompleted);
    } else {
      setPhase('round_summary');
    }
  };

  const evaluateAnswer = (ansStr, question) => {
    const correct = isAnswerMatch(ansStr, question.correctAnswer);

    setRoundAnswers((prev) => ({
      ...prev,
      [currentIndex]: {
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
        if (currentIndex < roundQueue.length - 1) {
          setCurrentIndex((prev) => prev + 1);
        } else {
          finishOrNextRound(roundWrongQuestions);
        }
      }, 150);
    } else {
      setTotalMistakes((prev) => prev + 1);
      const nextWrong = roundWrongQuestions.some((item) => item.id === question.id)
        ? roundWrongQuestions
        : [...roundWrongQuestions, question];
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
    const nextWrong = roundWrongQuestions.some((item) => item.id === currQ.id)
      ? roundWrongQuestions
      : [...roundWrongQuestions, currQ];
    setRoundWrongQuestions(nextWrong);
  };

  const handleResetProgress = () => {
    if (window.confirm(`Đặt lại toàn bộ tiến độ học cuốn chiếu môn ${subject}?`)) {
      setCompletedIds([]);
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
              Đúng là next luôn • Hết gói tự nhảy gói mới liên tục
            </span>
          </div>

          <h1
            className="text-3xl sm:text-4xl font-medium tracking-tight leading-[1.1]"
            style={{ color: 'var(--ink)' }}
          >
            Học từng gói 10–30 câu.{' '}
            <span style={{ color: 'var(--muted)' }}>
              Đúng tự qua, sai tự lọc làm lại, xong tự nhảy tiếp.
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
              Sẵn sàng học <strong style={{ color: 'var(--ink)' }}>{actualBatchCount} câu</strong>. Đúng tự động nhảy, hết gói tự sang gói mới liên tục.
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
        {/* Toast thông báo chuyển gói gọn nhẹ không chặn màn hình */}
        {toastMessage && (
          <div className="sticky top-20 z-40 w-full flex justify-center pointer-events-none">
            <div className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs sm:text-sm font-medium shadow-lg animate-enter flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              <span>{toastMessage}</span>
            </div>
          </div>
        )}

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
                  roundNumber === 1
                    ? 'bg-[var(--inv-bg)] text-[var(--inv-ink)]'
                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                }`}
              >
                {roundNumber === 1 ? 'Vòng 1' : `Vòng ${roundNumber} (Ôn câu sai)`}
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

          {/* Error Feedback only if wrong (No celebration box if correct) */}
          {isSubmitted && !isCurrentCorrect && (
            <div className="pt-4 border-t space-y-3" style={{ borderColor: 'var(--line)' }}>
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
          )}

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
                    ? `Xem tổng kết vòng ${roundNumber}`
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

  // 3. ROUND SUMMARY (Has wrong questions -> Loop back!)
  if (phase === 'round_summary') {
    return (
      <div className="max-w-2xl mx-auto space-y-6 py-4 sm:py-8 animate-enter">
        <div
          className="rounded-2xl p-6 sm:p-8 border space-y-6"
          style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--line)' }}
        >
          <div className="space-y-2">
            <span className="font-mono text-xs px-2.5 py-1 rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 font-medium">
              Vòng {roundNumber}
            </span>
            <h2 className="text-2xl sm:text-3xl font-medium tracking-tight" style={{ color: 'var(--ink)' }}>
              Còn {roundWrongQuestions.length} câu cần làm lại
            </h2>
            <p className="text-sm" style={{ color: 'var(--muted)' }}>
              Đúng {roundCorrectCount}/{roundQueue.length} câu. Bấm bên dưới để quay lại làm lại ngay các câu chưa đúng.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10">
              <div className="font-mono text-2xl font-medium text-emerald-600 dark:text-emerald-400">
                {roundCorrectCount}
              </div>
              <div className="text-xs mt-1 text-emerald-700 dark:text-emerald-300">Đã đúng vòng này</div>
            </div>
            <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/10">
              <div className="font-mono text-2xl font-medium text-rose-600 dark:text-rose-400">
                {roundWrongQuestions.length}
              </div>
              <div className="text-xs mt-1 text-rose-700 dark:text-rose-300">Sẽ ôn lại ngay</div>
            </div>
          </div>

          {/* Preview wrong list */}
          <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
            {roundWrongQuestions.map((q) => (
              <div
                key={q.id}
                className="p-3 rounded-xl border text-xs sm:text-sm flex items-start gap-2.5"
                style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--line)' }}
              >
                <span className="font-mono text-xs px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-600 dark:text-rose-400 shrink-0">
                  #{q.questionNumber}
                </span>
                <span className="line-clamp-2" style={{ color: 'var(--ink)' }}>
                  {q.question}
                </span>
              </div>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              type="button"
              onClick={startWrongLoopRound}
              className="group flex-1 min-h-[48px] px-6 rounded-xl font-medium text-sm sm:text-base inline-flex items-center justify-center gap-2 btn-primary"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Quay lại ôn {roundWrongQuestions.length} câu sai</span>
              <ArrowRight className="w-4 h-4 m-arrow" />
            </button>
            <button
              type="button"
              onClick={() => setPhase('setup')}
              className="min-h-[48px] px-5 rounded-xl font-medium text-sm btn-secondary"
            >
              Đổi gói khác
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 4. ALL COMPLETED VIEW (Chỉ xuất hiện khi toàn bộ câu hỏi của môn đã được chinh phục 100%)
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
