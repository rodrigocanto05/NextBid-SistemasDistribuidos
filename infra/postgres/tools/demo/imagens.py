# Gera as ilustrações dos leilões de demonstração (1000x1000 JPG).
# Uso (precisa de pip install cairocffi pillow): python3 imagens.py ../../../seed-uploads/demo
import math
import os
import sys

import cairocffi as cairo
from PIL import Image

from leiloes import LEILOES

W = H = 1000
CREME = (0.96, 0.92, 0.84)
OURO = (0.96, 0.72, 0.18)
NAVY = (0.04, 0.08, 0.15)
FONTE = 'DejaVu Sans'

CONDICAO = {'new': 'Novo', 'like new': 'Como novo', 'good': 'Bom estado', 'used': 'Usado'}


def mix(a, b, t):
    return tuple(a[i] * (1 - t) + b[i] * t for i in range(3))


def rrect(c, x, y, w, h, r):
    c.new_sub_path()
    c.arc(x + w - r, y + r, r, -math.pi / 2, 0)
    c.arc(x + w - r, y + h - r, r, 0, math.pi / 2)
    c.arc(x + r, y + h - r, r, math.pi / 2, math.pi)
    c.arc(x + r, y + r, r, math.pi, 3 * math.pi / 2)
    c.close_path()


def fundo(c, cor):
    g = cairo.LinearGradient(0, 0, W, H)
    g.add_color_stop_rgb(0, *mix(cor, NAVY, 0.35))
    g.add_color_stop_rgb(1, *mix(cor, NAVY, 0.85))
    c.set_source(g)
    c.paint()
    # brilho suave
    r = cairo.RadialGradient(W * 0.5, H * 0.42, 50, W * 0.5, H * 0.42, 560)
    r.add_color_stop_rgba(0, 1, 1, 1, 0.16)
    r.add_color_stop_rgba(1, 1, 1, 1, 0)
    c.set_source(r)
    c.paint()
    # pontos discretos
    c.set_source_rgba(1, 1, 1, 0.05)
    for x in range(30, W, 40):
        for y in range(30, H, 40):
            c.arc(x, y, 1.6, 0, 2 * math.pi)
            c.fill()


def texto(c, s, x, y, tam, cor=CREME, negrito=False, alinhar='left', alpha=1.0):
    c.select_font_face(FONTE, cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD if negrito else cairo.FONT_WEIGHT_NORMAL)
    c.set_font_size(tam)
    ext = c.text_extents(s)
    if alinhar == 'center':
        x -= ext[4] / 2
    elif alinhar == 'right':
        x -= ext[4]
    c.move_to(x, y)
    c.set_source_rgba(*cor, alpha)
    c.show_text(s)
    c.new_path()  # show_text deixa um ponto atual: o desenho seguinte não pode ligar-se a ele
    return ext[4]


def quebrar(c, s, tam, largura, negrito=True):
    c.select_font_face(FONTE, cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD if negrito else cairo.FONT_WEIGHT_NORMAL)
    c.set_font_size(tam)
    linhas, atual = [], ''
    for p in s.split():
        t = (atual + ' ' + p).strip()
        if c.text_extents(t)[4] > largura and atual:
            linhas.append(atual)
            atual = p
        else:
            atual = t
    if atual:
        linhas.append(atual)
    return linhas


def pilula(c, s, x, y, cor_fundo, cor_txt=NAVY, tam=24, alinhar='left'):
    c.select_font_face(FONTE, cairo.FONT_SLANT_NORMAL, cairo.FONT_WEIGHT_BOLD)
    c.set_font_size(tam)
    w = c.text_extents(s)[4] + 36
    if alinhar == 'right':
        x -= w
    rrect(c, x, y, w, tam + 22, (tam + 22) / 2)
    c.set_source_rgb(*cor_fundo)
    c.fill()
    texto(c, s, x + 18, y + tam + 4, tam, cor_txt, True)


