# Multiply · לוח הכפל

[Play the game](https://avocadohead.github.io/multiply/)

Fill a 10 × 10 multiplication table in 55 turns, then unlock the optional 100 × 100 board. Type the product and press **Enter**, use the keypad, or choose **Aa** to write a number in words. Tap the microphone to speak a single answer or choose **Hands-free answers** to keep playing by voice.

## From a blank grid to a playable board

1. **Start with symmetry.** Solving 6 × 7 also fills 7 × 6. The 45 pairs off the diagonal fill two cells each. Ten squares on the diagonal fill one each. A shuffle of unordered pairs avoids repeats. Two different pairs with the same product remain separate.
2. **Put the origin at the lower left.** The bottom axis runs to the right. The left axis runs up. The numerical layout stays put when the surrounding language changes direction.
3. **Frame both squares.** On a new board, the camera finds the first question after half a second. The mirror square shows an array of dots. For 6 × 7, count six rows of seven. On the diagonal, hover over the question mark to see the array. A correct answer pulls the camera out over 1.32 seconds. It then eases in toward both cells over 1.85 seconds. Opposite corners stay at full view. Fast answers cancel pending moves. Use the wheel, pinch or the + and − keys to zoom and drag to pan. Open the pause menu to adjust tracking. The aperture eases the classic board between flat and tilted views, with paper and ink drifting in the same phase. Reduced motion starts flat with tracking off and disables animation.
4. **Watch the brush circle fill.** The ring counts filled squares out of 100. The nearby counter counts answered pairs out of 55. Each new number grows in a pool of light. The last answer brings the whole board back into view for two waves of light and scattered glints.
5. **Choose the sound.** Open the settings beside the clock to see elapsed seconds, choose ticks, bells or silence, and turn on optional ambient music. The browser synthesizes the music locally. It softens to 40% of its usual level during speech and pauses in study mode, dialogs and background tabs. Answer sounds control a soft bell and a final wind chime. The speaker and volume slider affect every game sound. The clock pauses for study, background tabs and modal dialogs. You can answer the next question immediately while the previous solution glows. Completion shows the total active seconds and a scrollable list of solutions with individual times, newest first.
6. **Pause and explore.** Tap the clock dial or the board, or press Space during numeric entry. Tap the same dial to resume. The menu takes the place of the answer controls. Solved products stay in place. Choose **Reveal board** and move the pointer or your finger to uncover a small area with soft edges. Tap a cell to magnify it. Change either factor or tap × to see the reflection. While exploring with keyboard focus on the board, Enter toggles magnification, arrows step between cells and 0 fits the board. Resume restores the question and draft. Listening ends on entry and requires a new tap.
7. **Choose a range.** Open the range selector in the pause menu to choose 1–5, 6–10, one times table or the full board. A pair qualifies if either factor belongs to the selection. Each half covers an L of 75 squares in 40 turns. A single table covers 19 squares in 10 turns. The ring and pair counter adapt. Progress saves separately for each selection. Partial rounds show results on completion and leave full-board records, challenges and the next level unchanged.
8. **Grow the board.** Finish all 55 classic questions to unlock 1–100. After the glow, the solved table automatically recedes into the lower-left corner of the 100 × 100 grid. Read the results at your own pace. The play arrow next to **1–100** continues with the 55 solved pairs and their times carried forward. There are 4,995 more pairs to solve. Ink marks turn into numbers at close range. Only the visible region needs full detail. Zoom reaches 24× on this board and 3× on the classic one. The range selector lets you return to either board. Each has its own progress and local best. Shared scores and challenge links use the full classic board.

## Personal practice and challenges

The brush circle beside the pair count opens this browser's history. Finishing a board records the active time, day and three slowest pairs. The history shows the number of completed boards, total active practice time on those boards, a personal best, the latest five times and pairs to revisit from the last board. A reload does not create a result. The 30 most recent boards remain on the device along with the lifetime counters. Clearing history asks for confirmation and preserves the current board. People sharing a browser profile share these statistics.

After finishing a classic board, choose **Copy challenge link** in the history panel. The URL fragment contains only the target duration in milliseconds. Opening it shows the target and keeps any existing progress. The goal is to match or beat the target in whole active seconds. Challenges are informal and use the regular practice clock. No results are sent back to the sender. Use the × beside the target in history to leave the challenge.

## Groups and usage

The whole game, including groups and results, works as a guest. **Sign in with Google** is optional in the hosted pilot. Open the pair counter and choose **Private group** to find it. To return to a group from another device, use its invitation link and sign in with the same Google account before choosing **Join group**. Guest membership stays separate, including the creator's permissions and any times already shared. Sign out from the group panel on shared devices. [About Multiply](https://avocadohead.github.io/multiply/about.html) · [Privacy policy](https://avocadohead.github.io/multiply/privacy.html) · [Terms of use](https://avocadohead.github.io/multiply/privacy.html#terms)

Open the pair counter and choose **Private group** to create a group and copy an invitation. The invitation is a bearer link. Anyone who receives it can choose to join, including someone it was forwarded to. Follow a link to see the invitation first. Players get a number after joining. Use **Share this result** after completing a classic board, then **Refresh** to see the latest standings. A leaderboard shows each player's fastest shared time. A device can report its own time, so use this for friendly practice. Up to 64 people can join a group.

- Guest membership belongs to the browser profile. Anyone using that profile shares its permissions. Clearing browser data can lose access, including ownership. A player can leave to remove their result. The owner can delete the whole group. Groups close 30 days after creation and expired rows are purged on subsequent group creation.
- The database stores per-group digests, a player number, best shared time and submission count. The game sends no voice recording, name, contacts, pair-level history or email to the group leaderboard. Invite links never contain the owner's device credential. Keep them private.
- **Share anonymous usage counts** is a separate, optional checkbox in the history panel, initially off. When enabled, the first correct answer on a board, the last answer and opening study mode increment three separate daily counters. The event request includes just the event type, with no account token, group or player ID. Ordinary network requests still reach the hosting providers, which can process network metadata. This is a measure of opt-in activity. It cannot count unique visitors or match starts to finishes. The counters are approximate and can miss offline activity. No Google Analytics tag is installed.

## Backend configuration

Ordinary practice works without a backend. The optional features use a dedicated Supabase project. [Database installation](database/groups.sql) is for an empty project with the default public API schema. Keep the private schema outside the Data API. Row-level security is enabled and client roles have no table permissions. Two narrowly scoped RPCs validate requests through functions in the private schema. Use only a publishable key in the browser. The [30-day activity query](database/report.sql) is for the operator's private SQL editor. [Database checks](tests/groups.sql) run in a rollback transaction on an isolated PostgreSQL test instance with the Supabase roles and auth.uid() available.

The Google button is disabled in the default build. To enable it, configure the [Google provider](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) in Supabase, register the project callback with Google, allow the exact canonical game URL in Auth settings and set `VITE_GOOGLE_LOGIN=true` when building. Keep OAuth secrets exclusively in the provider settings. The optional sign-in uses PKCE, keeps the session in the current browser tab and requests no Gmail scopes. An account can rejoin through the original invitation on another device. Guest scores stay separate. Practice history stays local.

## Languages and voice

The interface includes 133 locale choices for 130 languages, plus a symbol-based mode. Initial selection uses browser preferences and region hints, with a time-zone fallback. The globe opens a searchable list with a return-to-device option. No GPS or location lookup is needed.

The game accepts decimal digits in every interface. The [number dictionary](src/locales/numbers.json) covers 0 to 100 in all 133 interface locales. Each entry supplies a common counting form. Products above 100 accept digits in all locales and written number forms in Hebrew, English, Arabic, Spanish, French and German. English and Hebrew spellings are also accepted across interfaces. Translations and number variants still need native-speaker review.

Speech is optional and depends on the browser, device and language. The game asks before starting recognition. The microphone button stops listening. Its adjacent arrow reopens setup.

- **One answer** is the default. **Hands-free answers** continues across pairs and short browser interruptions. If several final results arrive together, the game reads each new result in order. The next pair appears immediately after a correct spoken or written word answer while the previous answer animates. A muted preview shows a pending number without scoring it. A manual stop, typing, opening a modal, leaving the tab or completing the board ends the session. Permission errors stop retries. The game silences its clock during listening and plays shorter, quieter answer cues.
- **Recognition recovery** handles rolling and cumulative results, repeated callbacks, brief connection failures and missing end events. After a stalled preview, the game asks the browser to finalize. A silent open microphone, an unrecognized sound or a withdrawn preview does not trigger a forced restart. Four consecutive empty sessions stop automatic retries. Browser cancellation stops the microphone. Some Android services still play a system tone when recognition starts or stops. The [browser interface](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition) provides no control to replace it. Service restrictions, language availability and input permissions have separate handling.
- **Language** follows the interface. The game prefers a matching regional speech tag from the browser and retries other tags for the same language if the service rejects it. Symbol mode uses the device language. The browser's [recognition service](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognitionErrorEvent/error) determines which languages support voice on that device. The on-screen keys and typing work independently of that service.
- **Test microphone** checks levels locally for up to 12 seconds. Granting access can reveal input names. Desktop browsers that support [recognition from an audio track](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition/start) can use a selected microphone. The game requests its exact device ID and releases the track when finished. Other devices use the browser's default input.
- The browser may send audio to its [speech service](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition). The game saves no audio, transcripts or microphone identifiers. Voice preferences last until reload. Keyboard and touch work independently of speech.

## Development and checks

Use Node.js 22.12 or newer.

```sh
npm ci
npm run dev
npm test
npm run build
npm run test:browser
node tests/account-browser.mjs
```

For browser tests, set `CHROME_PATH` to a local Chrome executable or install the Playwright browser with `npx playwright install chromium`. The macOS default Chrome path is detected automatically. Set `SCREENSHOTS=1` to save local screenshots. Set `BASE_URL` to test a deployed copy.

The account browser test builds a separate local copy with the Google button enabled. It intercepts all provider and database requests to check invitation handling, sign-in, cancellation, guest identity, reload and sign-out without using a real account or changing the published build.

The unit suite checks 100 shuffled boards, Unicode input, all 13,433 dictionary entries, simulated transcripts for every classic board product in every locale, completion of all 5,050 large-board pairs, mirrored camera geometry, saved games, local history and locale selection. The browser suite covers 390 × 844, 320 × 640 and 1440 × 900, plus landscape at 844 × 390. It checks challenge links across isolated profiles, the exact cells after every answer, input and restart flows, language persistence, tilt in both directions during zoom, synchronized paper projection, reduced motion, wheel and two-finger zoom, the pause menu and reveal lens, L-shaped practice ranges, automatic expansion and the inherited corner, a final answer of 10,000, independent records, beat scheduling, mute and volume persistence, the ending melody, timer reset, completion, input selection, microphone release and hands-free answers with simulated speech and synthetic audio. An Android simulation includes 14 English answers across result resets and silence, rapid Spanish responses with a language fallback, batched Hebrew answers with a pending preview, and a full 55-answer Hebrew board with music in one session. The finish check verifies both waves and the sparkle timing. A physical microphone and real recognition service are outside the automated tests.

## Publishing

For the configured GitHub Pages deployment, run `npm run build:pages` to include the optional Google button. The ordinary `npm run build` command leaves it off for development. Vite builds the static site to `docs/`. GitHub Pages serves that directory from `main`. Rebuild it after a source change and review the generated diff alongside the source. The browser suite simulates group membership, consent, counter delivery failures and private score sharing. Authentication tests use simulated provider responses.

The [time-zone map](scripts/zones.mjs) is generated from the public-domain IANA zone table. The [number generator](scripts/numbers.py) uses macOS ICU spellings and additional language-specific rules. Prebuilt data is included. Third-party library and font notices are in [public](public/).
