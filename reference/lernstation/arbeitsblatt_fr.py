#!/usr/bin/env python3
"""Arbeitsblatt Französisch, dis donc! Unité 2 «Drôle de famille», gemischt wie im Test.

Lernziele 1 (Kurzbiografie), 2 (Familie), 3 (Steckbrief), Voci S. 72 schreiben / S. 73 verstehen,
Hören als Diktat (Papa liest vor), Lesen, Schreiben. Gleiches Design wie arbeitsblatt.py.
Aufruf: python3 arbeitsblatt_fr.py [--seed N] [--out DATEI.html]
"""
import argparse
import datetime
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from arbeitsblatt import CSS  # noqa: E402  gleiches Design wie das Mathe-Blatt

# Voci S. 72 (schreiben können): Deutsch -> Französisch
V72 = [("die Mutter", "la mère"), ("der Vater", "le père"), ("die Eltern", "les parents"), ("die Schwester", "la sœur"),
       ("der Bruder", "le frère"), ("die Grossmutter", "la grand-mère"), ("der Grossvater", "le grand-père"),
       ("die Grosseltern", "les grands-parents"), ("die Tante", "la tante"), ("der Onkel", "l'oncle (un oncle)"),
       ("die Cousine", "la cousine"), ("der Cousin", "le cousin"), ("das Baby", "le bébé"), ("die Tochter", "la fille"),
       ("der Sohn", "le fils"), ("die Familie", "la famille"), ("der Vorname", "le prénom"), ("der Name", "le nom"),
       ("die Sprache", "la langue"), ("der Steckbrief", "la fiche personnelle"), ("wer?", "qui?"), ("das ist", "c'est"),
       ("das sind", "ce sont"), ("er heisst", "il s'appelle"), ("sie heissen", "ils s'appellent / elles s'appellent")]
# Voci S. 73 (verstehen): Französisch -> Deutsch
V73 = [("le petit-fils", "der Enkel"), ("la petite-fille", "die Enkelin"), ("le chien", "der Hund"), ("le chat", "die Katze"),
       ("un acteur", "ein Schauspieler"), ("le cinéma muet", "der Stummfilm"), ("marié", "verheiratet"), ("onze", "elf"),
       ("un arbre généalogique", "ein Stammbaum"), ("le pays", "das Land"), ("la signature", "die Unterschrift"),
       ("l'âge", "das Alter"), ("le drapeau", "die Fahne"), ("le membre de la famille", "das Familienmitglied")]
MMM = [("grand-père", "m"), ("grand-mère", "f"), ("parents", "p"), ("cousin", "m"), ("cousine", "f"), ("tante", "f"),
       ("oncle", "m"), ("frère", "m"), ("sœur", "f"), ("grands-parents", "p"), ("fils", "m"), ("fille", "f"),
       ("cahier", "m"), ("trousse", "f"), ("livres", "p"), ("gomme", "f"), ("crayon", "m"), ("classeurs", "p")]
VERB = [("Jérémy ___ le père de Lionel.", "est"), ("Alain et Sophie ___ les cousins de Lionel.", "sont"),
        ("Georges et Yvette ___ les grands-parents de Nathalie.", "sont"), ("Joëlle ___ la tante de Lionel.", "est"),
        ("Lionel et Pascal ___ les frères de Nathalie.", "sont"), ("Toufou ___ le chien de Lionel.", "est"),
        ("Le père de Lionel ___ Jérémy.", "s'appelle"), ("Les parents de Jérémy ___ Georges et Yvette.", "s'appellent"),
        ("La cousine de Lionel ___ Sophie.", "s'appelle"), ("Le bébé ___ Carmen.", "s'appelle"),
        ("Les cousins de Nathalie ___ Alain et Sophie.", "s'appellent"), ("Le chat ___ Flèche.", "s'appelle")]
