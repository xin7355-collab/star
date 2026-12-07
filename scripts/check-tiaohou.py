#!/usr/bin/env python3
"""比對 js/core/tiaohou.js 的《窮通寶鑑》引文：每一段都要在兩份錄文裡逐字找得到，而且落在對的月份。

為什麼要兩份：維基文庫「穷通宝鉴」是簡體錄文（有錯字，例如「噼甲」、把乙木十二月那段標成十一月），
另一份是 udn 部落格 DejaVu 的繁體錄文（逐篇貼十天干）。兩份來源獨立，同一句兩邊都有才算數。

  A 維基文庫「穷通宝鉴」第 2294674 版：抓月份——引文要在「三春／三夏／三秋／三冬＋日干」那一節，
    而且前面最近的段首月份標記（正月、二月…、正二月這種合寫、或整季通論的「三秋…」）要包含這一條的月份
  B udn 部落格 DejaVu《窮通寶鑑》十篇：只抓字（標記格式不一，月份對不準）

比對前兩邊都轉成簡體、拿掉標點，異體字（耑／專、噼／劈、洩／泄…）視為同字。引文裡的「…」表示同一節裡跳過一些字，
各段要依序出現。

用法：
  python3 scripts/check-tiaohou.py            用快取（.cache/tiaohou/，不進 git）；缺的照固定版本下載
  python3 scripts/check-tiaohou.py selftest   離線自我測試（不連網）
需要 opencc（pip install -r requirements-dev.txt）和 node（讀 tiaohou.js）。
"""
import html, json, os, re, subprocess, sys, time, urllib.error, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, '.cache', 'tiaohou')
# 通用的 User-Agent（不帶任何個人資訊）
UA = {'User-Agent': 'star-pwa-textcheck/1.0 (classical text proofreading)'}
WIKI = ('穷通宝鉴', 2294674)
UDN = {'甲': 3154047, '乙': 3154092, '丙': 3154129, '丁': 3154147, '戊': 3154155,
       '己': 3177561, '庚': 3189842, '辛': 3200649, '壬': 3277601, '癸': 3277633}
WX = dict(zip('甲乙丙丁戊己庚辛壬癸', '木木火火土土金金水水'))
MONTHS = '寅卯辰巳午未申酉戌亥子丑'
SEASON = '春春春夏夏夏秋秋秋冬冬冬'
# 異體字：兩份錄文、App 的寫法可能不同，比對時當同一個字（轉成簡體後再換）
VARIANT = str.maketrans({'耑': '专', '噼': '劈', '洩': '泄', '剋': '克', '尅': '克', '豋': '登', '燄': '焰', '扺': '抵', '仝': '同', '煆': '煅'})
PUNCT = re.compile(r'[\s，。、；：！？「」『』《》（）()〈〉【】\[\]“”‘’"\'·．…—\-,.;:!?﹐]')
# 已知、查過的例外：(日干, 月支) → 理由。只放月份標記對不上的，字找不到的不能放這裡
MONTH_EXCEPT = {
    ('乙', '丑'): '維基文庫這段標「十一月乙木」，但同一節前面已經有十一月；udn 錄文標在十二月（丑：小寒、大寒）',
}
# 兩份錄文用字不同、意思相同（或差在條件）的：App 照維基文庫，這裡寫 udn 的寫法，也要在 udn 逐字找得到
UDN_WORDING = {
    ('甲', '亥'): '以庚為君，以丁為佐，丙火次之，忌壬水泛木，須戊土為制，故戊又次',
    ('乙', '亥'): '丙為尊，或壬多用戊土',
}

_cc = None


def to_simple(s):
    global _cc
    if _cc is None:
        from opencc import OpenCC
        _cc = OpenCC('t2s')
    return _cc.convert(s)


def norm(s):
    """轉簡體、換異體字、去標點：只比字"""
    return PUNCT.sub('', to_simple(s).translate(VARIANT))


# ── 月份標記 ────────────────────────────────────────────────────────────

# 「十一二月」是十一、十二月合寫，要先比對
MONTH_TOKENS = [('十一二', (11, 12)), ('十一', (11,)), ('十二', (12,)), ('正', (1,)), ('十', (10,)), ('二', (2,)), ('三', (3,)),
                ('四', (4,)), ('五', (5,)), ('六', (6,)), ('七', (7,)), ('八', (8,)), ('九', (9,))]
