"use client";

import React, { useEffect, useState } from "react";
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
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  STUDY_MUSIC_PRESETS,
  YouTubeTrack,
  parseYouTubeInput,
} from "@/lib/youtube";

type PlayerView = "closed" | "expanded" | "minimized";
type PanelTab = "presets" | "saved" | "results";

const SAVED_KEY = "openquiz_saved_music_v1";
const LAST_KEY = "openquiz_last_music_v1";
const MAX_SAVED_TRACKS = 15;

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

  useEffect(() => {
    setSavedTracks(readSavedTracks());
    setActiveTrack(readLastTrack());
  }, []);

  useEffect(() => {
    if (view !== "expanded") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setView("minimized");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [view]);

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
    if (view === "closed") setView("expanded");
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

    // Run keyword search via server proxy.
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
                  ? "bg-primary/10 border-primary/35"
                  : "bg-secondary/40 border-border/70 hover:border-primary/35"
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
    <div className="fixed bottom-20 lg:bottom-4 left-4 z-[60] print:hidden">
      {/* Closed idle launcher (zero iframe mounted until clicked) */}
      {view === "closed" && (
        <button
          type="button"
          onClick={() => setView("expanded")}
          aria-label="Mở trình phát nhạc YouTube ôn bài"
          className="inline-flex items-center gap-2 h-10 px-4 rounded-full bg-card border border-border hover:border-primary/50 text-foreground text-xs font-semibold shadow-lg transition-colors duration-200 cursor-pointer whitespace-nowrap"
        >
          <Music className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
          <span>Nhạc ôn bài</span>
        </button>
      )}

      {/* Minimized background pill */}
      {view === "minimized" && (
        <div className="inline-flex items-center gap-2 h-10 pl-3 pr-1.5 rounded-full bg-card border border-border shadow-lg max-w-[calc(100vw-2rem)]">
          <span
            className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse motion-reduce:animate-none shrink-0"
            aria-hidden="true"
          />
          <Music className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
          <span
            className="text-xs font-semibold text-foreground truncate max-w-[140px]"
            title={activeTrack.title}
          >
            {activeTrack.title}
          </span>
          <button
            type="button"
            onClick={() => setView("expanded")}
            aria-label="Mở rộng trình phát nhạc"
            title="Mở rộng"
            className="w-7 h-7 rounded-full hover:bg-secondary flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors cursor-pointer shrink-0"
          >
            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setView("closed")}
            aria-label="Tắt hẳn trình phát nhạc"
            title="Tắt hẳn"
            className="w-7 h-7 rounded-full hover:bg-destructive/10 flex items-center justify-center text-muted-foreground hover:text-destructive transition-colors cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Expanded card + persistent off-screen iframe when minimized so audio never stops */}
      {iframeMounted && (
        <div
          role={view === "expanded" ? "region" : undefined}
          aria-label={view === "expanded" ? "Trình phát nhạc YouTube ôn bài" : undefined}
          className={cn(
            "w-[calc(100vw-2rem)] sm:w-[348px] rounded-2xl bg-card border border-border shadow-2xl overflow-hidden",
            view === "minimized"
              ? "fixed -left-[9999px] top-0 w-[200px] opacity-0 pointer-events-none"
              : "animate-scale-in motion-reduce:animate-none"
          )}
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-border bg-secondary/40">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-primary/10 border border-primary/20 text-primary flex items-center justify-center shrink-0">
                <Music className="w-3.5 h-3.5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-foreground truncate" title={activeTrack.title}>
                  {activeTrack.title}
                </p>
                <p className="text-[11px] text-muted-foreground truncate">
                  {activeTrack.channel || "Nhạc ôn bài"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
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
              <button
                type="button"
                onClick={() => setView("minimized")}
                aria-label="Thu gọn và phát nền"
                title="Thu gọn (vẫn phát nền)"
                className="w-7 h-7 rounded-lg hover:bg-secondary flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setView("closed")}
                aria-label="Tắt hẳn trình phát nhạc"
                title="Tắt hẳn"
                className="w-7 h-7 rounded-lg hover:bg-destructive/10 flex items-center justify-center text-muted-foreground hover:text-destructive transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="p-3 space-y-2.5">
            {/* Persistent YouTube 16:9 iframe */}
            <div className="aspect-video w-full rounded-xl overflow-hidden border border-border bg-black">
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

            {view === "expanded" && (
              <>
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
                      className="w-full h-9 pl-8 pr-2.5 rounded-xl bg-background border border-border text-xs text-foreground placeholder:text-muted-foreground outline-none focus:border-primary transition-colors"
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
                      "rounded-xl border px-2.5 py-2 text-[11px] leading-relaxed space-y-1",
                      feedback.isError
                        ? "bg-destructive/10 border-destructive/25 text-destructive"
                        : "bg-secondary/60 border-border text-muted-foreground"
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
                  className="inline-flex items-center gap-1 p-1 rounded-xl bg-secondary border border-border/70 w-full"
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
                        ? "bg-card text-foreground border border-border/70 shadow-2xs"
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
                        ? "bg-card text-foreground border border-border/70 shadow-2xs"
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
                          ? "bg-card text-foreground border border-border/70 shadow-2xs"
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

                <p className="text-[11px] text-muted-foreground leading-snug">
                  Một số video bản quyền có thể tắt phát nhúng ngoài YouTube.
                </p>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
