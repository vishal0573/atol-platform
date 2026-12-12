# R8 keep rules for release builds (isMinifyEnabled + isShrinkResources).
# Most Flutter plugins ship consumer rules; the rules below are the ones that
# need to be explicit. Verify with: flutter build apk --release --flavor partner

# Flutter embedding and plugin registrant
-keep class io.flutter.app.** { *; }
-keep class io.flutter.plugin.** { *; }
-keep class io.flutter.util.** { *; }
-keep class io.flutter.view.** { *; }
-keep class io.flutter.embedding.** { *; }
-keep class io.flutter.plugins.GeneratedPluginRegistrant { *; }

# Play Core deferred components: referenced by the Flutter engine, not used here.
-dontwarn com.google.android.play.core.**
-dontwarn io.flutter.embedding.engine.deferredcomponents.**

# Firebase Cloud Messaging (firebase_core, firebase_messaging)
-keep class io.flutter.plugins.firebase.messaging.** { *; }
-keep class io.flutter.plugins.firebase.core.** { *; }
-keep class com.google.firebase.messaging.FirebaseMessagingService { *; }
-keep class com.google.firebase.messaging.RemoteMessage { *; }
-keep class com.google.firebase.provider.FirebaseInitProvider { *; }
-keepattributes Signature, *Annotation*, EnclosingMethod, InnerClasses
-dontwarn com.google.firebase.**
-dontwarn com.google.android.gms.**

# flutter_local_notifications: stores scheduled notifications as JSON with gson
# TypeToken generics and reads them back by reflection.
-keep class com.dexterous.** { *; }
-keep class com.google.gson.reflect.TypeToken { *; }
-keep class * extends com.google.gson.reflect.TypeToken
-keep class com.google.gson.** { *; }
-keepclassmembers,allowobfuscation class * {
    @com.google.gson.annotations.SerializedName <fields>;
}
-dontwarn com.google.gson.**

# sqlite3_flutter_libs / drift: native sqlite3 is loaded over JNI/FFI
-keep class eu.simonbinder.sqlite3_flutter_libs.** { *; }
-keep class org.sqlite.** { *; }
-keepclasseswithmembernames class * {
    native <methods>;
}

# speech_to_text: recognition listener callbacks are invoked by the system
-keep class com.csdcorp.speech_to_text.** { *; }
-keep class android.speech.** { *; }

# flutter_secure_storage: Android keystore + tink-style ciphers by name
-keep class com.it_nomads.fluttersecurestorage.** { *; }
-keep class androidx.security.crypto.** { *; }
-keep class * extends com.google.crypto.tink.shaded.protobuf.GeneratedMessageLite { *; }
-dontwarn com.google.errorprone.annotations.**
-dontwarn javax.annotation.**

# local_auth (biometric prompt), file_picker, url_launcher, connectivity,
# device_info, package_info, path_provider, shared_preferences: shipped
# consumer rules cover them; the embedding keeps above are enough.
-keep class androidx.biometric.** { *; }
-keep class androidx.fragment.app.** { *; }
-dontwarn androidx.biometric.**

# Sentry (sentry_flutter): native SDK reads its config and integrations by name
-keep class io.sentry.** { *; }
-keep class io.sentry.flutter.** { *; }
-dontwarn io.sentry.**

# Kotlin / coroutines / okio / misc warnings seen on release builds
-dontwarn kotlin.**
-dontwarn kotlinx.**
-dontwarn org.conscrypt.**
-dontwarn org.bouncycastle.**
-dontwarn org.openjsse.**

# Keep line numbers for readable crash stack traces (uploaded with the mapping file)
-keepattributes SourceFile, LineNumberTable
-renamesourcefileattribute SourceFile
