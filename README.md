# Etude

Offline-first music training for **singing, electric guitar, theory, ear training, rhythm and songwriting**.
Expo / React Native (iOS + Android), TypeScript, native low-latency audio, local SQLite. No accounts, no cloud.

## Run it

```bash
npm install
npx expo run:ios        # or: npx expo run:android   (needs Xcode / Android Studio)
npx expo start --dev-client
npx expo start --web    # browser preview (Web Audio + localStorage; not the shipping target)
```

Native audio (`react-native-audio-api`) is a native module, so the app needs a **development build**, not Expo Go.

## Test it

```bash
npm run typecheck                      # tsc --noEmit
npm test                               # 377 unit tests (stage 1 + audio engine, DSP, tools)
npx expo export --platform web && npm run e2e                  # 42 stage-1 browser checks
NODE_PATH=/opt/node-tools/node_modules node tests/e2e/tools.mjs  # stage-2 tools smoke checks
```

The e2e runs enable a test seam (`window.__ETUDE_TEST__`) that swaps `getUserMedia` for a real-time synthetic mic
(`window.__etude_mic.tone/glide/pluck`). The real MicPipeline, pitch/onset/chord analysis and scoring run on that audio.

## Stage 2: audio engine and tools (Tools tab)

Tuner · metronome (meters, subdivisions, accents, tap tempo) · drum machine · backing tracks (10 styles, any key/tempo) ·
chord library (generated voicings with diagrams and audio) · scale library (interactive fretboard) · virtual piano ·
vocal warm-up generator · vocal range detector · recording studio (record over a backing track, save, compare takes) ·
sheet music and tab (8 original pieces and a scale generator, tap-to-hear, playback).

Reliability rules: unclear, quiet or unstable audio yields no note, no cents and no points. The tuner shows "unsure";
a pitch exercise where at least half the steps could not be heard is marked inconclusive, scores nothing, saves nothing, and can be retried.

## Tested vs not tested

Tested (automated): pitch accuracy (plucked strings MIDI 40–81 within 2¢, sung vowels within 3¢, vibrato, glides,
noise/hum/room), silence and noise never yield a pitch, chord recognition (14 chords, noisy cases, abstains on single notes and fifths),
tuner per-string detection, sequencer timing, recording/WAV/storage round trip, take comparison, range logic,
notation layout, voicing search, and every tool screen rendering in Chromium.

Not tested: native iOS/Android builds and real hardware microphones (no Xcode/Android SDK here); the synthetic mic is a
software signal, not a room. Backing + recording together relies on headphones; echo cancellation is off on purpose.
Not done: real-microphone (fake-device WAV) tests, and rendering the synthesised audio offline to verify its own pitch.
Web recordings live in memory only; native saves takes in SQLite.

## Documentation

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
