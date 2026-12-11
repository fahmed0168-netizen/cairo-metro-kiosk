set -e
SDK=/tmp/sdk
BT=$SDK/build-tools/33.0.2
PLAT=$SDK/platforms/android-33/android.jar
export JAVA_HOME=/tmp/sdk/jdk-17.0.21.1+2
export PATH=$JAVA_HOME/bin:$PATH
APP=${APP_DIR:-/downloads/metro-kiosk/app}
KS=${KS_PATH:-/downloads/metro-kiosk/keystore.jks}
KSPASS=${KS_PASS:-metrokiosk}
OUT=/downloads/metro-kiosk/build
rm -rf $OUT/gen $OUT/classes $OUT/base.apk $OUT/*.dex $OUT/unsigned.apk $OUT/aligned.apk
mkdir -p $OUT/gen $OUT/classes
if [ -d $APP/res ]; then $BT/aapt2 compile --dir $APP/res -o $OUT/res.zip; RESARG="-R $OUT/res.zip"; else RESARG=""; fi
$BT/aapt2 link -o $OUT/base.apk -I $PLAT --manifest $APP/AndroidManifest.xml -A $APP/assets $RESARG --java $OUT/gen --min-sdk-version 24 --target-sdk-version 33
javac -source 8 -target 8 -bootclasspath $PLAT -d $OUT/classes $(find $APP/src $OUT/gen -name '*.java')
$BT/d8 --lib $PLAT --min-api 24 --output $OUT $(find $OUT/classes -name '*.class')
cp $OUT/base.apk $OUT/unsigned.apk
(cd $OUT && zip -q -j unsigned.apk classes.dex)
$BT/zipalign -f 4 $OUT/unsigned.apk $OUT/aligned.apk
if [ ! -f "$KS" ]; then
  keytool -genkeypair -keystore "$KS" -alias metro -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass "$KSPASS" -keypass "$KSPASS" -dname "CN=Metro Kiosk, O=Instinct, C=EG" >/dev/null 2>&1
fi
$BT/apksigner sign --ks "$KS" --ks-pass pass:"$KSPASS" --key-pass pass:"$KSPASS" --out $OUT/metro-kiosk-0.1.apk $OUT/aligned.apk
$BT/apksigner verify --print-certs $OUT/metro-kiosk-0.1.apk | head -3
$BT/aapt2 dump badging $OUT/metro-kiosk-0.1.apk | head -6
ls -la $OUT/metro-kiosk-0.1.apk
