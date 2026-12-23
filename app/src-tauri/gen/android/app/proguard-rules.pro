# Add project specific ProGuard rules here.
# You can control the set of applied configuration files using the
# proguardFiles setting in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# If your project uses WebView with JS, uncomment the following
# and specify the fully qualified class name to the JavaScript interface
# class:
#-keepclassmembers class fqcn.of.javascript.interface.for.webview {
#   public *;
#}

# Uncomment this to preserve the line number information for
# debugging stack traces.
#-keepattributes SourceFile,LineNumberTable

# If you keep the line number information, uncomment this to
# hide the original source file name.
#-renamesourcefileattribute SourceFile

# fuwa-core background sync (compiled in from the sibling checkout). Rust looks up static
# methods on BackgroundSync over JNI; the manifest registers BackgroundSync$Tick.
-keep class app.fuwa.core.BackgroundSync {
    <init>();
    public static <methods>;
}
-keep class app.fuwa.core.BackgroundSync$Tick {
    <init>();
    public void onReceive(android.content.Context, android.content.Intent);
}
# fuwa-core away folder: Rust calls AwayFolder static methods over JNI by name; R8 must not strip or rename them.
-keep class app.fuwa.core.AwayFolder { *; }
-keep class app.fuwacards.CardsWidget {
    public static void refresh(android.content.Context);
}
-keepattributes JavascriptInterface
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
