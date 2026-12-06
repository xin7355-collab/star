#!/usr/bin/env python3
"""產生 js/core/iching-zhouyi-data.js（《周易》64 卦的卦辭、彖傳、大象、爻辭、小象，含乾用九、坤用六）
和 docs/zhouyi-text.md（比對報告）。

為什麼要三個版本：維基文庫「周易/各卦」頁有標點、分好段，但混了簡體字（密云不雨、亦可丑也）
和非通行本的異文（{{另|甲|乙}} 常把帛書等讀法放前面）；阮元校刻本錄文是通行本源頭，但還沒校對，
有漏段、錯字（白我致寇）和注疏混進正文；四部叢刊本是影宋本的 OCR，錯字多但來源獨立。
三個互相對照：骨架用 A，每個字至少要有 C 或 D 支持，A 的異文選 C／D 支持的那一個，
其餘要改的地方逐條寫在 FIXES 並附理由，產生時會重新驗證，沒支持的字一律擋下來不產生檔案。

  A 維基文庫「周易/各卦」頁（64 頁）
  C 《十三經注疏》阮元校刻本《周易注疏》卷一到卷六錄文（脈望仙館石印本掃描頁）
  D 《四部叢刊》影宋本《周易》王弼注錄文（掃描頁）
版本固定在 scripts/zhouyi-sources.json（每頁的 oldid）。

用法：
  python3 scripts/gen-zhouyi.py            用快取（.cache/zhouyi/，不進 git）；缺的照固定版本號從維基文庫下載
  python3 scripts/gen-zhouyi.py selftest   離線自我測試（不連網）
"""
import difflib, json, os, re, sys, time, urllib.error, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MANIFEST = os.path.join(ROOT, 'scripts', 'zhouyi-sources.json')
CACHE = os.path.join(ROOT, '.cache', 'zhouyi')
OUT = os.path.join(ROOT, 'js', 'core', 'iching-zhouyi-data.js')
REPORT = os.path.join(ROOT, 'docs', 'zhouyi-text.md')
# 通用的 User-Agent（不帶任何個人資訊）；維基媒體要求自動程式要有可辨識的 UA
UA = {'User-Agent': 'star-pwa-textcheck/1.0 (classical text proofreading)'}

# 比對時視為同一字的寫法（印本或錄文的異寫，不影響字義）。巳／已在宋本、阮刻本印得一樣，只能靠字義決定，比對時當同字
SAME = dict(zip('无旡羣爲恒衆説兑内脱悦吿旣卽寜濳乗乆丗㑹敎鬬㛰聦尢朶衞勑蔾厤巳薫𩔖剥隂冝牀',
                '無無群為恆眾說兌內脫悅告既即寧潛乘久世會教鬥婚聰尤朵衛敕藜歷已薰類剝陰宜床'))
# 最後顯示用的台灣標準字形：只換「非標準寫法」，通假字（脩、闚、辯、係）照通行本不改。
# 无 寫成 無 是先前定案（原典的「无」在台灣讀者眼裡像簡體字）
DISPLAY = {'无': '無', '羣': '群', '衆': '眾', '牀': '床', '蔾': '藜', '内': '內'}
PUNCT = re.compile(r'[\s，。、；：！？「」『』《》（）〈〉·．…—\-,.;:!?()"\'“”‘’*]')
SEGS_OF = lambda n: ['卦辭', '彖', '大象'] + [f'爻{k}' for k in range(1, n + 1)] + [f'小象{k}' for k in range(1, n + 1)]

# A 的異文兩個讀法都不是 C／D 的字時，人工指定（理由寫在報告裡）
VARIANT_MANUAL = {
    ('中孚', '爻4', '既'): ('幾', '通行本作「月幾望」，C、D 同；維基另列「几、幾」'),
}

