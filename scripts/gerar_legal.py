#!/usr/bin/env python3
"""Gera site/privacidade.html e site/termos.html a partir de legal/*.md. Uso: python3 scripts/gerar_legal.py"""
import html, re, pathlib
RAIZ = pathlib.Path(__file__).resolve().parent.parent
HEAD = '<!doctype html><html lang="pt-PT"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>{t}</title><link href="https://fonts.googleapis.com/css2?family=Source+Serif+4:opsz,wght@8..60,700&family=Source+Sans+3:wght@400;600&display=swap" rel="stylesheet"><link rel="stylesheet" href="style.css"></head><body><header><div class="wrap"><a class="brand" href="index.html">Rumo Júnior</a></div></header><main class="doc">'
def inline(t):
    t = html.escape(t, quote=False)
    t = re.sub(r'\*\*(.+?)\*\*', r'<strong>\1</strong>', t)
    return re.sub(r'(?<!\*)\*(?!\*)(.+?)(?<!\*)\*(?!\*)', r'<em>\1</em>', t)
def conv(md):
    out, tab = [], []
    def fecha():
        nonlocal tab
        if tab:
            h = ''.join(f'<th>{inline(c)}</th>' for c in tab[0])
            b = ''.join('<tr>' + ''.join(f'<td>{inline(c)}</td>' for c in r) + '</tr>' for r in tab[2:])
            out.append(f'<table><thead><tr>{h}</tr></thead><tbody>{b}</tbody></table>'); tab = []
    for l in md.splitlines():
        if l.startswith('|'):
            tab.append([c.strip() for c in l.strip().strip('|').split('|')]); continue
        fecha()
        if l.startswith('# '): out.append(f'<h1>{inline(l[2:])}</h1>')
        elif l.startswith('## '): out.append(f'<h2>{inline(l[3:])}</h2>')
        elif l.strip(): out.append(f'<p>{inline(l)}</p>')
    fecha(); return '\n'.join(out)
for md, dest, titulo in [('politica-de-privacidade.md', 'privacidade.html', 'Política de Privacidade — Rumo Júnior'), ('termos-de-utilizacao.md', 'termos.html', 'Termos de Utilização — Rumo Júnior')]:
    corpo = conv((RAIZ / 'legal' / md).read_text(encoding='utf-8'))
    (RAIZ / 'site' / dest).write_text(HEAD.format(t=titulo) + corpo + '<p><a href="index.html">← Voltar</a></p></main></body></html>', encoding='utf-8')
    print('gerado', dest)
