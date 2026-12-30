# The voice

One designed voice, used twice. No real person was cloned: Qwen3-TTS VoiceDesign made `prompt.wav` from the description in `prompt.json`.

|         | Coaching clips                                        | Companion                                               |
| ------- | ----------------------------------------------------- | ------------------------------------------------------- |
| When    | build time, GPU                                       | run time, CPU                                           |
| Model   | Qwen3-TTS-12Hz-1.7B-Base, Q8 (2.7 GB)                 | MOSS-TTS-Nano-100M, Q8 (193 MB)                         |
| Runtime | audio.cpp 0.9.9, Vulkan                               | audio.cpp 0.9.9, CPU                                    |
| Licence | Apache-2.0, model and runtime                         | Apache-2.0, model and runtime                           |
| Run     | `uv run tools/voice/render.py tools/voice/lines.json` | `companion/Dockerfile`, or `python3 companion/serve.py` |

`pins.json` names every download with its SHA-256. SenseVoice, under the FunASR Model License, only checks clips and is not shipped.

Each key in `lines.json` names a file in `public/voice` without the `.mp3` extension. Its value is the spoken text. If SenseVoice hears a different spelling, use `{"say": "八段锦", "heard": ["八段紧"]}`. Keep `rendered.json` with the clips so the next run skips unchanged lines.

## Companion API

`POST :8090/v1/audio/speech` with `{"model": "coach", "input": "早上好呀"}` returns a 48 kHz stereo 16-bit WAV. `GET /health` answers once the model is loaded. Keep the port off the public network, because the API has no authentication.

It needs `server.json`, `companion/prompt.wav` (307 KB), the GGUF and the audio.cpp image (307 MB compressed, amd64 and arm64). Peak memory is 963 MB. At a limit of 850 MB it still runs, three times slower.

Send one sentence per request, so the first sentence plays while the next is made. Digits are read correctly.

## Rejected

- **ZipVoice** and its sherpa-onnx builds: the maintainers say the checkpoints are [non-commercial](https://github.com/k2-fsa/ZipVoice/issues/190).
- **VoxCPM2**: as accurate, but less natural, and it follows this prompt less closely.
- **CosyVoice3**: it has no voice design, so it needs another model's voice to copy.
- **M5-TTS 50M**: its weights alone are 939 MB.
