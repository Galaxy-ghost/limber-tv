package app.limber.tv;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.drawable.ColorDrawable;
import android.media.AudioManager;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.util.Log;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.SslErrorHandler;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;

import java.io.ByteArrayInputStream;
import java.util.Collections;
import java.util.Locale;

public final class MainActivity extends Activity {
    private static final String TAG = "LimberTV";
    private static final long SERVER_TIMEOUT_MS = 3000L;
    /** Once the page has arrived, how long an old TV may take to start its script. */
    private static final long START_TIMEOUT_MS = 10000L;
    private static final long START_CHECK_MS = 200L;
    private static final int CLOTH_RED = 0xFFA80A24;

    private static final int STATE_TRYING_SERVER = 0;
    private static final int STATE_LOADING_BUNDLED = 1;
    private static final int STATE_READY_SERVER = 2;
    private static final int STATE_READY_BUNDLED = 3;
    private static final int STATE_STARTING_SERVER = 4;

    private ViewGroup root;
    private WebView webView;
    private AssetServer assetServer;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    private int loadState = STATE_LOADING_BUNDLED;
    private String serverUrl = "";
    private String serverOrigin = "";
    private boolean pendingBackDown;
    private Object backCallback;

    private final Runnable serverTimeout = this::fallbackToBundled;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        setVolumeControlStream(AudioManager.STREAM_MUSIC);

        serverUrl = normalizeServerUrl(BuildConfig.LIMBER_URL);
        serverOrigin = originOf(serverUrl);
        assetServer = new AssetServer(this);

        root = findViewById(android.R.id.content);
        applyImmersiveMode();

        if (Build.VERSION.SDK_INT >= 33) {
            backCallback = Api33.registerBackCallback(this, this::handleBack);
        }

