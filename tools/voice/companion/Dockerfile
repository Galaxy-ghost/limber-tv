# The companion's voice: text in, WAV out, on the CPU. Build context: tools/voice/companion.
# Both downloads come from mirrors that answer inside China. The checksums make any mirror as good as the source.
ARG GHCR=ghcr.nju.edu.cn
FROM ${GHCR}/0xshug0/audio.cpp:0.9.9-full-cpu@sha256:4e64cf9008706f247c22b301520c1e0db3f2d4a8123502f612fb797a0733cce0
ADD --checksum=sha256:823b0de64f01f1ee9a168356c1199be500d71ec2f769f0183b416c9e6dbc0abc \
    --chmod=644 \
    https://modelscope.cn/models/audio-cpp/audio.cpp-gguf/resolve/master/MOSS-TTS-Nano-100M-GGUF/moss-tts-nano-100m-q8_0.gguf \
    /voice/
COPY server.json prompt.wav /voice/
EXPOSE 8090
ENTRYPOINT ["/app/audiocpp_server", "--config", "/voice/server.json", "--no-ui"]
