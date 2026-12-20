import { useState } from 'react';
import { BookOpen, CheckCircle2, ChevronLeft, ChevronRight, GraduationCap, RotateCcw, X, XCircle } from 'lucide-react';
import type { FlashcardItem, QuizQuestion } from '../types.ts';

interface StudyModalProps {
  threadTitle: string;
  contextText: string;
  authToken: string | null;
  adminToken: string | null;
  onClose: () => void;
}

export function StudyModal({
  threadTitle,
  contextText,
  authToken,
  adminToken,
  onClose,
}: StudyModalProps) {
  const [mode, setMode] = useState<'quiz' | 'flashcards'>('quiz');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [quiz, setQuiz] = useState<QuizQuestion[]>([]);
  const [flashcards, setFlashcards] = useState<FlashcardItem[]>([]);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [cardIndex, setCardIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const generate = async (targetMode: 'quiz' | 'flashcards') => {
    setMode(targetMode);
    setLoading(true);
    setError('');
    setAnswers({});
    setCardIndex(0);
    setFlipped(false);

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      if (adminToken) headers['X-Admin-Token'] = adminToken;

      const res = await fetch('/api/study', {
        method: 'POST',
        headers,
        body: JSON.stringify({ mode: targetMode, context: contextText }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'Could not generate study deck.');
        return;
      }
      if (targetMode === 'quiz') {
        setQuiz(Array.isArray(data.quiz) ? data.quiz : []);
      } else {
        setFlashcards(Array.isArray(data.flashcards) ? data.flashcards : []);
      }
    } catch {
      setError('Connection error while generating study deck.');
    } finally {
      setLoading(false);
    }
  };

  const score = quiz.reduce((acc, q, idx) => (answers[idx] === q.correctIndex ? acc + 1 : acc), 0);
  const answeredCount = Object.keys(answers).length;
  const activeCard = flashcards[cardIndex];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm">
      <div className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl border border-stone-200 dark:border-slate-800 bg-[#FAF9F6] dark:bg-[#11151D] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-stone-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-serif text-xl font-semibold text-stone-900 dark:text-slate-50 flex items-center gap-2">
              <GraduationCap className="w-5 h-5 text-orange-600 dark:text-amber-400 shrink-0" />
              <span>Study Studio</span>
            </h2>
            <p className="text-xs text-stone-500 dark:text-slate-400 truncate mt-0.5">
              Generated from: {threadTitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Study Studio"
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-stone-500 hover:bg-stone-200/70 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-3 border-b border-stone-200/80 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-stone-200/75 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => void generate('quiz')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                mode === 'quiz'
                  ? 'bg-white dark:bg-slate-800 text-stone-900 dark:text-slate-50 shadow-sm'
                  : 'text-stone-600 dark:text-slate-400'
              }`}
            >
              <GraduationCap className="w-3.5 h-3.5" />
              <span>Quiz (5)</span>
            </button>
            <button
              type="button"
              onClick={() => void generate('flashcards')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                mode === 'flashcards'
                  ? 'bg-white dark:bg-slate-800 text-stone-900 dark:text-slate-50 shadow-sm'
                  : 'text-stone-600 dark:text-slate-400'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Flashcards (6)</span>
            </button>
          </div>

          {mode === 'quiz' && quiz.length > 0 && answeredCount > 0 && (
            <span className="text-xs font-mono font-medium text-orange-700 dark:text-amber-400 tabular-nums">
              Score: {score} / {quiz.length}
            </span>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <p className="text-xs text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900/60 rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          {loading ? (
            <div className="py-12 text-center space-y-2">
              <p className="text-sm font-medium text-stone-700 dark:text-slate-200 animate-pulse">
                Building your {mode === 'quiz' ? 'quiz questions' : 'flashcards'}...
              </p>
              <p className="text-xs text-stone-500 dark:text-slate-400">
                Grounded in your current conversation.
              </p>
            </div>
          ) : mode === 'quiz' ? (
            quiz.length === 0 ? (
              <div className="py-10 text-center space-y-4">
                <p className="text-sm text-stone-600 dark:text-slate-300 max-w-md mx-auto">
                  Test your understanding of this conversation with 5 multiple-choice questions and instant explanations.
                </p>
                <button
                  type="button"
                  onClick={() => void generate('quiz')}
                  className="px-4 py-2 rounded-lg bg-gradient-to-r from-orange-600 to-red-600 text-white text-xs font-semibold hover:opacity-90 cursor-pointer"
                >
                  Generate Quiz
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {quiz.map((q, qIdx) => {
                  const chosen = answers[qIdx];
                  const answered = chosen !== undefined;
                  return (
                    <div
                      key={q.question}
                      className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#151A24] p-4 space-y-3"
                    >
                      <p className="text-sm font-medium text-stone-900 dark:text-slate-100 leading-snug">
                        {qIdx + 1}. {q.question}
                      </p>
                      <div className="grid grid-cols-1 gap-2">
                        {q.options.map((opt, optIdx) => {
                          const isCorrect = optIdx === q.correctIndex;
                          const isSelected = chosen === optIdx;
                          let style =
                            'border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900/60 text-stone-800 dark:text-slate-200 hover:border-orange-400/70';
                          if (answered && isCorrect) {
                            style =
                              'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200';
                          } else if (answered && isSelected && !isCorrect) {
                            style =
                              'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200';
                          }
                          return (
                            <button
                              key={`${qIdx}-${optIdx}`}
                              type="button"
                              disabled={answered}
                              onClick={() => setAnswers((prev) => ({ ...prev, [qIdx]: optIdx }))}
                              className={`text-left px-3 py-2 rounded-lg border text-xs transition-colors flex items-center justify-between gap-2 ${style} ${
                                answered ? 'cursor-default' : 'cursor-pointer'
                              }`}
                            >
                              <span>{opt}</span>
                              {answered && isCorrect && (
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                              )}
                              {answered && isSelected && !isCorrect && (
                                <XCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                      {answered && (
                        <p className="text-xs text-stone-600 dark:text-slate-400 pt-1 leading-relaxed">
                          {q.explanation}
                        </p>
                      )}
                    </div>
                  );
                })}
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => void generate('quiz')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-stone-300 dark:border-slate-700 text-xs font-medium text-stone-700 dark:text-slate-200 hover:bg-stone-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>New quiz</span>
                  </button>
                </div>
              </div>
            )
          ) : flashcards.length === 0 ? (
            <div className="py-10 text-center space-y-4">
              <p className="text-sm text-stone-600 dark:text-slate-300 max-w-md mx-auto">
                Turn key dates, people, and concepts from this chat into interactive flip flashcards.
              </p>
              <button
                type="button"
                onClick={() => void generate('flashcards')}
                className="px-4 py-2 rounded-lg bg-gradient-to-r from-orange-600 to-red-600 text-white text-xs font-semibold hover:opacity-90 cursor-pointer"
              >
                Generate Flashcards
              </button>
            </div>
          ) : (
            activeCard && (
              <div className="space-y-4">
                <button
                  type="button"
                  onClick={() => setFlipped((f) => !f)}
                  className="w-full min-h-[210px] rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#151A24] p-7 flex flex-col items-center justify-center text-center shadow-sm hover:border-orange-400/70 transition-colors cursor-pointer"
                >
                  <p className="text-[11px] font-medium text-orange-700 dark:text-amber-400 mb-3">
                    {flipped ? 'Answer' : 'Prompt'} · Click to flip
                  </p>
                  <p className="font-serif text-xl sm:text-2xl font-medium text-stone-900 dark:text-slate-50 leading-snug">
                    {flipped ? activeCard.back : activeCard.front}
                  </p>
                  {activeCard.dateHint && (
                    <p className="mt-4 text-xs font-mono text-stone-500 dark:text-slate-400">
                      {activeCard.dateHint}
                    </p>
                  )}
                </button>
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    disabled={cardIndex === 0}
                    onClick={() => {
                      setCardIndex((i) => Math.max(0, i - 1));
                      setFlipped(false);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-stone-300 dark:border-slate-700 text-xs font-medium disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Prev</span>
                  </button>
                  <span className="text-xs font-mono text-stone-500 dark:text-slate-400 tabular-nums">
                    {cardIndex + 1} / {flashcards.length}
                  </span>
                  <button
                    type="button"
                    disabled={cardIndex === flashcards.length - 1}
                    onClick={() => {
                      setCardIndex((i) => Math.min(flashcards.length - 1, i + 1));
                      setFlipped(false);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-stone-300 dark:border-slate-700 text-xs font-medium disabled:opacity-40 cursor-pointer"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}