# 逐條修正（卦名, 段, 原字串, 改成, 理由）。原字串必須在該段只出現一次，產生時會檢查
FIXES = [
    ('蒙', '小象6', '利禦寇', '利用禦寇', 'C、D 都有「用」，與爻辭「利用禦寇」一致'),
    ('履', '彖', '亨，利貞。', '亨。', 'C、D 都沒有「利貞」（彖傳不重複卦辭沒有的字）'),
    ('履', '大象', '辨', '辯', 'C、D 作「辯」（王弼本）'),
    ('履', '爻6', '詳', '祥', 'C、D 作「考祥」'),
    ('同人', '爻5', '啕', '咷', 'C、D 作「號咷」'),
    ('大有', '小象4', '辨晰', '辯晢', 'C、D 作「明辯晢也」'),
    ('大有', '爻6', '佑', '祐', 'C、D 作「自天祐之」（維基兩個讀法佑、右都不是）'),
    ('大有', '小象6', '佑', '祐', 'C、D 作「祐」'),
    ('謙', '彖', '逾', '踰', 'C、D 作「踰」'),
    ('隨', '小象2', '系', '係', 'C、D 作「係」，與爻辭一致'),
    ('隨', '小象3', '系', '係', 'C、D 作「係」，與爻辭一致'),
    ('觀', '爻2', '窺', '闚', 'C、D 作「闚觀」'),
    ('觀', '小象2', '窺', '闚', 'C、D 作「闚觀」'),
    ('噬嗑', '爻3', '昔', '腊', 'C、D 作「噬腊肉」（維基兩個讀法昔、臘都不是）'),
    ('賁', '彖', '剛柔交錯，', '', 'C、D 都沒有「剛柔交錯」四字（朱熹以為脫文，王弼本、阮刻本無）'),
    ('賁', '爻5', '於', '于', 'C、D 作「賁于丘園」'),
    ('剝', '大象', '山附地上', '山附於地', 'C、D 作「山附於地」'),
    ('復', '小象1', '修', '脩', 'C、D 作「脩身」（通假字照通行本）'),
    ('無妄', '彖', '佑', '祐', 'C、D 作「天命不祐」'),
    ('大畜', '爻3', '利艱貞，吉。日閑', '利艱貞。曰閑', 'C、D 作「利艱貞曰閑輿衛」，沒有「吉」；「曰」從王弼本（朱熹讀「日」）'),
    ('坎', '彖', '坎之時用', '險之時用', 'C、D 作「險之時用大矣哉」'),
    ('坎', '小象4', '济', '際', '維基誤用簡體字；C、D 作「剛柔際也」'),
    ('恆', '彖', '久于其道也', '久於其道也', 'C、D 作「於」'),
    ('恆', '彖', '聖人久于其道', '聖人久於其道', 'C、D 作「於」'),
    ('解', '彖', '時義大矣哉', '時大矣哉', 'C、D 都沒有「義」'),
    ('解', '小象3', '丑', '醜', '維基誤用簡體字；C、D 作「亦可醜也」'),
    ('損', '小象5', '佑', '祐', 'C、D 作「自上祐也」'),
    ('夬', '大象', '澤上于天', '澤上於天', 'C、D 作「於」'),
    ('夬', '小象2', '莫夜有戎', '有戎勿恤', 'C、D 作「有戎勿恤，得中道也」'),
    ('姤', '爻1', '系', '繫', 'C、D 作「繫于金柅」'),
    ('姤', '小象1', '系', '繫', 'C、D 作「繫于金柅」'),
    ('萃', '卦辭', '萃：王假有廟', '萃：亨。王假有廟', 'C、D 都有「亨」（王肅本有，馬融、鄭玄本無；通行本有）'),
    ('萃', '大象', '澤上于地', '澤上於地', 'C、D 作「於」'),
    ('困', '彖', '掩', '揜', 'C、D 作「剛揜也」'),
    ('困', '爻2', '利用亨祀', '利用享祀', 'C、D 作「享祀」'),
    ('井', '爻2', '瓮', '甕', 'C、D 作「甕敝漏」'),
    ('井', '小象4', '修', '脩', 'C、D 作「脩井也」（通假字照通行本）'),
    ('井', '爻5', '冽', '洌', 'C 作「洌」；王弼注、《釋文》訓「絜（潔）」，字應從水。D 的 OCR 冫／氵常認錯，A 是現代錄入的常見寫法'),
    ('革', '彖', '革而信也', '革而信之', 'C、D 作「革而信之」'),
    ('革', '彖', '時義大矣哉', '時大矣哉', 'C、D 都沒有「義」'),
    ('震', '大象', '修', '脩', 'C、D 作「恐懼脩省」（通假字照通行本）'),
    ('艮', '卦辭', '艮：艮其背', '艮其背', '卦辭本身就以「艮其背」開頭，維基多加了卦名'),
    ('漸', '小象3', '丑', '醜', '維基誤用簡體字；C、D 作「離群醜也」'),
    ('漸', '小象5', '愿', '願', '維基誤用簡體字；C、D 作「得所願也」'),
    ('豐', '彖', '況于人乎？況于鬼神乎', '況於人乎？況於鬼神乎', 'C、D 作「於」'),
    ('豐', '爻6', '窺', '闚', 'C、D 作「闚其戶」'),
    ('豐', '爻6', '觌', '覿', '維基誤用簡體字；C、D 作「覿」'),
    ('豐', '小象6', '窺', '闚', 'C、D 作「闚其戶」'),
    ('渙', '爻1', '吉，悔亡。', '吉。', 'C、D 都沒有「悔亡」'),
    ('渙', '小象2', '愿', '願', '維基誤用簡體字；C、D 作「得願也」'),
    ('節', '小象2', '不出門庭，', '不出門庭凶，', 'C、D 都有「凶」'),
    ('中孚', '小象2', '愿', '願', '維基誤用簡體字；C、D 作「中心願也」'),
    ('中孚', '小象3', '可鼓', '或鼓', 'C、D 作「或鼓或罷」'),
    ('小過', '彖', '有飛鳥遺之音', '飛鳥遺之音', 'C、D 都沒有第二個「有」'),
    ('小過', '小象5', '云', '雲', '維基誤用簡體字；C、D 作「密雲不雨」'),
    ('睽', '爻6', '涂', '塗', 'C、D 作「負塗」'),
    # 以下只改標點（字不變）：維基斷句會改變意思的地方，人工通讀時找到
    ('剝', '卦辭', '不利。有攸往。', '不利有攸往。', '標點：斷成「不利。有攸往。」意思會變成「有地方可去」；彖傳明寫「不利有攸往，小人長也」'),
    ('小畜', '小象4', '有孚。惕出。', '有孚惕出，', '標點：一句話被斷成三句；通行標點作「有孚惕出，上合志也」'),
    ('咸', '爻6', '咸其輔，頰，舌。', '咸其輔頰舌。', '標點：輔、頰、舌是一組說話的器官（王弼注「所以為語之具也」），通行標點不斷開'),
    ('咸', '小象6', '咸其輔，頰，舌，', '咸其輔頰舌，', '標點：同上六爻辭'),
    ('姤', '爻1', '羸豕，孚，蹢躅', '羸豕孚蹢躅', '標點：「孚」在這裡是「必定」，整句是「瘦豬必定躁動」（王弼注「若羸豕之孚務蹢躅也」）'),
]
# C、D 都沒支持、但可以確定 A 對的字（卦名, 段, 字）→ 理由（寫進報告）
ALLOW_UNSUPPORTED = {
    ('豐', '彖', '昃'): 'C 的錄文誤作「昊」；D 這個字是特殊字圖（錄文以模板表示，比對時被拿掉）。「日中則昃，月盈則食」字義明確',
}

