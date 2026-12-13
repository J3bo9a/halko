"""Halko brand assets: scan-frame corners + check mark. Pure shapes, no fonts."""
import cairosvg, os
OUT = '/home/claude/brand/out/'
os.makedirs(OUT, exist_ok=True)

TEAL, DEEP, YELLOW, WHITE = '#0f3d3a', '#0a2b29', '#ffd84a', '#ffffff'

def mark(size=1024, scale=1.0, bg=True, corners=YELLOW, check=WHITE, radius=0.225):
    """The Halko mark on a size×size canvas. scale shrinks the drawing toward the centre (for adaptive icons)."""
    s = size
    c = s / 2
    def T(v):  # scale a coordinate (0..1024 design space) about the centre
        return c + (v * s / 1024 - c) * scale
    w = 78 * s / 1024 * scale  # stroke width
    L, R, Tp, B, arm = 250, 774, 250, 774, 150
    corners_d = ' '.join([
        f'M{T(L)},{T(Tp+arm)} V{T(Tp+28)} Q{T(L)},{T(Tp)} {T(L+28)},{T(Tp)} H{T(L+arm)}',
        f'M{T(R-arm)},{T(Tp)} H{T(R-28)} Q{T(R)},{T(Tp)} {T(R)},{T(Tp+28)} V{T(Tp+arm)}',
        f'M{T(R)},{T(B-arm)} V{T(B-28)} Q{T(R)},{T(B)} {T(R-28)},{T(B)} H{T(R-arm)}',
        f'M{T(L+arm)},{T(B)} H{T(L+28)} Q{T(L)},{T(B)} {T(L)},{T(B-28)} V{T(B-arm)}',
    ])
    check_d = f'M{T(372)},{T(530)} L{T(470)},{T(626)} L{T(660)},{T(410)}'
    bgrect = f'<rect width="{s}" height="{s}" rx="{s*radius}" fill="{TEAL}"/>' if bg == 'rounded' else (f'<rect width="{s}" height="{s}" fill="{TEAL}"/>' if bg else '')
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{s}" height="{s}" viewBox="0 0 {s} {s}">
{bgrect}
<path d="{corners_d}" fill="none" stroke="{corners}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/>
<path d="{check_d}" fill="none" stroke="{check}" stroke-width="{w*1.15}" stroke-linecap="round" stroke-linejoin="round"/>
</svg>'''

def png(svg, name, size=None):
    cairosvg.svg2png(bytestring=svg.encode(), write_to=OUT + name, output_width=size, output_height=size)
    open(OUT + name.replace('.png', '.svg'), 'w').write(svg)

png(mark(1024, bg=True), 'icon.png')                                     # iOS icon: full-bleed square (iOS rounds it)
png(mark(1024, scale=0.62, bg=False), 'android-icon-foreground.png')     # adaptive foreground inside the safe zone
png(f'<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><rect width="1024" height="1024" fill="{TEAL}"/></svg>', 'android-icon-background.png')
png(mark(1024, scale=0.62, bg=False, corners='#000', check='#000'), 'android-icon-monochrome.png')
png(mark(1024, bg=False), 'splash-icon.png')                             # splash: mark on teal background (set in app.json)
png(mark(196, bg='rounded'), 'favicon.png')
png(mark(512, bg='rounded'), 'logo-rounded.png')
print('ok')
