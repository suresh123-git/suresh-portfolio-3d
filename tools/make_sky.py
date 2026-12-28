#!/usr/bin/env python3
"""Makes the page's sky files in site/public/sky from the Poly Haven HDRIs (tools/fetch_polyhaven.py):
  day.hdr, evening.hdr   small panoramas that light the scene and show in glass and metal. The sun itself is
                         held down (the page has its own sun), and the evening one gets the warm lights of a
                         city along its horizon, so windows and the train have something to reflect.
  clouds.webp            a grey map of how much brighter or darker the photographed sky is than its own
                         smooth gradient; the page lays it over the sky's colours.
Needs numpy and Pillow, and bpy to read the .hdr files."""
import os

import bpy
import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
OUT = os.path.join(ROOT, 'site', 'public', 'sky')
W, H = 256, 128


def load(name):
    img = bpy.data.images.load(os.path.join(ROOT, 'assets', 'hdri', f'{name}_1k.hdr'))
    w, h = img.size
    a = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(a)
    return a.reshape(h, w, 4)[::-1, :, :3]  # top row first


def shrink(a):
    f = a.shape[1] // W
    return a.reshape(H, f, W, f, 3).mean((1, 3))


def write_hdr(path, a):
    m = a.max(-1)
    e = np.where(m > 1e-9, np.ceil(np.log2(np.maximum(m, 1e-9))), -128)
    k = np.ldexp(1.0, (8 - e).astype(int))[..., None]
    px = np.concatenate([np.clip(a * k, 0, 255), (e + 128)[..., None]], -1).astype(np.uint8)
    out = bytearray(b'#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n' + f'-Y {H} +X {W}\n'.encode())
    for row in px:  # new-style run-length encoding, one channel after another
        out += bytes([2, 2, W >> 8, W & 255])
        for c in range(4):
            v, i = row[:, c], 0
            while i < W:
                run = 1
                while i + run < W and run < 127 and v[i + run] == v[i]:
                    run += 1
                if run > 3:
                    out += bytes([128 + run, v[i]])
                    i += run
                    continue
                j = i
                while j < W and j - i < 128 and not (j + 3 < W and v[j] == v[j + 1] == v[j + 2] == v[j + 3]):
                    j += 1
                out += bytes([j - i]) + v[i:j].tobytes()
                i = j
    open(path, 'wb').write(out)
    print(os.path.basename(path), len(out) // 1024, 'KB')


os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(4)
day = shrink(load('qwantani_late_afternoon_puresky'))
day = np.minimum(day / np.median(day[:H // 2].mean(-1)) * 0.55, 3.0)
ground = np.array([0.20, 0.18, 0.155])
day[H // 2 + 2:] = ground
write_hdr(os.path.join(OUT, 'day.hdr'), day)

eve = shrink(load('evening_road_01_puresky'))
eve = np.minimum(eve / np.median(eve[:H // 2].mean(-1)) * 0.42, 2.5)
eve[H // 2 + 2:] = np.array([0.035, 0.036, 0.045])
for _ in range(520):  # lit windows and street lights round the horizon
    x, y = rng.integers(0, W), int(H / 2 - abs(rng.normal(0, 5)) + 2)
    warm = np.array([1.0, 0.72, 0.4]) if rng.random() < 0.75 else np.array([0.75, 0.88, 1.0])
    eve[y, x] += warm * rng.uniform(0.6, 5)
write_hdr(os.path.join(OUT, 'evening.hdr'), eve)

sky = load('evening_road_01_puresky')[:256]                 # from straight up down to the horizon
lum = np.log(np.maximum(sky @ np.array([0.2126, 0.7152, 0.0722]), 1e-6))
f = np.fft.rfft2(np.concatenate([lum, lum[::-1]]))          # its own smooth gradient, wrapping round
ky, kx = np.meshgrid(np.fft.fftfreq(512) * 512, np.fft.rfftfreq(1024) * 1024, indexing='ij')
smooth = np.fft.irfft2(f * np.exp(-(kx ** 2 / 18 + ky ** 2 / 18)), (512, 1024))[:256]
d = lum - smooth
d = d / np.percentile(np.abs(d), 99)
Image.fromarray(np.clip(127.5 + 127.5 * d, 0, 255).astype(np.uint8)).save(os.path.join(OUT, 'clouds.webp'), quality=70)
print('clouds.webp', os.path.getsize(os.path.join(OUT, 'clouds.webp')) // 1024, 'KB')