LINE_TITLE = re.compile(r'^(初[九六]|[九六][二三四五]|上[九六]|用[九六])[：，、]\s*')


# ── 下載與快取 ──────────────────────────────────────────────────────────

def api(base, params):
    url = base + '?' + urllib.parse.urlencode({**params, 'format': 'json', 'formatversion': '2'})
    for wait in (5, 10, 20, 40, 80, 160, 0):        # 指數退避；維基文庫限流回 429 並給 Retry-After
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code != 429 or wait == 0:
                raise
            ra = e.headers.get('Retry-After')
            time.sleep(max(wait, int(ra) if ra and ra.isdigit() else 0))
        except urllib.error.URLError:
            if wait == 0:
                raise
            time.sleep(wait)


def load_set(name, entries, base):
    """照固定版本號拿頁面內容；快取裡版本號一樣就不重抓"""
    path = os.path.join(CACHE, f'{name}.json')
    have = json.load(open(path, encoding='utf-8')) if os.path.exists(path) else {}
    need = [e for e in entries if (have.get(e['title']) or {}).get('revid') != e['revid']]
    for k in range(0, len(need), 50):
        batch = need[k:k + 50]
        r = api(base, {'action': 'query', 'prop': 'revisions', 'rvprop': 'ids|content', 'rvslots': 'main',
                       'revids': '|'.join(str(e['revid']) for e in batch)})
        got = {rev['revid']: rev['slots']['main']['content'] for pg in r['query'].get('pages', []) for rev in pg.get('revisions', [])}
        for e in batch:
            if e['revid'] not in got:
                raise SystemExit(f'下載不到「{e["title"]}」的固定版本 {e["revid"]}：頁面可能被刪除或搬家。到維基文庫找新版本後更新 scripts/zhouyi-sources.json，再重跑並重看比對報告。')
            have[e['title']] = {'revid': e['revid'], 'content': got[e['revid']]}
    if need:
        os.makedirs(CACHE, exist_ok=True)
        json.dump(have, open(path, 'w', encoding='utf-8'), ensure_ascii=False)
    return [have[e['title']]['content'] for e in entries]


# ── 解析三個來源 ────────────────────────────────────────────────────────

def clean_a(s):
    s = re.sub(r'-\{(?:[^{}|]*\|)?([^{}]*)\}-', r'\1', s)                  # -{无}-、-{A|乾}-
    s = re.sub(r'\{\{\*\|[^{}]*\}\}', '', s)                                # {{*|一作太和}} 小注
    s = re.sub(r'\{\{另\|([^{}|]*)\|([^{}]*)\}\}', lambda m: '⟨%s|%s⟩' % (m.group(1), m.group(2)), s)
    s = re.sub(r'<[^>]+>', '', s).replace("'''", '')
    return s.strip()