def marca(c):
    texto(c, 'NEXTBID', 60, 952, 26, OURO, True)
    texto(c, 'leilão de demonstração', 200, 952, 20, CREME, False, alpha=0.6)


# ---------------------------------------------------------------- ícones
# Cada ícone desenha-se numa caixa de 400x400 centrada em (0, 0).

def traço(c, w=14, cor=CREME):
    c.set_line_width(w)
    c.set_line_cap(cairo.LINE_CAP_ROUND)
    c.set_line_join(cairo.LINE_JOIN_ROUND)
    c.set_source_rgb(*cor)
    c.stroke()


def preencher(c, cor, alpha=1.0):
    c.set_source_rgba(*cor, alpha)
    c.fill_preserve()


def ic_espresso(c, cor):
    rrect(c, -120, -110, 240, 220, 26); preencher(c, mix(cor, CREME, 0.3)); traço(c)
    rrect(c, -150, 110, 300, 40, 14); preencher(c, mix(cor, NAVY, 0.3)); traço(c)
    c.move_to(-60, -110); c.line_to(-60, -150); c.line_to(60, -150); c.line_to(60, -110); traço(c)
    c.move_to(90, -60); c.line_to(170, -180); traço(c, 18, OURO)  # alavanca
    c.arc(170, -180, 16, 0, 2 * math.pi); preencher(c, OURO); traço(c, 6, OURO)
    c.move_to(-40, 10); c.line_to(40, 10); traço(c, 16)
    c.move_to(-50, 50); c.line_to(-40, 100); c.line_to(40, 100); c.line_to(50, 50); c.close_path(); preencher(c, CREME); traço(c, 10)
    c.arc(70, 72, 18, -math.pi / 2, math.pi / 2); traço(c, 8)
    for i, dx in enumerate((-15, 10)):
        c.move_to(dx, 40); c.curve_to(dx - 15, 20, dx + 15, 5, dx, -15); traço(c, 6, OURO)


def ic_bicicleta(c, cor):
    for x in (-120, 120):
        c.arc(x, 60, 85, 0, 2 * math.pi); traço(c, 14)
        c.arc(x, 60, 10, 0, 2 * math.pi); preencher(c, CREME); traço(c, 4)
    c.move_to(-120, 60); c.line_to(-30, -70); c.line_to(90, -70); c.line_to(120, 60); traço(c, 14, mix(cor, CREME, 0.25))
    c.move_to(-120, 60); c.line_to(10, 60); c.line_to(-30, -70); traço(c, 14, mix(cor, CREME, 0.25))
    c.move_to(10, 60); c.line_to(90, -70); traço(c, 14, mix(cor, CREME, 0.25))
    c.move_to(-45, -100); c.line_to(-10, -100); traço(c, 16, OURO)  # selim
    c.move_to(-30, -70); c.line_to(-28, -100); traço(c, 10)
    c.move_to(90, -70); c.line_to(100, -110); c.curve_to(130, -120, 140, -100, 130, -80); traço(c, 10)  # guiador
    c.arc(10, 60, 22, 0, 2 * math.pi); traço(c, 8, OURO)


def ic_camara(c, cor):
    rrect(c, -170, -80, 340, 210, 28); preencher(c, mix(cor, NAVY, 0.2)); traço(c)
    c.move_to(-70, -80); c.line_to(-45, -130); c.line_to(45, -130); c.line_to(70, -80); traço(c)
    for r, a in ((88, 0.0), (64, 0.0), (36, 0.0)):
        c.arc(0, 25, r, 0, 2 * math.pi); traço(c, 12 if r == 88 else 8)
    c.arc(0, 25, 36, 0, 2 * math.pi); preencher(c, mix(cor, OURO, 0.2), 0.6); c.new_path()
    c.arc(-12, 12, 10, 0, 2 * math.pi); c.set_source_rgba(1, 1, 1, 0.8); c.fill()
    rrect(c, 110, -60, 36, 22, 6); preencher(c, OURO); traço(c, 6, OURO)
    c.move_to(-150, -30); c.line_to(-110, -30); traço(c, 10)


