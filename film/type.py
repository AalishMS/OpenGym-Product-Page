"""Bakes the film's lettering: every line it says, as outlines, at steps of load.

The page sets type by weight: a hairline for an empty bar, as black and wide as
Archivo goes for a full one (src/stage/plates.ts). The film does the same with
real outlines, so a word can take its load while the camera flies past it.

    npm run type     writes work/type.json
"""
import json
import pathlib
import sys

import uharfbuzz as hb
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

HERE = pathlib.Path(__file__).parent
MANROPE = HERE.parent / 'public/fonts/manrope-latin.woff2'
ARCHIVO = HERE.parent / 'node_modules/@fontsource-variable/archivo/files/archivo-latin-standard-normal.woff2'
STEPS = 13

TIMELINE = json.loads((HERE / 'words.json').read_text())


def outline(glyphs, name):
    """A glyph as flat quadratic contours: [x, y, on-curve?] in font units."""
    pen = DecomposingRecordingPen(glyphs)
    glyphs[name].draw(pen)
    contours, current = [], []
    for op, args in pen.value:
        if op == 'moveTo':
            current = [['M', *args[0]]]
        elif op == 'lineTo':
            current.append(['L', *args[0]])
        elif op == 'qCurveTo':
            points = list(args)
            if points[-1] is None:  # a contour with no on-curve point
                points = points[:-1]
                start = [(points[-1][0] + points[0][0]) / 2, (points[-1][1] + points[0][1]) / 2]
                current = [['M', *start]]
                points.append(start)
            for i, control in enumerate(points[:-1]):
                after = points[i + 1]
                end = after if i == len(points) - 2 else [(control[0] + after[0]) / 2, (control[1] + after[1]) / 2]
                current.append(['Q', *control, *end])
        elif op == 'closePath':
            contours.append(current)
    return contours


def main():
    lines = sorted(set(TIMELINE['lines']))
    out = {'steps': STEPS, 'glyphs': {}, 'lines': {}, 'cap': 0}
    for step in range(STEPS):
        load = step / (STEPS - 1)
        font = TTFont(ARCHIVO)
        # Overlaps stay and points are kept, so every step has the same outline to move between.
        instantiateVariableFont(font, {'wght': 100 + 800 * load, 'wdth': 88 + 37 * load}, inplace=True)
        font.flavor = None
        path = pathlib.Path('/tmp') / f'opengym-type-{step}.ttf'
        font.save(path)
        data = path.read_bytes()
        path.unlink()
        shaper = hb.Font(hb.Face(data))
        glyphs = font.getGlyphSet()
        order = font.getGlyphOrder()
        out['cap'] = font['OS/2'].sCapHeight
        for line in lines:
            buffer = hb.Buffer()
            buffer.add_str(line)
            buffer.guess_segment_properties()
            hb.shape(shaper, buffer, {'kern': True, 'liga': False, 'tnum': line in TIMELINE['tabular']})
            x, placed = 0, []
            for info, position in zip(buffer.glyph_infos, buffer.glyph_positions):
                name = order[info.codepoint]
                placed.append([name, x + position.x_offset])
                x += position.x_advance
                steps = out['glyphs'].setdefault(name, [])
                if len(steps) == step:
                    steps.append(outline(glyphs, name))
            entry = out['lines'].setdefault(line, {'glyphs': [g for g, _ in placed], 'x': [], 'width': []})
            entry['x'].append([at for _, at in placed])
            entry['width'].append(x)
    # The wordmark and the small print are set in the app's own typeface, at one weight each.
    for line, weight in TIMELINE['manrope'].items():
        font = TTFont(MANROPE)
        instantiateVariableFont(font, {'wght': weight}, inplace=True)
        font.flavor = None
        path = pathlib.Path('/tmp/opengym-type.ttf')
        font.save(path)
        shaper = hb.Font(hb.Face(path.read_bytes()))
        path.unlink()
        glyphs, order = font.getGlyphSet(), font.getGlyphOrder()
        scale = 1000 / font['head'].unitsPerEm
        buffer = hb.Buffer()
        buffer.add_str(line)
        buffer.guess_segment_properties()
        hb.shape(shaper, buffer, {'kern': True, 'liga': False})
        x, placed = 0, []
        for info, position in zip(buffer.glyph_infos, buffer.glyph_positions):
            name = f'm{weight}:{order[info.codepoint]}'
            placed.append([name, (x + position.x_offset) * scale])
            x += position.x_advance
            if name not in out['glyphs']:
                shape = outline(glyphs, order[info.codepoint])
                out['glyphs'][name] = [[[[c[0], *(v * scale for v in c[1:])] for c in contour] for contour in shape]] * STEPS
        out['lines'][f'manrope:{line}'] = {
            'glyphs': [g for g, _ in placed], 'x': [[at for _, at in placed]] * STEPS, 'width': [x * scale] * STEPS,
        }
    for name, steps in out['glyphs'].items():
        shapes = {json.dumps([[c[0] for c in contour] for contour in s]) for s in steps}
        if len(shapes) != 1 or len(steps) != STEPS:
            sys.exit(f'{name} changes shape between steps')
    (HERE / 'work').mkdir(exist_ok=True)
    (HERE / 'work/type.json').write_text(json.dumps(out, separators=(',', ':')))
    print(len(out['glyphs']), 'glyphs,', len(lines), 'lines')


main()
