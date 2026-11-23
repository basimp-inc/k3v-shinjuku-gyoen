import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin();

/* 2026-11-10：家具メーカー名をサイトから外した（ユーザー指示）。旧 slug・旧写真ファイル名には
   メーカー名が入っていたので、新しい名前へ恒久リダイレクトする。
   /rooms/* の下層ページは今は無いので、部屋の URL は TOP の ROOMS 節へ送る。 */
const OLD_ROOM_SLUGS = ["unico", "journal-standard-furniture", "crash-gate"];
const OLD_PHOTOS: Record<string, string> = {
  "unico-bedroom.webp": "natural-living-bedroom.webp",
  "crash-gate-living.webp": "industrial-modern-living.webp",
};

const nextConfig: NextConfig = {
  async redirects() {
    return [
      ...OLD_ROOM_SLUGS.flatMap((slug) => [
        { source: `/:locale(ja|en|zh)/rooms/${slug}`, destination: "/:locale#rooms", permanent: true },
        { source: `/rooms/${slug}`, destination: "/ja#rooms", permanent: true },
      ]),
      ...Object.entries(OLD_PHOTOS).map(([from, to]) => ({
        source: `/photos/rooms/${from}`,
        destination: `/photos/rooms/${to}`,
        permanent: true,
      })),
      /* 3D ビューア：proxy.ts の matcher は「.」を含むパスしか素通ししないので、index.html まで書かないと
         /ja/3d/... に回されて 404 になる。フォルダ名だけで来た時の受け皿 */
      { source: "/3d/:room((?!.*\\.).*)", destination: "/3d/:room/index.html", permanent: false },
    ];
  },
};

export default withNextIntl(nextConfig);
