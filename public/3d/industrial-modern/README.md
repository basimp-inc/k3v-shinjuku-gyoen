# 3D ビューア — ROOM 03 Industrial Modern（305 の Blender モデル）

Blender → three.js の単体ページ。サイトからは ROOM 03 の帯の「3Dで見る」で新しいタブに開く
（`app/[locale]/_components/roomMedia.ts` の `viewer3d`）。URL は必ず `/3d/industrial-modern/index.html`
（理由は `../natural-living/README.md` と同じ）。

## 読み込むもの

12/06 版は「形は一度だけ・貼図は境ごとの包み」で読む：

- `305g.glb` — 家の形＋小さな貼図（約 35 MB）
- `305p_{day,dusk,night}.bin` — 先に映す小さな貼図の包み（PC）
- `305t_{day,dusk,night}.bin` / `m305t_*.bin` — 本来の貼図の包み（PC / 手机）

`.glb` と `.bin`（計 10 本・約 107 MB）は `.gitignore` 済みで、Vercel Blob（`3d/industrial-modern/`）に置く。
`index.html` の `GLB_BLOB` がその URL。localhost と `?glb=local` の時はこのフォルダから読む（`?glb=blob` で localhost でも Blob から）。

⚠️ 包みと形が食い違った時と `?old` の時は、境ごとの丸ごとの glb（`305_{day,dusk,night}_opt.glb`、手机は
`m305c_*.glb`）に落ちる。**この 6 本は受け取っておらず、Blob にも無い**（落ちた時は 404）。

## アップロード（書き出し直した時も同じ）

```bash
cd public/3d/industrial-modern
export BLOB_READ_WRITE_TOKEN="$(grep '^BLOB_READ_WRITE_TOKEN=' ../../../.env.local | cut -d= -f2- | tr -d '"')"
unset VERCEL_OIDC_TOKEN BLOB_STORE_ID
for f in *.glb *.bin; do
  vercel blob put "$f" --access public --pathname "3d/industrial-modern/$f" \
    --allow-overwrite true --content-type model/gltf-binary --cache-control-max-age 86400
done
```

差し替えたら `index.html` の `SCENE_CACHE`（今は `305-scenes-8`）の番号を上げる（手机の Cache API を捨てさせる）。