def ic_giradiscos(c, cor):
    rrect(c, -180, -150, 360, 300, 26); preencher(c, mix(cor, NAVY, 0.3)); traço(c)
    c.arc(-30, 0, 120, 0, 2 * math.pi); preencher(c, NAVY); traço(c, 10)
    for r in (100, 80, 60):
        c.arc(-30, 0, r, 0, 2 * math.pi); traço(c, 3, mix(CREME, NAVY, 0.5))
    c.arc(-30, 0, 34, 0, 2 * math.pi); preencher(c, OURO); traço(c, 4, OURO)
    c.arc(-30, 0, 6, 0, 2 * math.pi); c.set_source_rgb(*NAVY); c.fill()
    c.arc(130, -100, 20, 0, 2 * math.pi); preencher(c, CREME); traço(c, 6)
    c.move_to(130, -100); c.line_to(130, 40); c.curve_to(130, 70, 100, 80, 60, 70); traço(c, 10)
    rrect(c, 40, 58, 30, 24, 4); preencher(c, OURO); traço(c, 4, OURO)
    c.arc(140, 120, 12, 0, 2 * math.pi); traço(c, 6)


def ic_azulejos(c, cor):
    azul = (0.10, 0.27, 0.60)
    for i in range(3):
        for j in range(3):
            x, y = -165 + i * 112, -165 + j * 112
            rrect(c, x, y, 106, 106, 8); c.set_source_rgb(0.97, 0.96, 0.92); c.fill()
            cx, cy = x + 53, y + 53
            c.set_source_rgb(*azul)
            for k in range(4):
                a = k * math.pi / 2 + math.pi / 4
                c.arc(cx + math.cos(a) * 26, cy + math.sin(a) * 26, 17, 0, 2 * math.pi); c.fill()
            c.arc(cx, cy, 12, 0, 2 * math.pi); c.set_source_rgb(*OURO); c.fill()
            for (px, py) in ((x, y), (x + 106, y), (x, y + 106), (x + 106, y + 106)):
                c.arc(px, py, 14, 0, 2 * math.pi); c.set_source_rgb(*azul); c.fill()
            rrect(c, x, y, 106, 106, 8); c.set_line_width(3); c.set_source_rgb(*mix(azul, CREME, 0.4)); c.stroke()


def ic_teclado(c, cor):
    rrect(c, -190, -100, 380, 200, 24); preencher(c, mix(cor, NAVY, 0.25)); traço(c)
    for fila in range(4):
        n = 12 - (1 if fila == 3 else 0)
        for k in range(n):
            x = -170 + k * 29 + (fila % 2) * 6
            y = -80 + fila * 34
            if fila == 3 and 3 <= k <= 7:
                continue
            rrect(c, x, y, 24, 26, 5)
            c.set_source_rgb(*(OURO if (fila, k) in ((0, 0), (1, 11), (2, 11)) else CREME)); c.fill()
    rrect(c, -82, 22, 140, 26, 6); c.set_source_rgb(*CREME); c.fill()
    rrect(c, -110, 64, 220, 22, 6); c.set_source_rgb(*mix(CREME, cor, 0.3)); c.fill()
    c.move_to(0, -100); c.curve_to(0, -150, 60, -150, 60, -190); traço(c, 10, OURO)


def ic_consola(c, cor):
    rrect(c, -120, -180, 240, 360, 34); preencher(c, mix(cor, CREME, 0.15), 0.9); traço(c)
    rrect(c, -90, -150, 180, 140, 12); preencher(c, NAVY); traço(c, 8)
    rrect(c, -70, -132, 140, 104, 6); c.set_source_rgb(0.55, 0.75, 0.45); c.fill()
    c.set_source_rgb(0.25, 0.45, 0.25)
    for (x, y, w, h) in ((-55, -60, 30, 20), (-15, -80, 30, 40), (25, -60, 30, 20)):
        c.rectangle(x, y, w, h); c.fill()
    c.move_to(-70, 70); c.line_to(-20, 70); traço(c, 20)
    c.move_to(-45, 45); c.line_to(-45, 95); traço(c, 20)
    for (x, y) in ((45, 80), (80, 55)):
        c.arc(x, y, 18, 0, 2 * math.pi); preencher(c, OURO); traço(c, 4, OURO)
    for x in (-30, 10):
        c.move_to(x, 135); c.line_to(x + 25, 135); traço(c, 8)


