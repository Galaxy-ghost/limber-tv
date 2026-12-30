<p align="center">
  <img src="docs/limber.webp" alt="A ring of people in floral print clothes on a deep blue square. The view walks to a green Baduanjin and back to the Jiamusi dance. The coach then stands in the middle of a flower with eight petals, which turn yellow one by one as the beat counts from one to eight." width="100%">
</p>

<h1 align="center">Turn on the TV and move along</h1>

<p align="center">
  <a href="#put-it-on-a-tv"><b>Put it on a TV</b></a> · <a href="README.zh-CN.md">中文</a>
</p>

Limber is an exercise app for older people and their TV. It opens on a square full of dancers. Left and right pick one, and OK begins. There are no cards, no pop-ups, no ads, and no account.

A routine takes 4 to 6 minutes. Each beat opens one petal, and eight beats fill the flower. Every routine can also be done on a chair.

<p align="center">
  <img src="docs/scenes.webp" alt="Four screens in Chinese: a tai chi move, a yangko dancer with a fan and a kerchief, the bear from the Five Animals, and care mode with a seated dancer next to a very large number five." width="100%">
</p>

## Eight routines

| Routine            | Moves | Minutes | Based on                                                                       |
| ------------------ | ----- | ------- | ------------------------------------------------------------------------------ |
| Jiamusi dance      | 9     | 5.3     | The full demonstration of Set 5, without its section 6, which thrusts the hips |
| Baduanjin          | 10    | 5.7     | The standard form of China's General Administration of Sport                   |
| Tai chi            | 8     | 4.5     | Eight forms of the 24-form                                                     |
| Yangko             | 8     | 4.2     | Teaching films of the north-eastern style                                      |
| Five Animals       | 10    | 5.9     | The standard form of China's General Administration of Sport                   |
| Clapping           | 10    | 4.3     | Sets published by Chinese hospitals and universities                           |
| Neck and shoulders | 9     | 6.1     | NHS sitting exercises and an orthopaedic doctor's demonstration                |
| Chair exercise     | 10    | 4.9     | NHS sitting exercises and chair exercise films                                 |

The coach is drawn live and is not a video, so it can slow down or sit down without a stutter. Each move was compared with its film beat by beat. A program also checks joint angles, hand speed, and hands that pass through the body.

Stop if anything feels wrong. Ask a doctor first if you have an injury or an illness.

## The remote

| Key         | On the square                       | During a routine                    |
| ----------- | ----------------------------------- | ----------------------------------- |
| OK          | Begin                               | Pause                               |
| Left, right | Another routine                     | Previous move, next move            |
| Up, down    | Down opens the options on the right | Faster, slower                      |
| Back        | Back to the routine                 | Pause, and once more for the square |

**Care mode** enlarges the words, slows the pace, replaces the small print with one very large count, and reads out every choice. It is the option **Bigger, slower** on the square, and it stays on.

The app uses simplified Chinese and Mandarin voice cues. Half a routine a day opens one more flower on the square.

## Deploy with one command

You need Docker.

```sh
docker compose up -d
```

Then open `http://address-of-this-computer:8080` in the browser of the TV or a phone. The image is 14 MB, and it uses about 13 MB of memory.

If Docker Hub or npm cannot be reached, run `cp .env.example .env` first and enable the two mirror lines at the end of the file.

## Open-air cinema

Put your own films into the `videos` folder, and a projectionist joins the square. The file name is the title, and a number in front of it sets the order. Each film remembers where it stopped. Use MP4 files with H.264, which old TVs can play.

## The companion

Xiaoshu speaks first and offers three answers to pick from, so nobody has to type. It uses the Doubao model on Volcengine Ark. Run `cp .env.example .env`, add your key to `.env`, and run the deploy command again:

```sh
ARK_API_KEY=your-key
```

When someone mentions chest pain, a fall, or sudden weakness, the server itself tells them to call 120, the Chinese emergency number. The model is not asked again until they say that it was a mistake. Talk of money transfers and verification codes gets a warning about fraud.

To give Xiaoshu its own voice, also enable the lines `COMPOSE_PROFILES` and `VOICE_URL` in `.env`. The speech model runs on the CPU and needs 1 GB of memory. Without it, the TV's own speech reads the words.

## Put it on a TV

Android TVs and boxes can install Limber as an app, which also works without a network. See [android/README.md](android/README.md). The browser version has to reach the server each time it opens.

## What I tested, and what I did not

- Every screen was walked through with remote control keys in Chromium 159, in Chromium 53, and in an Android 14 emulator. Chromium 53 stands in for a TV from 2016.
- The image was built from scratch twice, once through the Chinese mirrors. It has not been built on ARM.
- It has not run on a real TV. No instructor or physiotherapist has looked at the moves.
- Speech recognition checked the words of every voice clip. Nobody has listened to all of them.
- The companion was tested end to end against a stand-in model server, but not with a real Doubao key.

## Change it

You need Node 24 and Go 1.27.

```sh
npm install
npm run dev
```

| Folder         | Contents                                                        |
| -------------- | --------------------------------------------------------------- |
| `src/routines` | The moves of the eight routines                                 |
| `src/core`     | The skeleton, the seated posture, and the interpolation         |
| `src/audio`    | The band, which plays live and keeps the beat for the app       |
| `src/view`     | The printed cloth                                               |
| `src/app`      | The remote control, the state, and the records                  |
| `src/copy.ts`  | On-screen text and coaching cues                                |
| `server`       | Films, companion, and speech, with only the Go standard library |
| `tools`        | Pose sheets and checks, font cutting, and voice clips           |

`node tools/sheet.mjs taichi --seated --out taichi.png` draws every beat of a routine and lists unsafe moves. The Jiamusi dance swings the arms faster, so check it with `--speed 3.9`. Run `npm run check` before you commit.

## License

The code uses the [MIT license](LICENSE).

- The font is cut and reshaped from Noto Sans CJK under the [SIL Open Font License](public/fonts/OFL.txt).
- The instruments come from Frank Wen's Fluid (R3) soundfont under the [MIT license](public/samples/LICENSE.txt).
- [Qwen3-TTS](https://github.com/QwenLM/Qwen3-TTS) made the voice clips, and [MOSS-TTS-Nano](https://github.com/OpenMOSS/MOSS-TTS-Nano) speaks for the companion. Both are Apache-2.0. The voice is designed and copies no real person. See [tools/voice/README.md](tools/voice/README.md).
- The repository contains no films. The name, the films, and the music of the Jiamusi dance belong to their owners. The music here was written for this app.