LIEN = [("Jérémy", "Lionel", "le père"), ("Mireille", "Pascal", "la mère"), ("Nathalie", "Lionel", "la sœur"),
        ("Pascal", "Nathalie", "le frère"), ("Georges", "Lionel", "le grand-père"), ("Yvette", "Nathalie", "la grand-mère"),
        ("Cédric", "Lionel", "l'oncle"), ("Joëlle", "Pascal", "la tante"), ("Alain", "Lionel", "le cousin"),
        ("Sophie", "Nathalie", "la cousine"), ("Lionel", "Jérémy", "le fils"), ("Nathalie", "Mireille", "la fille"),
        ("Lionel", "Georges", "le petit-fils"), ("Sophie", "Georges", "la petite-fille")]
DEVI = [("Le père de ma mère, c'est …", "mon grand-père"), ("La sœur de mon père, c'est …", "ma tante"),
        ("Le frère de ma mère, c'est …", "mon oncle"), ("Le fils de ma tante, c'est …", "mon cousin"),
        ("La fille de mon oncle, c'est …", "ma cousine"), ("Les parents de mon père, ce sont …", "mes grands-parents"),
        ("La mère de mon père, c'est …", "ma grand-mère"), ("La fille du frère de mon père, c'est …", "ma cousine")]
BIO = [
    ("Léa Martin a onze ans. Elle habite à Fribourg, en Suisse. Son père s'appelle Marc et sa mère s'appelle Sandrine. "
     "Elle a un frère, Hugo, et une sœur, Chloé. Sa grand-mère habite en Italie. Léa parle français et allemand. "
     "Elle a un chat. Il s'appelle Minou.",
     [("Wie alt ist Léa?", "11 Jahre"), ("Wie heisst ihre Mutter?", "Sandrine"), ("Wie viele Geschwister hat sie?", "zwei (Hugo und Chloé)"),
      ("Wo wohnt ihre Grossmutter?", "in Italien"), ("Welche Sprachen spricht Léa?", "Französisch und Deutsch"), ("Wer ist Minou?", "ihre Katze")]),
    ("Roger Federer est né à Bâle, en Suisse. Il est joueur de tennis. Il parle allemand, français et anglais. "
     "Il est marié avec Mirka. Ils ont quatre enfants: deux filles et deux fils.",
     [("Wo ist Roger Federer geboren?", "in Basel (Schweiz)"), ("Was ist er von Beruf?", "Tennisspieler"),
      ("Welche Sprachen spricht er?", "Deutsch, Französisch und Englisch"), ("Wie heisst seine Frau?", "Mirka"),
      ("Wie viele Kinder hat er?", "vier (zwei Töchter, zwei Söhne)")]),
]
FICHE = ("Bonjour! Je m'appelle Tom Dubois. J'ai douze ans. J'habite à Vevey, en Suisse. "
         "Je parle français et anglais. Ma matière préférée, c'est le sport. Mon film préféré, c'est Le Kid.")
FICHE_FIELDS = [("Nom", "Dubois"), ("Prénom", "Tom"), ("Âge", "12 ans (douze ans)"), ("Pays", "Suisse"),
                ("Langues", "français, anglais"), ("Matière préférée", "le sport"), ("Film préféré", "Le Kid")]
DIKTAT = ["la sœur", "le frère", "la grand-mère", "les parents", "la cousine", "l'oncle", "le fils", "la tante",
          "le grand-père", "la fille", "le bébé", "le prénom"]


