import {
  ChevronLeft,
  Mic,
  Search,
  SquarePen,
  X,
} from 'lucide-react';
import React, {useEffect, useMemo, useRef, useState} from 'react';
import type {NoteItem, ResolvedNoteView} from '../types';
import {getNonEmptyLines} from '../utils/listEngine';

interface UserNotesViewProps {
  folderTitle: string;
  onUpdateFolderTitle: (title: string) => void;
  timestampHeaderText?: string;
  onUpdateTimestampHeaderText?: (text: string) => void;
  resolvedNotes: ResolvedNoteView[];
  onBackToHome: () => void;
  onUpdateNote: (note: NoteItem) => void;
  onCreateNormalNote: () => string;
  isExiting?: boolean;
  skipEnterAnimation?: boolean;
}

function formatNoteDate(timestamp: number): string {
  const date = new Date(timestamp);
  const now = new Date();
  const isSameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (isSameDay) {
    return date.toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'});
  }
  const diffDays = (now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24);
  if (diffDays > 0 && diffDays < 7) {
    return date.toLocaleDateString([], {weekday: 'long'});
  }
  return date.toLocaleDateString([], {
    month: 'numeric',
    day: 'numeric',
    year: '2-digit',
  });
}

function getPreviewSnippet(resolved: ResolvedNoteView): string {
  if (resolved.isSpecial99List && resolved.entries.length > 0) {
    return `1. ${resolved.entries[0].name}`;
  }
  const lines = getNonEmptyLines(resolved.note.content);
  return lines[0] || 'No additional text';
}