def ic_relogio(c, cor):
    c.move_to(0, -150); c.curve_to(-120, -230, 140, -250, 160, -150); traço(c, 6, OURO)  # corrente
    rrect(c, -22, -165, 44, 30, 8); preencher(c, mix(cor, CREME, 0.5)); traço(c, 8)
    c.arc(0, 20, 150, 0, 2 * math.pi); preencher(c, mix(cor, CREME, 0.35)); traço(c, 16)
    c.arc(0, 20, 120, 0, 2 * math.pi); preencher(c, (0.98, 0.96, 0.90)); c.new_path()
    for k in range(12):
        a = k * math.pi / 6
        r1 = 98 if k % 3 else 90
        c.move_to(math.cos(a) * r1, 20 + math.sin(a) * r1); c.line_to(math.cos(a) * 110, 20 + math.sin(a) * 110)
        traço(c, 6 if k % 3 == 0 else 3, NAVY)
    c.move_to(0, 20); c.line_to(0, -55); traço(c, 8, NAVY)
    c.move_to(0, 20); c.line_to(60, 55); traço(c, 6, NAVY)
    c.arc(0, 20, 9, 0, 2 * math.pi); c.set_source_rgb(*OURO); c.fill()


def ic_livros(c, cor):
    cores = [mix(cor, NAVY, 0.1), mix(cor, CREME, 0.2), mix(cor, NAVY, 0.4), (0.15, 0.30, 0.25), mix(cor, NAVY, 0.2), (0.20, 0.22, 0.40)]
    x = -180
    for i, (w, h) in enumerate(((50, 300), (60, 270), (45, 320), (55, 290), (50, 310), (58, 280))):
        rrect(c, x, 150 - h, w, h, 6); preencher(c, cores[i]); traço(c, 6)
        for yy in (150 - h + 30, 150 - 40):
            c.move_to(x + 8, yy); c.line_to(x + w - 8, yy); traço(c, 4, OURO)
        x += w + 6
    c.move_to(-200, 152); c.line_to(200, 152); traço(c, 14)


def ic_pintura(c, cor):
    rrect(c, -190, -150, 380, 270, 10); preencher(c, (0.45, 0.30, 0.15)); traço(c, 10)
    c.rectangle(-165, -125, 330, 220)
    g = cairo.LinearGradient(0, -125, 0, 95)
    g.add_color_stop_rgb(0, 0.98, 0.62, 0.25); g.add_color_stop_rgb(0.55, 0.95, 0.80, 0.55); g.add_color_stop_rgb(0.56, 0.15, 0.30, 0.55); g.add_color_stop_rgb(1, 0.10, 0.20, 0.40)
    c.set_source(g); c.fill()
    c.arc(80, -50, 30, 0, 2 * math.pi); c.set_source_rgba(1, 0.95, 0.7, 0.9); c.fill()
    c.move_to(-165, -20); c.curve_to(-60, -120, 60, -120, 165, -20); traço(c, 10, (0.25, 0.20, 0.20))  # ponte
    for k in range(9):
        x = -160 + k * 36
        h = 30 + (k * 37) % 45
        c.rectangle(x, 0 - h, 32, h + 1); c.set_source_rgb(*[(0.85, 0.45, 0.25), (0.95, 0.85, 0.55), (0.70, 0.30, 0.30)][k % 3]); c.fill()
    c.move_to(-150, 140); c.line_to(-110, 230); traço(c, 10)
    c.move_to(150, 140); c.line_to(110, 230); traço(c, 10)


