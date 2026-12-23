"use client";

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  Music,
  Minus,
  X,
  Maximize2,
  Search,
  Loader2,
  Bookmark,
  BookmarkCheck,
  Trash2,
  ExternalLink,
  ListMusic,
  Play,
  GripVertical,
  PictureInPicture2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  STUDY_MUSIC_PRESETS,
  YouTubeTrack,
  parseYouTubeInput,
} from "@/lib/youtube";

type PlayerView = "closed" | "expanded" | "minimized";
type PanelTab = "presets" | "saved" | "results";
type DragTarget =
  | { kind: "move"; startX: number; startY: number; origX: number; origY: number; moved: boolean }
  | { kind: "resize-br"; startX: number; origWidth: number }
  | {
      kind: "resize-tr";
      startX: number;
      startY: number;
      origWidth: number;
      origBottom: number;
    };

interface PlayerLayout {
  x: number;
  y: number;
  width: number;
  videoOnly?: boolean;
}

interface MorphRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface MorphFrame extends MorphRect {
  radius: number;
  animate: boolean;
  bodyVisible: boolean;
}

const SAVED_KEY = "openquiz_saved_music_v1";
const LAST_KEY = "openquiz_last_music_v1";
const LAYOUT_KEY = "openquiz_music_layout_v1";
const MAX_SAVED_TRACKS = 15;
const DEFAULT_WIDTH = 348;
const MIN_WIDTH = 280;
const MAX_WIDTH = 760;
const PILL_WIDTH = 256;
const PILL_HEIGHT = 40;
const CARD_RADIUS = 22;
const PILL_RADIUS = 20;
const EDGE_MARGIN = 12;

function getMaxAllowedWidth(): number {
  if (typeof window === "undefined") return MAX_WIDTH;
  return Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, window.innerWidth - EDGE_MARGIN * 2));
}

function clampWidth(w: number): number {
  return Math.round(Math.min(getMaxAllowedWidth(), Math.max(MIN_WIDTH, w)));
}

function clampPosition(x: number, y: number, elWidth: number, elHeight: number): { x: number; y: number } {
  if (typeof window === "undefined") return { x, y };
  const maxX = Math.max(EDGE_MARGIN, window.innerWidth - elWidth - EDGE_MARGIN);
  const maxY = Math.max(EDGE_MARGIN, window.innerHeight - elHeight - EDGE_MARGIN);
  return {
    x: Math.round(Math.min(maxX, Math.max(EDGE_MARGIN, x))),
    y: Math.round(Math.min(maxY, Math.max(EDGE_MARGIN, y))),
  };
}

function getDefaultLayout(): PlayerLayout {
  if (typeof window === "undefined") return { x: 16, y: 120, width: DEFAULT_WIDTH };
  const width = clampWidth(DEFAULT_WIDTH);
  const estHeight = Math.min(470, window.innerHeight - EDGE_MARGIN * 2);
  const y = Math.max(EDGE_MARGIN, window.innerHeight - estHeight - 16);
  return { x: 16, y, width };
}

function readLayout(): PlayerLayout {
  const fallback = getDefaultLayout();
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(LAYOUT_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PlayerLayout>;
    if (
      typeof parsed.x === "number" &&
      typeof parsed.y === "number" &&
      typeof parsed.width === "number" &&
      Number.isFinite(parsed.x) &&
      Number.isFinite(parsed.y) &&
      Number.isFinite(parsed.width)
    ) {
      const width = clampWidth(parsed.width);
      const pos = clampPosition(parsed.x, parsed.y, width, 240);
      return { x: pos.x, y: pos.y, width, videoOnly: Boolean(parsed.videoOnly) };
    }
  } catch {
    // Ignore malformed layout entry.
  }
  return fallback;
}

function saveLayout(layout: PlayerLayout): void {
  try {
    localStorage.setItem(LAYOUT_KEY, JSON.stringify(layout));
  } catch {
    // Ignore storage quota errors.
  }
}

function readSavedTracks(): YouTubeTrack[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(SAVED_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as YouTubeTrack[];
    return Array.isArray(parsed)
      ? parsed.filter((t) => t?.id && t?.embedUrl && t.embedUrl.startsWith("https://www.youtube-nocookie.com/embed/"))
      : [];
  } catch {
    return [];
  }
}

function readLastTrack(): YouTubeTrack {
  if (typeof window === "undefined") return STUDY_MUSIC_PRESETS[0];
  try {
    const raw = localStorage.getItem(LAST_KEY);
    if (!raw) return STUDY_MUSIC_PRESETS[0];
    const parsed = JSON.parse(raw) as YouTubeTrack;
    if (parsed?.id && parsed?.embedUrl && parsed.embedUrl.startsWith("https://www.youtube-nocookie.com/embed/")) {
      return parsed;
    }
  } catch {
    // Ignore malformed storage entry.
  }
  return STUDY_MUSIC_PRESETS[0];
}

