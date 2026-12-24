export const niches = {
  arts: "Arts", education: "Education", lifestyle: "Lifestyle", technology: "Technology", other: "Other",
};

export const languages = {
  en: "English", hi: "Hindi", bn: "Bengali", mr: "Marathi", ta: "Tamil", te: "Telugu", other: "Other",
};

// All 11 India-available platforms (TikTok hidden per D-04).
export const platforms = {
  instagram: "Instagram",
  facebook: "Facebook",
  youtube: "YouTube",
  threads: "Threads",
  linkedin: "LinkedIn",
  snapchat: "Snapchat",
  pinterest: "Pinterest",
  reddit: "Reddit",
  x: "X",
  moj: "Moj",
  sharechat: "ShareChat",
};

export const feedbackOnlyPlatforms = new Set<string>(["youtube", "x"]);

export function isFeedbackOnlyPlatform(platform: string) {
  return feedbackOnlyPlatforms.has(platform);
}

export function readChoice<T extends Record<string, string>>(choices: T, value: unknown) {
  return typeof value === "string" && Object.hasOwn(choices, value) ? value as keyof T & string : null;
}

export function parsePostLink(input: string) {
  if (input.length > 2048) return null;

  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return null;
  }

  if (url.protocol !== "https:" || url.port || url.username || url.password) return null;

  const host = url.hostname.toLowerCase().replace(/^www\./, "").replace(/^m\./, "");
  const path = url.pathname.replace(/\/$/, "");

  if (host === "instagram.com" && /^\/(p|reel)\/[A-Za-z0-9_-]{1,100}$/.test(path)) {
    return { platform: "instagram", canonical_url: `https://www.instagram.com${path}/` };
  }

  if (host === "facebook.com") {
    if (/^\/([A-Za-z0-9._-]{1,100}\/posts\/[A-Za-z0-9]{1,100}|reel\/[0-9]{1,40})$/.test(path)) {
      return { platform: "facebook", canonical_url: `https://www.facebook.com${path}` };
    }
  }

  let videoId: string | null = null;
  if (host === "youtu.be") videoId = path.slice(1);
  if (host === "youtube.com") {
    videoId = path === "/watch" ? url.searchParams.get("v") : /^\/shorts\/([^/]+)$/.exec(path)?.[1] ?? null;
  }
  if (videoId && /^[A-Za-z0-9_-]{11}$/.test(videoId)) {
    return { platform: "youtube", canonical_url: `https://www.youtube.com/watch?v=${videoId}` };
  }

  if (host === "threads.net" && /^\/@[A-Za-z0-9._]{1,50}\/post\/[A-Za-z0-9_-]{1,64}$/.test(path)) {
    return { platform: "threads", canonical_url: `https://www.threads.net${path}` };
  }

  if (host === "linkedin.com" && /^\/(posts|feed\/update)\/[A-Za-z0-9:_-]{4,200}$/.test(path)) {
    return { platform: "linkedin", canonical_url: `https://www.linkedin.com${path}` };
  }

  if (host === "snapchat.com" && /^\/(spotlight|@[A-Za-z0-9._-]{1,50}\/[A-Za-z0-9_-]{1,80})/.test(path)) {
    return { platform: "snapchat", canonical_url: `https://www.snapchat.com${path}` };
  }

  if (host === "pinterest.com" && /^\/pin\/[0-9]{1,40}$/.test(path)) {
    return { platform: "pinterest", canonical_url: `https://www.pinterest.com${path}/` };
  }

  if (host === "reddit.com" && /^\/r\/[A-Za-z0-9_]{1,40}\/comments\/[A-Za-z0-9]{1,20}/.test(path)) {
    return { platform: "reddit", canonical_url: `https://www.reddit.com${path}` };
  }

  if ((host === "x.com" || host === "twitter.com") && /^\/[A-Za-z0-9_]{1,30}\/status\/[0-9]{1,30}$/.test(path)) {
    return { platform: "x", canonical_url: `https://x.com${path}` };
  }

  if (host === "mojapp.in" && /^\/@[A-Za-z0-9._-]{1,60}\/video\/[0-9]{1,40}$/.test(path)) {
    return { platform: "moj", canonical_url: `https://mojapp.in${path}` };
  }

  if (host === "sharechat.com" && /^\/post\/[A-Za-z0-9_-]{1,60}$/.test(path)) {
    return { platform: "sharechat", canonical_url: `https://sharechat.com${path}` };
  }

  return null;
}
