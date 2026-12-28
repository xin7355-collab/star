#!/usr/bin/env python3
"""產生 js/core/ephem-fix.js：手機上的星曆（astronomy-engine）和 NASA JPL DE440 差多少的修正表。

為什麼要有這張表
  人類圖每一格（爻）只有 0.9375 度，四個箭頭要看到 0.026 度。astronomy-engine 是省略過小項的行星理論：
  海王星平均差 9 角秒，走得又慢，9 角秒等於兩三個小時的路；太陽最多差 2 角秒，「太陽往回 88 度」的那一刻就差到快一分鐘，
  月亮跟著偏掉。沒有修正時，18,000 張隨機的盤有 2.1% 至少一格（閘門或爻）和 DE440 不同。
  DE440 的檔案 114MB，不可能放進手機，也不能把生日送到後端去算（生日不離開手機）。差距本身很有規律，存差距就好。

怎麼用（只有要重做這張表的時候才需要；平常不用跑）
  python3 -m venv /tmp/v && /tmp/v/bin/pip install numpy jplephem naif-de440 astronomy-engine==2.1.19
  /tmp/v/bin/python scripts/gen-ephem-fix.py            # 重寫 js/core/ephem-fix.js 並印出修正前後的誤差
  /tmp/v/bin/python scripts/gen-ephem-fix.py selftest   # 只驗證：重算一次，和現有的檔案一樣就結束碼 0

astronomy-engine 的版本要和 package.json 一樣：表存的是「那一版」的差距，換版本要重做。
"""
import json
import re
import sys
from concurrent.futures import ProcessPoolExecutor
from importlib.metadata import version
from pathlib import Path

import astronomy as A
import naif_de440
import numpy as np
from jplephem.spk import SPK

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'js/core/ephem-fix.js'
J2000 = 2451545.0
# 1900～2050 年出生的人；設計那一半要往前 95 天，頭尾各多留一點給內插用
FIRST, LAST = 2415020.5 - 120, 2469807.5 + 30
AS = 180 / np.pi * 3600
EPS = np.deg2rad(23.43929111)
# 每一顆：[JPL 編號, 慢的表隔幾天一格, 挑幾個週期, 做最小平方時幾天取一次樣]。
# 走得慢的差距很平滑，一張表就夠；走得快的多半是週期。取樣間隔不用整天，免得和週期對齊、每次都取到同一個相位。
BODIES = {
    'Mercury': (1, 400, 24, 1.977), 'Venus': (2, 400, 20, 2.977), 'Earth': (399, 400, 24, 1.477), 'Mars': (4, 400, 24, 3.977),
    'Jupiter': (5, 200, 0, 9.77), 'Saturn': (6, 300, 0, 9.77), 'Uranus': (7, 500, 0, 9.77), 'Neptune': (8, 500, 0, 9.77),
    'Pluto': (9, 1000, 0, 9.77), 'NorthNode': (301, 400, 42, 0.977),
}
LIMIT = {'Mercury': 1.2, 'NorthNode': 1.3}  # 修正後平均誤差的上限（角秒）；其餘 0.3

kernel = None


def open_kernel():
    """每個行程各開一次：開好再分出去的話，4 個行程共用同一個讀取位置，偶爾會讀到別人那一段（2026-12-28 selftest 抓到）"""
    global kernel
    kernel = SPK.open(naif_de440.de440)


def wrap(x):
    return (x + np.pi) % (2 * np.pi) - np.pi


def helio(target, jd):
    """DE440 的日心位置（公里）"""
    p = kernel[0, 3].compute(jd)[:3] + kernel[3, 399].compute(jd)[:3] if target == 399 else kernel[0, target].compute(jd)[:3]
    return p - kernel[0, 10].compute(jd)[:3]


def planet_gap(name, target, jd):
    """日心黃經（J2000 黃道）的差距，DE440 減 astronomy-engine，角秒"""
    h = A.HelioVector(getattr(A.Body, name), A.Time.FromTerrestrialTime(jd - J2000))

    def lon(x, y, z):
        return np.arctan2(y * np.cos(EPS) + z * np.sin(EPS), x)
    return wrap(lon(*helio(target, jd)) - lon(h.x, h.y, h.z)) * AS


def node_of(pos, vel, rot):
    r, v = rot @ pos, rot @ vel
    return np.arctan2(r[1] * v[2] - r[2] * v[1], -(r[2] * v[0] - r[0] * v[2]))


def node_gap(jd):
    """真交點（月亮這一刻的軌道面和黃道的交點）的差距；兩邊用同一個座標旋轉，只留月亮位置的差"""
    t = A.Time.FromTerrestrialTime(jd - J2000)
    s = A.GeoMoonState(t)
    rot = np.array(A.Rotation_EQJ_ECT(t).rot).T
    (mp, mv), (ep, ev) = kernel[3, 301].compute_and_differentiate(jd), kernel[3, 399].compute_and_differentiate(jd)
    a = node_of(np.array([s.x, s.y, s.z]), np.array([s.vx, s.vy, s.vz]), rot)
    return wrap(node_of(mp - ep, mv - ev, rot) - a) * AS


def gap(name, jd):
    return node_gap(jd) if name == 'NorthNode' else planet_gap(name, BODIES[name][0], jd)


def basis(us, n):
    """四點三次內插（Catmull-Rom）：每個時刻對 n 個格點的權重。js/core/human-design.js 的 fixOf 用同一條公式"""
    m = np.zeros((len(us), n))
    for r, u in enumerate(us):
        i = int(np.floor(u))
        f = u - i
        m[r, i - 1:i + 3] = (0.5 * f * (-1 + f * (2 - f)), 1 + f * f * (-2.5 + 1.5 * f),
                             0.5 * f * (1 + f * (4 - 3 * f)), 0.5 * f * f * (f - 1))
    return m


