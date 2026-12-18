"""產生起跑倒數音效（原創合成，無第三方取樣）。

用法：python3 tools/gen_countdown_sfx.py
輸出到 public/assets/music/driftfizz-sfx/：
- countdown_beep.wav  倒數 3、2、1 的短鈴（E5）
- countdown_go_beep.wav  GO 的長鈴（E6，高一個八度）
2026-12-18 第二版（使用者：再柔和一點）：去掉方波諧波，改為正弦加微量
二次泛音、較慢起音與鈴聲式衰減，音高降一個全音以上。
44.1 kHz、16-bit、mono。
"""
import os
import wave

import numpy as np

RATE = 44100
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'assets', 'music', 'driftfizz-sfx')


def voice(hz: float, seconds: float, attack=0.018, decay=5.0, release=0.06, sweep=0.0):
    t = np.arange(int(RATE * seconds)) / RATE
    # 頻率在尾段微微上揚（sweep 為最終倍率 - 1）
    f = hz * (1 + sweep * np.clip((t - seconds * 0.5) / (seconds * 0.5), 0, 1) ** 2)
    phase = 2 * np.pi * np.cumsum(f) / RATE
    # 正弦為主，微量二次泛音帶一點鈴聲光澤；微失諧聲部讓聲音圓潤
    tone = np.sin(phase) + 0.12 * np.sin(2 * phase) + 0.3 * np.sin(phase * 1.003)
    env = np.exp(-t * decay)
    a = int(RATE * attack)
    r = int(RATE * release)
    env[:a] *= np.sin(np.linspace(0, np.pi / 2, a)) ** 2
    env[-r:] *= np.linspace(1, 0, r) ** 2
    return tone * env


def write(name: str, data: np.ndarray, peak=0.72):
    data = data / np.max(np.abs(data)) * peak
    pcm = (data * 32767).astype('<i2')
    with wave.open(os.path.join(OUT, name), 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(pcm.tobytes())


write('countdown_beep.wav', voice(659.25, 0.45, decay=6.5), peak=0.6)
write('countdown_go_beep.wav', voice(1318.5, 0.9, decay=3.2, release=0.25, sweep=0.03), peak=0.6)
