# Multiply · לוח הכפל

[Play the game](https://avocadohead.github.io/multiply/)

Fill a 10 × 10 multiplication table in 55 turns. Type the product and press **Enter**, use the keypad, or choose **Aa** to write a number in words. Where browser speech recognition is available, tap the microphone to answer once.

## From a blank grid to a playable board

1. **Start with symmetry.** Solving 6 × 7 also fills 7 × 6. The 45 pairs off the diagonal fill two cells each. Ten squares on the diagonal fill one each. A shuffle of unordered pairs avoids repeats. Two different pairs with the same product remain separate.
2. **Put the origin at the lower left.** The bottom axis runs to the right. The left axis runs up. The numerical layout stays put when the surrounding language changes direction.
3. **Keep the page quiet.** Light mode places ink over a paper texture. In dark mode the numbers have a shallow, warm glow. Moving the pointer or dragging across the board changes the angle and focus. The aperture button gives a flat view. Reduced motion starts flat.
4. **Give time a sound.** After a gesture, a soft tick marks each second of active play. The speaker button mutes it. Background tabs and open dialogs pause time. The finished board has a collapsed list of the total and the time per pair.
5. **Make answers forgiving.** A wrong answer leaves both the current pair and earlier work intact. Language, theme, tilt, sound and progress persist in local browser storage when available.

## Languages and voice

The interface includes 133 locale choices for 130 languages, plus a symbol-based mode. Initial selection uses browser preferences and region hints, with a time-zone fallback. The globe opens a searchable list with a return-to-device option. No GPS or location lookup is needed.

The game accepts decimal digits in every interface. The [number dictionary](src/locales/numbers.json) contains 103 locale spellings for numbers from 0 to 100. English and Hebrew spellings are also accepted across interfaces. Translations and number variants still need native-speaker review.

Speech is optional. A microphone button appears in browsers with a recognition API. The first use in a page asks for confirmation. Each press requests one answer. Audio may be processed by the browser’s [speech service](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition). Recognition depends on the browser and language. The game does not save audio or transcripts. Keyboard and touch input work without speech.

## Development and checks

Use Node.js 22.12 or newer.

```sh
npm ci
npm run dev
npm test
npm run build
npm run test:browser
```

For browser tests, set `CHROME_PATH` to a local Chrome executable or install the Playwright browser with `npx playwright install chromium`. The macOS default Chrome path is detected automatically. Set `SCREENSHOTS=1` to save local screenshots. Set `BASE_URL` to test a deployed copy.

The unit suite checks 100 shuffled boards, Unicode input, number words, saved games and locale selection. The browser suite covers 390 × 844, 320 × 640 and 1440 × 900. It checks the exact cells after every answer, input and restart flows, language persistence, paper projection, reduced motion, tick scheduling and a simulated speech transcript. A physical microphone and real recognition service are outside the automated tests.

## Publishing

Vite builds a self-contained static site to `docs/`. GitHub Pages serves that directory from `main`. Rebuild it after a source change and review the generated diff alongside the source. No backend, database, remote fonts, API keys or analytics are required.

The [time-zone map](scripts/zones.mjs) is generated from the public-domain IANA zone table. The [number generator](scripts/numbers.py) uses macOS ICU spellings and additional language-specific rules. Prebuilt data is included. Third-party library and font notices are in [public](public/).