export function StudyMusicPlayer() {
  const [view, setView] = useState<PlayerView>("closed");
  const [activeTrack, setActiveTrack] = useState<YouTubeTrack>(STUDY_MUSIC_PRESETS[0]);
  const [savedTracks, setSavedTracks] = useState<YouTubeTrack[]>([]);
  const [queryInput, setQueryInput] = useState("");
  const [activeTab, setActiveTab] = useState<PanelTab>("presets");
  const [searchResults, setSearchResults] = useState<YouTubeTrack[]>([]);
  const [searching, setSearching] = useState(false);
  const [feedback, setFeedback] = useState<{
    message: string;
    isError?: boolean;
    fallbackQuery?: string;
  } | null>(null);

  const [layout, setLayout] = useState<PlayerLayout>({ x: 16, y: 120, width: DEFAULT_WIDTH });
  const [videoOnly, setVideoOnly] = useState(false);
  const [isInteracting, setIsInteracting] = useState(false);
  const [isMinimizing, setIsMinimizing] = useState(false);
  const [isMorphing, setIsMorphing] = useState(false);
  const [morphFrame, setMorphFrame] = useState<MorphFrame | null>(null);
  const [maxAllowedWidth, setMaxAllowedWidth] = useState<number>(MAX_WIDTH);

  const cardRef = useRef<HTMLDivElement | null>(null);
  const pillRef = useRef<HTMLDivElement | null>(null);
  const launcherRef = useRef<HTMLButtonElement | null>(null);
  const dragRef = useRef<DragTarget | null>(null);
  const layoutRef = useRef<PlayerLayout>(layout);
  const videoOnlyRef = useRef<boolean>(videoOnly);
  const pendingExpandOriginRef = useRef<MorphRect | null>(null);
  const morphActiveRef = useRef(false);
  const raf1Ref = useRef<number | null>(null);
  const raf2Ref = useRef<number | null>(null);
  const morphEndTimerRef = useRef<number | null>(null);
  const morphTimerRef = useRef<number | null>(null);

  const cancelViewMorph = useCallback(() => {
    if (raf1Ref.current !== null) {
      cancelAnimationFrame(raf1Ref.current);
      raf1Ref.current = null;
    }
    if (raf2Ref.current !== null) {
      cancelAnimationFrame(raf2Ref.current);
      raf2Ref.current = null;
    }
    if (morphEndTimerRef.current !== null) {
      window.clearTimeout(morphEndTimerRef.current);
      morphEndTimerRef.current = null;
    }
    pendingExpandOriginRef.current = null;
    morphActiveRef.current = false;
    setMorphFrame(null);
    setIsMinimizing(false);
  }, []);

  const clearMorphTimer = useCallback(() => {
    if (morphTimerRef.current !== null) {
      window.clearTimeout(morphTimerRef.current);
      morphTimerRef.current = null;
    }
    setIsMorphing(false);
  }, []);

  const triggerMorph = useCallback(() => {
    if (morphTimerRef.current !== null) {
      window.clearTimeout(morphTimerRef.current);
    }
    setIsMorphing(true);
    morphTimerRef.current = window.setTimeout(() => {
      morphTimerRef.current = null;
      setIsMorphing(false);
    }, 260);
  }, []);

  const handleMinimize = useCallback(() => {
    if (view !== "expanded" || isMinimizing) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) {
      cancelViewMorph();
      setView("minimized");
      return;
    }
    const cardRect = cardRef.current?.getBoundingClientRect();
    const startW = Math.round(cardRect?.width || layoutRef.current.width);
    const startH = Math.round(cardRect?.height || 420);
    const pillW = Math.min(PILL_WIDTH, window.innerWidth - EDGE_MARGIN * 2);
    const pillPos = clampPosition(layoutRef.current.x, layoutRef.current.y, pillW, PILL_HEIGHT);

    cancelViewMorph();
    clearMorphTimer();
    morphActiveRef.current = true;
    setIsMinimizing(true);
    setMorphFrame({
      x: layoutRef.current.x,
      y: layoutRef.current.y,
      width: startW,
      height: startH,
      radius: CARD_RADIUS,
      animate: false,
      bodyVisible: true,
    });

    raf1Ref.current = requestAnimationFrame(() => {
      raf1Ref.current = null;
      raf2Ref.current = requestAnimationFrame(() => {
        raf2Ref.current = null;
        setMorphFrame({
          x: pillPos.x,
          y: pillPos.y,
          width: pillW,
          height: PILL_HEIGHT,
          radius: PILL_RADIUS,
          animate: true,
          bodyVisible: false,
        });
        morphEndTimerRef.current = window.setTimeout(() => {
          morphEndTimerRef.current = null;
          morphActiveRef.current = false;
          setMorphFrame(null);
          setIsMinimizing(false);
          if (pillPos.x !== layoutRef.current.x || pillPos.y !== layoutRef.current.y) {
            setLayout((prev) => ({ ...prev, x: pillPos.x, y: pillPos.y }));
          }
          setView("minimized");
        }, 240);
      });
    });
  }, [view, isMinimizing, cancelViewMorph, clearMorphTimer]);

  const handleExpand = useCallback(
    (originEl?: HTMLElement | null) => {
      cancelViewMorph();
      clearMorphTimer();
      if (!window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches && originEl) {
        const rect = originEl.getBoundingClientRect();
        pendingExpandOriginRef.current = {
          x: Math.round(rect.left),
          y: Math.round(rect.top),
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        };
      }
      setView("expanded");
    },
    [cancelViewMorph, clearMorphTimer]
  );

  const handleClose = useCallback(() => {
    cancelViewMorph();
    clearMorphTimer();
    setView("closed");
  }, [cancelViewMorph, clearMorphTimer]);

  useEffect(() => {
    morphActiveRef.current = morphFrame !== null || isMinimizing;
  }, [morphFrame, isMinimizing]);

  useLayoutEffect(() => {
    if (view !== "expanded" || !pendingExpandOriginRef.current || !cardRef.current) return;
    const origin = pendingExpandOriginRef.current;
    pendingExpandOriginRef.current = null;

    const targetW = clampWidth(layoutRef.current.width);
    const targetH = Math.min(
      Math.round(cardRef.current.getBoundingClientRect().height),
      window.innerHeight - EDGE_MARGIN * 2
    );
    const targetPos = clampPosition(layoutRef.current.x, layoutRef.current.y, targetW, targetH);

    if (
      targetPos.x !== layoutRef.current.x ||
      targetPos.y !== layoutRef.current.y ||
      targetW !== layoutRef.current.width
    ) {
      setLayout((prev) => ({ ...prev, x: targetPos.x, y: targetPos.y, width: targetW }));
    }

    morphActiveRef.current = true;
    setMorphFrame({
      x: origin.x,
      y: origin.y,
      width: origin.width,
      height: origin.height,
      radius: PILL_RADIUS,
      animate: false,
      bodyVisible: false,
    });

    raf1Ref.current = requestAnimationFrame(() => {
      raf1Ref.current = null;
      raf2Ref.current = requestAnimationFrame(() => {
        raf2Ref.current = null;
        setMorphFrame({
          x: targetPos.x,
          y: targetPos.y,
          width: targetW,
          height: targetH,
          radius: CARD_RADIUS,
          animate: true,
          bodyVisible: true,
        });
        morphEndTimerRef.current = window.setTimeout(() => {
          morphEndTimerRef.current = null;
          morphActiveRef.current = false;
          setMorphFrame(null);
        }, 270);
      });
    });
  }, [view]);

  useEffect(() => {
    return () => {
      if (raf1Ref.current !== null) cancelAnimationFrame(raf1Ref.current);
      if (raf2Ref.current !== null) cancelAnimationFrame(raf2Ref.current);
      if (morphEndTimerRef.current !== null) window.clearTimeout(morphEndTimerRef.current);
      if (morphTimerRef.current !== null) window.clearTimeout(morphTimerRef.current);
    };
  }, []);

  useEffect(() => {
    layoutRef.current = layout;
  }, [layout]);

  useEffect(() => {
    videoOnlyRef.current = videoOnly;
  }, [videoOnly]);

  useEffect(() => {
    setSavedTracks(readSavedTracks());
    setActiveTrack(readLastTrack());
    setMaxAllowedWidth(getMaxAllowedWidth());
    const initial = readLayout();
    setLayout(initial);
    setVideoOnly(Boolean(initial.videoOnly));
  }, []);

  const clampActiveBounds = useCallback(() => {
    if (typeof window === "undefined" || morphActiveRef.current) return;
    setMaxAllowedWidth(getMaxAllowedWidth());
    setLayout((prev) => {
      const nextWidth = clampWidth(prev.width);
      const activeEl = view === "expanded" ? cardRef.current : view === "minimized" ? pillRef.current : null;
      const elW = view === "expanded" ? nextWidth : activeEl?.offsetWidth || 220;
      const elH = activeEl?.offsetHeight || (view === "expanded" ? 420 : 40);
      const nextPos = clampPosition(prev.x, prev.y, elW, elH);
      if (nextWidth === prev.width && nextPos.x === prev.x && nextPos.y === prev.y) {
        return prev;
      }
      return { ...prev, x: nextPos.x, y: nextPos.y, width: nextWidth };
    });
  }, [view]);

  useEffect(() => {
    const raf = requestAnimationFrame(clampActiveBounds);
    window.addEventListener("resize", clampActiveBounds);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", clampActiveBounds);
    };
  }, [clampActiveBounds, view, videoOnly]);

  useEffect(() => {
    if (view !== "expanded") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        handleMinimize();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [view, handleMinimize]);

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;

      if (drag.kind === "move") {
        const dx = e.clientX - drag.startX;
        const dy = e.clientY - drag.startY;
        if (!drag.moved && Math.hypot(dx, dy) < 4) return;
        drag.moved = true;

        const el = view === "expanded" ? cardRef.current : pillRef.current;
        const elW = el?.offsetWidth || layoutRef.current.width;
        const elH = el?.offsetHeight || 44;
        const nextPos = clampPosition(drag.origX + dx, drag.origY + dy, elW, elH);
        setLayout((prev) => ({ ...prev, x: nextPos.x, y: nextPos.y }));
        return;
      }

      if (drag.kind === "resize-br") {
        const dx = e.clientX - drag.startX;
        const maxW = Math.min(MAX_WIDTH, window.innerWidth - layoutRef.current.x - EDGE_MARGIN);
        const nextWidth = Math.round(Math.min(Math.max(MIN_WIDTH, maxW), Math.max(MIN_WIDTH, drag.origWidth + dx)));
        setLayout((prev) => ({ ...prev, width: nextWidth }));
        return;
      }

      if (drag.kind === "resize-tr") {
        const dx = e.clientX - drag.startX;
        const dy = drag.startY - e.clientY;
        // Scale width smoothly by whichever axis moved further while locking 16:9 video ratio.
        const delta = Math.abs(dx) >= Math.abs(dy) ? dx : dy * (16 / 9);
        const maxW = Math.min(MAX_WIDTH, window.innerWidth - layoutRef.current.x - EDGE_MARGIN);
        const nextWidth = Math.round(Math.min(Math.max(MIN_WIDTH, maxW), Math.max(MIN_WIDTH, drag.origWidth + delta)));
        const currentH = cardRef.current?.offsetHeight || 400;
        const nextY = Math.max(EDGE_MARGIN, drag.origBottom - currentH);
        setLayout((prev) => ({ ...prev, width: nextWidth, y: nextY }));
      }
    };

    const onPointerUp = () => {
      if (!dragRef.current) return;
      const wasMovedOrResized = dragRef.current.kind !== "move" || dragRef.current.moved;
      dragRef.current = null;
      setIsInteracting(false);
      if (wasMovedOrResized) {
        saveLayout({ ...layoutRef.current, videoOnly: videoOnlyRef.current });
      }
    };

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
    };
  }, [view]);

  const startMove = (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest("button, input, a")) return;
    e.preventDefault();
    cancelViewMorph();
    clearMorphTimer();
    dragRef.current = {
      kind: "move",
      startX: e.clientX,
      startY: e.clientY,
      origX: layoutRef.current.x,
      origY: layoutRef.current.y,
      moved: false,
    };
    setIsInteracting(true);
  };

  const startResizeBR = (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    cancelViewMorph();
    clearMorphTimer();
    dragRef.current = {
      kind: "resize-br",
      startX: e.clientX,
      origWidth: layoutRef.current.width,
    };
    setIsInteracting(true);
  };

  const startResizeTR = (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    cancelViewMorph();
    clearMorphTimer();
    const rect = cardRef.current?.getBoundingClientRect();
    dragRef.current = {
      kind: "resize-tr",
      startX: e.clientX,
      startY: e.clientY,
      origWidth: layoutRef.current.width,
      origBottom: rect ? rect.bottom : window.innerHeight - 16,
    };
    setIsInteracting(true);
  };

  const resetWidth = () => {
    const nextWidth = clampWidth(DEFAULT_WIDTH);
    const elH = cardRef.current?.offsetHeight || 420;
    const pos = clampPosition(layoutRef.current.x, layoutRef.current.y, nextWidth, elH);
    const next: PlayerLayout = { x: pos.x, y: pos.y, width: nextWidth, videoOnly: false };
    videoOnlyRef.current = false;
    setVideoOnly(false);
    triggerMorph();
    setLayout(next);
    saveLayout(next);
  };

  const toggleVideoOnly = () => {
    if (!videoOnlyRef.current) {
      const nextWidth = clampWidth(Math.max(layoutRef.current.width, Math.min(460, getMaxAllowedWidth())));
      const estH = Math.round(nextWidth * (9 / 16)) + 44;
      const pos = clampPosition(layoutRef.current.x, layoutRef.current.y, nextWidth, estH);
      const next: PlayerLayout = { x: pos.x, y: pos.y, width: nextWidth, videoOnly: true };
      videoOnlyRef.current = true;
      setVideoOnly(true);
      triggerMorph();
      setLayout(next);
      saveLayout(next);
    } else {
      const next: PlayerLayout = { ...layoutRef.current, videoOnly: false };
      videoOnlyRef.current = false;
      setVideoOnly(false);
      triggerMorph();
      setLayout(next);
      saveLayout(next);
    }
  };

  const handleResizeKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    let delta = 0;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") delta = 32;
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") delta = -32;
    else if (e.key === "Home") {
      e.preventDefault();
      resetWidth();
      return;
    } else {
      return;
    }
    e.preventDefault();
    const nextWidth = clampWidth(layoutRef.current.width + delta);
    const elH = cardRef.current?.offsetHeight || 420;
    const pos = clampPosition(layoutRef.current.x, layoutRef.current.y, nextWidth, elH);
    const next: PlayerLayout = {
      x: pos.x,
      y: pos.y,
      width: nextWidth,
      videoOnly: videoOnlyRef.current,
    };
    setLayout(next);
    saveLayout(next);
  };

  const persistTrack = (track: YouTubeTrack) => {
    setActiveTrack(track);
    try {
      localStorage.setItem(LAST_KEY, JSON.stringify(track));
    } catch {
      // Ignore storage quota errors.
    }
  };

  const playTrack = (track: YouTubeTrack) => {
    persistTrack(track);
    setFeedback(null);
    if (view === "closed") handleExpand(launcherRef.current);
  };

  const isTrackSaved = (trackId: string) => savedTracks.some((t) => t.id === trackId);

  const toggleSaveTrack = (track: YouTubeTrack) => {
    setSavedTracks((prev) => {
      const exists = prev.some((t) => t.id === track.id);
      const next = exists
        ? prev.filter((t) => t.id !== track.id)
        : [track, ...prev].slice(0, MAX_SAVED_TRACKS);
      try {
        localStorage.setItem(SAVED_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors.
      }
      return next;
    });
  };

  const removeSavedTrack = (trackId: string) => {
    setSavedTracks((prev) => {
      const next = prev.filter((t) => t.id !== trackId);
      try {
        localStorage.setItem(SAVED_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors.
      }
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = queryInput.trim();
    if (!raw) return;

    setFeedback(null);
    const parsed = parseYouTubeInput(raw, true);
    if (parsed) {
      playTrack(parsed);
      setQueryInput("");
      return;
    }

    setSearching(true);
    setActiveTab("results");
    try {
      const token = typeof window !== "undefined" ? localStorage.getItem("auth_token") : null;
      const res = await fetch(`/api/youtube/search?q=${encodeURIComponent(raw)}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.success) {
        setSearchResults([]);
        setFeedback({
          message:
            json?.message ||
            "Không thể tìm kiếm lúc này. Bạn có thể dán link YouTube trực tiếp.",
          isError: json?.code !== "NO_API_KEY",
          fallbackQuery: raw,
        });
        return;
      }

      const items = Array.isArray(json?.data?.items) ? (json.data.items as YouTubeTrack[]) : [];
      setSearchResults(items);
      if (items.length === 0) {
        setFeedback({
          message: `Không tìm thấy video nhúng được cho "${raw}".`,
          fallbackQuery: raw,
        });
      }
    } catch {
      setSearchResults([]);
      setFeedback({
        message: "Lỗi kết nối khi tìm nhạc. Bạn vẫn có thể dán link YouTube trực tiếp.",
        isError: true,
        fallbackQuery: raw,
      });
    } finally {
      setSearching(false);
    }
  };

  const activeIsSaved = isTrackSaved(activeTrack.id);
  const iframeMounted = view !== "closed";

  const renderTrackList = (tracks: YouTubeTrack[], showDelete = false) => {
    if (tracks.length === 0) {
      return (
        <div className="py-5 text-center text-xs text-muted-foreground">
          {activeTab === "saved"
            ? "Chưa lưu bài nào. Bấm biểu tượng đánh dấu để thêm vào danh sách."
            : "Chưa có kết quả tìm kiếm."}
        </div>
      );
    }

    return (
      <div className="space-y-1.5 max-h-44 overflow-y-auto pr-0.5">
        {tracks.map((track) => {
          const isActive = track.id === activeTrack.id;
          const saved = isTrackSaved(track.id);
          return (
            <div
              key={track.id}
              className={cn(
                "flex items-center gap-2 p-1.5 rounded-xl border transition-colors duration-200",
                isActive
                  ? "bg-primary/15 border-primary/40"
                  : "bg-white/45 dark:bg-white/[0.05] border-white/55 dark:border-white/10 hover:bg-white/70 dark:hover:bg-white/[0.1] hover:border-primary/35"
              )}
            >
              <button
                type="button"
                onClick={() => playTrack(track)}
                className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer"
              >
                <div className="w-14 h-9 rounded-lg overflow-hidden bg-muted border border-border/60 shrink-0 relative">
                  {track.thumbnail ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={track.thumbnail}
                      alt=""
                      width={56}
                      height={36}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-muted-foreground">
                      <ListMusic className="w-4 h-4" aria-hidden="true" />
                    </div>
                  )}
                  {isActive && (
                    <span className="absolute inset-0 bg-black/45 flex items-center justify-center text-white">
                      <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                    </span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-foreground truncate" title={track.title}>
                    {track.title}
                  </p>
                  {track.channel && (
                    <p className="text-[11px] text-muted-foreground truncate">{track.channel}</p>
                  )}
                </div>
              </button>
              {showDelete ? (
                <button
                  type="button"
                  onClick={() => removeSavedTrack(track.id)}
                  aria-label={`Xóa ${track.title} khỏi danh sách`}
                  className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => toggleSaveTrack(track)}
                  aria-label={saved ? `Bỏ lưu ${track.title}` : `Lưu ${track.title}`}
                  className={cn(
                    "p-1.5 rounded-lg transition-colors cursor-pointer shrink-0",
                    saved
                      ? "text-primary bg-primary/10"
                      : "text-muted-foreground hover:text-foreground hover:bg-secondary"
                  )}
                >
                  {saved ? (
                    <BookmarkCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="print:hidden">
      {/* Closed idle launcher (zero iframe mounted until clicked) */}
      {view === "closed" && (
        <div className="fixed bottom-20 lg:bottom-4 left-4 z-[60]">
          <button
            ref={launcherRef}
            type="button"
            onClick={() => handleExpand(launcherRef.current)}
            aria-label="Mở trình phát nhạc YouTube ôn bài"
            className="liquid-glass-surface animate-liquid-pill-in motion-reduce:animate-none inline-flex items-center gap-2 h-10 px-4 rounded-full text-foreground text-xs font-semibold hover:brightness-105 transition-[filter,opacity] duration-200 cursor-pointer whitespace-nowrap"
          >
            <Music className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
            <span>Nhạc ôn bài</span>
          </button>
        </div>
      )}

      {/* Minimized draggable background pill */}
      {view === "minimized" && (
        <div
          ref={pillRef}
          onPointerDown={startMove}
          style={{ left: `${layout.x}px`, top: `${layout.y}px` }}
          className="liquid-glass-surface fixed z-[60] inline-flex items-center gap-1.5 w-[256px] h-10 pl-2 pr-1.5 rounded-full max-w-[calc(100vw-24px)] cursor-grab active:cursor-grabbing touch-none select-none"
        >
          <GripVertical className="w-3.5 h-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
          <span
            className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse motion-reduce:animate-none shrink-0"
            aria-hidden="true"
          />
          <Music className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
          <span
            className="text-xs font-semibold text-foreground flex-1 min-w-0 truncate"
            title={activeTrack.title}
          >
            {activeTrack.title}
          </span>
          <button
            type="button"
            onClick={() => handleExpand(pillRef.current)}
            aria-label="Mở rộng trình phát nhạc"
            title="Mở rộng"
            className="w-7 h-7 rounded-full hover:bg-black/[0.06] dark:hover:bg-white/10 flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors cursor-pointer shrink-0"
          >
            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Tắt hẳn trình phát nhạc"
            title="Tắt hẳn"
            className="w-7 h-7 rounded-full hover:bg-destructive/10 flex items-center justify-center text-muted-foreground hover:text-destructive transition-colors cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Expanded draggable/resizable card + persistent off-screen iframe when minimized */}
      {iframeMounted && (
        <div
          ref={cardRef}
          role={view === "expanded" ? "region" : undefined}
          aria-label={view === "expanded" ? "Trình phát nhạc YouTube ôn bài" : undefined}
          style={
            view === "expanded"
              ? morphFrame
                ? {
                    left: `${morphFrame.x}px`,
                    top: `${morphFrame.y}px`,
                    width: `${morphFrame.width}px`,
                    height: `${morphFrame.height}px`,
                    borderRadius: `${morphFrame.radius}px`,
                  }
                : { left: `${layout.x}px`, top: `${layout.y}px`, width: `${layout.width}px` }
              : undefined
          }
          className={cn(
            "fixed z-[60] rounded-[22px] overflow-hidden flex flex-col",
            view === "minimized"
              ? "-left-[9999px] top-0 w-[200px] opacity-0 pointer-events-none"
              : cn(
                  "liquid-glass-surface max-h-[calc(100dvh-24px)]",
                  morphFrame?.animate &&
                    "transition-[left,top,width,height,border-radius] duration-[250ms] ease-[cubic-bezier(0.32,0.72,0,1)]",
                  isMinimizing && "pointer-events-none",
                  !morphFrame &&
                    isMorphing &&
                    !isInteracting &&
                    !isMinimizing &&
                    "transition-[width,left,top] duration-250 ease-[cubic-bezier(0.22,1,0.36,1)]"
                )
          )}
        >
          {view === "expanded" && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-white/95 dark:via-white/35 to-transparent z-20"
            />
          )}
          {/* Draggable Header */}
          <div
            onPointerDown={startMove}
            title="Kéo để di chuyển"
            className={cn(
              "flex items-center justify-between gap-2 border-b border-black/[0.07] dark:border-white/10 bg-white/25 dark:bg-white/[0.04] shrink-0 cursor-grab active:cursor-grabbing touch-none select-none",
              isMinimizing ? "h-10 px-2.5 py-0" : videoOnly ? "px-2.5 py-1.5" : "px-3 py-2.5"
            )}
          >
            <div className="flex items-center gap-1.5 min-w-0">
              <GripVertical className="w-4 h-4 text-muted-foreground shrink-0" aria-hidden="true" />
              {!videoOnly && (
                <div className="w-7 h-7 rounded-lg bg-primary/10 border border-primary/20 text-primary flex items-center justify-center shrink-0">
                  <Music className="w-3.5 h-3.5" aria-hidden="true" />
                </div>
              )}
              <div className="min-w-0">
                <p className="text-xs font-semibold text-foreground truncate" title={activeTrack.title}>
                  {activeTrack.title}
                </p>
                {!videoOnly && (
                  <p className="text-[11px] text-muted-foreground truncate">
                    {activeTrack.channel || "Nhạc ôn bài"}
                  </p>
                )}
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {!videoOnly && (
                <button
                  type="button"
                  onClick={() => toggleSaveTrack(activeTrack)}
                  aria-label={activeIsSaved ? "Bỏ lưu bài đang phát" : "Lưu bài đang phát"}
                  title={activeIsSaved ? "Đã lưu vào danh sách" : "Lưu vào danh sách"}
                  className={cn(
                    "w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer",
                    activeIsSaved
                      ? "text-primary bg-primary/10"
                      : "text-muted-foreground hover:text-foreground hover:bg-secondary"
                  )}
                >
                  {activeIsSaved ? (
                    <BookmarkCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={toggleVideoOnly}
                aria-pressed={videoOnly}
                aria-label={videoOnly ? "Hiện tìm kiếm và danh sách" : "Chỉ hiện video"}
                title={videoOnly ? "Hiện tìm kiếm & gợi ý" : "Chỉ hiện video (ẩn tìm kiếm & gợi ý)"}
                className={cn(
                  "w-7 h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer",
                  videoOnly
                    ? "text-primary bg-primary/10"
                    : "text-muted-foreground hover:text-foreground hover:bg-secondary"
                )}
              >
                {videoOnly ? (
                  <ListMusic className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <PictureInPicture2 className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={handleMinimize}
                aria-label="Thu gọn và phát nền"
                title="Thu gọn (vẫn phát nền)"
                className="w-7 h-7 rounded-lg hover:bg-secondary flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Tắt hẳn trình phát nhạc"
                title="Tắt hẳn"
                className="w-7 h-7 rounded-lg hover:bg-destructive/10 flex items-center justify-center text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Scrollable body prevents vertical clipping when enlarged */}
          <div
            className={cn(
              "min-h-0 transition-opacity duration-150",
              videoOnly ? "p-0" : "p-3 space-y-2.5 overflow-y-auto",
              morphFrame && !morphFrame.bodyVisible ? "opacity-0" : "opacity-100"
            )}
          >
            {/* Persistent 16:9 YouTube iframe (locked ratio avoids distortion) */}
            <div
              className={cn(
                "aspect-video w-full overflow-hidden bg-black shrink-0",
                videoOnly ? "rounded-none border-0" : "rounded-xl border border-border",
                (isInteracting || morphFrame !== null) && "pointer-events-none select-none"
              )}
            >
              <iframe
                key={activeTrack.embedUrl}
                src={activeTrack.embedUrl}
                title={activeTrack.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
                className="w-full h-full border-0"
              />
            </div>

            {view === "expanded" && !videoOnly && (
              <div className="space-y-2.5 animate-liquid-controls-in motion-reduce:animate-none">
                {/* Smart Search / Paste URL Form */}
                <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
                  <div className="relative flex-1 min-w-0">
                    <Search
                      className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={queryInput}
                      onChange={(e) => setQueryInput(e.target.value)}
                      placeholder="Tìm nhạc YouTube hoặc dán link..."
                      aria-label="Tìm kiếm nhạc YouTube hoặc dán đường dẫn"
                      className="w-full h-9 pl-8 pr-2.5 rounded-xl bg-white/55 dark:bg-black/30 backdrop-blur-md border border-white/70 dark:border-white/15 text-xs text-foreground placeholder:text-muted-foreground outline-none focus:bg-white/80 dark:focus:bg-black/45 focus:border-primary/60 transition-colors"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={searching || !queryInput.trim()}
                    className="h-9 px-3 rounded-xl bg-primary hover:bg-primary/90 disabled:opacity-50 text-primary-foreground text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
                  >
                    {searching ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <span>Tìm</span>
                    )}
                  </button>
                </form>

                {feedback && (
                  <div
                    role="status"
                    className={cn(
                      "rounded-xl border backdrop-blur-md px-2.5 py-2 text-[11px] leading-relaxed space-y-1",
                      feedback.isError
                        ? "bg-destructive/10 border-destructive/25 text-destructive"
                        : "bg-white/45 dark:bg-white/[0.06] border-white/55 dark:border-white/10 text-muted-foreground"
                    )}
                  >
                    <p>{feedback.message}</p>
                    {feedback.fallbackQuery && (
                      <a
                        href={`https://www.youtube.com/results?search_query=${encodeURIComponent(
                          feedback.fallbackQuery
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-primary font-semibold hover:underline"
                      >
                        <span>Tìm trên YouTube</span>
                        <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                )}

                {/* Compact Tabs */}
                <div
                  className="inline-flex items-center gap-1 p-1 rounded-xl bg-black/[0.05] dark:bg-white/[0.07] border border-white/40 dark:border-white/10 w-full"
                  role="tablist"
                  aria-label="Danh sách nhạc ôn bài"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "presets"}
                    onClick={() => setActiveTab("presets")}
                    className={cn(
                      "flex-1 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap",
                      activeTab === "presets"
                        ? "bg-white/80 dark:bg-white/15 text-foreground border border-white/70 dark:border-white/15 shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    Gợi ý ({STUDY_MUSIC_PRESETS.length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "saved"}
                    onClick={() => setActiveTab("saved")}
                    className={cn(
                      "flex-1 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap",
                      activeTab === "saved"
                        ? "bg-white/80 dark:bg-white/15 text-foreground border border-white/70 dark:border-white/15 shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    Đã lưu ({savedTracks.length})
                  </button>
                  {(activeTab === "results" || searchResults.length > 0) && (
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeTab === "results"}
                      onClick={() => setActiveTab("results")}
                      className={cn(
                        "flex-1 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap",
                        activeTab === "results"
                          ? "bg-white/80 dark:bg-white/15 text-foreground border border-white/70 dark:border-white/15 shadow-xs"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      Kết quả ({searchResults.length})
                    </button>
                  )}
                </div>

                {/* Tab Panel */}
                <div aria-busy={searching}>
                  {activeTab === "presets" && renderTrackList(STUDY_MUSIC_PRESETS)}
                  {activeTab === "saved" && renderTrackList(savedTracks, true)}
                  {activeTab === "results" &&
                    (searching ? (
                      <div className="py-5 flex items-center justify-center gap-2 text-xs text-muted-foreground">
                        <Loader2 className="w-4 h-4 animate-spin text-primary" aria-hidden="true" />
                        <span>Đang tìm video trên YouTube...</span>
                      </div>
                    ) : (
                      renderTrackList(searchResults)
                    ))}
                </div>

                <p className="text-[11px] text-muted-foreground leading-snug pr-4">
                  Kéo thanh tiêu đề để di chuyển; kéo góc phải để chỉnh cỡ (tỷ lệ 16:9).
                </p>
              </div>
            )}
          </div>

          {/* Resize Handles (expanded only) */}
          {view === "expanded" && !isMinimizing && !morphFrame && (
            <>
              <div
                onPointerDown={startResizeTR}
                onDoubleClick={resetWidth}
                title="Kéo góc trên phải để đổi kích thước (nhấp đúp để đặt lại)"
                aria-hidden="true"
                className="absolute top-0 right-0 w-3.5 h-3.5 cursor-nesw-resize touch-none z-10"
              />
              <div
                role="slider"
                tabIndex={0}
                aria-label="Kéo để thay đổi kích thước trình phát nhạc"
                aria-valuemin={MIN_WIDTH}
                aria-valuemax={maxAllowedWidth}
                aria-valuenow={layout.width}
                onPointerDown={startResizeBR}
                onDoubleClick={resetWidth}
                onKeyDown={handleResizeKeyDown}
                title="Kéo để phóng to/thu nhỏ (nhấp đúp để đặt lại)"
                className={cn(
                  "absolute bottom-0 right-0 w-5 h-5 flex items-end justify-end p-0.5 cursor-nwse-resize touch-none transition-colors z-10",
                  videoOnly
                    ? "bg-white/70 dark:bg-zinc-900/70 backdrop-blur-md border-t border-l border-white/60 dark:border-white/15 rounded-tl-lg text-foreground hover:text-primary"
                    : "text-muted-foreground/70 hover:text-primary"
                )}
              >
                <svg className="w-3 h-3" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
                  <path d="M10.5 3.5L3.5 10.5" />
                  <path d="M10.5 7.5L7.5 10.5" />
                </svg>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
