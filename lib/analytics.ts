/** GA4 の測定 ID（G-…）。Vercel の Production にだけ設定する。未設定ならタグを読み込まない。
 *  ビルド時に埋め込まれるので、値を変えたら再デプロイが要る。 */
export const GA_ID = process.env.NEXT_PUBLIC_GA_ID?.trim();

export type CtaLocation = "header" | "menu" | "hero" | "access" | "footer" | "bottom_bar";
export type RoomLinkType = "details" | "view3d";

/* 計測したいリンクに展開する属性。送信は components/GoogleAnalytics.tsx が1か所で行うので、
   サーバーコンポーネントのまま使える。イベント名やパラメータを変えると GA4 側の集計が
   途切れる（docs/superpowers/specs/2026-11-26-ga4-click-tracking-design.md）。 */

/** 「空室を探す」。location = ページ内のどのボタンか */
export function trackCheckAvailability(location: CtaLocation) {
  return {
    "data-ga-event": "check_availability_click",
    "data-ga-cta-location": location,
  };
}

/** 部屋カードの「詳細」「3Dで見る」 */
export function trackRoomClick(roomSlug: string, linkType: RoomLinkType) {
  return {
    "data-ga-event": "room_click",
    "data-ga-room-slug": roomSlug,
    "data-ga-link-type": linkType,
  };
}
