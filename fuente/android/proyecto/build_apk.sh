#!/bin/bash
# Compila BeeDJ Piloto (.apk) sin Android Studio: aapt2 + javac + dx + uber-apk-signer
set -e
cd "$(dirname "$0")"
VERSION="${1:-1.0.0}"; CODE="${2:-1}"
T=~/tools
AAPT2=$T/aaptjs3/package/bin/x64/linux/aapt2
ANDROID_JAR=$T/aosp/android-34/android.jar
DX=$(ls $T/d2j/*/lib/dx-*.jar)
SIGNER=$T/uber-apk-signer.jar
KS=beedj-piloto.keystore

rm -rf build && mkdir -p build/gen build/classes assets/www

# 1) web del piloto + íconos
python3 ../build_mobile.py assets/www/index.html
python3 - <<'EOF'
from PIL import Image
import os
src = Image.open("../../../img/logo.png").convert("RGBA")
for name, s in {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}.items():
    os.makedirs(f"res/mipmap-{name}", exist_ok=True)
    src.resize((s, s), Image.LANCZOS).save(f"res/mipmap-{name}/ic_launcher.png")
EOF

# 2) recursos
$AAPT2 compile --dir res -o build/res.zip
$AAPT2 link -I "$ANDROID_JAR" --manifest AndroidManifest.xml --min-sdk-version 24 --target-sdk-version 34 \
  --version-code "$CODE" --version-name "$VERSION" -A assets --java build/gen -o build/base.apk build/res.zip

# 3) código Java -> dex
javac -nowarn -Xlint:-options -source 8 -target 8 -bootclasspath "$ANDROID_JAR" -d build/classes \
  $(find build/gen src -name '*.java')
java -cp "$DX" com.android.dx.command.Main --dex --min-sdk-version=24 --output=build/classes.dex build/classes
(cd build && zip -q -j base.apk classes.dex)

# 4) firma (siempre con la misma clave, para poder actualizar la app encima)
if [ ! -f "$KS" ]; then
  keytool -genkeypair -keystore "$KS" -storepass speedybee -keypass speedybee -alias beedj -keyalg RSA -keysize 2048 \
    -validity 10000 -dname "CN=SpeedyBee, O=SpeedyBee, C=AR" >/dev/null 2>&1
fi
java -jar "$SIGNER" -a build/base.apk -o build/out --ks "$KS" --ksAlias beedj --ksPass speedybee --ksKeyPass speedybee --allowResign >/dev/null
cp build/out/*.apk "BeeDJ_Piloto_${VERSION}.apk"
ls -la "BeeDJ_Piloto_${VERSION}.apk"
