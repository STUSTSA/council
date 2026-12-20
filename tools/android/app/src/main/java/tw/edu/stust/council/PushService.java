package tw.edu.stust.council;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;

import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

import java.util.Map;

/**
 * 每週五更新提醒（2026-12-21）：收 Firebase Cloud Messaging 送來的純資料訊息 {title, body, url, tag}，自己顯示通知
 * （送的那端：backend/reminder/remind.js）。點通知用本 App 開那個部門的看板；網址只接受本站，其他一律開首頁。
 * 推播代號由網頁的「通知提醒」開關經 MainActivity 的 pushEnable 取得、存到 Firestore；代號換了，下次開 App 時網頁會重存（core/js/push.js）。
 */
public class PushService extends FirebaseMessagingService {
    static final String CHANNEL = "remind";

    @Override
    public void onMessageReceived(RemoteMessage m) {
        Map<String, String> d = m.getData();
        show(this, d.get("title"), d.get("body"), d.get("url"), d.get("tag"));
    }

    @Override
    public void onNewToken(String token) { /* 不在這裡存：要登入的身分才寫得進 Firestore，交給下次開 App 時的網頁 */ }

    static void show(Context ctx, String title, String body, String url, String tag) {
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        String t = cut(title == null || title.isEmpty() ? "Working" : title, 80);
        String b = cut(body == null || body.isEmpty() ? "有新的提醒" : body, 200);
        String link = url != null && url.startsWith(MainActivity.PREFIX) ? url : MainActivity.HOME;
        String g = tag == null || tag.isEmpty() ? "remind" : cut(tag, 64);
        Notification.Builder nb;
        if (Build.VERSION.SDK_INT >= 26) {
            nm.createNotificationChannel(new NotificationChannel(CHANNEL, ctx.getString(R.string.push_channel), NotificationManager.IMPORTANCE_HIGH));
            nb = new Notification.Builder(ctx, CHANNEL);
        } else {
            nb = new Notification.Builder(ctx).setPriority(Notification.PRIORITY_HIGH).setDefaults(Notification.DEFAULT_ALL);
        }
        Intent open = new Intent(Intent.ACTION_VIEW, Uri.parse(link), ctx, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        PendingIntent pi = PendingIntent.getActivity(ctx, g.hashCode(), open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        nb.setSmallIcon(R.drawable.ic_stat_bell).setContentTitle(t).setContentText(b)
                .setStyle(new Notification.BigTextStyle().bigText(b)).setAutoCancel(true).setContentIntent(pi);
        nm.notify(g, 1, nb.build());
    }

    private static String cut(String s, int n) { return s.length() > n ? s.substring(0, n) : s; }
}
