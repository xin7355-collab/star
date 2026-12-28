#!/usr/bin/env python3
"""重算 tests/fixtures/human-design-de440.csv：人類圖排盤的標準答案。

答案由另一套程式算：bodygraph-api（MIT © 2026 Anthony David Adams），星曆是 NASA JPL DE440。
App 的排盤核心（js/core/human-design.js）用的是手機上的星曆加修正表：程式不同、星曆不同，才比得出對錯。

檔案裡的時刻分四組（kind），這支程式只重算答案，不換時刻：
  random  隨機抽的，1900～2050 年
  taiwan  台灣當地時間：日治時期（1937-10～1945-09 是 UTC+9）、1946～1979 有日光節約的年份、其他年份。
          當地時間換成 UTC 用 Python 的 zoneinfo，不用 App 的時區程式，換錯了才看得出來
  table   從 36,000 個隨機時刻裡挑的難題：沒有 js/core/ephem-fix.js 的修正表，至少有一格會排錯
  edge    從同一批裡挑的，某一格壓在兩爻交界上，App 和 DE440 各說各的

怎麼用（換時刻、或懷疑答案錯了才需要）
  git clone --depth 1 https://github.com/AnthonyDavidAdams/bodygraph-api /tmp/bodygraph-api
  python3 -m venv /tmp/v && /tmp/v/bin/pip install -r /tmp/bodygraph-api/requirements.txt
  /tmp/v/bin/python scripts/gen-hd-reference.py /tmp/bodygraph-api            # 重算並寫回
  /tmp/v/bin/python scripts/gen-hd-reference.py /tmp/bodygraph-api selftest   # 只比對，不一樣就列出來、結束碼 1
"""
import csv
import io
import sys
from datetime import datetime, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

FILE = Path(__file__).resolve().parent.parent / 'tests/fixtures/human-design-de440.csv'
COLS = ['kind', 'utc', 'taipei', 'personality', 'design', 'type', 'authority', 'profile', 'blocks', 'channels', 'open', 'arrows']
# 照 App 的順序和代號
BODIES = ['sun', 'earth', 'north_node', 'south_node', 'moon', 'mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto']
TYPE = {'Generator': 'generator', 'Manifesting Generator': 'mg', 'Manifestor': 'manifestor', 'Projector': 'projector', 'Reflector': 'reflector'}
AUTHORITY = {'emotional': 'solar', 'sacral': 'sacral', 'splenic': 'spleen', 'ego': 'heart', 'self_projected': 'g', 'mental': 'mental', 'lunar': 'lunar'}
CENTER = {'solar_plexus': 'solar'}
ARROWS = [('design', 'sun'), ('design', 'north_node'), ('personality', 'sun'), ('personality', 'north_node')]


def answer(row, build_chart):
    if row['taipei']:
        local = datetime.strptime(row['taipei'], '%Y-%m-%d %H:%M').replace(tzinfo=ZoneInfo('Asia/Taipei'))
        utc = local.astimezone(timezone.utc)
    else:
        utc = datetime.strptime(row['utc'], '%Y-%m-%dT%H:%MZ').replace(tzinfo=timezone.utc)
    c = build_chart(utc)
    act = c['activations']
    authority = next(v for k, v in AUTHORITY.items() if c['authority_key'].startswith(k))
    return {
        'kind': row['kind'], 'utc': utc.strftime('%Y-%m-%dT%H:%MZ'), 'taipei': row['taipei'],
        'personality': ' '.join(act['personality'][b]['gate_line'] for b in BODIES),
        'design': ' '.join(act['design'][b]['gate_line'] for b in BODIES),
        'type': TYPE[c['type']], 'authority': authority, 'profile': c['profile']['notation'],
        'blocks': str(len(c['definition_groups'])),
        'channels': ' '.join(sorted((x['id'] for x in c['channels']), key=lambda s: [int(n) for n in s.split('-')])),
        'open': ' '.join(sorted(CENTER.get(x, x) for x in c['open_centers'])),
        # 消化、環境、動機、觀點：朝哪邊＋色.調
        'arrows': ' '.join(f"{'L' if act[s][b]['tone'] <= 3 else 'R'}{act[s][b]['color']}.{act[s][b]['tone']}" for s, b in ARROWS),
    }


def main():
    if len(sys.argv) < 2 or not (Path(sys.argv[1]) / 'bodygraph/chart.py').exists():
        sys.exit('要給 bodygraph-api 的資料夾：python scripts/gen-hd-reference.py /tmp/bodygraph-api [selftest]')
    sys.path.insert(0, sys.argv[1])
    from bodygraph.chart import build_chart
    rows = list(csv.DictReader(io.StringIO(FILE.read_text(encoding='utf-8'))))
    done = [answer(r, build_chart) for r in rows]
    if sys.argv[2:] == ['selftest']:
        bad = [(a['utc'], [k for k in COLS if a[k] != b[k]]) for a, b in zip(rows, done) if any(a[k] != b[k] for k in COLS)]
        for utc, keys in bad[:20]:
            print(f'不一樣：{utc} 的 {"、".join(keys)}')
        sys.exit(f'{len(bad)} 張和重算的不一樣。') if bad else print(f'selftest 通過：{len(rows)} 張都和重算的一樣。')
        return
    buf = io.StringIO()
    w = csv.DictWriter(buf, COLS, lineterminator='\n')
    w.writeheader()
    w.writerows(done)
    FILE.write_text(buf.getvalue(), encoding='utf-8')
    print(f'已寫入 {FILE.name}：{len(done)} 張')


if __name__ == '__main__':
    main()
