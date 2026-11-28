import React, { useState, useEffect, useMemo } from 'react';
import {
  Bookmark,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  FileText,
  Image as ImageIcon,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { dedupeQuestions, formatOptionsText } from '../utils/questionUtils';

const PAGE_SIZES = [20, 50, 'ALL'];

export default function CramSheetView({
  subject,
  allQuestions,
  bookmarks,
  toggleBookmark,
  onOpenImage,
}) {
  const storagePrefix = subject === 'PRM393' ? 'prm' : subject.toLowerCase();
  const masteredKey = `${storagePrefix}_cram_mastered_ids`;

  const [masteredIds, setMasteredIds] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(masteredKey) || '[]');
    } catch {
      return [];
    }
  });

  const [filterExam, setFilterExam] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('unmastered'); // 'unmastered' | 'all' | 'mastered'
  const [search, setSearch] = useState('');
  const [hideAnswers, setHideAnswers] = useState(false);
  const [revealedIds, setRevealedIds] = useState([]);
  const [showExplanations, setShowExplanations] = useState(false);
  const [expandedExpIds, setExpandedExpIds] = useState([]);
  const [pageSize, setPageSize] = useState(20);
  const [page, setPage] = useState(1);

  const dedupedAll = useMemo(() => dedupeQuestions(allQuestions), [allQuestions]);
  const exams = useMemo(
    () => Array.from(new Set(allQuestions.map((q) => q.exam))),
    [allQuestions]
  );

  useEffect(() => {
    try {
      localStorage.setItem(masteredKey, JSON.stringify(masteredIds));
    } catch {}
  }, [masteredIds, masteredKey]);

  const masteredSet = useMemo(() => new Set(masteredIds), [masteredIds]);

  const baseList = useMemo(() => {
    if (filterExam === 'BOOKMARKED') {
      return dedupedAll.filter((q) => bookmarks.includes(q.id));
    }
    if (filterExam !== 'ALL') {
      return dedupeQuestions(allQuestions.filter((q) => q.exam === filterExam));
    }
    return dedupedAll;
  }, [dedupedAll, allQuestions, filterExam, bookmarks]);

  const counts = useMemo(() => {
    let mastered = 0;
    baseList.forEach((q) => {
      if (masteredSet.has(q.id)) mastered++;
    });
    return {
      all: baseList.length,
      mastered,
      unmastered: baseList.length - mastered,
    };
  }, [baseList, masteredSet]);

  const filteredList = useMemo(() => {
    const term = search.trim().toLowerCase();
    return baseList.filter((q) => {
      const isMastered = masteredSet.has(q.id);
      if (statusFilter === 'unmastered' && isMastered) return false;
      if (statusFilter === 'mastered' && !isMastered) return false;
      if (term) {
        const rightText = formatOptionsText(q.options, q.correctAnswer).toLowerCase();
        const inQ = q.question.toLowerCase().includes(term);
        const inExp = (q.explanation || '').toLowerCase().includes(term);
        if (!inQ && !rightText.includes(term) && !inExp) return false;
      }
      return true;
    });
  }, [baseList, masteredSet, statusFilter, search]);

  const totalPages =
    pageSize === 'ALL' ? 1 : Math.max(1, Math.ceil(filteredList.length / pageSize));

  useEffect(() => {
    setPage(1);
  }, [filterExam, statusFilter, search, pageSize]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const visibleList = useMemo(() => {
    if (pageSize === 'ALL') return filteredList;
    const start = (page - 1) * pageSize;
    return filteredList.slice(start, start + pageSize);
  }, [filteredList, page, pageSize]);

  const toggleMastered = (id) => {
    setMasteredIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleReveal = (id) => {
    setRevealedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleExplanation = (id) => {
    setExpandedExpIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleToggleHideAll = () => {
    setHideAnswers((prev) => !prev);
    setRevealedIds([]);
  };

  const handleResetMastered = () => {
    if (window.confirm(`Đặt lại danh sách đã thuộc của môn ${subject}?`)) {
      setMasteredIds([]);
    }
  };

  const progressPct = counts.all > 0 ? Math.round((counts.mastered / counts.all) * 100) : 0;

  return (
    <div className="max-w-4xl mx-auto space-y-5 py-3 sm:py-6 animate-enter">
      {/* Header & Progress */}
      <div
        className="rounded-2xl p-5 sm:p-6 border space-y-4"
        style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--line)' }}
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span
                className="font-mono text-xs px-2 py-0.5 rounded font-medium"
                style={{ backgroundColor: 'var(--inv-bg)', color: 'var(--inv-ink)' }}
              >
                Ôn cấp tốc • {subject}
              </span>
              <span className="font-mono text-xs" style={{ color: 'var(--muted)' }}>
                Chỉ hiện đáp án đúng (bỏ 3 đáp án nhiễu)
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-medium tracking-tight" style={{ color: 'var(--ink)' }}>
              Đọc nhanh, che đáp án tự dò &amp; gạch bỏ câu đã thuộc
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="font-mono text-lg font-semibold tabular-nums" style={{ color: 'var(--ink)' }}>
              {progressPct}%
            </span>
            {counts.mastered > 0 && (
              <button
                type="button"
                onClick={handleResetMastered}
                className="px-2.5 py-1.5 rounded-lg text-xs font-medium btn-secondary inline-flex items-center gap-1"
                title="Đặt lại danh sách đã thuộc"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Đặt lại</span>
              </button>
            )}
          </div>
        </div>

        {/* Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex justify-between font-mono text-xs" style={{ color: 'var(--muted)' }}>
            <span>
              Đã thuộc {counts.mastered}/{counts.all} câu
            </span>
            <span>Còn {counts.unmastered} câu chưa thuộc</span>
          </div>
          <div className="w-full h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--surface)' }}>
            <div
              className="h-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Primary Controls Bar */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={handleToggleHideAll}
            className={`px-3.5 min-h-[40px] rounded-xl text-xs sm:text-sm font-medium inline-flex items-center gap-2 border transition-colors ${
              hideAnswers
                ? 'bg-[var(--inv-bg)] text-[var(--inv-ink)] border-[var(--inv-bg)]'
                : 'btn-secondary'
            }`}
          >
            {hideAnswers ? <EyeOff className="w-4 h-4 text-[#a1ffcb]" /> : <Eye className="w-4 h-4" />}
            <span>{hideAnswers ? 'Đang che đáp án (chạm để xem)' : 'Che đáp án để tự dò'}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowExplanations((prev) => !prev)}
            className={`px-3 min-h-[40px] rounded-xl text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 border transition-colors ${
              showExplanations
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                : 'btn-secondary'
            }`}
          >
            <FileText className="w-4 h-4" />
            <span>{showExplanations ? 'Đang hiện giải thích' : 'Hiện giải thích'}</span>
          </button>

          {hideAnswers && revealedIds.length > 0 && (
            <button
              type="button"
              onClick={() => setRevealedIds([])}
              className="px-3 min-h-[40px] rounded-xl text-xs font-medium btn-secondary"
            >
              Che lại tất cả ({revealedIds.length})
            </button>
          )}
        </div>

        {/* Filters Row */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 pt-1">
          {/* Status Tabs */}
          <div
            className="sm:col-span-5 flex items-center p-1 rounded-xl border text-xs font-medium"
            style={{ backgroundColor: 'var(--surface)', borderColor: 'var(--line)' }}
          >
            {[
              { id: 'unmastered', label: `Chưa thuộc (${counts.unmastered})` },
              { id: 'all', label: `Tất cả (${counts.all})` },
              { id: 'mastered', label: `Đã thuộc (${counts.mastered})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className="flex-1 py-1.5 px-2 rounded-lg transition-colors truncate"
                style={
                  statusFilter === tab.id
                    ? { backgroundColor: 'var(--bg)', color: 'var(--ink)' }
                    : { color: 'var(--muted)' }
                }
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Exam Filter */}
          <div className="sm:col-span-4">
            <select
              value={filterExam}
              onChange={(e) => setFilterExam(e.target.value)}
              aria-label="Lọc theo mã đề"
              className="w-full px-3 min-h-[40px] rounded-xl text-xs font-medium border focus:outline-none"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--line)',
                color: 'var(--ink)',
              }}
            >
              <option value="ALL">Tất cả không trùng ({dedupedAll.length})</option>
              {bookmarks.length > 0 && (
                <option value="BOOKMARKED">Đã đánh dấu ({bookmarks.length})</option>
              )}
              {exams.map((ex) => (
                <option key={ex} value={ex}>
                  {ex}
                </option>
              ))}
            </select>
          </div>

          {/* Search */}
          <div className="sm:col-span-3 relative">
            <Search
              className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--muted)' }}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Lọc nhanh..."
              className="w-full pl-8 pr-8 min-h-[40px] rounded-xl border text-xs focus:outline-none"
              style={{
                backgroundColor: 'var(--surface)',
                borderColor: 'var(--line)',
                color: 'var(--ink)',
              }}
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1"
                style={{ color: 'var(--muted)' }}
                aria-label="Xóa tìm kiếm"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Pagination Top Info */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <span className="font-mono text-xs" style={{ color: 'var(--muted)' }}>
          Hiển thị {visibleList.length} / {filteredList.length} câu
          {pageSize !== 'ALL' && totalPages > 1 ? ` • Trang ${page}/${totalPages}` : ''}
        </span>

        <div className="flex items-center gap-1.5 text-xs">
          <span style={{ color: 'var(--muted)' }}>Mỗi trang:</span>
          {PAGE_SIZES.map((sz) => (
            <button
              key={sz}
              type="button"
              onClick={() => setPageSize(sz)}
              className="px-2 py-1 rounded-md font-mono text-xs border transition-colors"
              style={
                pageSize === sz
                  ? {
                      backgroundColor: 'var(--action)',
                      color: 'var(--action-ink)',
                      borderColor: 'var(--action)',
                    }
                  : {
                      backgroundColor: 'var(--surface)',
                      color: 'var(--muted)',
                      borderColor: 'var(--line)',
                    }
              }
            >
              {sz === 'ALL' ? 'Tất cả' : sz}
            </button>
          ))}
        </div>
      </div>

      {/* Empty State */}
      {visibleList.length === 0 ? (
        <div
          className="rounded-2xl p-10 border text-center space-y-3"
          style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--line)' }}
        >
          <CheckCircle2 className="w-10 h-10 mx-auto text-emerald-500" />
          <div className="text-base font-medium" style={{ color: 'var(--ink)' }}>
            {statusFilter === 'unmastered' && counts.all > 0 && !search
              ? 'Bạn đã thuộc sạch toàn bộ câu trong bộ lọc này!'
              : 'Không tìm thấy câu hỏi nào phù hợp.'}
          </div>
          <div className="flex justify-center gap-2 pt-1">
            {statusFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className="px-4 min-h-[40px] rounded-xl text-xs sm:text-sm font-medium btn-secondary"
              >
                Xem tất cả ({counts.all})
              </button>
            )}
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="px-4 min-h-[40px] rounded-xl text-xs sm:text-sm font-medium btn-primary"
              >
                Xóa từ khóa
              </button>
            )}
          </div>
        </div>
      ) : (
        /* Cram Sheet List */
        <div className="space-y-2.5">
          {visibleList.map((q, idx) => {
            const isMastered = masteredSet.has(q.id);
            const isBookmarked = bookmarks.includes(q.id);
            const isAnswerVisible = !hideAnswers || revealedIds.includes(q.id);
            const isExpVisible = showExplanations || expandedExpIds.includes(q.id);
            const answerText = formatOptionsText(q.options, q.correctAnswer);
            const displayIndex =
              pageSize === 'ALL' ? idx + 1 : (page - 1) * pageSize + idx + 1;

            return (
              <div
                key={q.id}
                className={`rounded-xl border p-4 sm:p-5 space-y-3 transition-all ${
                  isMastered ? 'opacity-70' : ''
                }`}
                style={{ backgroundColor: 'var(--bg)', borderColor: 'var(--line)' }}
              >
                {/* Row Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="font-mono text-xs px-2 py-0.5 rounded font-medium"
                        style={{ backgroundColor: 'var(--surface)', color: 'var(--ink)' }}
                      >
                        {displayIndex}. #{q.questionNumber}
                      </span>
                      <span className="font-mono text-xs truncate max-w-[200px]" style={{ color: 'var(--muted)' }}>
                        {q.exam}
                      </span>
                    </div>

                    <h2
                      className={`text-sm sm:text-base font-medium leading-snug ${
                        isMastered ? 'line-through decoration-emerald-500/60' : ''
                      }`}
                      style={{ color: 'var(--ink)' }}
                    >
                      {q.question}
                    </h2>
                  </div>

                  {/* Quick Actions */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleBookmark(q.id)}
                      className="w-8 h-8 rounded-lg flex items-center justify-center btn-secondary"
                      title={isBookmarked ? 'Bỏ đánh dấu' : 'Đánh dấu'}
                      aria-label="Đánh dấu câu hỏi"
                    >
                      <Bookmark
                        className={`w-3.5 h-3.5 ${
                          isBookmarked ? 'text-amber-500 fill-amber-500' : ''
                        }`}
                      />
                    </button>

                    {q.image && (
                      <button
                        type="button"
                        onClick={() => onOpenImage(q.image)}
                        className="w-8 h-8 rounded-lg flex items-center justify-center btn-secondary"
                        title="Xem ảnh gốc"
                        aria-label="Xem ảnh gốc"
                      >
                        <ImageIcon className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => toggleMastered(q.id)}
                      className={`min-h-[32px] px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 border transition-colors ${
                        isMastered
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                          : 'btn-secondary'
                      }`}
                      title={isMastered ? 'Bỏ đánh dấu đã thuộc' : 'Gạch bỏ — Đã thuộc'}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{isMastered ? 'Đã thuộc' : 'Thuộc'}</span>
                    </button>
                  </div>
                </div>

                {/* Single Clean Correct Answer Box (Click to reveal when hidden) */}
                <div
                  onClick={() => hideAnswers && toggleReveal(q.id)}
                  className={`p-3 sm:p-3.5 rounded-xl border transition-all flex items-start justify-between gap-3 ${
                    hideAnswers ? 'cursor-pointer' : ''
                  } ${
                    isAnswerVisible
                      ? 'border-emerald-500/40 bg-emerald-500/10'
                      : 'border-dashed border-[var(--line-strong)] bg-[var(--surface)] hover:border-[var(--ink)]'
                  }`}
                >
                  {isAnswerVisible ? (
                    <div className="flex items-start gap-2.5 flex-1 min-w-0">
                      <span className="font-mono text-xs font-semibold px-2 py-0.5 rounded bg-emerald-600 text-white shrink-0 mt-0.5">
                        {q.correctAnswer}
                      </span>
                      <span className="text-sm sm:text-base font-medium leading-snug text-emerald-950 dark:text-emerald-100">
                        {answerText}
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between w-full gap-2 py-0.5">
                      <span className="text-sm blur-[5px] select-none opacity-60 truncate">
                        {answerText}
                      </span>
                      <span
                        className="font-mono text-xs px-2 py-0.5 rounded shrink-0 inline-flex items-center gap-1"
                        style={{ backgroundColor: 'var(--bg)', color: 'var(--ink)' }}
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Chạm để xem
                      </span>
                    </div>
                  )}

                  {q.explanation && isAnswerVisible && !showExplanations && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleExplanation(q.id);
                      }}
                      className="text-xs font-medium text-emerald-700 dark:text-emerald-300 hover:underline shrink-0 pt-0.5"
                    >
                      {isExpVisible ? 'Ẩn giải thích' : 'Giải thích'}
                    </button>
                  )}
                </div>

                {/* Optional Explanation */}
                {q.explanation && isAnswerVisible && isExpVisible && (
                  <div
                    className="p-3 rounded-xl border text-xs sm:text-sm leading-relaxed"
                    style={{
                      backgroundColor: 'var(--surface)',
                      borderColor: 'var(--line)',
                      color: 'var(--muted)',
                    }}
                  >
                    <span className="font-medium" style={{ color: 'var(--ink)' }}>
                      Giải thích:{' '}
                    </span>
                    {q.explanation}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Bottom Pagination */}
      {pageSize !== 'ALL' && totalPages > 1 && (
        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => {
              setPage((p) => Math.max(1, p - 1));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="px-4 min-h-[42px] rounded-xl text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 btn-secondary disabled:opacity-40"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Trang trước</span>
          </button>

          <span className="font-mono text-xs" style={{ color: 'var(--muted)' }}>
            Trang {page} / {totalPages}
          </span>

          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => {
              setPage((p) => Math.min(totalPages, p + 1));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="px-4 min-h-[42px] rounded-xl text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 btn-primary disabled:opacity-40"
          >
            <span>Trang sau</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
}
