#!/usr/bin/env python3
"""Druckbares Arbeitsblatt Dezimalzahlen für Levin (A4, mit Lösungsblatt).

Aufruf: python3 arbeitsblatt.py [--seed N] [--out DATEI.html]
Zahlen intern als ganze Tausendstel (1340 = 1.34), wie in der Lernstation.
"""
import argparse
import datetime
import html
import random

UNIT = {100: "Zehntel", 10: "Hundertstel", 1: "Tausendstel"}
STEP_BOUND = {200: 1000, 20: 100, 50: 100, 2: 10, 250: 1000, 25: 100}


def fmt(m):
    i, f = divmod(m, 1000)
    return f"{i}.{f:03d}".rstrip("0") if f else str(i)


def neighbours(x, u):
    if x % u == 0:
        return x - u, x + u
    return x // u * u, -(-x // u) * u


def gen_nachbar(r):
    items = [
        (3000, 10),                      # Grenze: 2.99 / 3.01
        (r.randint(11, 89) * 100 - r.randint(1, 9) * 10 + r.randint(1, 9), 100),  # z.B. 2.963 -> Zehntel
        (r.randint(1, 15) * 1000 + r.randint(1, 9) * 100 + r.randint(1, 9) * 10, 10),
        (r.randint(1, 9) * 100, 1),      # 0.4 -> 0.399 / 0.401
        (r.randint(1, 15) * 1000 + r.randint(1, 9) * 100, 100),
        (r.randint(1, 9) * 1000 + r.randint(10, 99) * 10 + r.randint(1, 9), 10),
    ]
    r.shuffle(items)
    return items


def gen_zwischen(r):
    a1 = r.randint(1, 9) * 100 - 10          # 0.39 und 0.4
    a2 = r.randint(1, 15) * 1000 + r.randint(0, 9) * 100   # 2.3 und 2.4
    a3 = r.randint(1, 9) * 100 + r.randint(1, 8) * 10       # 0.14 und 0.15
    a4 = r.randint(2, 9) * 1000 - 100                        # 4.9 und 5
    return [(a1, 10), (a2, 100), (a3, 10), (a4, 100)]


def gen_zaehlen(r):
    rows = []
    for step, back in [(20, False), (50, False), (20, True), (250, False), (2, True)]:
        b = STEP_BOUND[step]
        if back:
            s = r.randint(2, 15) * b + step * r.randint(1, 2)
        else:
            s = r.randint(1, 15) * b - step * r.randint(1, 2)
        rows.append((s, step, back))
    return rows


