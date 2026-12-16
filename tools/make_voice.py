"""Records the station announcements in site/public/voice with Kokoro, an open text-to-speech model.

  pip install kokoro-onnx soundfile        (and ffmpeg on the PATH)
  # model files: https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0
  python tools/make_voice.py path/to/kokoro-v1.0.int8.onnx path/to/voices-v1.0.bin

The voice is a blend of af_heart and af_nicole, slowed, a touch lower, warmed (more body, softer highs
and "s" sounds) with a soft station-hall echo.
"""
import numpy as np, soundfile as sf, subprocess, os, sys, tempfile
from kokoro_onnx import Kokoro
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'site', 'public', 'voice')
k = Kokoro(sys.argv[1], sys.argv[2])
TMP = tempfile.mkdtemp()
SR = 24000
voice = 0.6 * k.get_voice_style('af_heart') + 0.4 * k.get_voice_style('af_nicole')  # "D · Softest"
# how each name is said (the AI Lab reads as letters)
STOPS = [('entrance', 'the Entrance', 'Entrance'), ('akrivia', 'Akrivia', 'Akrivia'), ('coforge', 'Coforge', 'Coforge'),
         ('ailab', 'the A.I. Lab', 'A.I. Lab'), ('moonlight', 'Moonlight', 'Moonlight'), ('stack', 'the Stack', 'the Stack'),
         ('reviews', 'Reviews', 'Reviews'), ('checkout', 'Checkout', 'Checkout')]
r = 2 ** (-1 / 12)
CHAIN = (f'asetrate={SR*r:.0f},aresample={SR},atempo={1/r:.4f},deesser=i=0.6,bass=g=3.5:f=200:w=0.8,treble=g=-5:f=3800,'
         'lowpass=f=7000,aecho=0.85:0.7:55|120|210:0.22|0.14|0.08,acompressor=threshold=0.25:ratio=2:attack=20:release=250,'
         'loudnorm=I=-18:TP=-2,silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-55dB,areverse')
os.makedirs(OUT, exist_ok=True)
for sid, here, nxt in STOPS:
    for kind, text in [('here', f'This is {here}.'), ('next', f'Next station: {nxt}.')]:
        a, _ = k.create(text, voice=voice, speed=0.8, lang='en-us')
        x = np.concatenate([np.zeros(int(SR * 0.1)), a, np.zeros(int(SR * 0.4))])
        raw = f'{TMP}/{sid}.wav'; sf.write(raw, x / np.abs(x).max() * 0.8, SR)
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', raw, '-af', CHAIN, '-ac', '1', '-ar', '24000',
                        '-c:a', 'libmp3lame', '-b:a', '48k', f'{OUT}/{sid}-{kind}.mp3'], check=True)
        os.remove(raw)
print('done')
