#!/usr/bin/env python3
"""Runs the render notebook's own code on a plain Linux machine (GitHub Actions), so a clay made there is the same as one made in Colab.

It reads docs/templates/render-shots.ipynb: the settings cell (A) for the defaults, then your SHOTS text on top of them, then the render
cell (B) with its Google Drive and Colab parts replaced by local folders. Nothing in the notebook is copied here, so an updated notebook
is picked up as it is.

    python3 scripts/clay_render.py --shots shots.txt --out out --blender /opt/blender-4.2.0-linux-x64 --work /tmp/clay [--engine WORKBENCH] [--fast true] [--fps 24]
"""
import argparse
import json
import os
import sys
import types

NOTEBOOK = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'docs', 'templates', 'render-shots.ipynb')


def cell_with(nb, marker):
    for c in nb['cells']:
        src = ''.join(c['source'])
        if c['cell_type'] == 'code' and marker in src:
            return src
    raise SystemExit(f'The notebook has no cell containing {marker!r}.')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--shots', required=True, help='a file holding the SHOTS = [...] block')
    ap.add_argument('--out', required=True)
    ap.add_argument('--blender', required=True, help='the folder that holds the blender program')
    ap.add_argument('--work', required=True)
    ap.add_argument('--engine', default='WORKBENCH')
    ap.add_argument('--fast', default='true')
    ap.add_argument('--fps', type=int, default=24)
    args = ap.parse_args()

    nb = json.load(open(NOTEBOOK))
    cell_a = cell_with(nb, 'SHOTS = [')
    cell_b = cell_with(nb, 'BLENDER_SCRIPT = ')
    shots_text = open(args.shots).read()
    if 'SHOTS' not in shots_text:
        raise SystemExit('The shots file must hold a SHOTS = [...] block.')

    os.makedirs(args.work, exist_ok=True)
    os.makedirs(args.out, exist_ok=True)
    ns = {'__name__': '__clay__'}
    exec(compile(cell_a, 'cell A', 'exec'), ns)  # the notebook's defaults, including STANDARD_OBJECTS
    exec(compile(shots_text, 'shots', 'exec'), ns)  # your SHOTS on top
    ns.update(BATCH='run', PREVIEW=False, CHECK_FRAMES=[], SKIP_EXISTING=False, ENGINE=args.engine.upper(), FAST=args.fast.lower() == 'true', FPS=args.fps)

    # Stand-ins for the Colab and Drive parts of cell B.
    drive = types.SimpleNamespace(mount=lambda *a, **k: None)
    google, colab = types.ModuleType('google'), types.ModuleType('google.colab')
    colab.drive = drive
    ipy, ipy_display = types.ModuleType('IPython'), types.ModuleType('IPython.display')
    ipy_display.Image = lambda *a, **k: None
    ipy_display.display = lambda *a, **k: None
    sys.modules.update({'google': google, 'google.colab': colab, 'IPython': ipy, 'IPython.display': ipy_display})

    root = os.path.join(args.work, 'drive')
    src = cell_b.replace('/content/drive/MyDrive/BlenderRenders', root)
    src = src.replace("blender_dir = '/content/blender-4.2.0-linux-x64'", f"blender_dir = {args.blender!r}")
    src = src.replace('/content/', args.work.rstrip('/') + '/')
    # Put the videos straight in --out instead of <root>/shots/<BATCH>.
    src = src.replace("OUT_DIR = os.path.join(ROOT, 'shots', BATCH)", f"OUT_DIR = {args.out!r}")
    exec(compile(src, 'cell B', 'exec'), ns)


if __name__ == '__main__':
    main()
