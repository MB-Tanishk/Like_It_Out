export type ServicePlatform = "instagram" | "youtube" | "facebook";

export type OrderService = {
  id: string;
  label: string;
  description: string;
  coins: number;
};

export const SERVICES_BY_PLATFORM: Record<ServicePlatform, OrderService[]> = {
  instagram: [
    { id: "like", label: "Like", description: "Post or Reel like", coins: 2 },
    { id: "view", label: "View", description: "Reel or video view", coins: 1 },
    { id: "share", label: "Share", description: "Share post link", coins: 2 },
    { id: "comment", label: "Comment", description: "Genuine feedback comment", coins: 2 },
    { id: "repost", label: "Repost", description: "Repost on Instagram", coins: 2 },
    { id: "save", label: "Save", description: "Save post to collection", coins: 2 },
    { id: "story", label: "Story", description: "Share to Instagram Story", coins: 5 },
    { id: "follow", label: "Follow", description: "Follow Instagram account", coins: 4 },
  ],
  youtube: [
    { id: "like", label: "Like", description: "Video or Short like", coins: 2 },
    { id: "view", label: "View", description: "Video or Short view", coins: 1 },
    { id: "share", label: "Share", description: "Share video link", coins: 2 },
    { id: "comment", label: "Comment", description: "Genuine feedback comment", coins: 2 },
    { id: "subscribe", label: "Subscribe", description: "Subscribe to YouTube channel", coins: 5 },
  ],
  facebook: [
    { id: "like", label: "Like", description: "Post or Reel like", coins: 2 },
    { id: "view", label: "View", description: "Video or Reel view", coins: 1 },
    { id: "share", label: "Share", description: "Share post link", coins: 2 },
    { id: "comment", label: "Comment", description: "Genuine feedback comment", coins: 2 },
    { id: "follow", label: "Follow", description: "Follow Facebook Page", coins: 4 },
  ],
};