export const UserNotesView: React.FC<UserNotesViewProps> = ({
  folderTitle,
  resolvedNotes,
  onBackToHome,
  onUpdateNote,
  onCreateNormalNote,
  isExiting = false,
  skipEnterAnimation = false,
}) => {
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [closingNoteId, setClosingNoteId] = useState<string | null>(null);
  const [isNotePresented, setIsNotePresented] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const openNote = (noteId: string) => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setClosingNoteId(null);
    setSelectedNoteId(noteId);
    setIsNotePresented(false);
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = window.requestAnimationFrame(() => {
        setIsNotePresented(true);
        rafRef.current = null;
      });
    });
  };

  const closeNote = () => {
    if (!selectedNoteId) return;
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setClosingNoteId(selectedNoteId);
    setSelectedNoteId(null);
    setIsNotePresented(false);
    closeTimerRef.current = window.setTimeout(() => {
      setClosingNoteId(null);
      closeTimerRef.current = null;
    }, 300);
  };

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = resolvedNotes.filter((item) => {
      if (!q) return true;
      const titleMatch = item.note.title.toLowerCase().includes(q);
      if (item.isSpecial99List) {
        return (
          titleMatch ||
          item.entries.some((e) => e.name.toLowerCase().includes(q))
        );
      }
      return titleMatch || item.note.content.toLowerCase().includes(q);
    });

    return [...list].sort((a, b) => b.note.updatedAt - a.note.updatedAt);
  }, [resolvedNotes, searchQuery]);

  const displayedNoteId = selectedNoteId ?? closingNoteId;
  const activeResolved = useMemo(
    () => resolvedNotes.find((r) => r.note.id === displayedNoteId) ?? null,
    [resolvedNotes, displayedNoteId],
  );

  // Sync background colors seamlessly across status bar, document, and view containers
  useEffect(() => {
    if (isExiting) return;
    const bg = selectedNoteId ? '#FFFFFF' : '#F2F2F7';
    document.body.style.backgroundColor = bg;
    document.documentElement.style.backgroundColor = bg;
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', bg);
    }
  }, [isExiting, selectedNoteId]);

  // PREVENT SCROLLING BEYOND TOP ON USER MODE NOTE PAGE
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el || !selectedNoteId) return;

    let touchStartY = 0;

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches && e.touches.length > 0) {
        touchStartY = e.touches[0].clientY;
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!e.touches || e.touches.length === 0) return;
      const currentY = e.touches[0].clientY;
      const isPullingDown = currentY > touchStartY;

      // If at or above the top (scrollTop <= 0) and user pulls down, cancel it completely
      if (el.scrollTop <= 0 && isPullingDown) {
        if (e.cancelable) {
          e.preventDefault();
        }
      }
    };

    el.addEventListener('touchstart', handleTouchStart, {passive: true});
    el.addEventListener('touchmove', handleTouchMove, {passive: false});

    return () => {
      el.removeEventListener('touchstart', handleTouchStart);
      el.removeEventListener('touchmove', handleTouchMove);
    };
  }, [selectedNoteId]);

  // Allow in-place editing of item names on the note page
  const handleEditItemName = (
    note: NoteItem,
    oldEntryName: string,
    newEntryName: string,
  ) => {
    const lines = note.content.split(/\r?\n/);
    const updatedLines = lines.map((line) => {
      const trimmed = line.trim();
      const hasHash =
        /\s*#$/.test(trimmed) ||
        /^#\s+/.test(trimmed) ||
        /(?:^|\s)#(?:\s|$)/.test(trimmed);
      const clean = trimmed
        .replace(/\s*#+\s*$/, '')
        .replace(/^#+\s+/, '')
        .replace(/\s+#(?=\s|$)/g, '')
        .trim();

      if (clean === oldEntryName) {
        return hasHash ? `${newEntryName.trim()} #` : newEntryName.trim();
      }
      return line;
    });

    onUpdateNote({
      ...note,
      content: updatedLines.join('\n'),
      updatedAt: Date.now(),
    });
  };

  const renderNotePage = () => {
    if (!activeResolved) return null;
    const {note, isSpecial99List, entries} = activeResolved;

    return (
      <div
        className={`absolute inset-0 z-20 flex flex-col bg-white text-neutral-900 overflow-hidden select-text shadow-[-8px_0_24px_rgba(0,0,0,0.08)] transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
          isNotePresented ? 'translate-x-0' : 'translate-x-full'
        } ${!selectedNoteId ? 'pointer-events-none' : ''}`}
        style={{
          width: '100%',
          height: '100%',
          backgroundColor: '#ffffff',
          willChange: 'transform',
        }}
      >
        {/* Fixed full-width opaque top bar (no backdrop-filter) */}
        <header
          aria-hidden="true"
          className="fixed top-0 left-0 right-0 z-30 w-full box-border bg-white pointer-events-none"
          style={{
            paddingTop: 'env(safe-area-inset-top, 0px)',
            height: 'calc(env(safe-area-inset-top, 0px) + 14px)',
          }}
        />
        {/* Note Scrollable Body */}
        <div
          ref={scrollContainerRef}
          className="flex-1 w-full overflow-y-auto overscroll-none bg-white"
          style={{
            overscrollBehaviorY: 'none',
            overscrollBehavior: 'none',
            WebkitOverflowScrolling: 'touch',
            backgroundColor: '#ffffff',
          }}
        >
          <main
            className="mx-auto w-full max-w-3xl px-5 pb-28 bg-white"
            style={{
              paddingTop: 'calc(env(safe-area-inset-top, 0px) + 20px)',
            }}
          >
            {/* Editable Note Title */}
            <div>
              <input
                type="text"
                value={note.title}
                onChange={(e) =>
                  onUpdateNote({
                    ...note,
                    title: e.target.value,
                    updatedAt: Date.now(),
                  })
                }
                placeholder="Title"
                className="w-full bg-transparent font-display text-[28px] sm:text-[32px] font-bold leading-[1.2] tracking-[-0.02em] text-[#2C2C2E] placeholder:text-neutral-300 focus:outline-none"
              />
            </div>

            {/* Note Content / Secret Numbered List View (matching regular note typography) */}
            {isSpecial99List ? (
              <div className="mt-4">
                <ol className="space-y-1">
                  {entries.map((entry) => (
                    <li
                      key={`${entry.number}-${entry.name}`}
                      className="flex items-baseline gap-2.5 py-0.5"
                    >
                      <span className="w-9 shrink-0 text-right font-normal text-[17px] sm:text-[18px] leading-[1.52] text-[#8E8E93] tabular-nums select-none">
                        {entry.number}.
                      </span>
                      <input
                        type="text"
                        value={entry.name}
                        onChange={(e) =>
                          handleEditItemName(note, entry.name, e.target.value)
                        }
                        className="flex-1 bg-transparent text-[17px] sm:text-[18px] font-normal leading-[1.52] text-[#3A3A3C] focus:outline-none rounded px-1 -mx-1"
                      />
                    </li>
                  ))}
                </ol>
              </div>
            ) : (
              <div className="mt-4">
                <textarea
                  value={note.content}
                  onChange={(e) =>
                    onUpdateNote({
                      ...note,
                      content: e.target.value,
                      updatedAt: Date.now(),
                    })
                  }
                  placeholder="Start writing..."
                  rows={22}
                  className="w-full flex-1 resize-none bg-transparent text-[17px] sm:text-[18px] font-normal leading-[1.52] text-[#3A3A3C] placeholder:text-neutral-300 focus:outline-none"
                />
              </div>
            )}
          </main>
        </div>

        {/* Bottom Left Corner Circular "<" Back Button */}
        <footer
          className="pointer-events-none absolute bottom-0 left-0 right-0 z-30 px-4 pt-2"
          style={{
            paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 14px)',
            background:
              'linear-gradient(180deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.75) 52%, rgba(255,255,255,0.96) 100%)',
          }}
        >
          <div className="pointer-events-auto mx-auto flex max-w-3xl items-center">
            <button
              type="button"
              onClick={closeNote}
              aria-label={`Back to ${folderTitle}`}
              className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-full border border-black/[0.08] bg-white/85 text-black shadow-[0_2px_12px_rgba(0,0,0,0.08),inset_0_1px_0_rgba(255,255,255,0.95)] backdrop-blur-xl transition active:scale-95"
            >
              <ChevronLeft className="h-[22px] w-[22px] -ml-0.5 stroke-[2.4]" />
            </button>
          </div>
        </footer>
      </div>
    );
  };

  return (
    <div
      className={`fixed inset-0 z-40 overflow-hidden bg-[#F2F2F7] ${
        isExiting
          ? 'pointer-events-none animate-app-exit'
          : skipEnterAnimation
            ? ''
            : 'animate-app-enter'
      }`}
    >
      {/* PAGE 2: "List" Folder Page */}
      <div
        className={`absolute inset-0 z-10 flex flex-col bg-[#F2F2F7] text-neutral-900 overflow-hidden transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
          isNotePresented
            ? '-translate-x-[26%] pointer-events-none'
            : 'translate-x-0'
        }`}
        style={{
          width: '100%',
          height: '100%',
          backgroundColor: '#F2F2F7',
          willChange: 'transform',
        }}
      >
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 z-40 bg-black transition-opacity duration-300 ${
            isNotePresented ? 'opacity-[0.08]' : 'opacity-0'
          }`}
        />
      {/* Fixed full-width opaque top bar (no backdrop-filter) */}
      <header
        aria-hidden="true"
        className="fixed top-0 left-0 right-0 z-30 w-full box-border bg-[#F2F2F7] pointer-events-none"
        style={{
          paddingTop: 'env(safe-area-inset-top, 0px)',
          height: 'calc(env(safe-area-inset-top, 0px) + 14px)',
        }}
      />
      {/* Folder Scrollable Content */}
      <div className="flex-1 w-full overflow-y-auto bg-[#F2F2F7]">
        <main
          className="mx-auto w-full max-w-3xl px-4 pb-28"
          style={{
            paddingTop: 'calc(env(safe-area-inset-top, 0px) + 20px)',
          }}
        >
          <div className="px-1">
            <h1 className="font-display text-[34px] sm:text-[38px] font-bold leading-[1.12] tracking-[-0.02em] text-black">
              {folderTitle}
            </h1>
            <p className="mt-0.5 text-[15px] font-normal text-[#8E8E93] tabular-nums">
              {filteredNotes.length}{' '}
              {filteredNotes.length === 1 ? 'Note' : 'Notes'}
            </p>
          </div>

          {/* Notes List Card */}
          <section className="mt-3 overflow-hidden rounded-[24px] bg-white">
            {filteredNotes.length === 0 ? (
              <div className="px-5 py-12 text-center text-[15px] text-[#8E8E93]">
                {searchQuery
                  ? `No matching notes in ${folderTitle}.`
                  : `No notes in ${folderTitle} yet.`}
              </div>
            ) : (
              <ul>
                {filteredNotes.map((resolved, idx) => {
                  const {note} = resolved;
                  const isLast = idx === filteredNotes.length - 1;
                  return (
                    <li key={note.id}>
                      <button
                        type="button"
                        onClick={() => openNote(note.id)}
                        className="flex w-full flex-col justify-center px-5 py-3.5 text-left transition-colors active:bg-neutral-100 hover:bg-neutral-50/70"
                      >
                        <span className="truncate text-[17px] sm:text-[18px] font-bold leading-snug text-black">
                          {note.title || 'New Note'}
                        </span>
                        <div className="mt-0.5 flex items-center gap-2 text-[15px] leading-snug text-[#8E8E93]">
                          <span className="shrink-0 tabular-nums">
                            {formatNoteDate(note.updatedAt)}
                          </span>
                          <span className="truncate">
                            {getPreviewSnippet(resolved)}
                          </span>
                        </div>
                      </button>
                      {!isLast && (
                        <div className="mx-5 border-b border-neutral-200/80" />
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </main>
      </div>

      {/* Bottom Floating Bar: "<" Back + Shortened Search Bar + New Note */}
      <footer
        className="pointer-events-none absolute bottom-0 left-0 right-0 z-30 px-4 pt-2"
        style={{
          paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 14px)',
          background:
            'linear-gradient(180deg, rgba(242,242,247,0) 0%, rgba(242,242,247,0.72) 48%, rgba(242,242,247,0.94) 100%)',
        }}
      >
        <div className="pointer-events-auto mx-auto flex max-w-3xl items-center gap-2.5">
          {/* Circular Back Button ("<") */}
          <button
            type="button"
            onClick={onBackToHome}
            aria-label="Return to Main Page"
            className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-full border border-black/[0.08] bg-white/85 text-black shadow-[0_2px_12px_rgba(0,0,0,0.08),inset_0_1px_0_rgba(255,255,255,0.95)] backdrop-blur-xl transition active:scale-95"
          >
            <ChevronLeft className="h-[22px] w-[22px] -ml-0.5 stroke-[2.4]" />
          </button>

          {/* Shortened Search Pill with Magnifier & Microphone */}
          <div className="flex h-[46px] min-w-0 flex-1 items-center gap-2 rounded-full border border-black/[0.08] bg-white/85 px-3.5 shadow-[0_2px_12px_rgba(0,0,0,0.08),inset_0_1px_0_rgba(255,255,255,0.95)] backdrop-blur-xl">
            <Search className="h-[18px] w-[18px] shrink-0 text-black stroke-[2.2]" />
            <input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search"
              className="w-full min-w-0 bg-transparent text-[17px] text-black placeholder:text-[#8E8E93] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-neutral-400/65 text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => searchInputRef.current?.focus()}
              aria-label="Voice search"
              className="flex shrink-0 items-center justify-center text-black active:opacity-60"
            >
              <Mic className="h-[18px] w-[18px] stroke-[2]" />
            </button>
          </div>

          {/* Circular Create New Note Button */}
          <button
            type="button"
            onClick={() => {
              const newId = onCreateNormalNote();
              openNote(newId);
            }}
            aria-label="New note"
            className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-full border border-black/[0.08] bg-white/85 text-black shadow-[0_2px_12px_rgba(0,0,0,0.08),inset_0_1px_0_rgba(255,255,255,0.95)] backdrop-blur-xl transition active:scale-95"
          >
            <SquarePen className="h-[20px] w-[20px] stroke-[2]" />
          </button>
        </div>
      </footer>
      </div>

      {/* PAGE 3: Individual Note Page (slides left in from right edge) */}
      {renderNotePage()}
    </div>
  );
};
