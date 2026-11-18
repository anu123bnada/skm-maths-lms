/**
 * Recorded lessons are hosted by a third party; we only store a link and embed it.
 * Only the hosts below are accepted, so a lesson can never embed an arbitrary site.
 * Pure, so it is unit tested.
 */

export type VideoProvider = "youtube" | "vimeo";
export const VIDEO_PROVIDERS: readonly VideoProvider[] = ["youtube", "vimeo"];

export type ParsedVideo = {
  provider: VideoProvider;
  /** The id of the video at the provider. */
  videoId: string;
  /** Link to store in the database (https, normalised). */
  url: string;
  /** What the lesson page puts in the iframe (privacy-friendly player domains). */
  embedUrl: string;
};

const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
]);
const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const VIMEO_ID = /^\d{6,12}$/;
const VIMEO_HASH = /^[0-9a-f]{8,20}$/i;

function youtube(url: URL): ParsedVideo | null {
  let id: string | null = null;
  if (url.hostname === "youtu.be") {
    id = url.pathname.split("/")[1] ?? null;
  } else if (YOUTUBE_HOSTS.has(url.hostname)) {
    const [first, second] = url.pathname.split("/").filter(Boolean);
    if (first === "watch") id = url.searchParams.get("v");
    else if (first === "embed" || first === "shorts" || first === "live") id = second ?? null;
  }
  if (!id || !YOUTUBE_ID.test(id)) return null;
  return {
    provider: "youtube",
    videoId: id,
    url: `https://www.youtube.com/watch?v=${id}`,
    embedUrl: `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1`,
  };
}

function vimeo(url: URL): ParsedVideo | null {
  let id: string | null = null;
  let hash: string | null = url.searchParams.get("h");
  if (url.hostname === "vimeo.com" || url.hostname === "www.vimeo.com") {
    const [first, second] = url.pathname.split("/").filter(Boolean);
    id = first ?? null;
    // Unlisted videos: vimeo.com/<id>/<hash>
    if (second && VIMEO_HASH.test(second)) hash = second;
  } else if (url.hostname === "player.vimeo.com") {
    const [first, second] = url.pathname.split("/").filter(Boolean);
    if (first === "video") id = second ?? null;
  }
  if (!id || !VIMEO_ID.test(id)) return null;
  if (hash && !VIMEO_HASH.test(hash)) hash = null;
  return {
    provider: "vimeo",
    videoId: id,
    url: `https://vimeo.com/${id}${hash ? `/${hash}` : ""}`,
    embedUrl: `https://player.vimeo.com/video/${id}?${hash ? `h=${hash}&` : ""}dnt=1`,
  };
}

/** Returns the parsed video, or null when the link is not from an allowed host. */
export function parseVideoUrl(input: string): ParsedVideo | null {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password) return null;
  return youtube(url) ?? vimeo(url);
}

/** The embed address for a stored video resource, or null if it is not embeddable. */
export function embedUrlFor(stored: string | null): string | null {
  return stored ? (parseVideoUrl(stored)?.embedUrl ?? null) : null;
}
