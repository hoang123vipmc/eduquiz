import { NextRequest, NextResponse } from "next/server";
import { createHash } from "crypto";
import { buildYouTubeEmbedUrl, YouTubeTrack } from "@/lib/youtube";

// shortcut: in-memory rate limit, token cache & search cache reset on serverless cold starts
const userRateLimitMap = new Map<string, { count: number; resetAt: number }>();
const verifiedTokenCache = new Map<string, { userId: string; expiresAt: number }>();
const searchCache = new Map<string, { items: YouTubeTrack[]; expiresAt: number }>();

const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 15;
const TOKEN_CACHE_TTL_MS = 5 * 60 * 1000;
const SEARCH_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 300;

function checkRateLimit(userKey: string): boolean {
  const now = Date.now();
  const entry = userRateLimitMap.get(userKey);
  if (!entry || now > entry.resetAt) {
    userRateLimitMap.set(userKey, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (entry.count >= MAX_REQUESTS_PER_WINDOW) return false;
  entry.count++;
  return true;
}

async function verifyBearerToken(token: string): Promise<string | null> {
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const cached = verifiedTokenCache.get(tokenHash);
  if (cached && Date.now() < cached.expiresAt) return cached.userId;

  const apiBase = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1").replace(/\/+$/, "");
  try {
    const res = await fetch(`${apiBase}/user`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    });

    if (!res.ok) return null;
    const json = await res.json().catch(() => null);
    const id = json?.data?.id;
    if (!json?.success || !id) return null;

    const userId = String(id);
    verifiedTokenCache.set(tokenHash, {
      userId,
      expiresAt: Date.now() + TOKEN_CACHE_TTL_MS,
    });
    if (verifiedTokenCache.size > 500) {
      const oldest = verifiedTokenCache.keys().next().value;
      if (oldest) verifiedTokenCache.delete(oldest);
    }
    return userId;
  } catch {
    return null;
  }
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#039;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

interface YouTubeSearchApiItem {
  id?: { videoId?: string };
  snippet?: {
    title?: string;
    channelTitle?: string;
    thumbnails?: {
      medium?: { url?: string };
      default?: { url?: string };
    };
  };
}

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get("authorization") || "";
  const match = authHeader.match(/^Bearer\s+(\S+)$/i);
  if (!match) {
    return NextResponse.json(
      { success: false, message: "Vui lòng đăng nhập để tìm nhạc YouTube." },
      { status: 401 }
    );
  }

  const userId = await verifyBearerToken(match[1]);
  if (!userId) {
    return NextResponse.json(
      { success: false, message: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn." },
      { status: 401 }
    );
  }

  if (!checkRateLimit(userId)) {
    return NextResponse.json(
      { success: false, message: "Bạn tìm kiếm quá nhanh. Vui lòng chờ 1 phút rồi thử lại." },
      { status: 429 }
    );
  }

  const rawQuery = request.nextUrl.searchParams.get("q") || "";
  const query = rawQuery.trim();
  if (!query || query.length > 120) {
    return NextResponse.json(
      { success: false, message: "Từ khóa tìm kiếm phải từ 1 đến 120 ký tự." },
      { status: 400 }
    );
  }

  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) {
    return NextResponse.json({
      success: false,
      code: "NO_API_KEY",
      message:
        "Máy chủ chưa cấu hình YOUTUBE_API_KEY. Bạn vẫn có thể dán link YouTube trực tiếp hoặc chọn kênh gợi ý.",
    });
  }

  const cacheKey = query.toLowerCase().replace(/\s+/g, " ");
  const cached = searchCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return NextResponse.json({
      success: true,
      data: { items: cached.items, cached: true },
    });
  }

  const apiUrl = new URL("https://www.googleapis.com/youtube/v3/search");
  apiUrl.searchParams.set("part", "snippet");
  apiUrl.searchParams.set("type", "video");
  apiUrl.searchParams.set("videoEmbeddable", "true");
  apiUrl.searchParams.set("safeSearch", "moderate");
  apiUrl.searchParams.set("maxResults", "6");
  apiUrl.searchParams.set("q", query);
  apiUrl.searchParams.set("key", apiKey);

  try {
    const res = await fetch(apiUrl.toString(), {
      method: "GET",
      signal: AbortSignal.timeout(8000),
      cache: "no-store",
    });

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      const reason = String(errBody?.error?.errors?.[0]?.reason || "");
      const errMsg = String(errBody?.error?.message || "");
      console.warn("[YouTubeSearch] upstream error", { status: res.status, reason, errMsg });

      if (reason === "accessNotConfigured" || /has not been used|not enabled/i.test(errMsg)) {
        return NextResponse.json({
          success: false,
          code: "API_DISABLED",
          message:
            "YouTube Data API v3 chưa được bật trên Google Cloud cho key này.",
        });
      }
      if (reason === "forbidden" || /permission denied/i.test(errMsg)) {
        return NextResponse.json({
          success: false,
          code: "API_FORBIDDEN",
          message:
            "API key bị Google Cloud từ chối (403 Permission denied). Hãy kiểm tra đã Enable 'YouTube Data API v3' và bỏ/thêm nó vào mục API restrictions của key.",
        });
      }
      if (/referer|ipRefererBlocked|blocked/i.test(reason) || /referer|blocked/i.test(errMsg)) {
        return NextResponse.json({
          success: false,
          code: "KEY_RESTRICTED",
          message:
            "YOUTUBE_API_KEY đang bật giới hạn Website (HTTP Referrer). Hãy chuyển Application restrictions về None trên Google Cloud.",
        });
      }
      if (/keyInvalid|badRequest/i.test(reason) || /API key not valid/i.test(errMsg)) {
        return NextResponse.json({
          success: false,
          code: "KEY_INVALID",
          message:
            "YOUTUBE_API_KEY không hợp lệ. Vui lòng kiểm tra lại key trên Vercel.",
        });
      }
      if (res.status === 403 && /quota|rateLimit|dailyLimit/i.test(reason)) {
        return NextResponse.json({
          success: false,
          code: "QUOTA_EXCEEDED",
          message:
            "Hết hạn mức tìm kiếm YouTube hôm nay. Hãy dán link YouTube trực tiếp hoặc chọn kênh gợi ý.",
        });
      }
      return NextResponse.json(
        {
          success: false,
          message: "Không thể tìm video từ YouTube lúc này. Vui lòng thử dán link trực tiếp.",
        },
        { status: 502 }
      );
    }

    const json = (await res.json()) as { items?: YouTubeSearchApiItem[] };
    const items: YouTubeTrack[] = [];

    for (const entry of json.items || []) {
      const videoId = entry.id?.videoId;
      if (!videoId) continue;
      const embedUrl = buildYouTubeEmbedUrl(videoId, null, true);
      if (!embedUrl) continue;

      const title = decodeHtmlEntities(entry.snippet?.title || `Video ${videoId}`);
      const channel = decodeHtmlEntities(entry.snippet?.channelTitle || "YouTube");
      const thumbnail =
        entry.snippet?.thumbnails?.medium?.url ||
        entry.snippet?.thumbnails?.default?.url ||
        `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`;

      items.push({ id: videoId, title, channel, thumbnail, embedUrl });
      if (items.length >= 6) break;
    }

    searchCache.set(cacheKey, {
      items,
      expiresAt: Date.now() + SEARCH_CACHE_TTL_MS,
    });
    if (searchCache.size > MAX_CACHE_ENTRIES) {
      const oldest = searchCache.keys().next().value;
      if (oldest) searchCache.delete(oldest);
    }

    return NextResponse.json({
      success: true,
      data: { items, cached: false },
    });
  } catch {
    return NextResponse.json(
      {
        success: false,
        message: "Kết nối tới YouTube bị quá thời gian. Vui lòng thử lại hoặc dán link trực tiếp.",
      },
      { status: 502 }
    );
  }
}