def parse_a(content):
    """維基「周易/某卦」頁：易經（卦辭、爻辭）→ 彖曰 → 象曰（大象一行、小象每爻一行）→ 文言曰"""
    content = content.replace('<span\nstyle', '<span style')               # 坤頁的 span 被斷行
    sec = None
    out = {'gua': [], 'lines': [], 'tuan': [], 'daxiang': [], 'xiao': [], 'wenyan': []}
    for raw in content.split('\n'):
        m = re.match(r'^([*#:;]+)(.*)$', raw)
        if not m:
            continue
        mark, body = m.group(1), clean_a(m.group(2))
        for key, name in (('易經：', 'jing'), ('彖曰：', 'tuan'), ('象曰：', 'xiang'), ('文言曰：', 'wenyan')):
            if body.startswith(key):
                sec = name
                break
        else:
            if mark == ';' or not body:
                continue
            if sec == 'jing':
                if mark in ('**', '***'): out['gua'].append(body)
                elif mark == '*#': out['lines'].append(body)
            elif sec == 'tuan':
                out['tuan'].append(body)
            elif sec == 'xiang':
                if mark == '**': out['daxiang'].append(body)
                elif mark == '*#': out['xiao'].append(body)
            elif sec == 'wenyan':
                out['wenyan'].append(body)
    return out


def parse_c(pages):
    """阮元校刻本：只留卷一到卷六的經傳正文（去掉王弼注 {{*|…}}、孔穎達疏【疏】、卷頭卷尾），依卦分段"""
    buf = []
    for c in pages:
        c = re.sub(r'<noinclude>.*?</noinclude>', '', c, flags=re.S)
        parts = re.split(r'<section (begin|end)="([^"]+)"\s*/>', c)
        if len(parts) == 1:
            buf.append(c)
            continue
        cur = None; out = ''
        for j in range(1, len(parts), 3):
            kind, name, after = parts[j], parts[j + 1], parts[j + 2]
            cur = name if kind == 'begin' else None
            if cur in ('卷一', '卷二', '卷三', '卷四', '卷五', '卷六'):
                out += after
        buf.append(out)
    hexes = []; cur = None
    for p in (x.strip() for x in re.split(r'\n+', ''.join(buf))):
        if not p:
            continue
        m = re.match(r'^([䷀-䷿])\s*(\S+?)卦\s*$', p)
        if m:
            cur = {'name': m.group(2), 'paras': []}; hexes.append(cur); continue
        if p.startswith('【疏】') or p.startswith('○'):
            continue
        p = p.split('【疏】')[0]                                             # 疏文沒斷段時只留前面的正文
        p = re.sub(r'[☰☱☲☳☴☵☶☷][，,]?[☰☱☲☳☴☵☶☷][，,]?\S{1,2}下\S{1,2}上[，。,]?', '', p)
        p = re.sub(r'\*?太子少保江西巡撫阮元栞\*?', '', p)
        p = re.sub(r'周易兼義(卷[之第]?[一二三四五六])?', '', p)
        p = re.sub(r'[上下]經\S{0,3}傳(卷)?第[一二三四五六]', '', p)
        p = re.sub(r'周易(卷[之第]?[一二三四五六])?$', '', p.strip())
        p = re.sub(r'\{\{\*\|[^{}]*\}\}', '', p).strip()
        if cur is None or not p or '奉勑撰正義' in p or p in ('王弼注', '韓康伯注', '《周易》兼義'):
            continue
        cur['paras'].append(p)
    return hexes


def parse_d(pages):
    """四部叢刊本：拿掉雙行小注（王弼注）、特殊字圖、頁眉頁腳，剩下經傳正文（沒有標點）"""
    text = ''
    for c in pages:
        c = re.sub(r'<noinclude>.*?</noinclude>', '', c, flags=re.S)
        prev = None
        while prev != c:
            prev = c
            c = re.sub(r'\{\{[^{}]*\}\}', '', c)
        text += re.sub(r'<[^>]+>', '', c)
    return re.sub(r'\s+', '', text)


# ── 比對 ────────────────────────────────────────────────────────────────

def norm(s):
    return ''.join(SAME.get(ch, ch) for ch in PUNCT.sub('', s))


def segments(h, first):
    """A 照王弼本順序排：乾是卦辭→爻辭→彖→象（大象、小象）；其他卦是卦辭→彖→大象→每爻爻辭接小象。文言放最後只幫忙對齊"""
    # 「彖曰」「象曰」只是幫忙對齊的記號（資料檔不存），放在 '_記號' 段，驗證時不算
    n = len(h['lines'])
    tuan = [('_記號', '彖曰'), ('彖', ''.join(h['tuan'])), ('_記號', '象曰'), ('大象', h['daxiang'][0])]
    segs = [('卦辭', ''.join(h['gua']))]
    if first:
        segs += [(f'爻{k + 1}', l) for k, l in enumerate(h['lines'])] + tuan
        segs += [(f'小象{k + 1}', x) for k, x in enumerate(h['xiao'])]
    else:
        segs += tuan
        for k in range(n):
            segs += [(f'爻{k + 1}', h['lines'][k]), ('_記號', '象曰'), (f'小象{k + 1}', h['xiao'][k])]
    return segs + [('文言', ''.join(h['wenyan']))]