MARK = re.compile(r'^(?:总之|總之|凡|故)?[，,]?(?:(三[春夏秋冬])|((?:十一|十二|正|十|[二三四五六七八九])+)月)')


def months_of(word):
    """「正二」→ {1, 2}；「十一」→ {11}；「五六」→ {5, 6}"""
    out, i = set(), 0
    while i < len(word):
        for tok, ns in MONTH_TOKENS:
            if word.startswith(tok, i):
                out.update(ns)
                i += len(tok)
                break
        else:
            return set()
    return out


def marks_of(text):
    """段首的月份標記：[(位置, 月份集合或 'season')]"""
    out, pos = [], 0
    for para in text.split('\n'):
        m = MARK.match(para.strip())
        if m:
            out.append((pos, 'season' if m.group(1) else months_of(m.group(2))))
        pos += len(para) + 1
    return out


def find_in_order(hay_norm, frags):
    """每段依序找；回傳每段的位置（找不到是 None）"""
    out, start = [], 0
    for f in frags:
        i = hay_norm.find(norm(f), start)
        out.append(None if i < 0 else i)
        if i >= 0:
            start = i + len(norm(f))
    return out


def normalized_with_map(text):
    """正規化後的字串，和每個字對回原文的位置（判斷落在哪個月份標記後面用）"""
    chars, pos = [], []
    for k, ch in enumerate(text):
        c = norm(ch)
        chars.append(c)
        pos.extend([k] * len(c))
    return ''.join(chars), pos


def month_ok(text, frags, month_no):
    """每一段（任一處出現）前面最近的段首標記要包含這個月，或是整季通論"""
    nt, pos = normalized_with_map(text)
    marks = marks_of(text)
    for f in frags:
        nf = norm(f)
        hits = [m.start() for m in re.finditer(re.escape(nf), nt)]
        good = False
        for h in hits:
            prev = [mk for p, mk in marks if p <= pos[h]]
            if not prev or prev[-1] == 'season' or month_no in prev[-1]:
                good = True
        if not good:
            return False
    return True


# ── 下載與快取 ──────────────────────────────────────────────────────────

def fetch(url, path):
    if os.path.exists(path):
        return open(path, encoding='utf-8').read()
    for wait in (5, 10, 20, 40, 80, 0):          # 指數退避；限流回 429 時照 Retry-After
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                body = r.read().decode('utf-8', errors='replace')
            break
        except urllib.error.HTTPError as e:
            if e.code not in (429, 500, 502, 503, 504) or wait == 0:
                raise
            ra = e.headers.get('Retry-After')
            time.sleep(max(wait, int(ra) if ra and ra.isdigit() else 0))
        except urllib.error.URLError:
            if wait == 0:
                raise
            time.sleep(wait)
    os.makedirs(CACHE, exist_ok=True)
    open(path, 'w', encoding='utf-8').write(body)
    return body


def wiki_sections():
    title, oldid = WIKI
    url = 'https://zh.wikisource.org/w/index.php?' + urllib.parse.urlencode({'title': title, 'oldid': oldid})
    s = fetch(url, os.path.join(CACHE, f'wikisource-{oldid}.html'))
    body = s[s.find('mw-parser-output'):]
    body = re.sub(r'<h([2-4])[^>]*>(.*?)</h\1>', lambda m: '\n§§' + re.sub(r'<[^>]+>', '', m.group(2)).strip() + '\n', body, flags=re.S)
    body = re.sub(r'<br\s*/?>|</p>', '\n', body)
    text = html.unescape(re.sub(r'<[^>]+>', '', body))
    secs = {}
    for part in text.split('\n§§')[1:]:
        head, _, content = part.partition('\n')
        content = re.sub(r'\[编辑\]|\[編輯\]', '', content)
        secs[head.strip()] = re.sub(r'\n\s*\n+', '\n', content).strip()
    return secs


