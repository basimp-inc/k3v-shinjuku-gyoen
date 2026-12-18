"""
RENOVATED（02）と ROOMS（03）の写真のレタッチ。build.mjs の出力（public/photos/*.webp）に上書きで掛ける。

  python3 scripts/photos/retouch.py               # 全部
  python3 scripts/photos/retouch.py --preview DIR # 上書きせず DIR に before/after とマスクを出す

依存: numpy / pillow / opencv-python-headless（venv で入れる。package.json には書かない）。
**build.mjs を回し直したら、そのあとで必ずこれも回すこと**（build は未レタッチの状態で書き出す）。
二重掛けしないよう、入力は git の HEAD ではなく「build 直後の webp」を想定している。

やること（2026-12-18 クライアント依頼「シーツのしわを取る・明るく清潔に」）
  1. 寝具のしわ取り — 部屋ごとに手で引いた多角形（枕・掛け布団は別々に処理） × 「明るく無彩色」の画素だけをマスクにし、
     L* を 周波数分離。しわ（中域）を、マスク内だけで正規化した大きいぼかしに置き換え、
     生地の細かい織り目（σ1.6 未満）は戻す。寝具の白をわずかに持ち上げ、黄みを抜く。
  2. 明るさ・光 — 全体に L* のトーンカーブ（影を持ち上げ、ハイライトは飛ばさない）、
     明るい無彩色の黄み（b*）を少し戻して白を白く。色相・家具の色は動かさない。
"""
import argparse
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
PHOTOS = ROOT / "public" / "photos"

# 多角形は出力画像（webp）のピクセル座標。寝具が入っている範囲を大きめに囲めばよい
# （実際のマスクは「明るく無彩色」の画素に絞られる）。
JOBS = {
    "rooms/natural-living-bedroom": {  # 1500×1125
        "beds": [
            # 奥のベッド：枕／掛け布団
            [(470, 575), (585, 585), (585, 720), (450, 720)],
            [(10, 690), (450, 680), (585, 718), (640, 760), (635, 810), (15, 960)],
            # 手前のベッド（クッションは彩度で外れる）
            [(15, 965), (820, 765), (860, 690), (1300, 670), (1440, 670), (1440, 900), (1500, 930),
             (1500, 1125), (15, 1125)],
        ],
        "exposure": 1.0,
    },
    "rooms/industrial-modern-living": {  # 1500×1125
        "beds": [
            [(262, 470), (262, 380), (485, 378), (490, 500), (262, 500)],            # 枕
            [(0, 492), (262, 480), (495, 505), (540, 525), (552, 618), (0, 805)],    # 掛け布団
        ],
        "exposure": 1.0,
    },
    "renovated/01-overview": {  # 1200×800
        "beds": [
            [(105, 540), (110, 445), (290, 445), (295, 545)],                        # 枕
            [(0, 540), (300, 548), (338, 568), (338, 628), (95, 800), (0, 800)],     # 掛け布団
        ],
        "exposure": 1.0,
    },
    "renovated/02-kitchen-dining": {  # 1200×800 — 奥に見える寝室のベッド
        "beds": [
            [(1078, 385), (1200, 380), (1200, 535), (1078, 535)],
            [(690, 360), (770, 360), (770, 445), (690, 445)],
        ],
        "exposure": 1.0,
    },
    "renovated/03-bench-shower": {"beds": [], "exposure": 1.0},  # 寝具なし。光だけ
}


def to_lab(rgb_u8):
    return cv2.cvtColor(rgb_u8.astype(np.float32) / 255.0, cv2.COLOR_RGB2Lab)


def to_rgb(lab):
    rgb = cv2.cvtColor(lab.astype(np.float32), cv2.COLOR_Lab2RGB)
    return np.clip(rgb * 255.0 + 0.5, 0, 255).astype(np.uint8)