def gen_vergleich(r):
    pairs = [(125, 300), (400, 390), (2050, 2500), (700, 699), (r.randint(1, 9) * 1000 + 80, r.randint(1, 9) * 1000 + 800), (3450, 3450 + 5)]
    pairs = [tuple(r.sample(p, 2)) for p in pairs]
    order = r.sample([450, 405, 540, 45, 4500 // 10 + 5], 5)  # 0.45 0.405 0.54 0.045 0.455
    return pairs, order


def numline(s, e, t, maj, arrows=(), width=640, labels=True):
    n = (e - s) // t
    x0, x1, y = 30, width - 30, 58
    out = [f'<svg viewBox="0 0 {width} 100" class="nl">',
           f'<line x1="{x0 - 14}" y1="{y}" x2="{x1 + 14}" y2="{y}" class="ax"/>']
    for i in range(n + 1):
        x = x0 + (x1 - x0) * i / n
        h = 15 if i in (0, n) else (10 if i % maj == 0 else 6)
        out.append(f'<line x1="{x:.1f}" y1="{y - h}" x2="{x:.1f}" y2="{y + h}" class="tk"/>')
    if labels:
        out.append(f'<text x="{x0}" y="{y + 36}" text-anchor="middle">{fmt(s)}</text>')
        out.append(f'<text x="{x1}" y="{y + 36}" text-anchor="middle">{fmt(e)}</text>')
    for name, k in arrows:
        x = x0 + (x1 - x0) * k / n
        out.append(f'<path d="M{x:.1f} {y - 9} l-6 -13 h12 z" class="ar"/>')
        out.append(f'<text x="{x:.1f}" y="{y - 27}" text-anchor="middle" class="al">{name}</text>')
    out.append("</svg>")
    return "".join(out)


def build(seed):
    r = random.Random(seed)
    nach = gen_nachbar(r)
    zw = gen_zwischen(r)
    za = gen_zaehlen(r)
    pairs, order = gen_vergleich(r)
    # Zahlenstrahlen: (s, e, t, maj)
    L1 = (1300, 1400, 10, 5)
    L2 = (14000, 15000, 50, 5)
    ks1 = sorted(r.sample(range(1, 10), 3))
    ks2 = sorted(r.sample(range(1, 20), 3))
    put = sorted(r.sample(range(1, 20), 2))  # auf 0.5–0.6 mit 0.005 eintragen
    L3 = (500, 600, 5, 10)

    sure = '<span class="sure">Wie sicher? <i></i><i></i><i></i></span>'
    p = []
    # ----- Seite 1 -----
    p.append('<section class="page">')
    p.append('<header><div><p class="eyebrow">Arbeitsblatt · Dezimalzahlen</p><h1>Nachbarn, Lücken und Sprünge</h1></div>'
             '<div class="meta"><span>Name ____________</span><span>Datum ________</span><span>Zeit ____ Min.</span></div></header>')

    p.append(f'<h2><span>1</span> Schreibe die Nachbarzahlen auf. {sure}</h2>')
    p.append('<div class="grid2">')
    for x, u in nach:
        p.append(f'<div class="nb"><span class="u">Nachbar-{UNIT[u]}</span><span class="blank"></span><span class="lt">&lt;</span>'
                 f'<span class="val">{fmt(x)}</span><span class="lt">&lt;</span><span class="blank"></span></div>')
    p.append('</div>')

    p.append(f'<h2><span>2</span> Schreibe zwei Zahlen auf, die dazwischen liegen. {sure}</h2>')
    p.append('<div class="grid2">')
    for a, u in zw:
        p.append(f'<div class="zw">zwischen <b>{fmt(a)}</b> und <b>{fmt(a + u)}</b>: <span class="blank"></span> <span class="blank"></span></div>')
    p.append('</div>')
    p.append('<p class="tip">Trick: Hänge eine Null an. 0.39 = 0.390 und 0.4 = 0.400. Jetzt siehst du die Zahlen dazwischen.</p>')

    p.append(f'<h2><span>3</span> Welche Zahlen zeigen die Pfeile? {sure}</h2>')
    p.append(numline(*L1, arrows=list(zip("ABC", ks1))))
    p.append('<p class="abc">A = <span class="blank"></span> B = <span class="blank"></span> C = <span class="blank"></span></p>')
    p.append(numline(*L2, arrows=list(zip("DEF", ks2))))
    p.append('<p class="abc">D = <span class="blank"></span> E = <span class="blank"></span> F = <span class="blank"></span></p>')
    v1, v2 = L3[0] + put[0] * L3[2], L3[0] + put[1] * L3[2]
    p.append(f'<p class="q">Zeichne einen Pfeil bei <b>{fmt(v1)}</b> und bei <b>{fmt(v2)}</b> ein.</p>')
    p.append(numline(*L3))
    p.append('</section>')

    # ----- Seite 2 -----
    p.append('<section class="page">')
    p.append(f'<h2><span>4</span> Zähle in Schritten. Schreibe die nächsten vier Zahlen. {sure}</h2>')
    p.append('<table class="za">')
    for s, step, back in za:
        lab = f'{"rückwärts " if back else ""}in Schritten von {fmt(step)}'
        p.append(f'<tr><td class="l">{lab}</td><td class="s">{fmt(s)}</td>' + '<td><span class="blank"></span></td>' * 4 + '</tr>')
    p.append('</table>')
    p.append('<p class="tip">Achtung bei vollen Zehnteln: 1.38 + 0.02 = 1.40 = 1.4. Und rückwärts: 1.4 − 0.02 = 1.40 − 0.02 = 1.38.</p>')

    p.append(f'<h2><span>5</span> Setze &lt;, &gt; oder = ein. {sure}</h2>')
    p.append('<div class="grid3">')
    for a, b in pairs:
        p.append(f'<div class="cmp"><b>{fmt(a)}</b><span class="circ"></span><b>{fmt(b)}</b></div>')
    p.append('</div>')
    p.append('<p class="q">Ordne der Grösse nach. Beginne mit der kleinsten Zahl:&nbsp; ' + " &nbsp; ".join(f'<b>{fmt(x)}</b>' for x in order) + '</p>')
    p.append('<div class="order">' + '<span class="blank"></span><span class="lt">&lt;</span>' * 4 + '<span class="blank"></span></div>')

    p.append(f'<h2><span>6</span> Knobeln und erklären {sure}</h2>')
    p.append('<p class="q">Mia sagt: «0.125 ist grösser als 0.3, weil 125 grösser ist als 3.» Hat Mia recht? '
             'Erkläre es so, dass Mia es versteht. Du darfst einen Zahlenstrahl zeichnen.</p><div class="lines">' + '<i></i>' * 6 + '</div>')

    p.append('<div class="box end"><b>Fertig? So lernst du am meisten:</b><ol>'
             '<li>Kontrolliere erst jetzt mit dem Lösungsblatt. Korrigiere Fehler mit Farbe.</li>'
             '<li>Schau dir bei jedem Fehler an: Was habe ich falsch gedacht?</li>'
             '<li>Erklär Papa eine Aufgabe, bei der du unsicher warst.</li>'
             '<li>In der Lernstation die Aufgabentypen üben, bei denen du Fehler hattest.</li></ol></div>')
    p.append('</section>')

    # ----- Lösungen -----
    p.append('<section class="page sol">')
    p.append('<header><div><p class="eyebrow">Lösungsblatt · erst nach dem Lösen anschauen</p><h1>Lösungen</h1></div></header>')
    p.append('<h3>1 Nachbarzahlen</h3><ul>')
    for x, u in nach:
        lo, hi = neighbours(x, u)
        p.append(f'<li>Nachbar-{UNIT[u]}: {fmt(lo)} &lt; {fmt(x)} &lt; {fmt(hi)}</li>')
    p.append('</ul><h3>2 Zahlen dazwischen (Beispiele, viele sind richtig)</h3><ul>')
    for a, u in zw:
        p.append(f'<li>zwischen {fmt(a)} und {fmt(a + u)}: z.B. {fmt(a + u // 5)} und {fmt(a + u // 2)}</li>')
    p.append('</ul><h3>3 Zahlenstrahl</h3><ul>')
    p.append('<li>' + ", ".join(f'{n} = {fmt(L1[0] + k * L1[2])}' for n, k in zip("ABC", ks1)) + ' (ein Abstand = 0.01)</li>')
    p.append('<li>' + ", ".join(f'{n} = {fmt(L2[0] + k * L2[2])}' for n, k in zip("DEF", ks2)) + ' (ein Abstand = 0.05)</li>')
    p.append(f'<li>{fmt(v1)} ist der {put[0]}. Strich nach 0.5, {fmt(v2)} der {put[1]}. Strich (ein Abstand = 0.005)</li>')
    p.append('</ul><h3>4 Zählen in Schritten</h3><ul>')
    for s, step, back in za:
        sg = -1 if back else 1
        p.append(f'<li>{fmt(s)} → ' + " → ".join(fmt(s + sg * i * step) for i in range(1, 5)) + '</li>')
    p.append('</ul><h3>5 Vergleichen</h3><ul>')
    for a, b in pairs:
        op = "&lt;" if a < b else "&gt;" if a > b else "="
        p.append(f'<li>{fmt(a)} {op} {fmt(b)}</li>')
    p.append('<li>' + " &lt; ".join(fmt(x) for x in sorted(order)) + '</li>')
    p.append('</ul><h3>6 Knobeln</h3><p>Mia hat nicht recht. Mit gleich vielen Stellen sieht man es: 0.125 und 0.300. '
             '3 Zehntel sind mehr als 1 Zehntel. Auf dem Zahlenstrahl liegt 0.125 zwischen 0.1 und 0.2, also links von 0.3. '
             'Mehr Ziffern machen eine Zahl nicht grösser.</p>')
    p.append(f'<p class="foot">Arbeitsblatt Nr. {seed} · erstellt am {datetime.date.today():%d.%m.%Y} für die Lernstation</p>')
    p.append('</section>')
    return "\n".join(p)


CSS = """
@page { size: A4; margin: 14mm 15mm; }
* { box-sizing: border-box; }
body { font-family: "Avenir Next", "Helvetica Neue", Arial, sans-serif; color: #1b2747; font-size: 11.5pt; line-height: 1.4; margin: 0; }
.page { page-break-after: always; display: flex; flex-direction: column; gap: 7px; }
.page:last-child { page-break-after: auto; }
header { display: flex; justify-content: space-between; align-items: flex-end; gap: 12px; border-bottom: 2px solid #b86d22; padding-bottom: 6px; margin-bottom: 4px; }
h1 { font-size: 20pt; margin: 0; font-weight: 800; }
.eyebrow { margin: 0; font-size: 8pt; letter-spacing: .1em; text-transform: uppercase; color: #b86d22; font-weight: 700; }
.meta { display: flex; flex-direction: column; gap: 5px; font-size: 9.5pt; text-align: right; white-space: nowrap; }
h2 { font-size: 12.5pt; margin: 10px 0 2px; display: flex; align-items: center; gap: 8px; }
h2 > span:first-child { background: #1f4fd1; color: #fff; border-radius: 50%; width: 22px; height: 22px; display: inline-grid; place-items: center; font-size: 10.5pt; flex: none; }
.sure { margin-left: auto; font-size: 8pt; font-weight: 400; color: #5a647e; display: inline-flex; gap: 4px; align-items: center; }
.sure i { width: 11px; height: 11px; border: 1.3px solid #5a647e; border-radius: 50%; display: inline-block; }
.box { border: 1.5px solid #d8dce7; border-radius: 8px; padding: 8px 12px; font-size: 10.5pt; }
.box.warm { background: #fcefdf; border-color: #f0d6b5; }
.box.end { background: #e7eeff; border-color: #c9d6f7; margin-top: 8px; }
.box ol { margin: 4px 0 0; padding-left: 18px; }
.lines { display: flex; flex-direction: column; }
.lines i { display: block; height: 27px; border-bottom: 1px solid #b9bfcf; }
.grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 18px; }
.nb .blank { width: 54px; }
.grid3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 12px 20px; }
.blank { display: inline-block; width: 62px; border-bottom: 1.3px dotted #1b2747; height: 20px; vertical-align: bottom; }
.nb { display: flex; align-items: flex-end; gap: 6px; }
.nb .u { width: 128px; font-size: 9pt; white-space: nowrap; color: #5a647e; }
.val, .zw b, .cmp b, .za .s, .q b { font-weight: 700; font-variant-numeric: tabular-nums; }
.val { border: 1.3px solid #9aa3ba; border-radius: 4px; padding: 1px 8px; background: #f2f3f7; }
.lt { color: #5a647e; }
.tip { margin: 2px 0; font-size: 9.5pt; color: #5a647e; border-left: 3px solid #b86d22; padding-left: 8px; }
.q { margin: 4px 0; }
.abc { margin: 0 0 6px; display: flex; gap: 22px; align-items: flex-end; }
.nl { width: 100%; height: auto; }
.nl .ax { stroke: #1b2747; stroke-width: 2; } .nl .tk { stroke: #1b2747; stroke-width: 1.2; }
.nl text { font-size: 15px; font-weight: 600; fill: #1b2747; font-family: inherit; }
.nl .ar { fill: #b86d22; } .nl .al { fill: #b86d22; font-weight: 800; }
.za { border-collapse: collapse; width: 100%; }
.za td { padding: 7px 4px; border-bottom: 1px dashed #d8dce7; }
.za .l { font-size: 9.5pt; color: #5a647e; width: 150px; }
.za .blank { width: 58px; }
.cmp { display: flex; align-items: center; gap: 10px; font-size: 12.5pt; }
.circ { width: 28px; height: 28px; border: 1.5px solid #1b2747; border-radius: 50%; display: inline-block; }
.order { display: flex; gap: 8px; align-items: flex-end; margin: 4px 0 6px; }
.sol { font-size: 10.5pt; }
.sol h3 { font-size: 11pt; margin: 8px 0 2px; color: #1f4fd1; }
.sol ul { margin: 0; padding-left: 18px; }
.foot { margin-top: 14px; font-size: 8pt; color: #5a647e; }
"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--seed", type=int, default=int(datetime.date.today().strftime("%Y%m%d")) % 10000)
    ap.add_argument("--out", default="arbeitsblatt.html")
    a = ap.parse_args()
    doc = f'<!doctype html><html lang="de-CH"><head><meta charset="utf-8"><title>Arbeitsblatt Dezimalzahlen</title><style>{CSS}</style></head><body>{build(a.seed)}</body></html>'
    with open(a.out, "w", encoding="utf-8") as f:
        f.write(doc)
    print(a.out, "seed", a.seed)


if __name__ == "__main__":
    main()