def units(segs):
    """每個字：(段名, 原字, 比對用字, 異文資訊)。⟨甲|乙⟩ 先放甲"""
    out = []
    for name, txt in segs:
        for m in re.finditer(r'⟨([^|⟩]*)\|([^⟩]*)⟩|(.)', txt, flags=re.S):
            if m.group(3) is not None:
                ch = m.group(3)
                if not PUNCT.match(ch):
                    out.append((name, ch, SAME.get(ch, ch), None))
            else:
                first, second, k = m.group(1), m.group(2), 0
                for ch in first:
                    if not PUNCT.match(ch):
                        out.append((name, ch, SAME.get(ch, ch), (first, second, m.start(), k))); k += 1
    return out


def align(sa, sb):
    """a 每個位置對到的 b 字（沒有就 None），以及每個位置前面 b 多出來的字"""
    at = [None] * len(sa); ins = [''] * (len(sa) + 1)
    for op, a1, a2, b1, b2 in difflib.SequenceMatcher(None, sa, sb, autojunk=False).get_opcodes():
        if op == 'equal':
            for k in range(a2 - a1): at[a1 + k] = sb[b1 + k]
        elif op == 'replace':
            n = min(a2 - a1, b2 - b1)
            for k in range(n): at[a1 + k] = sb[b1 + k]
            if b2 - b1 > n: ins[a1 + n] += sb[b1 + n:b2]
        elif op == 'insert':
            ins[a1] += sb[b1:b2]
    return at, ins


def vote(A, C, D):
    """回傳每卦的 [(unit, C字, D字, C多的字, D多的字)]"""
    per = []
    for i, (a, c) in enumerate(zip(A, C)):
        u = units(segments(a, i == 0))
        atC, insC = align(''.join(x[2] for x in u), norm(''.join(c['paras'])))
        per.append((u, atC, insC))
    # 四部叢刊本沒有可靠的分卦記號，整本一次對齊，讓 difflib 自己找錨點
    atD, insD = align(''.join(x[2] for u, _, _ in per for x in u), D)
    res = []; pos = 0
    for u, atC, insC in per:
        res.append([(x, atC[k], atD[pos + k], insC[k], insD[pos + k]) for k, x in enumerate(u)])
        pos += len(u)
    return res


def pick_variants(A, rows, names):
    """⟨甲|乙⟩ 選 C 或 D 支持的讀法；回傳 [(卦, 段, 甲, 乙, 採用, 依據)] 並把 A 改成選定的字串"""
    picks = []
    for i, (a, hexrows) in enumerate(zip(A, rows)):
        seen = {}
        for x, c, d, _, _ in hexrows:
            if x[3] is None:
                continue
            first, second, start, k = x[3]
            key = (x[0], start)
            s = seen.setdefault(key, {'first': first, 'second': second, 'c': '', 'd': ''})
            s['c'] += c or '？'; s['d'] += d or '？'
        for (seg, _), s in seen.items():
            nf = norm(s['first']); opts = [norm(o) for o in s['second'].split('、')]
            if (names[i], seg, s['first']) in VARIANT_MANUAL:
                use, why = VARIANT_MANUAL[(names[i], seg, s['first'])]
            elif nf in (s['c'], s['d']):
                use, why = s['first'], ('C、D' if s['c'] == s['d'] == nf else 'C' if s['c'] == nf else 'D') + ' 同甲'
            else:
                hit = [o for o, on in zip(s['second'].split('、'), opts) if on in (s['c'], s['d'])]
                if hit:
                    use = hit[0]; on = norm(use)
                    why = ('C、D' if s['c'] == s['d'] == on else 'C' if s['c'] == on else 'D') + ' 同乙'
                else:
                    use, why = s['first'], f'兩個讀法都沒有支持（C={s["c"]}、D={s["d"]}），先放甲，由 FIXES 修正'
            picks.append((names[i], seg, s['first'], s['second'], use, why))
    return picks


def apply_variants(text, choose):
    return re.sub(r'⟨([^|⟩]*)\|([^⟩]*)⟩', lambda m: choose(m.group(1), m.group(2)), text)


# ── 主流程 ──────────────────────────────────────────────────────────────

