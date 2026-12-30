#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SDK_ROOT="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-$HOME/Android/Sdk}}"
BUILD_TOOLS="${ANDROID_BUILD_TOOLS:-$(find "$SDK_ROOT/build-tools" -mindepth 1 -maxdepth 1 | sort -V | tail -1)}"
PLATFORM_JAR="${ANDROID_PLATFORM_JAR:-$SDK_ROOT/platforms/android-35/android.jar}"

AAPT2="$BUILD_TOOLS/aapt2"
D8="$BUILD_TOOLS/d8"
ZIPALIGN="$BUILD_TOOLS/zipalign"
APKSIGNER="$BUILD_TOOLS/apksigner"

for tool in "$AAPT2" "$D8" "$ZIPALIGN" "$APKSIGNER"; do
	if [[ ! -x "$tool" ]]; then
		echo "Missing Android build tool: $tool" >&2
		exit 1
	fi
done
if [[ ! -f "$PLATFORM_JAR" ]]; then
	echo "Missing Android platform jar: $PLATFORM_JAR" >&2
	exit 1
fi

LIMBER_URL="${LIMBER_URL:-}"
case "${LIMBER_AUTOSTART:-0}" in
	1|true|TRUE|yes|YES) AUTOSTART="true" ;;
	*) AUTOSTART="false" ;;
esac

if [[ -n "${WEB_DIST:-}" ]]; then
	DIST_DIR="$WEB_DIST"
	if [[ ! -d "$DIST_DIR" ]]; then
		echo "WEB_DIST directory does not exist: $DIST_DIR" >&2
		exit 1
	fi
else
	DIST_DIR="$SCRIPT_DIR/../dist"
fi

KEYSTORE="${KEYSTORE:-${XDG_DATA_HOME:-$HOME/.local/share}/limber-up/android-signing.jks}"
KEY_ALIAS="${KEY_ALIAS:-limber}"
KEYSTORE_PASS="${KEYSTORE_PASS:-limber-local-key}"

if [[ ! -f "$KEYSTORE" ]]; then
	mkdir -p "$(dirname "$KEYSTORE")"
	tmp_ks="${KEYSTORE}.tmp.$$"
	rm -f "$tmp_ks"
	keytool -genkeypair -noprompt \
		-keystore "$tmp_ks" \
		-storetype PKCS12 \
		-storepass "$KEYSTORE_PASS" \
		-keypass "$KEYSTORE_PASS" \
		-alias "$KEY_ALIAS" \
		-keyalg RSA \
		-keysize 2048 \
		-validity 10000 \
		-dname "CN=Limber TV, O=Limber" >/dev/null 2>&1
	mv -f "$tmp_ks" "$KEYSTORE"
fi

BUILD_DIR="$SCRIPT_DIR/build"
rm -rf "$BUILD_DIR/res_flat" "$BUILD_DIR/gen_res" "$BUILD_DIR/gen" \
	"$BUILD_DIR/classes" "$BUILD_DIR/dex" "$BUILD_DIR/assets"
mkdir -p "$BUILD_DIR/res_flat" "$BUILD_DIR/gen_res/values" \
	"$BUILD_DIR/gen/app/limber/tv" "$BUILD_DIR/classes" \
	"$BUILD_DIR/dex" "$BUILD_DIR/assets/www"

if [[ -d "$DIST_DIR" ]]; then
	cp -R "$DIST_DIR"/. "$BUILD_DIR/assets/www/"
else
	echo "Warning: $DIST_DIR not found; building shell APK without bundled web app." >&2
fi

cat > "$BUILD_DIR/gen_res/values/build_flags.xml" <<EOF
<?xml version="1.0" encoding="utf-8"?>
<resources>
    <bool name="limber_autostart">$AUTOSTART</bool>
</resources>
EOF

escaped_url="${LIMBER_URL//\\/\\\\}"
escaped_url="${escaped_url//\"/\\\"}"
cat > "$BUILD_DIR/gen/app/limber/tv/BuildConfig.java" <<EOF
package app.limber.tv;

final class BuildConfig {
    static final String LIMBER_URL = "$escaped_url";
    static final boolean AUTOSTART = $AUTOSTART;

    private BuildConfig() {}
}
EOF

"$AAPT2" compile --dir "$SCRIPT_DIR/res" -o "$BUILD_DIR/res_flat/app.zip"
"$AAPT2" compile --dir "$BUILD_DIR/gen_res" -o "$BUILD_DIR/res_flat/gen.zip"

UNALIGNED_APK="$BUILD_DIR/limber-unaligned.apk"
ALIGNED_APK="$BUILD_DIR/limber-aligned.apk"
OUT_APK="$BUILD_DIR/limber-tv.apk"

"$AAPT2" link \
	-I "$PLATFORM_JAR" \
	--manifest "$SCRIPT_DIR/AndroidManifest.xml" \
	--min-sdk-version 21 \
	--target-sdk-version 35 \
	--java "$BUILD_DIR/gen" \
	-A "$BUILD_DIR/assets" \
	-0 .mp4 -0 .webm -0 .m4v -0 .ogv \
	-0 .mp3 -0 .wav -0 .ogg -0 .opus -0 .m4a -0 .aac -0 .flac \
	-o "$UNALIGNED_APK" \
	"$BUILD_DIR/res_flat/app.zip" \
	"$BUILD_DIR/res_flat/gen.zip"

mapfile -t JAVA_SOURCES < <(
	find "$SCRIPT_DIR/src" "$BUILD_DIR/gen" -name '*.java' | sort
)

javac -source 8 -target 8 -encoding UTF-8 -Xlint:none \
	-classpath "$PLATFORM_JAR" \
	-d "$BUILD_DIR/classes" \
	"${JAVA_SOURCES[@]}"

mapfile -t CLASS_FILES < <(find "$BUILD_DIR/classes" -name '*.class' | sort)

"$D8" --release --min-api 21 --lib "$PLATFORM_JAR" \
	--output "$BUILD_DIR/dex" \
	"${CLASS_FILES[@]}"

jar -uf "$UNALIGNED_APK" -C "$BUILD_DIR/dex" classes.dex

"$ZIPALIGN" -f -p 4 "$UNALIGNED_APK" "$ALIGNED_APK"

tmp_apk="${OUT_APK}.tmp.$$"
"$APKSIGNER" sign \
	--ks "$KEYSTORE" \
	--ks-key-alias "$KEY_ALIAS" \
	--ks-pass "pass:$KEYSTORE_PASS" \
	--key-pass "pass:$KEYSTORE_PASS" \
	--v4-signing-enabled false \
	--out "$tmp_apk" \
	"$ALIGNED_APK"
mv -f "$tmp_apk" "$OUT_APK"
rm -f "$OUT_APK.idsig" "$UNALIGNED_APK" "$ALIGNED_APK"

"$APKSIGNER" verify "$OUT_APK"
echo "$OUT_APK"
