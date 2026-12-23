package app.fuwacards

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import java.io.File

/** Reads widget.txt written by the app. One widget, resized by the launcher for small, medium, thin and week. */
class CardsWidget : AppWidgetProvider() {
    companion object {
        @JvmStatic
        fun refresh(context: Context) {
            val mgr = AppWidgetManager.getInstance(context)
            val cn = ComponentName(context, CardsWidget::class.java)
            val ids = mgr.getAppWidgetIds(cn)
            if (ids.isEmpty()) return
            context.sendBroadcast(
                Intent(AppWidgetManager.ACTION_APPWIDGET_UPDATE).apply {
                    component = cn
                    putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids)
                }
            )
        }
    }

    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        val text = read(context)
        val lines = text.lines()
        val count = lines.firstOrNull()?.ifBlank { "—" } ?: "—"
        val rest = lines.getOrNull(1) ?: ""
        for (id in ids) {
            val views = RemoteViews(context.packageName, R.layout.widget_cards)
            views.setTextViewText(R.id.widget_count, count)
            views.setTextViewText(R.id.widget_rest, rest)
            manager.updateAppWidget(id, views)
        }
    }

    private fun read(context: Context): String {
        return try {
            val files = listOf(
                File(context.filesDir, "widget.txt"),
                File(context.filesDir, "app.fuwacards/widget.txt")
            )
            files.firstOrNull { it.isFile }?.readText() ?: "Fuwa Cards"
        } catch (_: Exception) {
            "Fuwa Cards"
        }
    }
}