def build(A, C, D):
    names = [hx['name'] for hx in C]                       # 阮刻本的卦名（恆、無妄），跟 App 的卦名一致
    assert len(A) == len(C) == 64, f'卦數不對：A {len(A)}、C {len(C)}'
    for i, a in enumerate(A):
        n = 7 if i < 2 else 6
        assert len(a['lines']) == n and len(a['xiao']) == n and len(a['daxiang']) == 1 and a['gua'] and a['tuan'], f'{names[i]} 分段不完整'
    rows = vote(A, C, D)
    picks = pick_variants(A, rows, names)
    chosen = {(p[0], p[1], p[2]): p[4] for p in picks}
    # 把 A 的每一段換成選定讀法，套用 FIXES
    final = []
    for i, a in enumerate(A):
        name = names[i]
        def ch(seg):
            return lambda f, s: chosen.get((name, seg, f), f)
        segs = {}
        segs['卦辭'] = apply_variants(''.join(a['gua']), ch('卦辭'))
        segs['彖'] = apply_variants(''.join(a['tuan']), ch('彖'))
        segs['大象'] = apply_variants(a['daxiang'][0], ch('大象'))
        for k, l in enumerate(a['lines']):
            segs[f'爻{k + 1}'] = apply_variants(l, ch(f'爻{k + 1}'))
        for k, x in enumerate(a['xiao']):
            segs[f'小象{k + 1}'] = apply_variants(x, ch(f'小象{k + 1}'))
        segs['_wenyan'] = a['wenyan']
        final.append(segs)
    for name, seg, old, new, _ in FIXES:
        s = final[names.index(name)][seg]
        assert s.count(old) == 1, f'FIXES：{name}{seg} 裡「{old}」出現 {s.count(old)} 次（要剛好 1 次）'
        final[names.index(name)][seg] = s.replace(old, new)
    # 重新驗證：每個字至少有 C 或 D 支持；C、D 都多出同樣的字代表 A 還缺字
    fixed_a = [{'gua': [f['卦辭']], 'tuan': [f['彖']], 'daxiang': [f['大象']],
                'lines': [f[f'爻{k}'] for k in range(1, 8) if f'爻{k}' in f],
                'xiao': [f[f'小象{k}'] for k in range(1, 8) if f'小象{k}' in f], 'wenyan': f['_wenyan']} for f in final]
    rows2 = vote(fixed_a, C, D)
    bad = []; stats = {'chars': 0, 'AC': 0, 'AD': 0, 'all3': 0}
    for i, hexrows in enumerate(rows2):
        for k, (x, c, d, ic, idd) in enumerate(hexrows):
            if x[0] in ('文言', '_記號'):
                continue
            stats['chars'] += 1
            stats['AC'] += c == x[2]; stats['AD'] += d == x[2]; stats['all3'] += c == x[2] == d
            if c != x[2] and d != x[2] and (names[i], x[0], x[1]) not in ALLOW_UNSUPPORTED:
                bad.append(f'{names[i]}{x[0]}「{x[1]}」：C={c} D={d}')
            if ic and idd and (ic in idd or idd in ic):
                bad.append(f'{names[i]}{x[0]}「{x[1]}」前面 C、D 都多了「{ic if len(ic) <= len(idd) else idd}」')
    if bad:
        raise SystemExit('有字沒有第二個版本支持，不產生檔案：\n  ' + '\n  '.join(bad))
    return names, final, picks, stats


def display(s):
    return ''.join(DISPLAY.get(ch, ch) for ch in s.replace(' ', '').replace('　', ''))


def line_parts(text, pos, use=False):
    """「初九：潛龍勿用。」→（'初九', '潛龍勿用。'）；檢查爻題的位置對不對"""
    m = LINE_TITLE.match(text)
    assert m, f'爻題不對：{text}'
    title = m.group(1)
    want = '用' if use else '初二三四五上'[pos]
    assert (title[0] if title[0] in '初上用' else title[1]) == want, f'第 {pos + 1} 爻的爻題是 {title}：{text}'
    return title, text[m.end():]


def to_record(name, f):
    n = 7 if '爻7' in f else 6
    bits = ''; lines = []; xiao = []
    for k in range(6):
        title, body = line_parts(display(f[f'爻{k + 1}']), k)
        bits += '1' if '九' in title else '0'
        lines.append(body); xiao.append(display(f[f'小象{k + 1}']))
    rec = [name, bits, display(f['卦辭']), display(f['彖']), display(f['大象']), lines, xiao]
    if n == 7:
        _, body = line_parts(display(f['爻7']), 6, use=True)
        rec.append([body, display(f['小象7'])])
    return rec


def check_record(rec):
    name, bits, gua, tuan, dx, lines, xiao = rec[:7]
    texts = [gua, tuan, dx, *lines, *xiao] + (rec[7] if len(rec) > 7 else [])
    for t in texts:
        assert t and t[-1] in '。！？', f'{name}：「{t}」沒有句尾標點'
        assert not re.search(r'[⟨⟩{}<>\[\]|A-Za-z0-9]', t), f'{name}：殘留標記「{t}」'
        for ch in t:
            if PUNCT.match(ch):
                continue
            assert ch not in DISPLAY, f'{name}：還有非標準字形「{ch}」'
            try:
                ch.encode('cp950')
            except UnicodeEncodeError:
                raise AssertionError(f'{name}：「{ch}」不在 Big5（手機字型可能缺字）：{t}')
    # 坎卦的卦辭本身寫「習坎」
    assert gua.startswith(name) or gua.startswith('習' + name), f'卦辭沒有以卦名開頭：{gua}'


