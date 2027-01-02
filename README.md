<p align="center">
  <img src="docs/limber.webp" alt="A ring of people in floral print clothes on a deep blue square. The view walks past tai chi to square dance and opens its films, whose pictures show inside a big flower. The coach then stands in the middle of a flower with eight petals, which turn yellow one by one as the beat counts from one to eight." width="100%">
</p>

<h1 align="center">Turn on the TV and move along</h1>

<p align="center">
  <a href="#put-it-on-a-tv"><b>Put it on a TV</b></a> · <a href="README.zh-CN.md">中文</a>
</p>

Limber is an exercise app for older people and their TV. It opens on a square full of dancers. Left and right pick one, and OK begins. There are no cards, no pop-ups, no ads, and no account.

With a network there are 102 exercise films to follow, 26 hours in all. Without one there are nine routines that the app draws itself, and each of them can also be done on a chair.

<p align="center">
  <img src="docs/scenes.webp" alt="Four screens in Chinese: a tai chi move, a yangko dancer with a fan and a kerchief, the list of square dance films with a picture inside a flower, and care mode with a seated dancer next to a very large number five." width="100%">
</p>

## Online films

| On the square      | Films | For example                                                                                                             |
| ------------------ | ----- | ----------------------------------------------------------------------------------------------------------------------- |
| Jiamusi dance      | 13    | Sets 1 to 8, the walking set, a five-minute set, and lessons                                                            |
| Tai chi            | 17    | The 24-form, 8 forms, Bafa Wubu, kung fu fan, the 32 sword, the 42-form, Yang, and Chen                                 |
| Square dance       | 19    | Drunken Butterfly, Little Apple, Treading the Waves, and workouts of half an hour to an hour                            |
| Baduanjin          | 4     | The national form with spoken cues, a mirrored one, front and back together, and a six-minute one                       |
| Yangko             | 7     | New Year songs, The Big Flowered Sedan, and a north-eastern duet                                                        |
| Walking            | 4     | Half an hour or five thousand steps to songs, indoors                                                                   |
| Strength           | 9     | Lessons by Tan Chengyi: stretching, foam roller, legs and core at home, rear delts, curls, presses, pulldowns, and rows |
| Health exercises   | 16    | Acupoint patting, Huichun exercises, Yijinjing, the Six Healing Sounds, Mawangdui, and finger exercises                 |
| Clapping           | 2     | Clapping to songs                                                                                                       |
| Five Animals       | 3     | The national form with spoken cues, one at the Temple of Heaven, and a six-minute one                                   |
| Neck and shoulders | 3     | To a song, in 13 parts, and half an hour                                                                                |
| Chair exercise     | 5     | Little Apple on a chair, stretching, and finger exercises                                                               |

The films are public videos from Bilibili, Tangdou, the Chinese Health Qigong Association, and the city of Shenzhen. The server fetches them, so the TV shows none of the ads and buttons of those sites.

All nine strength films come from the Bilibili account of Tan Chengyi (谭成义) himself. They were filmed upright, so the TV leaves black at both sides. He is a competitive bodybuilder, and the last five films use gym equipment. Learn the movement from them, not the weight.

- **Playback switches automatically.** The server starts with the available links and looks for more if one slows down or fails. Mirrors of the same file can resume the download. For a different copy, the player reopens the film at the saved time.
- **Films start quickly.** The server keeps the beginning of every film ready. A film that has been played stays on disk as a whole. All of them together take 20 GB at most. `FILMS_GB` in `.env` changes that, and the film not seen for the longest time goes first.
- **Films work without a network.** The square then lists only films that are completely on disk, and the nine drawn routines.

## Nine drawn routines

A routine takes 4 to 6 minutes. Each beat opens one petal, and eight beats fill the flower.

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
| Strength           | 10    | 6.1     | Strength exercises of the NHS and the US National Institute on Aging           |

The coach is drawn live and is not a video, so it can slow down or sit down without a stutter. The strength set follows printed public guides. Every move of the other eight was compared with its film beat by beat. A program also checks joint angles, hand speed, and hands that pass through the body.

For the strength set, hold light dumbbells or two 500 ml bottles of water, or nothing at all. Put them down for the heel raise and hold on to a chair.

Stop if anything feels wrong. Ask a doctor first if you have an injury or an illness.

## The remote

| Key         | On the square                      | During a routine                    |
| ----------- | ---------------------------------- | ----------------------------------- |
| OK          | Begin                              | Pause                               |
| Left, right | Another dancer                     | Previous move, next move            |
| Up, down    | Down opens the menu, up moves back | Faster, slower                      |
| Back        | Closes the options                 | Pause, and once more for the square |

In a film, left and right go back or forward by 15 seconds, and faster while held. Back returns to the list of films.

A vine runs along the bottom of the screen. The flower on it shows how far the film has come, between the time played and the whole time. It goes away after a few seconds, and any key brings it back. In a drawn routine one more flower opens after every move.

To pick another film, press down for **换一套** (Change), then up and down. The app remembers the film chosen at each dancer and where it stopped.

When you choose **跟着领操练** (Follow the coach) and leave after the first move, the square shows where to resume. For example, **继续第 3 节** means the third move. Press OK for an eight-beat count-in, or press down and choose **从头练** to start over. Finishing the routine clears the saved move.

Select **关怀模式** (Care mode) on the square for larger text, a large beat count and spoken feedback on choices and settings. The coach slows down and rests for eight beats between moves. Speed changes last for this session. **标准模式** (Standard mode) keeps its previous pace. Films play at their original speed.

