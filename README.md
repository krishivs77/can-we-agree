# Can we agree?

Forty people want dinner at different times, and you are one of them. Pick your time, guess what will happen, and watch
everyone talk.

**This is a simplified mathematical model, not a prediction about real people.** Each evening, everyone keeps half of
their own time and takes half from the average of the people they listen to. One made-up town of 40 people is built from
a fixed seed, so the same choices always give the same result.

## Run it

Node 22.24 (see `.nvmrc`).

```sh
npm ci
npm run dev                              # while editing
npm run build && npm run preview         # the built page, with the security headers it will ship with
npm run preview -- --host                # the same, for a phone on the same Wi-Fi
```

| Check                                                                  | Command                                 |
| ---------------------------------------------------------------------- | --------------------------------------- |
| Lint, format and types                                                 | `npm run check && npm run types`        |
| Model and interface logic                                              | `npm test`                              |
| Whole visits in Chromium, WebKit and Firefox, with accessibility scans | `npx playwright install && npm run e2e` |
| Download budget                                                        | `npm run build && npm run size`         |

Stop any running preview before `npm run e2e`, because Vite allows one per project.

## Where things are

| Path                                             | Contents                                                   |
| ------------------------------------------------ | ---------------------------------------------------------- |
| `src/engine/`                                    | The model. No interface code, clock or unseeded randomness |
| `src/flow.ts`                                    | Which screen comes next, as one pure reducer               |
| `src/playback.ts`, `src/usePlayback.ts`          | Which evenings are shown, and the only timer               |
| `src/scene.ts`, `src/layout.ts`, `src/Stage.tsx` | What the picture shows, where, and how it is drawn         |
| `src/App.tsx`, `src/copy.ts`                     | Words and controls                                         |
| `e2e/`                                           | Browser tests                                              |

A run is computed in full before anything moves, so speed, pausing and skipping cannot change a result.

## How it was made

Krishiv Shah set the direction, chose the concept and approved the design. Claude, an AI model made by Anthropic, wrote
the code, tests and text.

## Licence

Code: [MIT](LICENSE). Fonts: Caprasimo and Albert Sans, under the SIL Open Font License 1.1, with licence texts in
`src/fonts/`.
