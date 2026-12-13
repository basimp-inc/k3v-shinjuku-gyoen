@AGENTS.md

# K3V SHINJUKU GYOEN — 公式サイト制作

このファイルは本リポジトリで作業する際のプロジェクト固有ガイド。作業前に必ず [TASK.md](TASK.md) を確認し、進捗を更新しながら進めること。

## プロジェクト概要

新宿御苑前に建つ、家具ブランドごとにコンセプトが異なる全3室のデザイナーズ民泊「K3V SHINJUKU GYOEN」の公式サイト。

- **ゴール**: 「新宿御苑前で一番予約したくなる民泊サイト」。公式サイト経由の直接予約導線を作り、OTA依存を減らす。
- **要件定義書（Source of Truth）**: https://docs.google.com/document/d/1CMOUpOBNIdinqRwsINJwuFoK9J3Pr7wXrcku125ysZo/edit — ページ構成・コピー案・お部屋仕様・予約導線・SEO方針など、内容に迷ったら必ずこのドキュメントを一次情報として参照する。

## ⚠️ TOPページの実装を上書きしないための注意

### 1. TOPページの絵：`scenes.ts` の `HERO`・`ROOM1`〜`ROOM3` と ROOMS の帯（2026-10-11 確定・勝手に戻さないこと）

`app/[locale]/_components/scenes.ts` の `HERO`・`ROOM1`・`ROOM2`・`ROOM3` と、ROOMS の帯の仕組み
（`roomMedia.ts` の部屋ごとの設定 + ラジオ・`:has()` による JS 不要のスライダー）は、2026-10-11 に
クライアントが承認した最終形。**別セッション/別エージェントが「壊れている」と判断して元に戻す
ケースが実際に起きている（HERO は 2026-08 以降4回描き直されている）。理由を確認せずに変更しないこと。**
作り方・色・光の規則は [docs/review-2026-10-11/illustration-style-guide.md](docs/review-2026-10-11/illustration-style-guide.md)。

**部屋割り（ユーザー確定 2026-10-11）**

| 部屋 | ブランド | 物理ユニット | 写真・絵 |
|---|---|---|---|
| ROOM 01 | UNICO | 503 号室（ドアプレートで確認）。丸テーブル・ティールのソファ・ツインベッド | 実写（IMG_6305）→ 絵（ソファの一角）。HERO もこの部屋の窓辺 |
| ROOM 02 | JOURNAL STANDARD FURNITURE | **未確定**。元写真なし。クライアント未承認で Coming soon | コンセプト絵を描き直したイラストのみ |
| ROOM 03 | CRASH GATE | ランプとグレーのソファの部屋（IMG_6185・6194・6264）。部屋番号はユーザー申告で「303」（TASK.md の候補 305/401 と違うので 305 の誤記かは未確認） | 実写（IMG_6185）→ 絵（ランプの一角） |

**3D ビューア（2026-11-23）**：503 を Blender で作った three.js の単体ページ = ROOM 01 Natural Living（ユーザー確認済み）。
`public/3d/natural-living/`（`.glb` は Vercel Blob、手順は同フォルダの README.md）。帯の「3Dで見る」から新しいタブで開く。
**3D ビューア（2026-12-13）**：305 の three.js ページ = ROOM 03 Industrial Modern（ユーザー指示）。`public/3d/industrial-modern/`（`.glb`・`.bin` は Blob）。

**写真を割り当てるのは、部屋割りが承認された室だけ。** 305 の洗面（IMG_6369〜6375）と別ユニットを混ぜない。

