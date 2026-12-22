#!/usr/bin/env bash
# Native debug symbols in Cardstead's Play bundle (Play Console warned on 4.10.1 that the bundle has none).
# AGP strips the plugins' .so libraries and copies their symbol tables into the .aab with the NDK's llvm tools.
# Without the NDK version AGP asks for, it only logs "Unable to strip the following libraries" and ships no symbols.
#   install          install the NDK named by ndkVersion in mobile/android/app/build.gradle
#   check <file.aab> fail unless the bundle carries native debug symbols
set -euo pipefail
here=$(cd "$(dirname "$0")/.." && pwd)
case "${1:-}" in
  install)
    v=$(sed -n 's/^ *ndkVersion *= *"\([0-9.]*\)".*/\1/p' "$here/mobile/android/app/build.gradle" | head -1)
    test -n "$v" || { echo "::error::ndkVersion not found in mobile/android/app/build.gradle"; exit 1; }
    sdk=${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/usr/local/lib/android/sdk}}
    if [ -d "$sdk/ndk/$v" ]; then echo "NDK $v already installed"; exit 0; fi
    sm=$(ls "$sdk"/cmdline-tools/*/bin/sdkmanager 2>/dev/null | sort -V | tail -1)
    test -n "$sm" || { echo "::error::sdkmanager not found under $sdk"; exit 1; }
    yes | "$sm" --licenses >/dev/null || true
    "$sm" --install "ndk;$v" | tr '\r' '\n' | grep -v '%' | tail -2
    test -d "$sdk/ndk/$v" || { echo "::error::NDK $v did not install"; exit 1; }
    echo "NDK $v installed" ;;
  check)
    aab=${2:?usage: check <file.aab>}
    n=$(unzip -l "$aab" | grep -c 'BUNDLE-METADATA/com.android.tools.build.debugsymbols/.*\.so\.sym' || true)
    if [ "$n" -eq 0 ]; then echo "::error title=No native debug symbols::$aab carries no native debug symbols (Play Console will warn)"; exit 1; fi
    echo "$aab carries native debug symbols for $n libraries:"
    unzip -l "$aab" | grep 'BUNDLE-METADATA/com.android.tools.build.debugsymbols/' | awk '{print "  " $4}' ;;
  *) echo "usage: $0 install | check <file.aab>"; exit 2 ;;
esac
