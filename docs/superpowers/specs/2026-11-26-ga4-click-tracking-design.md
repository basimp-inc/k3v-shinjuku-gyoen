# GA4 クリック計測 — 設計メモ（2026-11-26 ユーザー承認）

## 目的

部屋カードと「空室を探す」（en: Check Availability）のクリックを GA4 で分析できるようにする。

## 対象外

予約完了の計測（予約は別ドメインの SmartOrder 側で起きる）、3D ビューア内の操作、
押せない状態の ROOM 02（Coming soon）。

## 検討した案

| 案 | 長所・短所 | 判断 |
|---|---|---|
| タグを入れるだけ（GA4 の拡張計測の外部クリック） | コードが最小。予約ボタンは同じ URL なので押された場所を区別しにくい。3D は同一ドメインで記録されない | 不採用 |
| Google タグ + 独自イベント | 場所・部屋・リンク種別を指定して記録できる | **採用** |
| Google タグマネージャー | 管理画面で変更できる。この規模では管理する設定が増える | 不採用 |

## 仕様

- タグは `next/script` で入れる。ライブラリは追加しない。
- 測定 ID は環境変数 `NEXT_PUBLIC_GA_ID`。**Vercel の Production にだけ**設定する。
  未設定なら何も読み込まない。ビルド時に埋め込まれるので、設定後は再デプロイが必要。
- イベント

| イベント名 | 対象 | パラメータ |
|---|---|---|
| `check_availability_click` | 「空室を探す」 | `cta_location`: `header` / `menu` / `hero` / `access` / `footer` / `bottom_bar` |
| `room_click` | 部屋カードの「詳細」「3Dで見る」 | `room_slug`、`link_type`: `details` / `view3d` |

- 言語はページ URL（`/ja` `/en` `/zh`）で分ける。
- 中クリック（新しいタブで開く）も1回として数える。右クリックメニューからの操作は取れない。

## 実装

1. `lib/analytics.ts` — リンクに付ける `data-ga-*` 属性を作る `ctaTracking()` / `roomTracking()`
2. `components/GoogleAnalytics.tsx` — タグの読み込みと、クリックを1か所で拾うリスナー
3. `app/[locale]/layout.tsx` に組み込み、`TopPage.tsx`・`NavClient.tsx`・`MobileBottomNav.tsx` のリンクに属性を付ける
4. 確認：ブラウザで全リンクをクリックし、1クリックにつきイベント1件と値の一致を見る。`npm run build`

## 公開の手順（サイト運営側）

1. Google アナリティクスの利用規約が求めるプライバシーポリシーを掲示する（このサイトには未作成）
2. GA4「管理 → データストリーム」でウェブのストリームを開き、測定 ID（`G-…`）を控える
3. Vercel の `k3v-shinjuku-gyoen`「Settings → Environment Variables」で
   `NEXT_PUBLIC_GA_ID` を **Production のみ**に追加する
4. このコードを本番へデプロイする（ID はビルド時に埋め込まれる）
5. GA4 の「リアルタイム」で、本番サイトのボタンを押してイベントが出ることを見る
6. GA4「管理 → カスタム定義」でイベントスコープのカスタムディメンションを3つ作る：
   `cta_location` `room_slug` `link_type`（レポートに出るまで 1〜2 日かかることがある）
7. キーイベントにするなら `check_availability_click`。`room_click` は 3D の閲覧も含むので、
   予約への動きだけを数える場合は「`room_click` かつ `link_type` = `details`」の別イベントを
   GA4 で作ってキーイベントにする

## 確認結果（2026-11-26・開発サーバー、仮 ID `G-TEST000000`）

- 予約・3D リンク 10 個：クリック1回につきイベント1件、値も一致。中クリックは1件、右クリックは0件。
  ほかの 34 リンクは0件
- `/en` のヒーローのボタンでも同じイベントが出た
- `google-analytics.com/g/collect` への送信内容にイベント名とパラメータが含まれていた
  （仮 ID なので GA4 の画面での受信は未確認）
- ID 未設定ではタグも Google への通信もない
- `npm run build` 成功。lint は変更前と同じ（エラー 0・警告 7）
