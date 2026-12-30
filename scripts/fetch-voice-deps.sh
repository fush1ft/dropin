#!/usr/bin/env bash
# Downloads the on-device voice dependencies that are too large to commit:
#   - sherpa-onnx (Apache-2.0) Android AAR: Java API classes + arm64 native libs
#   - the English keyword-spotting model used for "Hey DropIn"
#   - Silero VAD (MIT), which tells when the question after it has ended
# Every download is pinned to a version and checked against a SHA-256 hash.
set -euo pipefail

SHERPA_VERSION="2.0.3"
SHERPA_AAR_URL="https://github.com/k2-fsa/sherpa-onnx/releases/download/v${SHERPA_VERSION}/sherpa-onnx-${SHERPA_VERSION}.aar"
SHERPA_AAR_SHA256="4c766e2e74c9d33d595338c21fe3b305c73ba45d47e96a235675c33142a2ec50"

KWS_NAME="sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01"
KWS_URL="https://github.com/k2-fsa/sherpa-onnx/releases/download/kws-models/${KWS_NAME}.tar.bz2"
KWS_SHA256="f170013b4716e41b62b9bfd809687c207cef798ef9bc6534d524e17af9b6561a"

VAD_URL="https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/silero_vad.onnx"
VAD_SHA256="9e2449e1087496d8d4caba907f23e0bd3f78d91fa552479bb9c23ac09cbb1fd6"

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
MODULE="${ROOT}/modules/dropin-voice/android"
LIBS="${MODULE}/libs"
JNI="${MODULE}/src/main/jniLibs/arm64-v8a"
ASSETS="${MODULE}/src/main/assets/kws"
CACHE="${ROOT}/.cache/voice-deps"

if [[ -f "${LIBS}/sherpa-onnx-classes.jar" && -f "${JNI}/libsherpa-onnx-jni.so" && -f "${ASSETS}/tokens.txt" && -f "${ASSETS}/silero_vad.onnx" ]]; then
  echo "Voice dependencies already present."
  exit 0
fi

mkdir -p "${CACHE}" "${LIBS}" "${JNI}" "${ASSETS}"

fetch() { # url sha256 destination
  if [[ ! -f "$3" ]] || ! echo "$2  $3" | sha256sum -c --status; then
    echo "Downloading $1"
    curl -fsSL --retry 3 -o "$3.part" "$1"
    mv "$3.part" "$3"
  fi
  echo "$2  $3" | sha256sum -c --quiet
}

fetch "${SHERPA_AAR_URL}" "${SHERPA_AAR_SHA256}" "${CACHE}/sherpa-onnx.aar"
fetch "${KWS_URL}" "${KWS_SHA256}" "${CACHE}/kws.tar.bz2"
fetch "${VAD_URL}" "${VAD_SHA256}" "${CACHE}/silero_vad.onnx"
cp "${CACHE}/silero_vad.onnx" "${ASSETS}/"

# AAR: keep the Java/Kotlin API classes and the arm64 native libraries.
rm -rf "${CACHE}/aar" && mkdir -p "${CACHE}/aar"
unzip -q -o "${CACHE}/sherpa-onnx.aar" -d "${CACHE}/aar"
cp "${CACHE}/aar/classes.jar" "${LIBS}/sherpa-onnx-classes.jar"
cp "${CACHE}/aar/jni/arm64-v8a/"*.so "${JNI}/"

# Model: int8 weights and tokens. keywords.txt is committed (generated with the
# model's bpe.model, see docs/PLAN.md), so it is not overwritten here.
tar -xjf "${CACHE}/kws.tar.bz2" -C "${CACHE}"
for f in encoder decoder joiner; do
  cp "${CACHE}/${KWS_NAME}/${f}-epoch-12-avg-2-chunk-16-left-64.int8.onnx" "${ASSETS}/"
done
cp "${CACHE}/${KWS_NAME}/tokens.txt" "${ASSETS}/"

echo "Voice dependencies ready."