The app uses simplified Chinese and Mandarin voice cues. Practice across sessions counts toward one flower a day. Complete half of one routine or follow one exercise film for three minutes. For films shorter than six minutes, half the film is enough. Count-ins, rests and skipped sections do not count.

## Deploy with one command

You need Docker.

```sh
docker compose up -d
```

Then open `http://address-of-this-computer:8080` in the browser of the TV or a phone. The image is 15 MB, and it uses about 35 MB of memory.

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

Android TVs and boxes can install Limber as an app. It plays the online films without the server, and the drawn routines without a network. Download `limber-tv.apk` from the [latest release](../../releases/latest), put it on a USB stick outside any folder, and follow the steps below. A newer version installs over the old one and keeps the records.

For other ways to install it, and to build it yourself, see [android/README.md](android/README.md). The browser version needs no installation, but it has to reach the server at home each time it opens.

### Huawei Vision

The system version in the TV's settings decides whether the app can be installed.

| System version                                     | Can it be installed?                          | What to do                                                                                                                                                                                                    |
| -------------------------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| HarmonyOS 4.3 and earlier                          | Yes, from a USB stick                         | Plug in the stick, open **全部应用 (All apps) → 媒体中心 (Media center) → U 盘 (USB) → 文件 (Files)**, and choose `limber-tv.apk`. On some models the media center is under **全部应用 → 本机 (This device)** |
| HarmonyOS 5.1 and later, such as the MateTV series | Huawei lists no way to install a package file | Open the server at home in the TV's browser, or connect an Android box                                                                                                                                        |

- If it does not install, check that the package is not in a folder with a Chinese name. Then try another stick, or restart the TV.
- The TV's manager app, 智慧屏管家, scans what you install. If it reports a risk, read the reason under **智慧屏管家 → 病毒查杀 (Virus scan)** before you decide whether to keep the app.

This follows Huawei's pages on [installing apps](https://consumer.huawei.com/cn/support/content/zh-cn01089258/), [failed installations](https://consumer.huawei.com/cn/support/content/zh-cn15773624/), and [the MateTV series](https://consumer.huawei.com/cn/support/content/zh-cn16064480/), all in Chinese.

### Xiaomi and Redmi TVs

1. Open **设置 (Settings) → 账号与安全 (Account and security)** and allow apps from unknown sources. Newer systems ask for this app by app. Allow the one that opens the USB stick, usually the file manager.
2. Plug in the stick, open `limber-tv.apk` in the file manager or in 高清播放器 (the HD player), and follow the prompts.
3. If the TV refuses, turn on ADB debugging under **账号与安全** and install from a computer on the same network. The commands are in [android/README.md](android/README.md). Choose "allow" when the TV asks. Turn ADB debugging off afterwards.

Menu names change between system versions, and some newer systems do not show these switches. In that case use the browser version, or connect an Android box.

This follows Xiaomi's [guide for TV app developers](https://dev.mi.com/docs/mitv/user_guide/), which is rather old. The permission for each app comes from [a news report of December 2026](https://www.sina.cn/news/article/comos_nkcnfra5842881.html). Both pages are in Chinese.

The steps for both brands come from these pages. They have not been tried on a real TV.

## What I tested, and what I did not

- For 1.3, remote key tests covered choosing a session, changing settings and resuming practice in Chromium 159 and an Android 14 emulator. Earlier versions also went through every screen in Chromium 53.
- All 120 sources were checked for playback and duration when the library was assembled. Local HTTP tests exercise slow and broken connections, expired links and the Tangdou redirect. A separate playback test checked that the player skips a replacement copy that ends before the saved time.
- 87 of the 102 films have only one source. If its site deletes it, that film leaves the list.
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
| `src/routines` | The moves of the nine drawn routines                            |
| `src/core`     | The skeleton, the seated posture, and the interpolation         |
| `src/audio`    | The band, which plays live and keeps the beat for the app       |
| `src/view`     | The printed cloth                                               |
| `src/app`      | The remote control, the state, and the records                  |
| `src/copy.ts`  | On-screen text and coaching cues                                |
| `server`       | Films, companion, and speech, with only the Go standard library |
| `tools`        | Pose sheets and checks, film checks, font, and voice clips      |

The films are listed in `public/films.json`. `node tools/films.mjs check` tests whether every source plays and has the right length, and `node tools/films.mjs covers` makes the covers again. Both accept the ids of single films and need ffmpeg.

`node tools/sheet.mjs taichi --seated --out taichi.png` draws every beat of a routine and lists unsafe moves. The Jiamusi dance swings the arms faster, so check it with `--speed 3.9`. Run `npm run check` before you commit.

With Chromium and ffmpeg installed, run `npm run test:playback` to check that playback resumes after a six-second outage and a replacement file that ends too soon. Run `npm run build`, then `go test -race ./...` in `server` to check source selection and switching. Both tests use local servers.

## License

The code uses the [MIT license](LICENSE).

- The font is cut and reshaped from Noto Sans CJK under the [SIL Open Font License](public/fonts/OFL.txt).
- The instruments come from Frank Wen's Fluid (R3) soundfont under the [MIT license](public/samples/LICENSE.txt).
- [Qwen3-TTS](https://github.com/QwenLM/Qwen3-TTS) made the voice clips, and [MOSS-TTS-Nano](https://github.com/OpenMOSS/MOSS-TTS-Nano) speaks for the companion. Both are Apache-2.0. The voice is designed and copies no real person. See [tools/voice/README.md](tools/voice/README.md).
- The repository contains no films, only the list and one still picture of each as its cover. The films, the pictures, and the name of the Jiamusi dance belong to their owners and are meant for use at home. The music of the drawn routines was written for this app.
