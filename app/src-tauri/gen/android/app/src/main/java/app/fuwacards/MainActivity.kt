package app.fuwacards

import android.content.Context
import android.net.wifi.WifiManager
import android.os.Bundle
import androidx.activity.enableEdgeToEdge

class MainActivity : TauriActivity() {
  // Sync: many phones drop broadcasts on the Wi-Fi unless an app asks for them. While the app is open it does,
  // so other devices can find this phone (phone-to-phone sync); let go as soon as it's in the background.
  private var wifiLock: WifiManager.MulticastLock? = null

  override fun onResume() {
    super.onResume()
    try {
      val lock = wifiLock ?: (applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager)
        .createMulticastLock("fuwa-cards-sync").also { it.setReferenceCounted(false); wifiLock = it }
      lock.acquire()
    } catch (_: Exception) {
      // No Wi-Fi here: sync just won't find anything.
    }
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
  }

  override fun onPause() {
    super.onPause()
    try { wifiLock?.release() } catch (_: Exception) {}
  }
}