def tree_svg():
    """Stammbaum von Lionels Familie (wie S. 48), ohne zu behaupten, wer das Kind der Grosseltern ist."""
    def box(x, y, name, w=90):
        return (f'<rect x="{x}" y="{y}" width="{w}" height="28" rx="6" class="tb"/>'
                f'<text x="{x + w / 2}" y="{y + 19}" text-anchor="middle">{name}</text>')
    s = ['<svg viewBox="0 0 640 170" class="tree">']
    s.append(box(222, 6, "Georges") + '<text x="320" y="25" text-anchor="middle" class="hz">♥</text>' + box(332, 6, "Yvette"))
    s.append('<path d="M320 34 V52 H175 V64 M320 52 H465 V64" class="tl"/>')
    s.append(box(80, 64, "Jérémy") + '<text x="175" y="83" text-anchor="middle" class="hz">♥</text>' + box(184, 64, "Mireille"))
    s.append(box(370, 64, "Cédric") + '<text x="465" y="83" text-anchor="middle" class="hz">♥</text>' + box(474, 64, "Joëlle"))
    s.append('<path d="M175 92 V110 H80 V124 M175 110 V124 M175 110 H270 V124" class="tl"/>')
    s.append('<path d="M465 92 V110 H370 V124 M465 110 V124 M465 110 H560 V124" class="tl"/>')
    for x, n in [(35, "Lionel"), (130, "Pascal"), (225, "Nathalie"), (325, "Alain"), (420, "Sophie"), (515, "Carmen")]:
        s.append(box(x, 124, n))
    s.append("</svg>")
    return "".join(s)


