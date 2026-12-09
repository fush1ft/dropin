# sherpa-onnx's native code reads its Kotlin config/result classes through JNI
# by field and method name (e.g. KeywordSpotterConfig.maxActivePaths), so R8
# must not rename or strip anything in the package.
-keep class com.k2fsa.sherpa.onnx.** { *; }