def fit(name):
    """慢的表和週期一起做最小平方；週期一次挑振幅最大的十幾個，解完再從剩下的挑"""
    _, step, count, sample = BODIES[name]
    knots = np.arange(FIRST - 2 * step, LAST + 3 * step, step)
    if not count:  # 夠平滑：格點直接存差距
        return name, knots[0], step, np.round([gap(name, j) for j in knots], 1), []
    jd = np.arange(FIRST - 60, LAST + 60, sample)
    y = np.array([gap(name, j) for j in jd])
    t = jd - J2000
    slow = basis((jd - knots[0]) / step, len(knots))
    use = slow.any(axis=0)  # 頭尾沒有資料碰到的格點不參加解
    window = np.hanning(len(y))
    pad = 1 << 19
    fx = np.fft.rfftfreq(pad, sample)
    freqs = []

    def solve():
        m = np.hstack([slow[:, use]] + [f(2 * np.pi * q * t)[:, None] for q in freqs for f in (np.cos, np.sin)])
        co, *_ = np.linalg.lstsq(m, y, rcond=None)
        return co, y - m @ co

    co, res = solve()
    while len(freqs) < count:
        amp = np.abs(np.fft.rfft(res * window, pad))
        amp[fx < 1 / (2.2 * step)] = 0  # 比兩格還慢的留給表
        guard = int(pad / len(y) * 1.6)
        for _ in range(12):
            if len(freqs) >= count:
                break
            i = int(np.argmax(amp))
            amp[max(0, i - guard):i + guard + 1] = 0
            if all(abs(fx[i] - q) > 1.2 / (len(y) * sample) for q in freqs):
                freqs.append(round(float(fx[i]), 7))
        co, res = solve()
    tab = np.zeros(len(knots))
    tab[use] = co[:use.sum()]
    k = use.sum()
    waves = [(q, round(float(co[k + 2 * i]), 2), round(float(co[k + 2 * i + 1]), 2)) for i, q in enumerate(freqs)]
    return name, knots[0], step, np.round(tab, 1), sorted(waves, key=lambda w: -np.hypot(w[1], w[2]))


def check(row):
    """用沒拿來做表的時刻驗證：修正前、修正後各差多少（角秒）"""
    name, jd0, step, tab, waves = row
    jd = np.random.default_rng(20261228).uniform(FIRST, LAST, 1000)
    raw = np.array([gap(name, j) for j in jd])
    a = 2 * np.pi * (jd - J2000)
    left = raw - basis((jd - jd0) / step, len(tab)) @ tab - sum(c * np.cos(a * q) + s * np.sin(a * q) for q, c, s in waves)
    return name, np.abs(raw).mean(), np.abs(raw).max(), np.abs(left).mean(), np.abs(left).max()


def source(rows):
    lines = [
        '// 自動產生，不要手改：scripts/gen-ephem-fix.py（怎麼重做、為什麼要有這張表寫在那裡）。',
        '// 手機上的星曆（astronomy-engine 2.1.19）和 NASA JPL DE440 的差距，範圍 1899～2050 年；DE440 是美國政府公開資料。',
        '',
        '/**',
        ' * 每一顆：[第一格的儒略日（力學時）, 隔幾天一格, 每一格的差距（0.1 角秒）, 週期]。',
        ' * 週期每三個數一組：每天幾圈、餘弦振幅、正弦振幅（角秒，從 J2000 起算）。行星是日心黃經，月交點是地心黃經。',
        ' */',
        'export const EPHEM_FIX = {',
    ]
    for name, jd0, step, tab, waves in rows:
        ints = ','.join(str(int(round(v * 10))) for v in tab)
        lines.append(f"  {name}: [{jd0:.1f}, {step}, [{ints}], [{', '.join(f'{q:.7f}, {c:g}, {s:g}' for q, c, s in waves)}]],")
    return '\n'.join(lines + ['};', ''])


def main():
    want = json.loads((ROOT / 'package.json').read_text())['devDependencies']['astronomy-engine']
    if version('astronomy-engine') != want:
        sys.exit(f"astronomy-engine 是 {version('astronomy-engine')}，package.json 是 {want}：請裝一樣的版本再跑。")
    with ProcessPoolExecutor(4, initializer=open_kernel) as pool:
        rows = list(pool.map(fit, BODIES))
        bad = []
        for name, m0, x0, m1, x1 in pool.map(check, rows):
            print(f'{name:9s} 修正前 平均 {m0:5.2f} 最大 {x0:5.2f}  →  修正後 平均 {m1:.2f} 最大 {x1:.2f}')
            if m1 > LIMIT.get(name, 0.3):
                bad.append(name)
    if bad:
        sys.exit(f"修正後還是差太多：{'、'.join(bad)}。先看 astronomy-engine 的版本是不是和 package.json 一樣。")
    text = source(rows)
    if sys.argv[1:] == ['selftest']:
        # 不同電腦的浮點數最後一位可能不同：數字逐個比，差 1 個單位內算一樣
        def nums(s):
            return [float(x) for x in re.findall(r'-?\d+(?:\.\d+)?', s)]
        a, b = nums(text), nums(OUT.read_text(encoding='utf-8'))
        if len(a) != len(b) or any(abs(x - y) > 1.001 for x, y in zip(a, b)):
            sys.exit('js/core/ephem-fix.js 和重算的不一樣：請重跑這支程式並看差在哪裡。')
        print('selftest 通過：重算的和 js/core/ephem-fix.js 一樣。')
        return
    OUT.write_text(text, encoding='utf-8')
    print(f'已寫入 {OUT.relative_to(ROOT)}（{len(text.encode()) / 1024:.1f}KB）')


if __name__ == '__main__':
    main()