def build(seed):
    r = random.Random(seed)
    v72 = r.sample(V72, 8)
    v73 = r.sample(V73, 4)
    mmm = r.sample(MMM, 6)
    verb = r.sample([v for v in VERB if v[1] in ("est", "sont")], 2) + r.sample([v for v in VERB if v[1].startswith("s'")], 2)
    r.shuffle(verb)
    lien = r.sample(LIEN, 5)
    devi = r.sample(DEVI, 3)
    bio_text, bio_qs = r.choice(BIO)
    bio_qs = r.sample(bio_qs, 4)
    dikt = r.sample(DIKTAT, 5)
    lead = {"m": ["C'est", "Voilà", "Voici"], "f": ["C'est", "Voilà", "Voici"], "p": ["Ce sont", "Voilà", "Voici"]}
    poss = {"m": "mon", "f": "ma", "p": "mes"}
    mmm = [(r.choice(lead[g]), w, g) for w, g in mmm]

    sure = '<span class="sure">Wie sicher? <i></i><i></i><i></i></span>'
    BL = '<span class="blank wide"></span>'
    p = []
    # ----- Seite 1 -----
    p.append('<section class="page">')
    p.append('<header><div><p class="eyebrow">Arbeitsblatt · Français · Unité 2</p><h1>Drôle de famille</h1></div>'
             '<div class="meta"><span>Name ____________</span><span>Datum ________</span><span>Zeit ____ Min.</span></div></header>')

    p.append(f'<h2><span>1</span> Voci S. 72: Schreib auf Französisch, mit Begleiter. {sure}</h2>')
    p.append('<div class="grid2">' + "".join(f'<div class="vw"><span class="de">{de}</span><span class="blank wide"></span></div>' for de, _ in v72) + '</div>')
    p.append('<p class="tip">Achte auf die Akzente: è wie in <i>mère</i>, é wie in <i>bébé</i>, œ wie in <i>sœur</i>. Und auf den Bindestrich: <i>grand-mère</i>.</p>')

    p.append(f'<h2><span>2</span> Voci S. 73: Was heisst das auf Deutsch? {sure}</h2>')
    p.append('<div class="grid2">' + "".join(f'<div class="vw"><span class="fr">{fr}</span><span class="blank wide"></span></div>' for fr, _ in v73) + '</div>')

    p.append(f'<h2><span>3</span> mon, ma oder mes? {sure}</h2>')
    p.append('<div class="grid2">' + "".join(f'<div class="vw">{ld} <span class="blank"></span> {w}.</div>' for ld, w, _ in mmm) + '</div>')
    p.append('<p class="tip">le → <b>mon</b> · la → <b>ma</b> · les → <b>mes</b></p>')

    p.append(f'<h2><span>4</span> est, sont, s\'appelle oder s\'appellent? {sure}</h2>')
    p.append('<div class="stack">' + "".join(f'<p class="q">{s.replace("___", BL)}</p>' for s, _ in verb) + '</div>')

    p.append(f'<h2><span>5</span> Diktat: Papa liest vor, du schreibst. {sure}</h2>')
    p.append('<p class="q">Papa liest fünf Wörter vor (Liste auf dem Lösungsblatt). Schreib sie mit Begleiter und Akzenten.</p>')
    p.append('<div class="grid3">' + "".join(f'<div class="vw"><span class="n">{i}.</span><span class="blank wide"></span></div>' for i in range(1, 6)) + '</div>')
    p.append('</section>')

    # ----- Seite 2 -----
    p.append('<section class="page">')
    p.append(f'<h2><span>6</span> La famille de Lionel: Ergänze mit le, la oder l\'. {sure}</h2>')
    p.append(tree_svg())
    p.append('<div class="stack">' + "".join(f'<p class="q">{x} est <span class="blank wide"></span> de {y}.</p>' for x, y, _ in lien) + '</div>')

    p.append(f'<h2><span>7</span> Devinette: Wer ist das? Schreib mit mon, ma oder mes. {sure}</h2>')
    p.append('<div class="stack">' + "".join(f'<p class="q">{q.replace("…", BL)}</p>' for q, _ in devi) + '</div>')

    p.append(f'<h2><span>8</span> Lies die Kurzbiografie und beantworte die Fragen auf Deutsch. {sure}</h2>')
    p.append(f'<div class="box read" lang="fr">{bio_text}</div>')
    p.append('<div class="stack">' + "".join(f'<p class="q">{q} <span class="blank xwide"></span></p>' for q, _ in bio_qs) + '</div>')
    p.append('</section>')

    # ----- Seite 3 -----
    p.append('<section class="page">')
    p.append(f'<h2><span>9</span> Lies den Text und fülle Toms Steckbrief aus. {sure}</h2>')
    p.append(f'<div class="box read" lang="fr">{FICHE}</div>')
    p.append('<table class="za fiche">' + "".join(f'<tr><td class="l">{k}</td><td><span class="blank xwide"></span></td></tr>' for k, _ in FICHE_FIELDS) + '</table>')

    p.append(f'<h2><span>10</span> Et toi? Schreib drei Sätze über dich. {sure}</h2>')
    p.append('<p class="q">Zum Beispiel: <i>Je m\'appelle … · J\'ai … ans. · Je parle … · Ma sœur s\'appelle … · Mon cousin s\'appelle …</i></p>')
    p.append('<div class="lines">' + '<i></i>' * 4 + '</div>')

    p.append('<div class="box end"><b>Fertig? So lernst du am meisten:</b><ol>'
             '<li>Kontrolliere erst jetzt mit dem Lösungsblatt. Korrigiere Fehler mit Farbe, auch fehlende Akzente.</li>'
             '<li>Schreib jedes falsche Wort dreimal richtig, mit Begleiter.</li>'
             '<li>Lies Papa deine drei Sätze aus Aufgabe 10 vor.</li>'
             '<li>In der Lernstation die Lernkartei machen: Die Wörter, die du nicht wusstest, kommen dort wieder.</li></ol></div>')
    p.append('</section>')

    # ----- Lösungen -----
    p.append('<section class="page sol">')
    p.append('<header><div><p class="eyebrow">Lösungsblatt · erst nach dem Lösen anschauen</p><h1>Solutions</h1></div></header>')
    p.append('<div class="box warm"><b>Für Papa, Aufgabe 5 (Diktat):</b> Lies jedes Wort zweimal langsam vor, mit Begleiter:<br>'
             + " · ".join(f'{i}. <b lang="fr">{w}</b>' for i, w in enumerate(dikt, 1)) + '</div>')
    p.append('<h3>1 Voci S. 72</h3><ul class="cols">' + "".join(f'<li>{de} = {fr}</li>' for de, fr in v72) + '</ul>')
    p.append('<h3>2 Voci S. 73</h3><ul class="cols">' + "".join(f'<li>{fr} = {de}</li>' for fr, de in v73) + '</ul>')
    p.append('<h3>3 mon, ma, mes</h3><ul class="cols">' + "".join(f'<li>{ld} {poss[g]} {w}.</li>' for ld, w, g in mmm) + '</ul>')
    p.append('<h3>4 Verben</h3><ul class="cols">' + "".join(f'<li>{s.replace("___", "<b>" + a + "</b>")}</li>' for s, a in verb) + '</ul>')
    p.append('<h3>6 La famille de Lionel</h3><ul class="cols">' + "".join(f'<li>{x} est <b>{rel}</b> de {y}.</li>' for x, y, rel in lien) + '</ul>')
    p.append('<h3>7 Devinette</h3><ul>' + "".join(f'<li>{q.replace("…", "<b>" + a + "</b>")}</li>' for q, a in devi) + '</ul>')
    p.append('<h3>8 Kurzbiografie</h3><ul>' + "".join(f'<li>{q} {a}</li>' for q, a in bio_qs) + '</ul>')
    p.append('<h3>9 Fiche personnelle</h3><ul class="cols">' + "".join(f'<li>{k}: {v}</li>' for k, v in FICHE_FIELDS) + '</ul>')
    p.append('<h3>10 Et toi?</h3><p>Viele Antworten sind richtig. Prüfe: <i>Je m\'appelle</i> mit zwei p und zwei l, <i>J\'ai … ans</i> (nicht «je suis»), '
             'Sprachen klein geschrieben (<i>allemand, français</i>), <i>ma</i> vor weiblichen, <i>mon</i> vor männlichen Wörtern.</p>')
    p.append(f'<p class="foot">Arbeitsblatt Französisch Nr. {seed} · erstellt am {datetime.date.today():%d.%m.%Y} für die Lernstation</p>')
    p.append('</section>')
    return "\n".join(p)