def js(records):
    body = ',\n'.join('  ' + json.dumps(r, ensure_ascii=False) for r in records)
    return ('// 由 scripts/gen-zhouyi.py 產生，請勿手改。來源、比對方式與每一處取捨見 docs/zhouyi-text.md。\n'
            '// 《周易》經傳原文屬公有領域；標點以維基文庫錄文為底（維基文庫內容依 CC BY-SA 4.0 授權，出處見 NOTICE.md）。\n'
            '// 字句經三個版本逐字比對，每個字至少有兩個版本支持；字形依台灣標準（原典「无」寫作「無」）。\n'
            '// 順序照通行本卦序（文王序）。每一卦：\n'
            '//   [卦名, 六爻陰陽（初爻在前，1＝陽）, 卦辭, 彖傳, 大象, [初爻…上爻爻辭], [初爻…上爻小象], 用九／用六 [爻辭, 小象]（只有乾、坤）]\n'
            '// 爻辭不含「初九」這類爻題（用 iching-hexagram.js 的 lineTitle 依陰陽產生）。\n'
            'export const ZHOUYI = [\n' + body + ',\n];\n')


def report(names, picks, stats, manifest):
    rows = '\n'.join(f'| {p[0]} | {p[1]} | {p[2]} | {p[3]} | {p[4]} | {p[5]} |' for p in picks)
    fixes = '\n'.join(f'| {f[0]} | {f[1]} | {f[2] or "（無）"} | {f[3] or "（刪去）"} | {f[4]} |' for f in FIXES)
    disp = '、'.join(f'{k}→{v}' for k, v in DISPLAY.items())
    allow = '\n'.join(f'- {k[0]}{k[1]}「{k[2]}」：{v}' for k, v in ALLOW_UNSUPPORTED.items()) or '- 無'
    return f'''# 《周易》原文的來源與比對

> 由 `scripts/gen-zhouyi.py` 產生，請勿手改。重跑：`python3 scripts/gen-zhouyi.py`（自我測試：`python3 scripts/gen-zhouyi.py selftest`）。

App 解卦時引用的《周易》經傳原文（`js/core/iching-zhouyi-data.js`）：64 卦的卦辭、彖傳、大象、六爻爻辭與小象，
加上乾卦用九、坤卦用六。文言、繫辭、說卦、序卦、雜卦不收。

## 三個來源（都在維基文庫，固定版本號見 `scripts/zhouyi-sources.json`）

| 代號 | 來源 | 頁數 | 角色 |
|---|---|---|---|
| A | 維基文庫「周易／各卦」頁 | {len(manifest['A'])} | 骨架：分段、標點從這裡來 |
| C | 《十三經注疏》阮元校刻本《周易注疏》卷一到卷六錄文（脈望仙館石印本掃描頁） | {len(manifest['C'])} | 通行本的源頭；錄文還沒校對 |
| D | 《四部叢刊》影宋本《周易》王弼注錄文（掃描頁） | {len(manifest['D'])} | 來源獨立的宋本；多數頁是未校對的 OCR |

## 比對方法

1. 三個來源都去掉標點，A 照王弼本的順序排（卦辭→彖→大象→每爻爻辭接小象），C 去掉王弼注與孔穎達疏，D 去掉雙行小注。
2. 只是寫法不同的字（例如 无／無、羣／群、㛰／婚、巳／已）比對時當同一字。
3. 用 difflib 逐字對齊：C 逐卦對 A，D 整本對 A。
4. A 的異文模板（維基的「另」）選 C 或 D 支持的讀法；其餘要改的地方逐條列在下面的修正表。
5. 改完重新對齊一次：**每個字都必須至少有 C 或 D 其中一個一樣**，C、D 也不能在同一個地方都多出 A 沒有的字；不符合就不產生檔案。
6. 顯示字形換成台灣標準：{disp}。通假字（脩、闚、辯、係、腊等）照通行本不改。

## 結果

- 經傳正文 {stats['chars']} 字（不含標點、不含文言）。
- 跟阮元校刻本一樣：{stats['AC']} 字；跟四部叢刊本一樣：{stats['AD']} 字；三個版本都一樣：{stats['all3']} 字。
- 其餘的字都至少有兩個版本支持（A 加 C 或 A 加 D）；C、D 各自的錯字（例如 C 的「白我致寇」「顯比，玉用三驅」，D 的 OCR 錯字）不採用。

## 異文的選擇（{len(picks)} 處）

| 卦 | 段 | 維基讀法甲 | 維基讀法乙 | 採用 | 依據 |
|---|---|---|---|---|---|
{rows}

## 修正（{len(FIXES)} 處）

| 卦 | 段 | 原本 | 改成 | 理由 |
|---|---|---|---|---|
{fixes}

## 兩個版本都沒支持、但確定的字

{allow}

## 不確定、沒驗到的部分

- 標點以維基文庫錄文為底，修了格式問題（爻題後的符號、多餘空白），人工通讀一遍後改了 {sum(1 for f in FIXES if f[4].startswith('標點'))} 處會改變意思的斷句（修正表「標點」開頭的幾條）；其餘斷句屬於讀法，沒有逐句跟其他版本比。
- 阮元校刻本與四部叢刊本的錄文大多還沒校對；兩者都可能錯在同一個地方的機率很低，但不是零。
- 「巳日／已日」（革卦）宋本、阮刻本印得一樣，依王弼注「即日不孚，已日乃孚」取「已」。
'''


