# MA INTI PACHALLU 5-second launch intro

## What was built
An in-app animation (`app/newBrandIntro.tsx`, timeline in `services/newBrandIntroTimeline.ts`) that plays at launch for exactly 5000 ms on one clock, then goes straight to `/auth/login` (or to the signed-in dashboard if a session is restored). It replaces the old 25 s screen as the startup route; that screen's file is kept.
It is composed from the five supplied reference pictures (stored in `assets/newbrand/intro/`, committed as normal files, not LFS) and the app's original logo file, which is never redrawn or retyped.

| Time | Scene |
|---|---|
| 0-1 s | Mascot in the kitchen, camera pushes in, lid raises (cross-dissolve to the lid-open picture) |
| 1-2 s | Pickle reveal |
| 2-3 s | Thumbs-up with a small pop |
| 3-4 s | Emerald and gold background, original logo scales in, gold sparkles |
| 4-5 s | Golden flash into the brand poster (mascot, logo, "AUTHENTIC TASTE. HOMEMADE LOVE."), fade into login |

## Honest limits
- This is not a rendered Pixar-style video. Movement is camera motion, cross-dissolves and overlays on the supplied still pictures; the mascot's lid and hands are not separately animated.
- No audio: no audio package is installed and no flute/chime recordings exist in the project. Nothing was synthesised or faked.
- The 5 s clock starts when the artwork is loaded (at most 1.6 s wait), so the screen never shows an empty frame.
- Checked in a web build (Chromium, 430x932): it reached login after the 5 s run with no page errors, and a unit test confirms every moment of the timeline is covered by artwork. Not tested on a phone.