def ic_rede(c, cor):
    nos = [(0, -130), (-140, 90), (140, 90)]
    for i in range(3):
        for j in range(i + 1, 3):
            c.move_to(*nos[i]); c.line_to(*nos[j]); traço(c, 8, mix(CREME, cor, 0.4))
    for k, (x, y) in enumerate(nos):
        c.arc(x, y, 62, 0, 2 * math.pi); preencher(c, OURO if k == 0 else mix(cor, CREME, 0.2)); traço(c, 12)
        for dy in (-16, 0, 16):
            c.move_to(x - 26, y + dy); c.line_to(x + 26, y + dy); traço(c, 6, NAVY)
    rrect(c, -50, 150, 100, 44, 10); preencher(c, CREME); traço(c, 6)
    for k in range(3):
        c.rectangle(-36 + k * 26, 160, 18, 24); c.set_source_rgb(*cor); c.fill()


def ic_noite(c, cor):
    c.arc(110, -120, 60, 0, 2 * math.pi); c.set_source_rgb(0.98, 0.93, 0.75); c.fill()
    c.arc(135, -140, 55, 0, 2 * math.pi); c.set_source_rgb(*mix(cor, NAVY, 0.3)); c.fill()
    for (x, y) in ((-150, -150), (-60, -170), (20, -110), (-120, -80)):
        c.arc(x, y, 5, 0, 2 * math.pi); c.set_source_rgb(*CREME); c.fill()
    xs = [(-200, 60), (-150, 20), (-95, 80), (-40, -10), (20, 50), (75, 10), (130, 70)]
    for i, (x, h) in enumerate(xs):
        c.rectangle(x, 40 - h, 55, 160 + h); c.set_source_rgb(*mix(cor, NAVY, 0.55)); c.fill()
        for yy in range(int(60 - h), 180, 28):
            for xx in (x + 10, x + 30):
                if (xx + yy) % 3:
                    c.rectangle(xx, yy, 12, 14); c.set_source_rgb(*OURO); c.fill()
    for k in range(4):
        c.move_to(-200, 180 + k * 8); c.curve_to(-60, 150 + k * 8, 60, 210 + k * 8, 200, 170 + k * 8)
        traço(c, 4, [(1, 0.3, 0.3), OURO, (1, 0.9, 0.6), (1, 0.5, 0.2)][k])


def ic_guitarra(c, cor):
    c.save(); c.rotate(-math.pi / 7)
    c.move_to(-14, -60); c.line_to(-14, -210); c.line_to(14, -210); c.line_to(14, -60); preencher(c, (0.35, 0.22, 0.12)); traço(c, 8)
    # leque das cravelhas (típico da guitarra portuguesa)
    c.move_to(0, -205)
    for k in range(7):
        a = -math.pi / 2 + (k - 3) * 0.16
        c.move_to(0, -215); c.line_to(math.cos(a) * 60, -215 + math.sin(a) * 60)
    traço(c, 6, OURO)
    c.arc(0, -270, 22, 0, 2 * math.pi); traço(c, 6, OURO)
    c.save(); c.translate(0, 60); c.scale(1.0, 1.08)
    c.arc(0, 0, 130, 0, 2 * math.pi); c.restore()
    preencher(c, mix(cor, CREME, 0.25)); traço(c, 14)
    c.arc(0, 30, 34, 0, 2 * math.pi); c.set_source_rgb(*NAVY); c.fill()
    c.arc(0, 30, 44, 0, 2 * math.pi); traço(c, 5, OURO)
    for dx in (-12, -4, 4, 12):
        c.move_to(dx, -205); c.line_to(dx, 150); traço(c, 2, CREME)
    rrect(c, -40, 140, 80, 16, 4); preencher(c, NAVY); traço(c, 4)
    c.restore()


