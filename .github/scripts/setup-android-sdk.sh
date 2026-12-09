#!/usr/bin/env bash
# Use the runner's preinstalled Android SDK; install only what Tauri/Gradle need.
set -euo pipefail

ANDROID_HOME="${ANDROID_HOME:-/usr/local/lib/android/sdk}"
if [[ ! -d "${ANDROID_HOME}" ]]; then
  echo '::error::ANDROID_HOME is not set or not found on this runner.'
  exit 1
fi

SDKMANAGER="$(command -v sdkmanager || true)"
if [[ -z "${SDKMANAGER}" ]]; then
  for candidate in \
    "${ANDROID_HOME}/cmdline-tools/latest/bin/sdkmanager" \
    "${ANDROID_HOME}/cmdline-tools/16.0/bin/sdkmanager" \
    "${ANDROID_HOME}/tools/bin/sdkmanager"; do
    if [[ -x "${candidate}" ]]; then
      SDKMANAGER="${candidate}"
      break
    fi
  done
fi
if [[ -z "${SDKMANAGER}" ]]; then
  echo '::error::sdkmanager not found under ANDROID_HOME.'
  exit 1
fi

export ANDROID_SDK_ROOT="${ANDROID_HOME}"
# sdkmanager closes stdin early; pipefail would treat SIGPIPE from yes as failure.
set +o pipefail
yes | "${SDKMANAGER}" --licenses >/dev/null || true
set -o pipefail

PACKAGES=(
  "platform-tools"
  "platforms;android-37"
  "build-tools;35.0.1"
  "ndk;27.3.13750724"
  "cmake;3.22.1"
)
"${SDKMANAGER}" --install "${PACKAGES[@]}"

NDK_HOME="${ANDROID_HOME}/ndk/27.3.13750724"
if [[ ! -d "${NDK_HOME}" ]]; then
  NDK_HOME="$(find "${ANDROID_HOME}/ndk" -maxdepth 1 -mindepth 1 -type d 2>/dev/null | sort -V | tail -1 || true)"
fi
if [[ -z "${NDK_HOME}" || ! -d "${NDK_HOME}" ]]; then
  echo '::error::Android NDK not found after sdkmanager install.'
  exit 1
fi

{
  echo "ANDROID_SDK_ROOT=${ANDROID_HOME}"
  echo "ANDROID_NDK_HOME=${NDK_HOME}"
  echo "NDK_HOME=${NDK_HOME}"
  echo "PATH=${ANDROID_HOME}/platform-tools:${ANDROID_HOME}/build-tools/35.0.1:${PATH}"
} >> "${GITHUB_ENV}"

echo "Android SDK ready (NDK at ${NDK_HOME})."