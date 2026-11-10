export const ROOM_SLUGS = ["natural-living", "urban-vintage", "industrial-modern"] as const;

export type RoomSlug = (typeof ROOM_SLUGS)[number];

export const roomThemes: Record<RoomSlug, "warm" | "vintage" | "industrial"> = {
  "natural-living": "warm",
  "urban-vintage": "vintage",
  "industrial-modern": "industrial",
};

export const roomTagClass: Record<RoomSlug, string> = {
  "natural-living": "bg-(--color-accent2) text-(--color-cream)",
  "urban-vintage": "bg-(--color-vintage-dark) text-(--color-bg-card-deep)",
  "industrial-modern": "bg-(--color-industrial-dark) text-(--color-bg-card-deep)",
};

export function isRoomSlug(value: string): value is RoomSlug {
  return (ROOM_SLUGS as readonly string[]).includes(value);
}
