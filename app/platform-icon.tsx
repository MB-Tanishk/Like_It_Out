import Image from "next/image";

const platformIcons: Record<string, { src: string; alt: string }> = {
  instagram: { src: "/icons/ig-instagram-icon.svg", alt: "Instagram" },
  facebook: { src: "/icons/facebook-round-color-icon.svg", alt: "Facebook" },
  youtube: { src: "/icons/youtube-color-icon.svg", alt: "YouTube" },
  threads: { src: "/icons/threads-icon.svg", alt: "Threads" },
  linkedin: { src: "/icons/linkedin-icon.svg", alt: "LinkedIn" },
  snapchat: { src: "/icons/snapchat-square-color-icon.svg", alt: "Snapchat" },
  pinterest: { src: "/icons/pinterest-round-color-icon.svg", alt: "Pinterest" },
  reddit: { src: "/icons/reddit-icon.svg", alt: "Reddit" },
  x: { src: "/icons/x-social-media-round-icon.svg", alt: "X" },
  google: { src: "/icons/google-icon.svg", alt: "Google" },
  whatsapp: { src: "/icons/wa-whatsapp-icon.svg", alt: "WhatsApp" },
  telegram: { src: "/icons/telegram-icon.svg", alt: "Telegram" },
  discord: { src: "/icons/discord-round-color-icon.svg", alt: "Discord" },
  bluesky: { src: "/icons/bluesky-circle-color-icon.svg", alt: "Bluesky" },
  mastodon: { src: "/icons/mastodon-round-icon.svg", alt: "Mastodon" },
  behance: { src: "/icons/behance-round-color-icon.svg", alt: "Behance" },
  dribbble: { src: "/icons/dribbble-round-color-icon.svg", alt: "Dribbble" },
};

export function PlatformIcon({
  platform,
  size = 16,
  className = "",
}: {
  platform: string;
  size?: number;
  className?: string;
}) {
  const icon = platformIcons[platform];
  if (!icon) return null;
  return (
    <Image
      src={icon.src}
      alt={icon.alt}
      width={size}
      height={size}
      className={`inline-block shrink-0 object-contain ${className}`}
    />
  );
}
