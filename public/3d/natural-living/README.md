# 3D ビューア — ROOM 01 Natural Living（503 の Blender モデル）

Blender → three.js の単体ページ。サイトからは ROOM 01 の帯の「3Dで見る」で新しいタブに開く
（`app/[locale]/_components/roomMedia.ts` の `viewer3d`）。URL は必ず `/3d/natural-living/index.html`
（`proxy.ts` の matcher の都合。`/3d/natural-living` は next.config.ts で index.html へリダイレクト）。

## .glb は Vercel Blob に置く（git には入れない）

`.glb`・`.bin`（12/06 版・16 本・約 380 MB）は `.gitignore` 済み。PC は先に `503s_*_w.glb`（形＋小さな貼図）で映し、
`503t_*_w.bin`（本来の貼図の包み）へ差し替える。手机は `m503s_*` / `m503t_*`。寝室（朧・陰翳）は `503_oboro_bed.glb`、
行灯の外側は `503_ext_day_opt.glb`（手机は `m_*`）。このフォルダの `.glb`・`.bin` はローカル開発と再アップロード用の手元コピー。
それ以外（index.html・noren.js・webp・title/・ppl/・appl/・bed_inei*/）はリポジトリに入れて Vercel から配信する。

⚠️ `?old` と包みが合わない時の予備（`503_{day,dusk,andon}_opt2_w.glb`・`m_{day,dusk,andon}_w.glb`）は未受領で Blob にも無い。
Blob に残っている旧版（`503_*_opt2.glb`・`m_{day,dusk,andon}.glb`）はもう参照されない

`index.html` の `GLB_BLOB` に Blob の URL（末尾 `/` あり）を書く。`sc.glb` は名前のまま（`B_SMALL`/`B_PACK` の鍵）で、`fetch` する所でだけ `GLB_BASE` を付ける。localhost と `?glb=local` の時はこのフォルダから読む（`?glb=blob` で localhost でも Blob から）。

### アップロード（モデルを書き出し直した時も同じ）

```bash
# 初回だけ：プロジェクトをつなぐ（Blob ストア k3v-3d・public・hnd1 は 2026-11-23 に作成・接続済み）
vercel link --yes --scope popochi --project k3v-shinjuku-gyoen
vercel env pull .env.local      # BLOB_READ_WRITE_TOKEN が入る

cd public/3d/natural-living
# .env.local には VERCEL_OIDC_TOKEN も入っている。両方あると CLI が拒否するので、読み書きトークンだけを渡す
export BLOB_READ_WRITE_TOKEN="$(grep '^BLOB_READ_WRITE_TOKEN=' ../../../.env.local | cut -d= -f2- | tr -d '"')"
unset VERCEL_OIDC_TOKEN BLOB_STORE_ID
for f in *.glb *.bin; do
  vercel blob put "$f" --access public --pathname "3d/natural-living/$f" \
    --allow-overwrite true --content-type model/gltf-binary --cache-control-max-age 86400
done
```

固定のパス（ランダムな接尾辞なし）なので、上書きしても URL は変わらない。手机は Cache API に保存するので、
差し替えたら index.html の `SCENE_CACHE`（今は `503-scenes-w2`） の版を上げる。

### 確認

- `index.html?debug=1` で左上に読み込みの経過が出る
- DevTools の Network：`.glb` が Blob のドメインから 200、手机エミュレーションでは `m_*.glb`
