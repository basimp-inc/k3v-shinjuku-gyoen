"use client";

import Script from "next/script";
import { useEffect } from "react";

declare global {
  interface Window {
    gtag?: (command: "event", name: string, params: Record<string, string>) => void;
  }
}

/** data-ga-* 属性（lib/analytics.ts）→ GA4 のパラメータ名 */
const PARAMS = {
  gaCtaLocation: "cta_location",
  gaRoomSlug: "room_slug",
  gaLinkType: "link_type",
} as const;

/** Google タグの読み込みと、data-ga-event を持つ要素のクリック送信。 */
export default function GoogleAnalytics({ gaId }: { gaId: string }) {
  useEffect(() => {
    const send = (e: MouseEvent) => {
      // click はタップ・キーボード操作・⌘クリックを含む。auxclick は中クリックだけ数える（右クリックは除く）
      if (e.type === "auxclick" && e.button !== 1) return;
      if (!(e.target instanceof Element)) return;
      const el = e.target.closest<HTMLElement>("[data-ga-event]");
      const name = el?.dataset.gaEvent;
      if (!el || !name) return;

      const params: Record<string, string> = {};
      for (const [attr, param] of Object.entries(PARAMS)) {
        const value = el.dataset[attr];
        if (value) params[param] = value;
      }
      window.gtag?.("event", name, params);
    };

    // 途中の要素が伝播を止めても拾えるよう、capture で受ける
    document.addEventListener("click", send, true);
    document.addEventListener("auxclick", send, true);
    return () => {
      document.removeEventListener("click", send, true);
      document.removeEventListener("auxclick", send, true);
    };
  }, []);

  return (
    <>
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`} strategy="afterInteractive" />
      <Script id="ga4-init" strategy="afterInteractive">
        {`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
gtag('config', ${JSON.stringify(gaId)});`}
      </Script>
    </>
  );
}
