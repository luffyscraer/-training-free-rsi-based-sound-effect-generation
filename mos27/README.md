# 27-clip listening study

Open `index.html` through an HTTP server or GitHub Pages. No build step or external dependencies.

The Pages workflow restores the original audio from the organizer's existing public listening-study server, verifies each file against `audio_manifest.json`, and caches the verified files. All audio is then served from the same GitHub Pages origin as the page. Ratings do not contact the source server. For a fresh checkout, run `python3 tools/prepare_mos27_audio.py` from the repository root before local preview. Audio restoration requires network access on a cache miss.

The slide-style interface uses the existing 27 blind IDs, ordering, audio files, and five-column rating layout. This is 3 passages with 9 audio versions each. The private method-to-ID mapping is intentionally excluded.

Participants can rate before, during, or after playback; they rate each dimension with an integer from 0 to 5, and download their own Excel file for return to the organizer. Progress is stored in this browser only. No scores are uploaded to GitHub or a collection server. All five dimensions require a numeric score. Zero is a valid score; unanswered ratings remain blank. Legacy nonnumeric answers are treated as unanswered and need to be rated again; existing numeric scores are preserved.

Full playback is not required to rate a clip. Playback coverage is recorded only as listening progress and never locks ratings or forces seeking. Previous ratings can be revisited. The progress panel and keyboard arrows support slide navigation. Export is also available for a partial session.

Layout inspiration: https://beria-moon.github.io/RAMP/ (embedded media and per-item navigation). Implementation reuses this project's existing listening-study application; RAMP code and media are not copied.

The fifth dimension rates whether the narration reads the displayed passage faithfully, including added, omitted, substituted, or repeated words. It has its own browser key and Excel column heading. Returning listeners retain their first four ratings and can score narration fidelity separately from earlier timing or volume-balance ratings.
