/** Pure helpers for paste-a-link. No Tauri imports, so they are easy to unit-test. */

/** A title made safe to use as a file name on Windows and macOS. */
export function safeFileName(title: string, fallback = 'video'): string {
  const noControls = [...title].filter((c) => c.charCodeAt(0) >= 32).join('');
  const cleaned = noControls
    .replace(/[\\/:*?"<>|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '')
    .slice(0, 80)
    .trim();
  return cleaned || fallback;
}

export function mimeFor(ext: string): string {
  switch (ext.toLowerCase()) {
    case 'mp4':
    case 'm4v':
      return 'video/mp4';
    case 'webm':
      return 'video/webm';
    case 'mov':
      return 'video/quicktime';
    case 'mkv':
      return 'video/x-matroska';
    case 'm4a':
      return 'audio/mp4';
    case 'mp3':
      return 'audio/mpeg';
    case 'opus':
    case 'ogg':
      return 'audio/ogg';
    default:
      return '';
  }
}

export interface LinkProblem {
  message: string;
  /** a newer downloader may fix it (sites change often) */
  canUpdate: boolean;
}

/** Turn a yt-dlp or app error into something a person can act on. */
export function describeLinkError(raw: string): LinkProblem {
  const r = raw.toLowerCase();
  if (/sign in|\blog ?in\b|not a bot|cookies|members only|age-restricted|confirm your age/.test(r)) {
    return {
      message:
        "This site wants you to sign in, so the video can't be fetched here. Download it in your browser instead, then drop the file onto the start page.",
      canUpdate: false,
    };
  }
  if (/private video|video unavailable|this video is unavailable|not available in your country|has been removed|no longer available|does not exist/.test(r)) {
    return {
      message: "That video isn't available. It may be private, removed, or blocked where you are.",
      canUpdate: false,
    };
  }
  if (/unsupported url|not a valid url/.test(r)) {
    return { message: "That link isn't a video page the downloader recognizes.", canUpdate: false };
  }
  if (/checksum mismatch/.test(r)) {
    return {
      message: "The downloader didn't pass its safety check, so it was not installed. Try again.",
      canUpdate: false,
    };
  }
  if (/download failed|\bdns\b|timed out|connection|network|could not fetch/.test(r)) {
    return { message: "Couldn't reach the internet. Check your connection and try again.", canUpdate: false };
  }
  if (/http error (403|429)|too many requests|unable to extract|requested format is not available|\bnsig\b|signature/.test(r)) {
    return {
      message: 'The site refused the request or changed how it works. Updating the downloader often fixes this.',
      canUpdate: true,
    };
  }
  return { message: `Couldn't get that video: ${raw}`, canUpdate: true };
}