CSS_FR = """
.vw { display: flex; align-items: flex-end; gap: 8px; }
.vw .de, .vw .fr { width: 150px; flex: none; font-weight: 600; }
.vw .n { color: #5a647e; width: 18px; flex: none; }
.blank.wide { width: 170px; }
.blank.xwide { width: 260px; }
.stack { display: flex; flex-direction: column; gap: 4px; }
.box.read { background: #f7f8fb; font-size: 11pt; line-height: 1.55; }
.tree { width: 100%; height: auto; margin: 2px 0 4px; }
.tree .tb { fill: #f2f3f7; stroke: #9aa3ba; stroke-width: 1.3; }
.tree text { font-size: 13px; font-weight: 600; fill: #1b2747; font-family: inherit; }
.tree .hz { fill: #b86d22; font-size: 14px; }
.tree .tl { fill: none; stroke: #1b2747; stroke-width: 1.2; }
.fiche td { padding: 6px 4px; }
.fiche .l { font-weight: 600; color: #1b2747; font-size: 10.5pt; width: 170px; }
.sol .cols { columns: 2; column-gap: 24px; }
.sol { font-size: 9.5pt; gap: 3px; }
.sol h3 { margin: 5px 0 1px; }
.sol li { margin: 0; }
"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--seed", type=int, default=int(datetime.date.today().strftime("%Y%m%d")) % 10000)
    ap.add_argument("--out", default="arbeitsblatt_fr.html")
    a = ap.parse_args()
    doc = (f'<!doctype html><html lang="de-CH"><head><meta charset="utf-8"><title>Arbeitsblatt Französisch</title>'
           f'<style>{CSS}{CSS_FR}</style></head><body>{build(a.seed)}</body></html>')
    with open(a.out, "w", encoding="utf-8") as f:
        f.write(doc)
    print(a.out, "seed", a.seed)


if __name__ == "__main__":
    main()
