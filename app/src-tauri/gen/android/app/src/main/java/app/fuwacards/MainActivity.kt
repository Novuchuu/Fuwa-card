package app.fuwacards

import android.content.Context
import android.content.Intent
import android.net.wifi.WifiManager
import android.os.Bundle
import android.view.View
import android.view.ViewGroup
import android.annotation.SuppressLint
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge
import androidx.appcompat.app.AppCompatActivity
import app.fuwa.core.AwayPicker
import app.fuwa.core.LocalNetworkPermission
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import app.fuwa.core.BackgroundSync

class MainActivity : TauriActivity() {
  private val localNetwork = LocalNetworkPermission(this)

  // Sync: many phones drop broadcasts on the Wi-Fi unless an app asks for them. While the app is open it does,
  // so other devices can find this phone (phone-to-phone sync); let go as soon as it's in the background.
  private var wifiLock: WifiManager.MulticastLock? = null
  private var awayPicker: AwayPicker? = null

  override fun onResume() {
    super.onResume()
    try {
      val lock = wifiLock ?: (applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager)
        .createMulticastLock("fuwa-cards-sync").also { it.setReferenceCounted(false); wifiLock = it }
      lock.acquire()
    } catch (_: Exception) {
      // No Wi-Fi here: sync just won't find anything.
    }
    if (BackgroundSync.due(this)) {
      window.decorView.post {
        findWebView(window.decorView)?.evaluateJavascript("window.__fuwaDue&&window.__fuwaDue()", null)
      }
    }
  }

  private fun findWebView(view: View): WebView? {
    if (view is WebView) return view
    if (view is ViewGroup) {
      for (i in 0 until view.childCount) {
        findWebView(view.getChildAt(i))?.let { return it }
      }
    }
    return null
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    awayPicker = AwayPicker(this as AppCompatActivity)
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
    PairLinks.take(intent)
    // targetSdk 37 cannot leave edge-to-edge, and env(safe-area-inset-*) stays 0 on WebView before 144.
    // Pad the page by the status bar, the gesture bar and the keyboard, so those bars do not cover it.
    val content = findViewById<View>(android.R.id.content) ?: return
    ViewCompat.setOnApplyWindowInsetsListener(content) { view, insets ->
      val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
      val ime = insets.getInsets(WindowInsetsCompat.Type.ime()).bottom
      view.setPadding(bars.left, bars.top, bars.right, maxOf(bars.bottom, ime))
      WindowInsetsCompat.CONSUMED
    }
    ViewCompat.requestApplyInsets(content)
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    PairLinks.take(intent)
  }

  override fun onPause() {
    super.onPause()
    try { wifiLock?.release() } catch (_: Exception) {}
  }

  @SuppressLint("JavascriptInterface")
  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    localNetwork.attach(webView)
    webView.addJavascriptInterface(PairLinks.Bridge(this), "FuwaPair")
    awayPicker?.let { webView.addJavascriptInterface(it.js, "FuwaAway") }
  }
}
