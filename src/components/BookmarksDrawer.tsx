import { Bookmark, Check, Copy, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { PLAN_MAP } from '../lib/plans.ts';
import type { BookmarkItem } from '../types.ts';

interface BookmarksDrawerProps {
  bookmarks: BookmarkItem[];
  onRemove: (id: string) => void;
  onClose: () => void;
}

export function BookmarksDrawer({ bookmarks, onRemove, onClose }: BookmarksDrawerProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      setCopiedId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="fixed inset-0 bg-black/45 backdrop-blur-[1px]" onClick={onClose} />
      <aside className="relative z-10 w-full max-w-md h-full bg-[#FAF9F6] dark:bg-[#10141C] border-l border-stone-200 dark:border-slate-800 shadow-2xl flex flex-col">
        <div className="px-5 py-4 border-b border-stone-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bookmark className="w-4 h-4 text-orange-600 dark:text-amber-400" />
            <h2 className="font-serif text-xl font-semibold text-stone-900 dark:text-slate-50">
              Saved notes
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close saved notes"
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-stone-500 hover:bg-stone-200/70 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {bookmarks.length === 0 ? (
            <p className="text-sm text-stone-500 dark:text-slate-400 text-center py-12 px-4">
              Click the bookmark icon on any Agni reply to save key notes and timelines here.
            </p>
          ) : (
            bookmarks.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#151A24] p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-medium text-orange-700 dark:text-amber-400 truncate">
                    {PLAN_MAP[item.tier]?.name ?? 'Agni'} · {item.threadTitle}
                  </p>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleCopy(item.id, item.content)}
                      aria-label="Copy saved note"
                      className="text-stone-500 hover:text-stone-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
                    >
                      {copiedId === item.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemove(item.id)}
                      aria-label="Remove saved note"
                      className="text-stone-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <p className="text-xs text-stone-700 dark:text-slate-300 leading-relaxed line-clamp-6 whitespace-pre-wrap">
                  {item.content}
                </p>
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
}