def main():
    manifest = json.load(open(MANIFEST, encoding='utf-8'))
    base = manifest['api']
    A = [parse_a(c) for c in load_set('A', manifest['A'], base)]
    C = parse_c(load_set('C', manifest['C'], base))
    D = norm(parse_d(load_set('D', manifest['D'], base)))
    names, final, picks, stats = build(A, C, D)
    records = [to_record(n, f) for n, f in zip(names, final)]
    for r in records:
        check_record(r)
    open(OUT, 'w', encoding='utf-8').write(js(records))
    open(REPORT, 'w', encoding='utf-8').write(report(names, picks, stats, manifest))
    print(f'gen-zhouyi：{len(records)} 卦，{stats["chars"]} 字；異文 {len(picks)} 處、修正 {len(FIXES)} 處；'
          f'與阮刻本同 {stats["AC"]}、與宋本同 {stats["AD"]}、三本同 {stats["all3"]}。寫入 {os.path.relpath(OUT, ROOT)}、{os.path.relpath(REPORT, ROOT)}')


# ── 自我測試（離線） ────────────────────────────────────────────────────

def selftest():
    ok = 0
    def eq(a, b, what):
        nonlocal ok
        assert a == b, f'{what}：得到 {a!r}，應為 {b!r}'
        ok += 1
    eq(norm('見羣龍无首，吉。'), '見群龍無首吉', '比對時去標點、異寫字當同字')
    eq(clean_a("**<span>'''-{乾}-'''：元亨。{{*|一作}}</span>"), '**乾：元亨。', '維基標記清乾淨')
    eq(clean_a('初九：{{另|磐|盤}}桓'), '初九：⟨磐|盤⟩桓', '異文模板保留兩個讀法')
    page = ("*<span>'''易經：'''</span>\n**<span>'''屯'''：元亨，利貞。</span>\n"
            + ''.join(f'*#<span>{t}：辭{k}。</span>\n' for k, t in enumerate(['初九', '六二', '六三', '六四', '九五', '上六']))
            + "*'''彖曰：'''\n**彖文。\n*'''象曰：'''\n**大象文。\n" + ''.join(f'*#小象{k}。\n' for k in range(6)))
    p = parse_a(page)
    eq((len(p['gua']), len(p['lines']), len(p['tuan']), len(p['daxiang']), len(p['xiao'])), (1, 6, 1, 1, 6), '維基頁分段')
    eq(align('ABCD', 'ABXD')[0], ['A', 'B', 'X', 'D'], '對齊：替換對到同一位置')
    at, ins = align('ABD', 'ABCD')
    eq((at, ins[2]), (['A', 'B', 'D'], 'C'), '對齊：對方多的字記在前一個位置')
    eq(apply_variants('朋盍⟨戠|簪⟩', lambda f, s: s), '朋盍簪', '異文換成選定讀法')
    eq(line_parts('上九：亢龍有悔。', 5), ('上九', '亢龍有悔。'), '爻題拆開')
    eq(line_parts('初六，拔茅茹。', 0), ('初六', '拔茅茹。'), '爻題後面是逗號也認得')
    try:
        line_parts('九二：見龍在田。', 0)
        blocked = False
    except AssertionError:
        blocked = True
    eq(blocked, True, '爻題位置錯了會擋下')
    eq(display('見羣龍无首 吉'), '見群龍無首吉', '顯示字形換成台灣標準並去空白')
    d = parse_d(["<noinclude>頁眉</noinclude>{{SKchar|2965}}曰元亨{{雙行註文|注甲|注乙}}利貞\n\n初九"])
    eq(d, '曰元亨利貞初九', '四部叢刊本去掉小注與特殊字')
    c = parse_c(['<section begin="卷一" />䷀ 乾卦\n\n☰☰乾下乾上。\n\n乾：元，亨，利，貞。\n\n【疏】正義曰：疏文。\n\n初九：潛龍勿用。{{*|注文。}}<section end="卷一" />'])
    eq((c[0]['name'], c[0]['paras']), ('乾', ['乾：元，亨，利，貞。', '初九：潛龍勿用。']), '阮刻本去注疏與卦畫')
    eq(all(len(f) == 5 for f in FIXES), True, '修正表每條都有理由')
    print(f'selftest：{ok} 項通過')


if __name__ == '__main__':
    if len(sys.argv) > 1 and sys.argv[1] == 'selftest':
        selftest()
    else:
        main()
