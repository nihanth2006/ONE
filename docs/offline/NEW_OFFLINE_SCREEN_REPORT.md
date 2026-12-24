# No Internet Connection screen: implementation and test report

## What it does
Whenever the device loses internet anywhere in the app, a full-screen overlay appears: crying pickle jar, "OOPS! NO INTERNET CONNECTION", the friendly message and a TRY AGAIN button. It sits **on top of** the running app (nothing is unmounted or navigated), so the current screen and any typed input are exactly as the user left them. It disappears by itself when internet returns.

## Design decisions
- **Detection:** `@react-native-community/netinfo` (added to `package.json`, ^12.1.3) + a real round-trip check to the Supabase health URL. Wi-Fi without internet counts as offline. `null`/unknown flags never change the screen.
- **No flicker:** offline must last 1.5 s before the screen shows (Wi-Fi to mobile hand-over); coming back is applied at once, but only after a real request succeeds.
- **TRY AGAIN:** refreshes the network state, verifies with a real request, shows a spinner for at least 0.7 s, then either closes the overlay (same screen) or stays with "Still no connection..." The check has a time limit so it can never hang.
- **API failures:** the Supabase client's fetch reports network errors; the monitor verifies them and shows the screen if the internet is truly down. A server hiccup with working internet shows nothing.
- **One listener:** a single reference-counted controller; start/stop clean up the NetInfo subscription, the browser online/offline events and all timers.
- **Web specifics:** browsers report a lost connection to NetInfo slowly, so `navigator.onLine === false` and the window online/offline events feed the same single subscription. The picture is kept in memory (blob URL) while online so it still draws offline.
- **Picture:** your crying-jar image (edges cropped ~4 px to remove a black frame; it is opaque, not transparent, so it is shown as a rounded card). Stored as a normal blob under `assets/newbrand/`.

## Files
Created: `components/common/newOfflineScreen.tsx`, `components/common/newOfflineOverlay.tsx`, `services/newConnectivityRules.ts`, `services/newConnectivityController.ts`, `services/newConnectivityService.ts`, `services/newNetworkFailureBus.ts`, `services/newOfflineJarCache.ts`, `services/newConnectivityController.test.ts`, `assets/newbrand/newOfflineCryingPickleJar.webp`, this report.
Modified: `app/_layout.tsx` (mounts the overlay), `lib/supabase.ts` (fetch wrapper that reports network errors; behaviour otherwise unchanged), `constants/newBrandAssets.ts` (asset accessor), `package.json`.
No database, table or other screen was changed. No lock file committed.

## Tests actually executed
**Unit (node:test, fake clock): 21/21 pass.** App-open online; drop shows after the delay; sub-second blip ignored; Wi-Fi-without-internet; null flags; TRY AGAIN offline keeps the screen; TRY AGAIN with link up but real request failing; auto-recovery; "online" event not trusted without a real request; TRY AGAIN success; repeated presses and repeated flaps; single listener and cleanup; request failure shows offline / server hiccup does not; hung refresh times out; recovery during a retry is not undone; request failure while an older check is pending; exact wording.
**Full suite:** 661 of 662 pass. The one failure is the old `services/newTasteMatcher.test.ts` (needs `bun:test`). `tsc` (excluding the known baseline files): 0 errors.
**Browser (Chromium on the Expo web build, real offline switching and aborted Supabase calls), 19 checks, all pass:** online start shows nothing; screen not shown instantly, then appears; exact wording; picture present; TRY AGAIN shows "Checking your connection…" and a spinner; stays offline with a message when still offline; disappears on reconnect; URL unchanged and typed email preserved; TRY AGAIN with internet back restores the app; a failed sign-in request (network aborted) shows the screen, and both typed fields are kept after recovery; 6 rapid disconnect/reconnect cycles never produce two overlays or errors; 0.5 s blip shows nothing. Screenshots were viewed in light mode at 390 px and 1100 px and in dark mode at 390 px.

## Not tested
Real Android/iOS devices or emulators (airplane mode, mobile-data-without-internet): native behaviour relies on NetInfo plus the same controller, which is unit-tested, but was not run on a device. Only the login page was used in the browser for the end-to-end run (the overlay is global, so other screens behave the same, but they were not each tried). Slow/flaky "lie-fi" networks were simulated only by aborting requests.