def ic_documento(c, cor):
    c.move_to(-130, -190); c.line_to(70, -190); c.line_to(140, -120); c.line_to(140, 190); c.line_to(-130, 190); c.close_path()
    preencher(c, (0.98, 0.97, 0.93)); traço(c, 12)
    c.move_to(70, -190); c.line_to(70, -120); c.line_to(140, -120); traço(c, 10)
    for k, w in enumerate((200, 170, 210, 150, 190, 120)):
        c.move_to(-95, -110 + k * 40); c.line_to(-95 + w, -110 + k * 40); traço(c, 8, mix(cor, NAVY, 0.3))
    c.move_to(-95, -30); c.line_to(40, -30); traço(c, 10, (0.9, 0.3, 0.3))
    c.arc(90, 130, 58, 0, 2 * math.pi); preencher(c, OURO); traço(c, 8, OURO)
    c.move_to(62, 130); c.line_to(84, 152); c.line_to(122, 106); traço(c, 12, NAVY)


def ic_paleta(c, cor):
    c.move_to(0, -180); c.curve_to(170, -180, 220, -20, 150, 80); c.curve_to(110, 140, 40, 90, 20, 140)
    c.curve_to(0, 200, -140, 180, -180, 60); c.curve_to(-220, -80, -120, -180, 0, -180); c.close_path()
    preencher(c, CREME); traço(c, 10)
    c.arc(60, 70, 30, 0, 2 * math.pi); c.set_source_rgb(*mix(cor, NAVY, 0.2)); c.fill()
    for (x, y, col) in ((-90, -80, (0.90, 0.30, 0.45)), (0, -120, OURO), (90, -70, (0.20, 0.55, 0.80)), (-120, 40, (0.25, 0.65, 0.45)), (-50, 110, (0.55, 0.30, 0.75))):
        c.arc(x, y, 34, 0, 2 * math.pi); c.set_source_rgb(*col); c.fill()
    c.save(); c.translate(150, 120); c.rotate(math.pi / 4)
    rrect(c, -14, -170, 28, 170, 8); preencher(c, NAVY); traço(c, 6)
    c.move_to(-14, 0); c.line_to(0, 50); c.line_to(14, 0); c.close_path(); preencher(c, OURO); traço(c, 4, OURO)
    c.restore()


def ic_servidor(c, cor):
    for k in range(3):
        y = -150 + k * 105
        rrect(c, -170, y, 340, 85, 14); preencher(c, mix(cor, NAVY, 0.25)); traço(c, 10)
        for x in (-140, -110):
            c.arc(x, y + 42, 9, 0, 2 * math.pi); c.set_source_rgb(*((0.3, 0.9, 0.4) if x == -140 else OURO)); c.fill()
        for i in range(6):
            c.move_to(20 + i * 22, y + 22); c.line_to(20 + i * 22, y + 63); traço(c, 6, mix(CREME, cor, 0.3))
    c.move_to(0, 170); c.line_to(0, 210); traço(c, 10)
    c.arc(0, 220, 16, 0, 2 * math.pi); preencher(c, OURO); traço(c, 4, OURO)
    c.move_to(-120, 220); c.line_to(120, 220); traço(c, 8)
    rrect(c, 110, -215, 80, 100, 14); preencher(c, OURO); traço(c, 6, OURO)  # cadeado (backups cifrados)
    c.arc(150, -215, 26, math.pi, 0); traço(c, 10, OURO)
    c.arc(150, -170, 10, 0, 2 * math.pi); c.set_source_rgb(*NAVY); c.fill()


ICONES = {
    'espresso': ic_espresso, 'bicicleta': ic_bicicleta, 'camara': ic_camara, 'giradiscos': ic_giradiscos,
    'azulejos': ic_azulejos, 'teclado': ic_teclado, 'consola': ic_consola, 'relogio': ic_relogio,
    'eca': ic_livros, 'pintura': ic_pintura, 'sistemas-distribuidos': ic_rede, 'fotografia-noturna': ic_noite,
    'guitarra-portuguesa': ic_guitarra, 'revisao-relatorios': ic_documento, 'identidade-visual': ic_paleta,
    'homelab': ic_servidor,
}