def udn_text(stem):
    t = fetch(f'https://blog.udn.com/DejaVu/{UDN[stem]}', os.path.join(CACHE, f'udn-{UDN[stem]}.html'))
    i = t.find('article_show_content')
    if i < 0:
        raise SystemExit(f'udn {stem} 的文章頁格式變了（找不到 article_show_content），請人工確認')
    text = html.unescape(re.sub(r'<[^>]+>', '\n', t[i:]))
    # 這份錄文在天干後面用括號加了十神註解（「丙火(食神)司權」「癸丁(癸正印、丁傷官)」），不是原文：
    # 括號裡不算標點 8 個字以內的拿掉
    return re.sub(r'[（(]([^（）()]{0,40})[）)]', lambda m: '' if len(re.sub(r'[\s、，,]', '', m.group(1))) <= 8 else m.group(0), text)


def load_table():
    js = "import { TIAOHOU } from './js/core/tiaohou.js'; console.log(JSON.stringify(TIAOHOU));"
    out = subprocess.run(['node', '--input-type=module', '-e', js], cwd=ROOT, capture_output=True, text=True, check=True)
    return json.loads(out.stdout)


def check():
    table = load_table()
    secs = wiki_sections()
    bad, n = [], 0
    for stem, rows in table.items():
        udn_norm = norm(udn_text(stem))
        for i, row in enumerate(rows):
            n += 1
            month, quote = MONTHS[i], row[1]
            frags = [f for f in quote.split('…') if f]
            sec_name = to_simple(f'三{SEASON[i]}{stem}{WX[stem]}')
            sec = secs.get(sec_name)
            tag = f'{stem}{WX[stem]} {month}月「{quote}」'
            if sec is None:
                bad.append(f'{tag}：維基文庫沒有「{sec_name}」這一節')
                continue
            if None in find_in_order(norm(sec), frags):
                bad.append(f'{tag}：維基文庫「{sec_name}」找不到（或順序不對）')
            elif not month_ok(sec, frags, i + 1) and (stem, month) not in MONTH_EXCEPT:
                bad.append(f'{tag}：維基文庫裡落在別的月份段落')
            alt = UDN_WORDING.get((stem, month))
            if None in find_in_order(udn_norm, [alt] if alt else frags):
                bad.append(f'{tag}：udn 錄文找不到（或順序不對）')
            for g in row[0] + (row[3] if len(row) > 3 else ''):
                if g not in '甲乙丙丁戊己庚辛壬癸':
                    bad.append(f'{tag}：用神「{g}」不是天干')
    print(f'檢查 {n} 條：{"全部對上" if not bad else f"{len(bad)} 個問題"}')
    for k, why in MONTH_EXCEPT.items():
        print(f'  已知例外 {k[0]} {k[1]}月：{why}')
    for k, w in UDN_WORDING.items():
        print(f'  兩版用字不同 {k[0]} {k[1]}月：udn 寫「{w}」')
    for b in bad:
        print('  ✗', b)
    return 1 if bad else 0


def selftest():
    assert months_of('正二') == {1, 2} and months_of('十一') == {11} and months_of('十') == {10} and months_of('五六') == {5, 6}
    assert months_of('十二') == {12} and months_of('甲') == set() and months_of('十一二') == {11, 12}
    assert norm('先癸後丁，庚金次之') == norm('先癸后丁庚金次之'), '繁簡與標點不影響比對'
    assert norm('耑用壬水') == norm('專用壬水') and norm('先用庚劈甲') == norm('先用庚噼甲'), '異體字當同字'
    assert norm('丙') != norm('丁')
    text = '三秋丁火，退氣柔弱\n七月丁火，甲丙並用\n八月丁火，甲庚丙皆用\n總之，三秋甲庚丙並用'
    assert [m for _, m in marks_of(text)] == ['season', {7}, {8}, 'season']
    assert month_ok(text, ['甲丙並用'], 7) and not month_ok(text, ['甲丙並用'], 8)
    assert month_ok(text, ['退氣柔弱'], 9), '季首通論算每個月'
    assert month_ok(text, ['甲庚丙並用'], 8), '段首「總之三秋」也是通論'
    assert find_in_order(norm(text), ['七月', '八月']) != [None, None]
    assert None in find_in_order(norm(text), ['八月', '七月']), '要依序出現'
    print('selftest ok')
    return 0


if __name__ == '__main__':
    sys.exit(selftest() if sys.argv[1:] == ['selftest'] else check())