- **`HERO`**: ROOM 01（503）の窓辺。元写真 `IMG_6293.JPG` の正方形切り出し。**形は写真から測った座標**、
  手描きの足し物は3つだけ（窓辺のシャンブレーのシャツ・テーブルのモスボール・床のスリッパ）＋朝日。
  ドア枠と柱は**意図的に垂直**にしてある（写真は広角で 3〜6° 傾くが、不自然に見えるとの指摘 2026-10-11）。
  寝室のカーペットは青みのグレー（手前の椅子と見分けるため）。クライアントが最も重視する絵。
  - **経緯**：初期生成版「朝の縁側」（障子・のれん・鉢植え・シャンブレーのシャツ、コミット `1f3ea55`）→
    2026-08-17 実レイアウト版 → **2026-09-25〜26、ユニットA（ランプの部屋）の写真 `IMG_6185.JPG` を写し取る
    試作を繰り返したが、いずれも不採用** → 2026-10-11 に ROOM 01（503）の窓辺へ。ユニットA を写し取った
    旧版は [docs/review-2026-10-11/old-hero-unitA-trace-0926.svg.html](docs/review-2026-10-11/old-hero-unitA-trace-0926.svg.html)、
    旧 `ROOM3` は同フォルダの `old-room3-unitA-0919.svg.html` に退避してある。
  - **不採用の理由（次に描き起こすときもここを守ること）**：**立体感がなく、objectどうしの距離感が不自然で、
    各要素が浮いて見える。**「フラットな図形を並べただけ」のアプローチを繰り返さない。現行は 接地影・
    2トーン・写真どおりの重なり順・大気遠近 で奥行きを出している（スタイルガイド §3）。
    ユーザーの明確な指示：**参考写真のものの配置・色・位置は変えない。創作的な再構成はしない**
    （例外は、クライアント指示の「生活感」の足し物だけ。最大3点＋朝日）。
  - **手描き SVG が失敗してきた原因**：部屋全体の構造を座標で組み立てさせたこと。対策は ①ショット設計
    （窓辺の一角・要素 12 点まで）②形は写真から測り、手描きは足し物と光だけ ③色は写真と同じ補正関数。
    実写の自動トレースも試したが、位置は合っても色が濁り縁が階段状になるため不採用（`docs/review-2026-10-11/autotrace-test.jpg`）。
  - 技術メモ：viewBox は `0 0 800 1000` だが、実表示は `.hero-fig .frame .ph` の `aspect-ratio:1/1`
    により正方形にスライスされる（`preserveAspectRatio="xMidYMid slice"`）。**上下 100px ずつは
    常にクロップされる**ので、要素は viewBox y100〜900 に収める。左下の約 11% は部屋名スタンプが隠す。
- **`ROOM1`**：ROOM 01 の2枚目（503 のソファの一角の朝）。足し物は壁に落ちる朝日と木の葉影、畳んだシャンブレーのスロー。
- **`ROOM2`**：Coming soon。形は `~/Downloads/ROOM2.png` のコンセプト絵のまま、ガイドに沿って描き直した。
  元写真が無いので新規創作しない。実写でないことは Coming soon スタンプで示す。
- **`ROOM3`**：ROOM 03 の2枚目（ランプの一角）。足し物は朝のマグカップと湯気。**ROOM 03 の帯に「実写ではない」
  表示は付けない**（ユーザー判断 2026-10-11。alt にも書いていない）。
- **旧 `ROOM1`（ツインベッド）・旧 `ROOM1_MORNING`（LDK）** は 2026-10-11 に実写と新しい絵へ置き換えた。
  コンセプト絵の旧版は git 履歴（`HEAD`）に残っている。
- **帯の仕組み**：`app/[locale]/_components/roomMedia.ts` の `ROOM_MEDIA` が部屋ごとの設定（写真があれば
  実写→イラスト、無ければイラストのみ。Coming soon もここ）。2枚以上のときだけスライダー（最大3枚）。
  CSS は `app/styles/top-design.css` の `.s-radio` / `.pic .ph.s0〜s2` / `.s-dots`。

### 2. 生成スクリプトを本番へ向けて実行しないこと

TOPページはもともとモックHTMLから `scenes.ts` と `top-design.css` を生成していた。その
モックと生成スクリプトは 2026-08-28 に `~/workbench/design-mock-library/washed-chambray/`
へ退避してある。**再実行すると上の `HERO`・`ROOM1〜3`・スライダーCSS がすべて消える**
（モック側が未更新のため）。加えて本番側は SVG id を `fig-`、ルートクラスを
`.top-page` に改名済みで、生成物はそのままでは噛み合わない。

**イラストを直すときは `scenes.ts` を直接編集する。** これが唯一の正（各 SVG に区画コメント、各 export の
先頭に元写真と座標の出典を書いてある）。

### 3. TOPページ以外の3案は削除済み

2026-08-25 に Washed Chambray が採用され、不採用の3案（現行案 / Gyoen Green /
Chambray Gyoen）は 2026-08-28 のリファクタでリポジトリから削除した。CSS・コンポーネント・
messages・元モック一式は `~/workbench/design-mock-library` に案ごとの README 付きで保存
してある。`<html data-theme>` による配色プレビュー機構も同時に撤去し、採用パレットは
`app/globals.css` の `:root` に畳んである。

## クライアントのデザイン方針（最重要・全ページ共通）

クライアント所見・希望（2026-08-05 確定）:

- **NG**: シックになりすぎない／重くなりすぎない／クールすぎない／高級感を出さない
- **OK**: カジュアル・ナチュラル・「Living感」＝生活感／暮らしやすさが伝わる
- **全体トーン**: **"チープシック"**（安っぽさではなく、肩の力が抜けた・親しみやすい・気取らない上質さ）