        createAndLoadWebView();
    }

    @Override
    protected void onResume() {
        super.onResume();
        applyImmersiveMode();
        if (webView != null) {
            webView.onResume();
            webView.resumeTimers();
            webView.requestFocus();
        }
    }

    @Override
    protected void onPause() {
        if (webView != null) {
            webView.onPause();
            webView.pauseTimers();
        }
        super.onPause();
    }

    @Override
    public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        if (level >= TRIM_MEMORY_UI_HIDDEN && assetServer != null) {
            assetServer.clearFilmCache();
        }
    }

    @Override
    protected void onDestroy() {
        mainHandler.removeCallbacksAndMessages(null);
        if (Build.VERSION.SDK_INT >= 33 && backCallback != null) {
            Api33.unregisterBackCallback(this, backCallback);
            backCallback = null;
        }
        destroyWebView();
        super.onDestroy();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            applyImmersiveMode();
            if (webView != null) {
                webView.requestFocus();
            }
        }
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        int keyCode = event.getKeyCode();

        if (keyCode == KeyEvent.KEYCODE_BACK) {
            if (event.getAction() == KeyEvent.ACTION_DOWN) {
                if (event.getRepeatCount() == 0) {
                    pendingBackDown = true;
                }
                return true;
            }
            if (event.getAction() == KeyEvent.ACTION_UP) {
                boolean shouldTrigger = pendingBackDown && !event.isCanceled();
                pendingBackDown = false;
                if (shouldTrigger) {
                    handleBack();
                }
                return true;
            }
            return true;
        }

        if (webView == null) {
            return super.dispatchKeyEvent(event);
        }

        if (isOkKey(keyCode)) {
            KeyEvent enter = remapKey(event, KeyEvent.KEYCODE_ENTER);
            return webView.dispatchKeyEvent(enter);
        }

        if (isMediaKey(keyCode)) {
            return webView.dispatchKeyEvent(event);
        }

        return super.dispatchKeyEvent(event);
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        handleBack();
    }

    private void handleBack() {
        if (webView == null
            || (loadState != STATE_READY_SERVER && loadState != STATE_READY_BUNDLED)) {
            finish();
            return;
        }
        final WebView target = webView;
        target.evaluateJavascript("Boolean(window.limberAtHome)", value -> {
            if (isFinishing() || isDestroyed()) {
                return;
            }
            if ("true".equals(value)) {
                finish();
                return;
            }
            if (webView == target) {
                sendEscapeKey(target);
            }
        });
    }

    private void sendEscapeKey(WebView target) {
        long now = SystemClock.uptimeMillis();
        target.dispatchKeyEvent(new KeyEvent(now, now, KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_ESCAPE, 0));
        target.dispatchKeyEvent(new KeyEvent(now, now, KeyEvent.ACTION_UP, KeyEvent.KEYCODE_ESCAPE, 0));
    }

    private void createAndLoadWebView() {
        mainHandler.removeCallbacks(serverTimeout);
        destroyWebView();

        WebView view = new WebView(this);
        view.setBackgroundColor(CLOTH_RED);
        view.setVerticalScrollBarEnabled(false);
        view.setHorizontalScrollBarEnabled(false);
        view.setOverScrollMode(View.OVER_SCROLL_NEVER);
        view.setHapticFeedbackEnabled(false);
        view.setLongClickable(false);
        view.setOnLongClickListener(v -> true);
        view.setFocusable(true);
        view.setFocusableInTouchMode(true);

        configureSettings(view.getSettings());
        if (Build.VERSION.SDK_INT >= 26) {
            Api26.configureWebView(view);
        }
        view.setWebChromeClient(new LimberChromeClient());
        view.setWebViewClient(new LimberWebViewClient(this));
        view.addJavascriptInterface(new Records(getApplicationContext()), "limberShell");

        root.addView(view, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
        ));
        webView = view;

        if (!serverUrl.isEmpty()) {
            loadState = STATE_TRYING_SERVER;
            view.getSettings().setCacheMode(WebSettings.LOAD_DEFAULT);
            hideWebView(view);
            mainHandler.postDelayed(serverTimeout, SERVER_TIMEOUT_MS);
            view.loadUrl(serverUrl);
        } else {
            loadBundled();
        }
    }

    private void destroyWebView() {
        if (webView == null) {
            return;
        }
        WebView old = webView;
        webView = null;
        root.removeView(old);
        old.stopLoading();
        old.removeJavascriptInterface("limberShell");
        old.setWebViewClient(new WebViewClient());
        old.setWebChromeClient(null);
        old.destroy();
    }

    private void loadBundled() {
        mainHandler.removeCallbacks(serverTimeout);
        loadState = STATE_LOADING_BUNDLED;
        if (webView == null) {
            return;
        }
        webView.getSettings().setCacheMode(WebSettings.LOAD_NO_CACHE);
        hideWebView(webView);
        webView.loadUrl(AssetServer.START_URL);
    }

    private void fallbackToBundled() {
        if (loadState == STATE_LOADING_BUNDLED || loadState == STATE_READY_BUNDLED) {
            return;
        }
        mainHandler.removeCallbacks(serverTimeout);
        loadState = STATE_LOADING_BUNDLED;
        if (webView == null) {
            return;
        }
        Log.i(TAG, "Home server unavailable; falling back to bundled app");
        webView.getSettings().setCacheMode(WebSettings.LOAD_NO_CACHE);
        hideWebView(webView);
        webView.stopLoading();
        webView.loadUrl(AssetServer.START_URL);
    }

    private void hideWebView(WebView view) {
        getWindow().setBackgroundDrawable(new ColorDrawable(CLOTH_RED));
        view.setVisibility(View.INVISIBLE);
    }

    private void showWebView(WebView view) {
        view.setVisibility(View.VISIBLE);
        // Once the opaque WebView covers the screen, drop the window background to avoid overdraw.
        getWindow().setBackgroundDrawable(null);
        view.requestFocus();
    }

    private void markReadyIfMatching(WebView view, String url) {
        if (view != webView || url == null) {
            return;
        }
        if (url.startsWith("about:") || url.startsWith("chrome-error:")) {
            return;
        }
        Uri uri = Uri.parse(url);
        if (loadState == STATE_TRYING_SERVER && isServerUri(uri)) {
            loadState = STATE_STARTING_SERVER;
            mainHandler.removeCallbacks(serverTimeout);
            mainHandler.postDelayed(serverTimeout, START_TIMEOUT_MS);
            awaitStart(view);
        } else if (loadState == STATE_LOADING_BUNDLED && AssetServer.isBundledOrigin(uri)) {
            loadState = STATE_READY_BUNDLED;
            showWebView(view);
        }
    }

    /** A page whose script never arrives stays blank, so the page itself has to say that it runs. */
    private void awaitStart(WebView view) {
        if (view != webView || loadState != STATE_STARTING_SERVER) {
            return;
        }
        view.evaluateJavascript("window.limberAtHome === true", value -> {
            if (view != webView || loadState != STATE_STARTING_SERVER) {
                return;
            }
            if (!"true".equals(value)) {
                mainHandler.postDelayed(() -> awaitStart(view), START_CHECK_MS);
                return;
            }
            mainHandler.removeCallbacks(serverTimeout);
            loadState = STATE_READY_SERVER;
            showWebView(view);
        });
    }

    private boolean onServer() {
        return loadState == STATE_TRYING_SERVER
            || loadState == STATE_STARTING_SERVER
            || loadState == STATE_READY_SERVER;
    }

    private boolean isAllowedNavigation(Uri uri) {
        if (uri == null) {
            return false;
        }
        if (AssetServer.isBundledOrigin(uri)) {
            return true;
        }
        return onServer() && isServerUri(uri);
    }

    private boolean isServerUri(Uri uri) {
        return !serverOrigin.isEmpty() && serverOrigin.equals(originOf(uri));
    }

    @SuppressWarnings("deprecation")
    private void applyImmersiveMode() {
        if (Build.VERSION.SDK_INT >= 30) {
            Api30.hideSystemBars(this);
            return;
        }
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                | View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
        );
    }

    @SuppressWarnings("deprecation")
    private static void configureSettings(WebSettings settings) {
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setGeolocationEnabled(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setSupportMultipleWindows(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
    }

    private static boolean isOkKey(int keyCode) {
        return keyCode == KeyEvent.KEYCODE_DPAD_CENTER
            || keyCode == KeyEvent.KEYCODE_ENTER
            || keyCode == KeyEvent.KEYCODE_NUMPAD_ENTER
            || keyCode == KeyEvent.KEYCODE_BUTTON_A;
    }

    private static boolean isMediaKey(int keyCode) {
        switch (keyCode) {
            case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE:
            case KeyEvent.KEYCODE_MEDIA_PLAY:
            case KeyEvent.KEYCODE_MEDIA_PAUSE:
            case KeyEvent.KEYCODE_MEDIA_STOP:
            case KeyEvent.KEYCODE_MEDIA_NEXT:
            case KeyEvent.KEYCODE_MEDIA_PREVIOUS:
            case KeyEvent.KEYCODE_MEDIA_FAST_FORWARD:
            case KeyEvent.KEYCODE_MEDIA_REWIND:
                return true;
            default:
                return false;
        }
    }

    private static KeyEvent remapKey(KeyEvent source, int targetCode) {
        if (source.getKeyCode() == targetCode) {
            return source;
        }
        return new KeyEvent(
            source.getDownTime(),
            source.getEventTime(),
            source.getAction(),
            targetCode,
            source.getRepeatCount(),
            source.getMetaState(),
            source.getDeviceId(),
            source.getScanCode(),
            source.getFlags(),
            source.getSource()
        );
    }

    private static String normalizeServerUrl(String raw) {
        if (raw == null) {
            return "";
        }
        String trimmed = raw.trim();
        if (trimmed.isEmpty()) {
            return "";
        }
        Uri uri = Uri.parse(trimmed);
        String scheme = uri.getScheme();
        if ((!"http".equalsIgnoreCase(scheme) && !"https".equalsIgnoreCase(scheme))
            || uri.getHost() == null || uri.getHost().isEmpty()) {
            return "";
        }
        return trimmed;
    }

    private static String originOf(String url) {
        return url.isEmpty() ? "" : originOf(Uri.parse(url));
    }

    private static String originOf(Uri uri) {
        if (uri == null) {
            return "";
        }
        String scheme = uri.getScheme();
        String host = uri.getHost();
        if (scheme == null || host == null) {
            return "";
        }
        String lowerScheme = scheme.toLowerCase(Locale.US);
        String lowerHost = host.toLowerCase(Locale.US);
        int port = uri.getPort();
        boolean defaultPort = port == -1
            || ("http".equals(lowerScheme) && port == 80)
            || ("https".equals(lowerScheme) && port == 443);
        return defaultPort ? lowerScheme + "://" + lowerHost
            : lowerScheme + "://" + lowerHost + ":" + port;
    }

    /** The home server and the bundled copy are two origins to a WebView. Their records meet here. */
    private static final class Records {
        private static final String KEY = "records";
        private final SharedPreferences store;

        Records(Context context) {
            store = context.getSharedPreferences("limber", Context.MODE_PRIVATE);
        }

        @JavascriptInterface
        public String load() {
            return store.getString(KEY, "");
        }

        @JavascriptInterface
        public void save(String json) {
            store.edit().putString(KEY, json).apply();
        }
    }

    private static final class LimberChromeClient extends WebChromeClient {
        @Override
        public boolean onCreateWindow(
            WebView v, boolean isDialog, boolean isUserGesture, android.os.Message resultMsg
        ) {
            return false;
        }
    }

    private static final class LimberWebViewClient extends WebViewClient {
        private final MainActivity host;

        LimberWebViewClient(MainActivity host) {
            this.host = host;
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (AssetServer.isBundledOrigin(uri)) {
                return host.assetServer.handle(request);
            }
            if (request.isForMainFrame() && !host.isAllowedNavigation(uri)) {
                return new WebResourceResponse("text/plain", "utf-8", 403, "Forbidden",
                    Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
            }
            return null;
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return !host.isAllowedNavigation(request.getUrl());
        }

        @Override
        @SuppressWarnings("deprecation")
        public boolean shouldOverrideUrlLoading(WebView view, String url) {
            return url == null || !host.isAllowedNavigation(Uri.parse(url));
        }

        @Override
        public void onPageCommitVisible(WebView view, String url) {
            host.markReadyIfMatching(view, url);
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            host.markReadyIfMatching(view, url);
        }

        @Override
        public void onReceivedError(
            WebView view, WebResourceRequest request, WebResourceError error
        ) {
            if (view != host.webView || !request.isForMainFrame()) {
                return;
            }
            if (host.onServer()) {
                host.fallbackToBundled();
            } else {
                host.loadBundled();
            }
        }

        @Override
        @SuppressWarnings("deprecation")
        public void onReceivedError(
            WebView view, int errorCode, String description, String failingUrl
        ) {
            if (Build.VERSION.SDK_INT >= 23 || view != host.webView) {
                return;
            }
            if (failingUrl != null && host.isServerUri(Uri.parse(failingUrl))) {
                host.fallbackToBundled();
            }
        }

        @Override
        public void onReceivedHttpError(
            WebView view, WebResourceRequest request, WebResourceResponse errorResponse
        ) {
            if (view != host.webView || !request.isForMainFrame()) {
                return;
            }
            if (errorResponse.getStatusCode() >= 400 && host.onServer()) {
                host.fallbackToBundled();
            }
        }

        @Override
        public void onReceivedSslError(
            WebView view, SslErrorHandler handler, SslError error
        ) {
            handler.cancel();
            if (view == host.webView && host.onServer()) {
                host.fallbackToBundled();
            }
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            Log.w(TAG, "WebView renderer gone; rebuilding WebView");
            if (view == host.webView) {
                host.createAndLoadWebView();
            }
            return true;
        }
    }

    private static final class Api26 {
        static void configureWebView(WebView view) {
            view.getSettings().setSafeBrowsingEnabled(false);
            view.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, true);
        }
    }

    private static final class Api30 {
        static void hideSystemBars(Activity activity) {
            activity.getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController controller = activity.getWindow().getInsetsController();
            if (controller != null) {
                controller.hide(
                    WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars()
                );
                controller.setSystemBarsBehavior(
                    WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                );
            }
        }
    }

    private static final class Api33 {
        static Object registerBackCallback(Activity activity, Runnable onBack) {
            OnBackInvokedCallback callback = onBack::run;
            activity.getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                OnBackInvokedDispatcher.PRIORITY_DEFAULT,
                callback
            );
            return callback;
        }

        static void unregisterBackCallback(Activity activity, Object callback) {
            activity.getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback(
                (OnBackInvokedCallback) callback
            );
        }
    }
}