def icone(c, l, cx, cy, escala, alpha=1.0):
    c.new_path()
    c.save()
    c.translate(cx, cy)
    c.scale(escala, escala)
    if alpha < 1:
        c.push_group()
        ICONES[l['slug']](c, l['cor'])
        c.pop_group_to_source()
        c.paint_with_alpha(alpha)
    else:
        ICONES[l['slug']](c, l['cor'])
    c.restore()


# ---------------------------------------------------------------- composições

def capa(c, l):
    fundo(c, l['cor'])
    pilula(c, l['cat'], 60, 50, OURO)
    pilula(c, 'Termina a 5 jan 2027', W - 60, 50, CREME, alinhar='right')
    icone(c, l, 500, 410, 1.0)
    linhas = quebrar(c, l['titulo'], 44, 860)[:3]
    y0 = 880 - (len(linhas) - 1) * 54 - 40
    c.rectangle(0, y0 - 70, W, H); c.set_source_rgba(*NAVY, 0.55); c.fill()
    for i, ln in enumerate(linhas):
        texto(c, ln, 70, y0 + i * 54, 44, CREME, True)
    marca(c)


def detalhes(c, l):
    fundo(c, l['cor'])
    icone(c, l, 820, 190, 0.45)
    texto(c, 'Detalhes', 70, 140, 64, CREME, True)
    texto(c, l['cat'] + (' · serviço' if l['tipo'] == 'service' else ''), 70, 195, 28, OURO, True)
    y = 330
    for nome, valor in l['atributos']:
        rrect(c, 60, y - 50, 880, 120, 18); c.set_source_rgba(1, 1, 1, 0.08); c.fill()
        texto(c, nome.upper(), 95, y - 8, 22, OURO, True)
        for i, ln in enumerate(quebrar(c, valor, 36, 800, negrito=True)[:2]):
            texto(c, ln, 95, y + 38 + i * 40, 36, CREME, True)
        y += 140
    marca(c)


def estado(c, l):
    fundo(c, l['cor'])
    icone(c, l, 560, 430, 1.7, alpha=0.13)
    texto(c, 'Estado e entrega', 70, 140, 60, CREME, True)
    pilula(c, CONDICAO[l['condicao']], 70, 200, OURO, tam=40)
    # localização
    c.save(); c.translate(105, 450)
    c.move_to(0, 40); c.curve_to(-40, -5, -36, -50, 0, -50); c.curve_to(36, -50, 40, -5, 0, 40); c.close_path()
    c.set_source_rgb(*OURO); c.fill()
    c.arc(0, -18, 12, 0, 2 * math.pi); c.set_source_rgb(*NAVY); c.fill(); c.restore()
    texto(c, l['local'], 160, 470, 52, CREME, True)
    texto(c, 'Entrega em mão ou envio a combinar', 70, 590, 34, CREME)
    texto(c, 'Pagamento seguro pela carteira NextBid', 70, 645, 34, CREME)
    texto(c, f'Licitação inicial: {l["preco"]} €', 70, 760, 44, OURO, True)
    marca(c)


def guardar(desenhar, l, caminho):
    s = cairo.ImageSurface(cairo.FORMAT_RGB24, W, H)
    c = cairo.Context(s)
    desenhar(c, l)
    png = caminho + '.png'
    s.write_to_png(png)
    Image.open(png).convert('RGB').save(caminho, 'JPEG', quality=88)
    os.remove(png)


def main(saida):
    os.makedirs(saida, exist_ok=True)
    for l in LEILOES:
        guardar(capa, l, os.path.join(saida, f'{l["slug"]}-1.jpg'))
        guardar(detalhes, l, os.path.join(saida, f'{l["slug"]}-2.jpg'))
        if l['tipo'] == 'product':
            guardar(estado, l, os.path.join(saida, f'{l["slug"]}-3.jpg'))


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'demo')