実装時の指針:
- 現行の `globals.css` のアーストーン配色（クリーム `#f3ece1`、ブラウン `#8a6b45`、角丸フォント Zen Maru Gothic）は方向性として悪くないが、**整いすぎ／余白の取りすぎで「高級ホテル感」に寄らないよう常に注意**する。写真は「インテリア雑誌レベル」の指定はあるが、スタイリングされすぎた画より、生活感のあるカットを優先。
- 角丸・パステル寄りの配色・手書き風/イラスト要素など「気取らなさ」を出す装飾は歓迎。逆にセリフ体の多用、黒×金の高級配色、過度な余白/グリッドの厳格さは避ける。
- コピーのトーンも「〜させていただきます」のような畏まった敬語より、暮らしに寄り添うカジュアルな語り口を優先。
- 新しいセクション/ページを作るたびに、この方針に沿っているか一度立ち止まって確認する。

## 技術スタック

- **Next.js 16 (App Router) + TypeScript**。`app/[locale]/` で多言語ルーティング。
- **next-intl**（`i18n/routing.ts`: locales = `ja`(default) / `en` / `zh`、`localePrefix: "always"`）。
  UI文言はハードコードせず `messages/{ja,en,zh}.json` に追加し `useTranslations` /
  `getTranslations` 経由で参照する。**3言語すべて追従させること。**
- **Tailwind CSS v4**（CSS-first設定）。`app/globals.css` が唯一のエントリで、`:root` に
  カラー・フォントトークン、`@theme inline` に Tailwind への橋渡しがある。
  **`app/globals.css` の場所を動かさないこと** —— Tailwind v4 の自動ソース検出の基準になっている。
- **パッケージマネージャは要整理**：ロックファイルは `pnpm-lock.yaml`（`pnpm-workspace.yaml`
  もあり `node_modules` も pnpm が作った形）だが、現在の開発マシンに pnpm は入っておらず、
  実際のコマンドは npm で動いている。**触るときは npm を使うこと。**

### ディレクトリの役割

| 場所 | 何を置くか |
|---|---|
| `app/[locale]/` | ルート（URL）。ここを見ればサイトのページ構成がわかる |
| `app/[locale]/_components/` | **TOPページ専用**のコンポーネントとイラスト。他のページから import しない |
| `app/[locale]/{rooms,stay}/_components/` | そのページ専用のコンポーネント |
| `components/` | 2箇所以上で使う共通UI。下層ページのクローム（`Nav` / `Footer` / `MobileBottomNav`）と再利用パーツ |
| `app/styles/` | TOPページのデザインシート（`top-design.css` / `top-layout.css`）と共通ウッド（`wood.css`） |
| `lib/` `i18n/` | 純粋なデータ・設定。UI を持たない |
| `scripts/photos/` | 配信写真の共通色調補正と書き出し（README あり）。**写真は手で置かずここから出す** |
| `public/photos/` | `scripts/photos/` の出力（WebP）。`location/`・`renovated/`・`rooms/`。旧 `public/primelocation`・`public/renovation`・`public/503` の原本は参照されない（削除候補） |

新しいコンポーネントは**まずそのページの `_components/` に置く**。2箇所目の利用が出たときに
`components/` へ上げる。先回りして共通化しない。

### CSS の読み込み順（変えると壊れる）

`app/globals.css` の `@import` の順番に意味がある。

1. `tailwindcss`
2. `styles/top-design.css` — 素材・配色・タイポグラフィ
3. `styles/top-layout.css` — レイアウト。2 の語彙を絞る側なので後
4. `styles/wood.css` — 面の最終決定権を持つので最後

## コマンド

```bash
npm run dev       # 開発サーバー
npm run build     # 本番ビルド（型チェックを含む）
npm run lint      # ESLint
npx tsc --noEmit  # 型チェックのみ
node scripts/photos/build.mjs   # 配信写真を共通の色調で書き出し直す（約3秒）
```

## 作業の進め方

1. 着手前に [TASK.md](TASK.md) の該当タスクを確認し、`in_progress` に更新する。
2. 要件定義書とクライアントのデザイン方針（本ファイル上部）の両方を満たしているか確認しながら実装する。
3. コンテンツを追加/変更したら `messages/ja.json` `en.json` `zh.json` を必ず同時に更新する（キーの過不足がないか確認）。
4. モバイルファースト必須（要件定義書 3章）。実装後は必ずモバイル幅で見た目を確認する。
5. 完了したら TASK.md のチェックを更新する。
