# Architecture

## Stack and why
- **Expo SDK 58 / React Native / TypeScript + expo-router** – one codebase for iOS and Android, file-based navigation in `src/app`.
- **react-native-audio-api** – native, Web-Audio-compatible engine: scheduled playback with sample-accurate timing and
  a native microphone callback. Chosen for low-latency audio without writing a bespoke native module.
- **expo-sqlite** – local database. **react-native-svg** – all musical visualisations are custom SVG.
- Pure-TypeScript core (theory, DSP, scoring, planning) so it is unit-tested in Node and shared by native and web.

## Layers (`src/`)
| Folder | Role |
|---|---|
| `music/` | Theory with correct note spelling, scales, chords, key signatures, guitar fretting, lyric heuristics |
| `dsp/` | YIN pitch, onset detector, FFT chroma chord matching, `MicPipeline` (ring buffer → frames), scoring analyzers |
| `audio/` | `Engine` interface; `engine.ts` (native) / `engine.web.ts` (browser); synth voices |
| `exercises/` | 152 exercises, seeded generators, 8 session types, placement assessments, `library.ts` |
| `engine/` | Mastery, streak, placement→level promotion, daily plan, tap timeline |
| `db/` | `Repo` interface; `SqlRepo` (expo-sqlite, `user_version` migrations), `MemoryRepo` (web) |
| `runners/` | One runner per session type (quiz, build, pitch, tap, breath, range, compose) + Exercise/Assessment flows |
| `ui/` | Theme, typography, kit, SVG visualisations (Piano, Fretboard, ChordBox, CircleOfFifths, PitchTrace, …) |
| `state/` | `AppProvider`: settings, attempts, stats, plan |

## Key behaviours
- **Per-discipline levels.** Each discipline has its own 3-stage placement (stops early on a weak stage) or a self-assessment; levels are promoted later from results (5 scores ≥ 80 across ≥ 3 exercises).
- **Personalised vs free practice.** The daily plan weights user priorities by weakness and staleness, respects minutes and quiet mode (no mic exercises); free practice exposes everything.
- **Microphone latency.** Tap/pick scoring aligns detected onsets to the expected grid and reports the removed delay.
- **Data.** attempts, assessments, plans, songs, settings and a reserved `recordings` table; export and erase-all in Settings.

## Stage 2: audio engine
- `src/dsp/`: `pipeline` (circular buffer, adaptive noise gate, two-stage YIN, clarity threshold, confidence/state per frame), `tracker` (median smoothing, octave-jump rejection), `reliability` (`assessWindow`), `polyphonic` (FFT peaks + harmonic sieve, chord recogniser that abstains), `tuner`, `range`, `tempo`, `offline` (analyse/compare recorded PCM).
- `src/audio/`: `Engine` interface with `BaseEngine`, native (react-native-audio-api) and web implementations; one audio clock for playback, scheduling and recording so a backing track and a recording share a timeline; `sequencer` (25 ms timer, 150 ms look-ahead, bar-sized chunks); `synth` voices; `recorder` and `wav`.
- `src/music/`: metronome, drums, backing, voicings, fretboard, warm-up, notation (spelling, tab assignment, layout), scores.
- `src/app/tools/` screens, `src/tools/` shared UI and the SVG `ScoreView`; takes are stored in a `takes` table (migration v3).

## Known limits
- Native iOS/Android binaries were not built (no Xcode/Android SDK); verification was unit tests plus the web build in Chromium.
- All detection was validated on synthetic signals and the browser synthetic mic, not on hardware mics or in real rooms. DSP runs on the JS thread.
- Polyphonic chord recognition is deliberately conservative: it returns nothing rather than guess.
- Web takes are not persisted. No latency-calibration screen beyond the existing mic offset setting.