def bed_mask(lab, polys):
    h, w = lab.shape[:2]
    if not polys:
        return np.zeros((h, w), np.float32)
    region = np.zeros((h, w), np.uint8)
    for p in polys:
        cv2.fillPoly(region, [np.array(p, np.int32)], 255)
    L, a, b = lab[..., 0], lab[..., 1], lab[..., 2]
    chroma = np.hypot(a, b)
    # 白い寝具：明るく、ほぼ無彩色。柔らかい閾値にして縁を段差にしない
    light = np.clip((L - 38) / 12, 0, 1)
    neutral = np.clip((16 - chroma) / 6, 0, 1)
    m = (region > 0) * light * neutral
    # 小さな穴（しわの深い影）を埋め、外の孤立点を消す
    m8 = (m * 255).astype(np.uint8)
    m8 = cv2.morphologyEx(m8, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15)))
    m8 = cv2.morphologyEx(m8, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
    m8 = cv2.bitwise_and(m8, region)
    # 縁から少し内側へ（枕と布団の境目、木枠との境目は残す）
    m8 = cv2.erode(m8, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
    return cv2.GaussianBlur(m8.astype(np.float32) / 255.0, (0, 0), 2.5)


def masked_blur(x, m, sigma):
    """マスク内だけで正規化したぼかし（外の色を引き込まない）"""
    num = cv2.GaussianBlur(x * m, (0, 0), sigma)
    den = cv2.GaussianBlur(m, (0, 0), sigma)
    return num / np.maximum(den, 1e-4)


def smooth_bedding(lab, m, scale):
    if m.max() <= 0:
        return lab
    L = lab[..., 0]
    hard = (m > 0.5).astype(np.float32)
    # 織り目・縫い目。くっきりした折り目もここに乗るので、振幅を ±1.2 に抑えて織り目だけ残す
    fine = np.clip(L - cv2.GaussianBlur(L, (0, 0), 1.6), -1.2, 1.2)
    base = masked_blur(L, hard, 28 * scale)               # 布団全体のなだらかな陰影
    # 陰影は残しつつ、しわの谷を浅く：ベースと元の中間を少しだけ混ぜる
    smooth = 0.88 * base + 0.12 * cv2.GaussianBlur(L, (0, 0), 6 * scale) + 0.7 * fine
    smooth = smooth + 2.5 * m                             # 白をわずかに持ち上げる
    out = lab.copy()
    out[..., 0] = L * (1 - m) + np.minimum(smooth, 97.5) * m
    # 寝具の黄み・赤みを抜いて清潔な白に
    for c, target in ((1, 0.0), (2, 1.0)):
        ch = lab[..., c]
        sm = masked_blur(ch, hard, 10 * scale)
        out[..., c] = ch * (1 - m) + (target + (sm - target) * 0.35) * m
    return out


def brighten(lab, exposure):
    L, a, b = lab[..., 0], lab[..., 1], lab[..., 2]
    x = L / 100.0
    # 露出：γ で中間を持ち上げる（中央値 L* 56 → 約 63）
    y = x ** (0.82 / exposure)
    # 影を持ち上げ、ハイライトはやさしく丸める（白飛びさせない）
    y = y + 0.06 * (1 - y) * np.exp(-((y - 0.2) ** 2) / 0.03)
    y = np.where(y > 0.9, 0.9 + (y - 0.9) * 0.75, y)
    # 少しだけコントラスト（眠い印象を避ける）
    y = y + 0.05 * np.sin(np.pi * y) * (y - 0.5)
    Ln = np.clip(y * 100, 0, 100)
    out = lab.copy()
    out[..., 0] = Ln
    # 明るい無彩色（壁・天井・寝具）の黄みを少し戻して白く。色のある物は触らない
    chroma = np.hypot(a, b)
    w = np.clip((Ln - 60) / 25, 0, 1) * np.clip((16 - chroma) / 10, 0, 1)
    out[..., 1] = a - 0.6 * w * np.clip(a, 0, None)
    out[..., 2] = b - 0.55 * w * np.clip(b - 0.5, 0, None)
    return out


def process(name, job, preview_dir=None):
    src = PHOTOS / f"{name}.webp"
    rgb = np.array(Image.open(src).convert("RGB"))
    lab = to_lab(rgb)
    scale = rgb.shape[1] / 1500
    m = bed_mask(lab, job["beds"])
    lab2 = lab
    for poly in job["beds"]:
        lab2 = smooth_bedding(lab2, bed_mask(lab, [poly]), scale)
    lab2 = brighten(lab2, job["exposure"])
    out = to_rgb(lab2)
    # 軽いシャープ（布団の織り目と輪郭を戻す）
    blur = cv2.GaussianBlur(out, (0, 0), 0.8)
    out = cv2.addWeighted(out, 1.35, blur, -0.35, 0)

    if preview_dir:
        d = Path(preview_dir)
        d.mkdir(parents=True, exist_ok=True)
        tag = name.replace("/", "_")
        Image.fromarray(np.hstack([rgb, out])).save(d / f"{tag}_ba.jpg", quality=88)
        Image.fromarray(out).save(d / f"{tag}_after.jpg", quality=92)
        over = rgb.copy()
        over[m > 0.3] = (over[m > 0.3] * 0.4 + np.array([255, 0, 0]) * 0.6).astype(np.uint8)
        Image.fromarray(over).save(d / f"{tag}_mask.jpg", quality=80)
    else:
        Image.fromarray(out).save(src, "WEBP", quality=82, method=6)
    L0 = np.median(lab[..., 0])
    L1 = np.median(to_lab(out)[..., 0])
    print(f"{name:34s} L*50%: {L0:.1f} → {L1:.1f}  bed px: {(m > 0.5).sum()}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--preview")
    ap.add_argument("only", nargs="?")
    args = ap.parse_args()
    for name, job in JOBS.items():
        if args.only and args.only not in name:
            continue
        process(name, job, args.preview)


if __name__ == "__main__":
    sys.exit(main())
