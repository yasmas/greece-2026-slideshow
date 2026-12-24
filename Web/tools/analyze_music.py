#!/usr/bin/env python3
"""Loudness, tempo, beat strength and brightness of each song in Source/music.

    .venv/bin/python Web/tools/analyze_music.py [name ...]
Writes Source/music/<name>.beats.json (beat times) and prints a profile, so
sections and beat-matched cuts can be chosen from measurements.
"""
import json, subprocess, sys
from pathlib import Path
import numpy as np
D = Path(__file__).resolve().parents[2] / "Source/music"
SR, HOP, N = 22050, 512, 2048

def load(p):
    b = subprocess.run(["ffmpeg","-v","error","-i",str(p),"-ac","1","-ar",str(SR),"-f","f32le","-"],capture_output=True,check=True).stdout
    return np.frombuffer(b, np.float32)

def onset(x):
    f = np.lib.stride_tricks.sliding_window_view(x, N)[::HOP] * np.hanning(N)
    S = np.log1p(100*np.abs(np.fft.rfft(f, axis=1)))
    d = np.maximum(0, np.diff(S, axis=0)).mean(1)
    k = np.ones(43)/43
    return np.maximum(0, d - np.convolve(d, k, "same")), S

def beats(o):
    fps = SR/HOP
    ac = np.correlate(o, o, "full")[len(o)-1:]
    lags = np.arange(int(fps*60/200), int(fps*60/55))
    bpm = 60*fps/lags
    score = ac[lags]*np.exp(-0.5*(np.log2(bpm/110)/0.7)**2)
    period = lags[score.argmax()]
    c = o/(o.std()+1e-9); best = c.copy(); prev = -np.ones(len(o), int)
    for t in range(period*2, len(o)):
        r = np.arange(t-2*period, t-period//2)
        s = best[r] - 100*np.log((t-r)/period)**2
        i = s.argmax()
        best[t] = c[t]+s[i]; prev[t] = r[i]
    t = len(o)-period + best[-period:].argmax(); out = []
    while t >= 0: out.append(t); t = prev[t]
    return 60*fps/period, [round((i+1)*HOP/SR+N/2/SR, 3) for i in out[::-1]]

for p in sorted(D.glob("*.mp3")):
    if sys.argv[1:] and p.stem not in sys.argv[1:]: continue
    x = load(p); o, S = onset(x); bpm, b = beats(o)
    (D/f"{p.stem}.beats.json").write_text(json.dumps(b))
    print(f"\n{p.stem}: {len(x)/SR:.0f}s  ~{bpm:.0f} bpm")
    w = 5*SR; fps = SR/HOP
    row = []
    for i in range(0, len(x)//w):
        db = 20*np.log10(np.sqrt((x[i*w:(i+1)*w]**2).mean())+1e-6)
        a, z = int(i*5*fps), int((i+1)*5*fps)
        row.append(f"{i*5//60}:{i*5%60:02d} {db:5.1f} {o[a:z].mean()*100:4.1f}")
    for i in range(0, len(row), 6): print("  " + " | ".join(row[i:i+6]))
