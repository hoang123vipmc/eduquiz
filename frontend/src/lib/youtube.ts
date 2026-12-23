export interface YouTubeTrack {
  id: string;
  embedUrl: string;
  title: string;
  channel?: string;
  thumbnail?: string;
  isPlaylist?: boolean;
}

const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const PLAYLIST_ID_RE = /^[A-Za-z0-9_-]{10,64}$/;

export function buildYouTubeEmbedUrl(
  videoId: string | null,
  listId?: string | null,
  autoplay = false
): string | null {
  const validVideo = videoId && VIDEO_ID_RE.test(videoId) ? videoId : null;
  const validList = listId && PLAYLIST_ID_RE.test(listId) ? listId : null;

  if (!validVideo && !validList) return null;

  const params = new URLSearchParams({ rel: "0", modestbranding: "1" });
  if (validList) params.set("list", validList);
  if (autoplay) params.set("autoplay", "1");

  if (validVideo) {
    return `https://www.youtube-nocookie.com/embed/${validVideo}?${params.toString()}`;
  }
  return `https://www.youtube-nocookie.com/embed/videoseries?${params.toString()}`;
}

export const STUDY_MUSIC_PRESETS: YouTubeTrack[] = [
  {
    id: "jfKfPfyJRdk",
    title: "Lofi Hip Hop Radio",
    channel: "Lofi Girl",
    thumbnail: "https://i.ytimg.com/vi/jfKfPfyJRdk/mqdefault.jpg",
    embedUrl: buildYouTubeEmbedUrl("jfKfPfyJRdk", null, true)!,
  },
  {
    id: "lTRiuFIWV54",
    title: "1 A.M Study Session",
    channel: "Lofi Girl",
    thumbnail: "https://i.ytimg.com/vi/lTRiuFIWV54/mqdefault.jpg",
    embedUrl: buildYouTubeEmbedUrl("lTRiuFIWV54", null, true)!,
  },
  {
    id: "4xDzrJKXOOY",
    title: "Synthwave Study Radio",
    channel: "Lofi Girl",
    thumbnail: "https://i.ytimg.com/vi/4xDzrJKXOOY/mqdefault.jpg",
    embedUrl: buildYouTubeEmbedUrl("4xDzrJKXOOY", null, true)!,
  },
  {
    id: "mPZkdNFkNps",
    title: "Tiếng mưa tập trung",
    channel: "Relaxing Ambience",
    thumbnail: "https://i.ytimg.com/vi/mPZkdNFkNps/mqdefault.jpg",
    embedUrl: buildYouTubeEmbedUrl("mPZkdNFkNps", null, true)!,
  },
];

export function parseYouTubeInput(raw: string, autoplay = true): YouTubeTrack | null {
  const text = (raw || "").trim();
  if (!text) return null;

  // Reject dangerous schemes explicitly and ignore plain search keywords (no domain/slash).
  if (/^(javascript|data|vbscript|file):/i.test(text)) return null;
  if (!/^https?:\/\//i.test(text) && !/^(www\.|m\.)?(youtube\.com|youtu\.be|youtube-nocookie\.com)\//i.test(text)) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
  const host = parsed.hostname.toLowerCase().replace(/^www\./, "").replace(/^m\./, "");
  const listId = parsed.searchParams.get("list");
  let videoId: string | null = null;

  if (host === "youtu.be") {
    videoId = parsed.pathname.split("/").filter(Boolean)[0] || null;
  } else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (parsed.pathname === "/watch") {
      videoId = parsed.searchParams.get("v");
    } else if (parsed.pathname === "/playlist") {
      videoId = null;
    } else {
      const match = parsed.pathname.match(/^\/(?:embed|live|shorts)\/([A-Za-z0-9_-]{11})(?:\/|$)/);
      if (match) videoId = match[1];
    }
  } else {
    return null;
  }

  const embedUrl = buildYouTubeEmbedUrl(videoId, listId, autoplay);
  if (!embedUrl) return null;

  const isValidVideo = Boolean(videoId && VIDEO_ID_RE.test(videoId));
  if (isValidVideo && videoId) {
    return {
      id: listId && PLAYLIST_ID_RE.test(listId) ? `${videoId}:${listId}` : videoId,
      title: listId && PLAYLIST_ID_RE.test(listId)
        ? `Video & Playlist (${videoId})`
        : `Video YouTube (${videoId})`,
      channel: "YouTube",
      thumbnail: `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
      embedUrl,
      isPlaylist: Boolean(listId && PLAYLIST_ID_RE.test(listId)),
    };
  }

  if (listId && PLAYLIST_ID_RE.test(listId)) {
    return {
      id: `pl:${listId}`,
      title: `Playlist (${listId.slice(0, 8)}…)`,
      channel: "YouTube Playlist",
      embedUrl,
      isPlaylist: true,
    };
  }

  return null;
}
