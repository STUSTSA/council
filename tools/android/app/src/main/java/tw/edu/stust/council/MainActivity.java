package tw.edu.stust.council;

import android.Manifest;
import android.app.Activity;
import android.app.NotificationManager;
import android.content.pm.PackageManager;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import androidx.browser.customtabs.CustomTabsIntent;

import com.google.firebase.FirebaseApp;
import com.google.firebase.messaging.FirebaseMessaging;

import java.security.SecureRandom;
import java.util.regex.Pattern;

/**
 * Working（學生會會務數位系統）的安卓外殼：WebView 滿版顯示網站，上下系統列的顏色跟著網頁主題色。
 * - 只載入 https://stustsa.github.io/council/ ；其他網址一律丟給 Chrome／系統瀏覽器。
 * - Google 不讓內嵌畫面登入：網頁呼叫 CouncilApp.login() 時，這裡開 Chrome 跑 app-login.html（帶一次性 nonce），
 *   登入完成後用「指定本 App 套件名」的 intent 把 Google ID 憑證交回來；nonce 對得上、10 分鐘內、只能用一次才接受。
 */
public class MainActivity extends Activity {
    static final String PREFIX = "https://stustsa.github.io/council/";
    static final String HOME = PREFIX + "home.html";
    static final String LOGIN = PREFIX + "app-login.html";
    private static final Pattern TOKEN = Pattern.compile("^[A-Za-z0-9._-]{20,4096}$");
    private static final Pattern NONCE = Pattern.compile("^[A-Za-z0-9_-]{16,64}$");
    private static final Pattern RGB = Pattern.compile("^rgba?\\(\\s*(\\d{1,3})\\s*[, ]\\s*(\\d{1,3})\\s*[, ]\\s*(\\d{1,3}).*\\)$");
    private static final long NONCE_MS = 10 * 60 * 1000L;
    private static final Pattern FCM = Pattern.compile("^[A-Za-z0-9_:-]{20,4096}$");
    private static final int REQ_NOTIFY = 21;

