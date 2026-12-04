plugins {
    id("com.android.application")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
}

// Push (FCM): google-services.json is not in git (docs/runbooks/push-notifications.md). Without it the build skips
// the plugin and the app runs with push switched off. Either one shared file in app/, or one per flavor in
// app/src/<flavor>/ (all three needed, because the plugin processes every flavor).
val flavorNames = listOf("partner", "team", "management")
val hasSharedFirebaseConfig = file("google-services.json").exists()
val hasFlavorFirebaseConfig = flavorNames.all { file("src/$it/google-services.json").exists() }
if (hasSharedFirebaseConfig || hasFlavorFirebaseConfig) {
    apply(plugin = "com.google.gms.google-services")
}

android {
    namespace = "com.atol.atol_mobile"
    compileSdk = flutter.compileSdkVersion
    ndkVersion = flutter.ndkVersion

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
        // flutter_local_notifications uses java.time on older Android versions
        isCoreLibraryDesugaringEnabled = true
    }

    defaultConfig {
        // TODO: Specify your own unique Application ID (https://developer.android.com/studio/build/application-id.html).
        // You can update the following values to match your application needs.
        // For more information, see: https://flutter.dev/to/review-gradle-config.
        minSdk = flutter.minSdkVersion
        targetSdk = flutter.targetSdkVersion
        versionCode = flutter.versionCode
        versionName = flutter.versionName
    }

    flavorDimensions += "app"
    productFlavors {
        create("partner") {
            dimension = "app"
            applicationId = "com.atol.partner"
            manifestPlaceholders["appName"] = "ATOL Partner"
        }
        create("team") {
            dimension = "app"
            applicationId = "com.atol.team"
            manifestPlaceholders["appName"] = "ATOL Team"
        }
        create("management") {
            dimension = "app"
            applicationId = "com.atol.management"
            manifestPlaceholders["appName"] = "ATOL Management"
        }
    }

    buildTypes {
        release {
            // TODO: Add your own signing config for the release build.
            // Signing with the debug keys for now, so `flutter run --release` works.
            signingConfig = signingConfigs.getByName("debug")
        }
    }
}

kotlin {
    compilerOptions {
        jvmTarget = org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17
    }
}

flutter {
    source = "../.."
}

dependencies {
    coreLibraryDesugaring("com.android.tools:desugar_jdk_libs:2.1.4")
}