    private FrameLayout root;
    private String insetCss = "";
    private WebView web;
    private BackHelper back;
    private static final String PREFS = "login";   /* App 私有的 SharedPreferences：撐得過程序被系統殺掉，別的 App 讀不到 */

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        Window w = getWindow();
        if (Build.VERSION.SDK_INT >= 30) {
            w.setDecorFitsSystemWindows(false);
        } else {
            w.getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
        w.setStatusBarColor(Color.TRANSPARENT);
        w.setNavigationBarColor(Color.TRANSPARENT);
        if (Build.VERSION.SDK_INT >= 29) w.setNavigationBarContrastEnforced(false);

        root = new FrameLayout(this);
        root.setOnApplyWindowInsetsListener((v, ins) -> {
            int t, r, b, l, nav, kb;
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets sys = ins.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                int ime = ins.getInsets(WindowInsets.Type.ime()).bottom;
                t = sys.top; l = sys.left; r = sys.right; nav = sys.bottom;
                kb = ime > nav ? ime : 0;
            } else {
                t = ins.getSystemWindowInsetTop(); l = ins.getSystemWindowInsetLeft(); r = ins.getSystemWindowInsetRight();
                nav = ins.getStableInsetBottom();
                kb = ins.getSystemWindowInsetBottom() > nav ? ins.getSystemWindowInsetBottom() : 0;
            }
            /* 內容滿版延伸到系統列底下；只有鍵盤出現時才把底部縮上去，避免擋住輸入框 */
            v.setPadding(0, 0, 0, kb);
            float d = getResources().getDisplayMetrics().density;
            insetCss = "var e=document.documentElement.style;e.setProperty('--sa-top','" + (t / d) + "px');e.setProperty('--sa-left','" + (l / d)
                    + "px');e.setProperty('--sa-right','" + (r / d) + "px');e.setProperty('--sa-bottom','" + (kb > 0 ? 0 : nav / d) + "px');";
            pushInsets();
            return Build.VERSION.SDK_INT >= 30 ? WindowInsets.CONSUMED : ins.consumeSystemWindowInsets();
        });
        web = new WebView(this);
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);
        setBarColor(defaultColor());   /* 要在 setContentView 之後：DecorView 建好了才能設系統列圖示明暗 */

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);   /* WebView 預設要使用者手勢才讓 AudioContext 發聲；介面音效（core/js/sfx.js）在觸控按下的當下就會喚醒，不設的話觸控的 pointerdown 不算手勢、頭一下會沒聲 */
        s.setTextZoom(100);   /* WebView 預設照系統「字型大小」放大文字；網頁的版面是用固定 px 排的，系統字型一變（或換裝置）設定列的字就跟著忽大忽小，固定 100% */
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        CookieManager.getInstance().setAcceptCookie(true);
        web.addJavascriptInterface(new Bridge(), "CouncilApp");
        web.setBackgroundColor(Color.TRANSPARENT);
        web.setDownloadListener((url, ua, cd, mime, len) -> openExternal(Uri.parse(url)));
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                if (!req.isForMainFrame()) return false;
                if (req.getUrl().toString().startsWith(PREFIX)) return false;
                openExternal(req.getUrl());
                return true;
            }

            @Override
            public void onPageStarted(WebView v, String url, Bitmap icon) { pushInsets(); }

            @Override
            public void onPageCommitVisible(WebView v, String url) { pushInsets(); }

            @Override
            public void onPageFinished(WebView v, String url) {
                pushInsets();
                v.evaluateJavascript(
                        "(function(){if(window.__tcObs)return;window.__tcObs=1;"
                        + "function s(){var m=document.querySelector('meta[name=\"theme-color\"]');if(m&&window.CouncilApp)CouncilApp.themeColor(m.content)}"
                        + "s();new MutationObserver(s).observe(document.head,{childList:true,subtree:true,attributes:true,attributeFilter:['content']})})()", null);
                syncBack();
            }

            @Override
            public void doUpdateVisitedHistory(WebView v, String url, boolean reload) { syncBack(); }
        });

        if (Build.VERSION.SDK_INT >= 33) back = new BackHelper(this, web, () -> { if (web.canGoBack()) web.goBack(); });
        String link = siteLink(getIntent());
        if (state != null) web.restoreState(state); else web.loadUrl(link != null ? link : HOME);
        handleIntent(getIntent());
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        if (web != null) web.saveState(out);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        String link = siteLink(intent);
        if (link != null) web.loadUrl(link);
        handleIntent(intent);
    }

    /** 從別的 App 點網站連結進來（manifest 第三個 intent-filter）：只認本站的首頁與看板兩頁，其他一律不理（回 null） */
    private static String siteLink(Intent in) {
        if (in == null || !Intent.ACTION_VIEW.equals(in.getAction()) || in.getData() == null) return null;
        String u = in.getData().toString();
        if (u.equals(PREFIX.substring(0, PREFIX.length() - 1))) return HOME;
        if (!u.startsWith(PREFIX)) return null;
        String p = in.getData().getPath();
        return "/council/".equals(p) || "/council/home.html".equals(p) || "/council/index.html".equals(p) ? u : null;
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack(); else super.onBackPressed();
    }

    /** 網頁裡可以返回上一頁時才接手返回鍵；在最上層時交給系統，才會有「返回桌面」的預測動畫 */
    private void syncBack() {
        if (back != null) back.set(web.canGoBack());
    }

    private int defaultColor() {
        boolean night = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        return night ? 0xFF000000 : 0xFFF5F0E1;
    }

    private void setBarColor(int c) {
        root.setBackgroundColor(c);
        getWindow().setBackgroundDrawable(new ColorDrawable(c));
        boolean light = (0.299 * Color.red(c) + 0.587 * Color.green(c) + 0.114 * Color.blue(c)) / 255 > 0.5;
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController ic = getWindow().getInsetsController();
            if (ic != null) {
                int m = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                ic.setSystemBarsAppearance(light ? m : 0, m);
            }
        } else {
            View d = getWindow().getDecorView();
            int f = d.getSystemUiVisibility();
            int m = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | (Build.VERSION.SDK_INT >= 26 ? View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR : 0);
            d.setSystemUiVisibility(light ? (f | m) : (f & ~m));
        }
    }

    /** 把系統列高度寫成網頁的 CSS 變數（board.css 的 --sa-*），網頁的上下內距用它 */
    private void pushInsets() {
        if (web != null && !insetCss.isEmpty()) web.evaluateJavascript("(function(){" + insetCss + "})()", null);
    }

    private boolean onOurSite() {
        String u = web == null ? null : web.getUrl();
        return u != null && u.startsWith(PREFIX);
    }

    private void openExternal(Uri uri) {
        String sc = uri.getScheme();
        if (!"https".equals(sc) && !"http".equals(sc)) return;
        try { new CustomTabsIntent.Builder().build().launchUrl(this, uri); }
        catch (Exception e) { try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); } catch (Exception ignored) { } }
    }

    private void startLogin() {
        byte[] b = new byte[24];
        new SecureRandom().nextBytes(b);
        String nonce = android.util.Base64.encodeToString(b, android.util.Base64.URL_SAFE | android.util.Base64.NO_WRAP | android.util.Base64.NO_PADDING);
        getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString("nonce", nonce).putLong("at", System.currentTimeMillis()).commit();
        openExternal(Uri.parse(LOGIN + "#n=" + nonce));
    }

    /** 收 app-login.html 交回來的憑證：nonce 一次性、10 分鐘內、格式正確才轉給網頁 */
    private void handleIntent(Intent in) {
        /* 只處理登入交接的 intent（VIEW＋councilapp://auth）；別的 intent（桌面圖示等）不碰目前的 nonce */
        if (in == null || !Intent.ACTION_VIEW.equals(in.getAction())) return;
        Uri d = in.getData();
        if (d == null || !"councilapp".equals(d.getScheme()) || !"auth".equals(d.getHost())) return;
        String id = in.getStringExtra("idToken"), n = in.getStringExtra("nonce");
        in.removeExtra("idToken");
        in.removeExtra("nonce");
        android.content.SharedPreferences sp = getSharedPreferences(PREFS, MODE_PRIVATE);
        String want = sp.getString("nonce", null);
        long at = sp.getLong("at", 0);
        sp.edit().clear().commit();   /* 不管對不對，用過就作廢 */
        if (id == null || n == null || want == null || !want.equals(n) || !NONCE.matcher(n).matches()
                || System.currentTimeMillis() - at > NONCE_MS || !TOKEN.matcher(id).matches() || !onOurSite()) return;
        web.evaluateJavascript("(function t(k){if(window.__councilAppSignIn)window.__councilAppSignIn('" + id
                + "');else if(k>0)setTimeout(function(){t(k-1)},500)})(20)", null);
    }

    /**
     * 存成 PDF：WebView 不支援網頁的 window.print()，網頁（core/js/util.js 的 printDoc）改叫 CouncilApp.print(檔名)。
     * 這裡開系統的列印畫面（印表機選「另存為 PDF」就下載成檔案），內容就是目前的網頁、照網頁的列印樣式（@media print、@page）排。
     * 列印畫面關掉時（印了或取消）送 afterprint 回網頁，讓網頁把畫面排回來。
     */
    private void printPage(String name) {
        String job = name == null ? "" : name.replaceAll("[\\r\\n]+", " ").trim();
        if (job.isEmpty()) job = "Working";
        if (job.length() > 120) job = job.substring(0, 120);
        PrintManager pm = (PrintManager) getSystemService(PRINT_SERVICE);
        if (pm == null || web == null) return;
        final PrintDocumentAdapter a = web.createPrintDocumentAdapter(job);
        PrintDocumentAdapter wrap = new PrintDocumentAdapter() {
            @Override
            public void onStart() { a.onStart(); }

            @Override
            public void onLayout(PrintAttributes o, PrintAttributes n, CancellationSignal c, LayoutResultCallback cb, Bundle extras) { a.onLayout(o, n, c, cb, extras); }

            @Override
            public void onWrite(PageRange[] pages, ParcelFileDescriptor fd, CancellationSignal c, WriteResultCallback cb) { a.onWrite(pages, fd, c, cb); }

            @Override
            public void onFinish() {
                a.onFinish();
                if (web != null) web.evaluateJavascript("dispatchEvent(new Event('afterprint'))", null);
            }
        };
        pm.print(job, wrap, new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build());
    }

    /* ---------- 通知提醒（2026-12-21，每週五更新提醒；網頁那邊是 core/js/push.js、收通知是 PushService） ----------
       res/values/firebase.xml 沒填 Firebase 的 Android 應用程式 ID 時，Firebase 不會啟動，pushState 回 off（網頁顯示「還在設定中」）。 */
    private boolean pushReady() {
        try { return !FirebaseApp.getApps(this).isEmpty(); } catch (Exception e) { return false; }
    }

    private boolean notifyAllowed() {
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return false;
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        return nm == null || Build.VERSION.SDK_INT < 24 || nm.areNotificationsEnabled();
    }

    private String pushStateNow() {
        if (!pushReady()) return "off";
        if (notifyAllowed()) return "granted";
        return Build.VERSION.SDK_INT >= 33 ? "default" : "denied";   /* 13 以前沒有權限視窗：關掉的只能到系統設定開 */
    }

    private void pushEnable() {
        if (!pushReady()) { pushResult("off", null); return; }
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, REQ_NOTIFY);
            return;
        }
        if (!notifyAllowed()) { pushResult("denied", null); return; }
        pushFetch();
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] res) {
        super.onRequestPermissionsResult(code, perms, res);
        if (code != REQ_NOTIFY) return;
        if (res.length > 0 && res[0] == PackageManager.PERMISSION_GRANTED && notifyAllowed()) pushFetch(); else pushResult("denied", null);
    }

    private void pushFetch() {
        try {
            FirebaseMessaging.getInstance().setAutoInitEnabled(true);
            FirebaseMessaging.getInstance().getToken().addOnCompleteListener(t -> {
                String tok = t.isSuccessful() ? t.getResult() : null;
                runOnUiThread(() -> pushResult(tok != null && FCM.matcher(tok).matches() ? "granted" : "error", tok != null && FCM.matcher(tok).matches() ? tok : null));
            });
        } catch (Exception e) { pushResult("error", null); }
    }

    /* 結果交回網頁：代號只含 FCM 的字元（上面的 FCM 檢查過），可以直接放進字串 */
    private void pushResult(String state, String token) {
        if (web == null || !onOurSite()) return;
        web.evaluateJavascript("dispatchEvent(new CustomEvent('app-push',{detail:{state:'" + state + "',token:" + (token == null ? "null" : "'" + token + "'") + "}}))", null);
    }

    private void pushDisable() {
        try { if (pushReady()) FirebaseMessaging.getInstance().deleteToken(); } catch (Exception ignored) { }
    }

    private class Bridge {
        @JavascriptInterface
        public void login() { runOnUiThread(() -> { if (onOurSite()) startLogin(); }); }

        @JavascriptInterface
        public void print(String name) { runOnUiThread(() -> { if (onOurSite()) printPage(name); }); }

        @JavascriptInterface
        public String pushState() { return pushStateNow(); }

        @JavascriptInterface
        public void pushEnable() { runOnUiThread(() -> { if (onOurSite()) MainActivity.this.pushEnable(); }); }

        @JavascriptInterface
        public void pushDisable() { runOnUiThread(() -> { if (onOurSite()) MainActivity.this.pushDisable(); }); }

        /* 試一則：只在這台手機顯示一則本機通知（網頁「通知提醒」的「試一則通知」） */
        @JavascriptInterface
        public void pushTest(String title, String body) {
            runOnUiThread(() -> { if (onOurSite() && notifyAllowed()) PushService.show(MainActivity.this, title, body, HOME, "push-test"); });
        }

        /* 手機的系統配色（Material You，Android 12 起）：網頁「配合裝置」的顏色（core/js/theme.js 的 seeds）。
           依序是主色、第三色、中性、中性偏色的 500 階，"#rrggbb" 用逗號隔開；更舊的 Android 沒有，回空字串，網頁用米黃。
           換桌布、換配色時系統會重建這個畫面、網頁重新載入，所以不用另外通知 */
        @JavascriptInterface
        public String systemColors() {
            if (Build.VERSION.SDK_INT < 31) return "";
            int[] ids = { android.R.color.system_accent1_500, android.R.color.system_accent3_500, android.R.color.system_neutral1_500, android.R.color.system_neutral2_500 };
            StringBuilder s = new StringBuilder();
            for (int id : ids) s.append(s.length() > 0 ? "," : "").append(String.format(java.util.Locale.ROOT, "#%06x", getColor(id) & 0xFFFFFF));
            return s.toString();
        }

        @JavascriptInterface
        public void themeColor(String c) {
            final int col = parseColor(c);
            if (col == 0) return;
            runOnUiThread(() -> { if (onOurSite()) setBarColor(col); });
        }
    }

    /** meta theme-color 可能是 #rgb、#rrggbb 或 rgb(...)；看不懂就回 0（不更新） */
    static int parseColor(String c) {
        if (c == null) return 0;
        c = c.trim();
        try {
            if (c.matches("^#[0-9a-fA-F]{3}$")) c = "#" + c.charAt(1) + c.charAt(1) + c.charAt(2) + c.charAt(2) + c.charAt(3) + c.charAt(3);
            if (c.matches("^#[0-9a-fA-F]{6}$")) return Color.parseColor(c);
            java.util.regex.Matcher m = RGB.matcher(c);
            if (m.matches()) return Color.rgb(Math.min(255, Integer.parseInt(m.group(1))), Math.min(255, Integer.parseInt(m.group(2))), Math.min(255, Integer.parseInt(m.group(3))));
        } catch (Exception ignored) { }
        return 0;
    }
}
