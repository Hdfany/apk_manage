package com.seoho.vocab;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.view.View;
import android.view.Window;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;

import androidx.activity.OnBackPressedCallback;
import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.webkit.WebSettingsCompat;
import androidx.webkit.WebViewFeature;

import java.util.Locale;

public class MainActivity extends AppCompatActivity {

    private static final String START_URL =
            "https://script.google.com/macros/s/AKfycbwaOLjWbR_wSKYfp_604ALvpOOK-zbhXVquYacAMM1wpFr8Mo8AKyL_TId6eJWtdqu6/exec";

    private static final int DEFAULT_DARK_BG = Color.parseColor("#09090B");
    private static final int DEFAULT_LIGHT_BG = Color.parseColor("#F4F7FB");

    // Google Apps Script 상단 안내 바의 닫기(×) 버튼만 안전하게 클릭 (style/display 변경 일절 없음)
    private static final String CLICK_GAS_CLOSE_JS =
            "(function(){"
            + "try{"
            + "var btns=document.querySelectorAll('[aria-label],button,[role=\"button\"],.warning-bar-close,.close');"
            + "for(var i=0;i<btns.length;i++){"
            + "var b=btns[i];"
            + "if(!b||b.tagName==='A')continue;"
            + "var label=(b.getAttribute('aria-label')||'')+' '+(b.getAttribute('title')||'')+' '+(b.className||'');"
            + "if(!/닫기|Close|close|dismiss/i.test(label))continue;"
            + "var cur=b,hasGasText=false,hasIframe=false;"
            + "for(var d=0;d<6&&cur;d++){"
            + "if(cur.querySelector&&cur.querySelector('iframe')){hasIframe=true;break;}"
            + "if((cur.innerText||'').indexOf('Google Apps Script')!==-1){hasGasText=true;break;}"
            + "cur=cur.parentElement;"
            + "}"
            + "if(hasGasText&&!hasIframe){b.click();return 'clicked';}"
            + "}"
            + "return 'none';"
            + "}catch(e){return 'error';}"
            + "})();";

    private FrameLayout rootContainer;
    private WebView webView;
    private ProgressBar progressBar;
    private LinearLayout errorOverlay;
    private FrameLayout splashOverlay;
    private WebView splashWebView;
    private TextToSpeech tts;
    private volatile boolean ttsReady = false;

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private boolean splashDismissed = false;
    private boolean fadeScheduledAfterClick = false;
    private boolean bannerClickScheduled = false;

    private boolean mainFrameError = false;
    private String lastFailedUrl = START_URL;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // 과제 알림(오후 3시/8시) 예약 + 알림 권한 요청
        try {
            TaskReminderScheduler.scheduleAll(this);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                    && ContextCompat.checkSelfPermission(
                            this, Manifest.permission.POST_NOTIFICATIONS)
                            != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(
                        this,
                        new String[]{Manifest.permission.POST_NOTIFICATIONS},
                        1001);
            }
        } catch (Exception ignored) {
        }

        try {
            // Edge-to-edge 설정 후 상태바/하단바/노치/키보드 Insets 패딩으로 겹침 방지
            WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
            setContentView(R.layout.activity_main);

            rootContainer = findViewById(R.id.rootContainer);
            webView = findViewById(R.id.webView);
            progressBar = findViewById(R.id.progressBar);
            errorOverlay = findViewById(R.id.errorOverlay);
            splashOverlay = findViewById(R.id.splashOverlay);
            splashWebView = findViewById(R.id.splashWebView);
            // 서호가 만든 splash.html 스플래시 (assets, 외부 리소스 없음)
            splashWebView.setBackgroundColor(((getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES) ? DEFAULT_DARK_BG : DEFAULT_LIGHT_BG);
            splashWebView.getSettings().setJavaScriptEnabled(false);
            splashWebView.loadUrl("file:///android_asset/splash.html");
            Button retryButton = findViewById(R.id.retryButton);

            // 초기 기기 다크/라이트 모드 상태에 맞춰 상태바·내비바·루트 배경 즉시 동기화
            boolean initialDark = (getResources().getConfiguration().uiMode
                    & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
            applySystemBarTheme(initialDark, null);

            ViewCompat.setOnApplyWindowInsetsListener(rootContainer, (view, windowInsets) -> {
                Insets insets = windowInsets.getInsets(
                        WindowInsetsCompat.Type.systemBars()
                                | WindowInsetsCompat.Type.displayCutout()
                                | WindowInsetsCompat.Type.ime()
                );
                view.setPadding(insets.left, insets.top, insets.right, insets.bottom);
                return WindowInsetsCompat.CONSUMED;
            });

            configureWebView();

            retryButton.setOnClickListener(v -> {
                mainFrameError = false;
                errorOverlay.setVisibility(View.GONE);
                webView.setVisibility(View.VISIBLE);
                String target = (lastFailedUrl != null && isAllowedUrl(Uri.parse(lastFailedUrl)))
                        ? lastFailedUrl
                        : START_URL;
                webView.loadUrl(target);
            });

            // 뒤로가기: history.pushState/popstate 및 웹 기록과 자연스럽게 연동
            getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
                @Override
                public void handleOnBackPressed() {
                    if (webView.canGoBack()) {
                        if (errorOverlay.getVisibility() == View.VISIBLE) {
                            errorOverlay.setVisibility(View.GONE);
                            webView.setVisibility(View.VISIBLE);
                            mainFrameError = false;
                        }
                        webView.goBack();
                    } else {
                        finish();
                    }
                }
            });

            if (savedInstanceState != null) {
                webView.restoreState(savedInstanceState);
            } else {
                webView.loadUrl(START_URL);
            }

            // 네이티브 TTS 초기화 (반드시 loadUrl 이후, try/catch 보호)
            try {
                tts = new TextToSpeech(this, status -> {
                    if (status == TextToSpeech.SUCCESS) {
                        ttsReady = true;
                        try {
                            if (tts != null) {
                                tts.setLanguage(Locale.US);
                                tts.setSpeechRate(0.92f);
                            }
                        } catch (Exception ignored) {
                        }
                    }
                });
            } catch (Exception ignored) {
                tts = null;
                ttsReady = false;
            }
        } catch (Exception e) {
            hideSplashImmediately();
        }
    }

    /**
     * 안드로이드 상단 상태바·하단 내비바 및 루트 배경색을 웹앱 테마와 실시간 동기화.
     */
    @SuppressWarnings("deprecation")
    private void applySystemBarTheme(boolean isDark, String bgHex) {
        final int targetColor = resolveThemeColor(isDark, bgHex);
        runOnUiThread(() -> {
            try {
                Window window = getWindow();
                if (window != null) {
                    window.setStatusBarColor(targetColor);
                    window.setNavigationBarColor(targetColor);
                    WindowInsetsControllerCompat controller =
                            WindowCompat.getInsetsController(window, window.getDecorView());
                    if (controller != null) {
                        controller.setAppearanceLightStatusBars(!isDark);
                        controller.setAppearanceLightNavigationBars(!isDark);
                    }
                }
                if (rootContainer != null) {
                    rootContainer.setBackgroundColor(targetColor);
                }
                if (webView != null) {
                    webView.setBackgroundColor(targetColor);
                }
            } catch (Exception ignored) {
            }
        });
    }

    private int resolveThemeColor(boolean isDark, String bgHex) {
        if (bgHex != null) {
            String trimmed = bgHex.trim();
            if (trimmed.matches("^#([0-9a-fA-F]{6}|[0-9a-fA-F]{8})$")) {
                try {
                    return Color.parseColor(trimmed);
                } catch (IllegalArgumentException ignored) {
                }
            }
        }
        return isDark ? DEFAULT_DARK_BG : DEFAULT_LIGHT_BG;
    }

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @SuppressWarnings("deprecation")
    private void configureWebView() {
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);                 // localStorage 필수
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false); // 발음 오디오 자동 재생 허용
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);

        // 다크 모드 강제 반전 방지 (크리스마스 카드 등의 색상 변형 차단)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            settings.setForceDark(WebSettings.FORCE_DARK_OFF);
        }
        if (WebViewFeature.isFeatureSupported(WebViewFeature.FORCE_DARK)) {
            WebSettingsCompat.setForceDark(settings, WebSettingsCompat.FORCE_DARK_OFF);
        }
        if (WebViewFeature.isFeatureSupported(WebViewFeature.ALGORITHMIC_DARKENING)) {
            WebSettingsCompat.setAlgorithmicDarkeningAllowed(settings, false);
        }

        // Google Apps Script 웹앱 리다이렉트 및 샌드박스 iframe 쿠키 허용
        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        cookieManager.setAcceptThirdPartyCookies(webView, true);

        // 안전한 네이티브 TTS 및 테마 동기화 브리지 등록
        try {
            webView.addJavascriptInterface(new TtsBridge(), "AndroidTTS");
            webView.addJavascriptInterface(new ThemeBridge(), "AndroidTheme");
            webView.addJavascriptInterface(new NotifyBridge(), "AndroidNotify");
        } catch (Exception ignored) {
        }

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                // 허용 도메인만 앱 내에서 이동, 그 외 모든 외부 사이트/앱 링크는 차단(무시)
                return !isAllowedUrl(uri);
            }

            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap favicon) {
                super.onPageStarted(view, url, favicon);
                if (url != null && url.equals(lastFailedUrl)) {
                    mainFrameError = false;
                }
                progressBar.setVisibility(View.VISIBLE);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                progressBar.setVisibility(View.GONE);
                if (!mainFrameError) {
                    errorOverlay.setVisibility(View.GONE);
                    webView.setVisibility(View.VISIBLE);
                }
                CookieManager.getInstance().flush();

                if (!splashDismissed && !bannerClickScheduled) {
                    bannerClickScheduled = true;
                    // 하드 안전장치: 어떤 예외/지연이 있어도 onPageFinished 이후 최대 3500ms 내 스플래시 해제
                    mainHandler.postDelayed(MainActivity.this::fadeOutSplash, 3500L);

                    if (url != null && url.contains("script.google.com")) {
                        // 0ms, 250ms, 600ms, 1000ms에 안전한 × 버튼 클릭 시도
                        tryClickGasBannerClose(view, 0L);
                        tryClickGasBannerClose(view, 250L);
                        tryClickGasBannerClose(view, 600L);
                        tryClickGasBannerClose(view, 1000L);
                        // clicked 미감지 시 최대 1600ms까지 대기 후 페이드아웃
                        mainHandler.postDelayed(MainActivity.this::fadeOutSplash, 1600L);
                    } else {
                        mainHandler.postDelayed(MainActivity.this::fadeOutSplash, 400L);
                    }
                }
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                super.onReceivedError(view, request, error);
                if (request.isForMainFrame()) {
                    mainFrameError = true;
                    lastFailedUrl = request.getUrl() != null ? request.getUrl().toString() : START_URL;
                    progressBar.setVisibility(View.GONE);
                    webView.setVisibility(View.INVISIBLE);
                    errorOverlay.setVisibility(View.VISIBLE);
                    hideSplashImmediately();
                }
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int newProgress) {
                progressBar.setProgress(newProgress);
                if (newProgress >= 100) {
                    progressBar.setVisibility(View.GONE);
                } else {
                    progressBar.setVisibility(View.VISIBLE);
                }
            }
        });
    }

    private void tryClickGasBannerClose(WebView view, long delayMs) {
        mainHandler.postDelayed(() -> {
            if (splashDismissed || fadeScheduledAfterClick || isFinishing() || isDestroyed() || view == null) {
                return;
            }
            try {
                view.evaluateJavascript(CLICK_GAS_CLOSE_JS, value -> {
                    if (value != null && value.contains("clicked") && !fadeScheduledAfterClick) {
                        fadeScheduledAfterClick = true;
                        // 배너가 완전히 접히는 시간을 위해 400ms 여유 대기 후 페이드아웃
                        mainHandler.postDelayed(MainActivity.this::fadeOutSplash, 400L);
                    }
                });
            } catch (Exception ignored) {
                fadeOutSplash();
            }
        }, delayMs);
    }

    private void stopSplashAnimation() {
        if (splashWebView != null) {
            try {
                splashWebView.stopLoading();
                splashWebView.loadUrl("about:blank");
            } catch (Exception ignored) {
            }
        }
    }

    private void fadeOutSplash() {
        if (splashDismissed) {
            return;
        }
        splashDismissed = true;
        if (splashOverlay == null || splashOverlay.getVisibility() != View.VISIBLE) {
            stopSplashAnimation();
            return;
        }
        try {
            splashOverlay.animate()
                    .alpha(0f)
                    .setDuration(260L)
                    .withEndAction(() -> {
                        stopSplashAnimation();
                        if (splashOverlay != null) {
                            splashOverlay.setVisibility(View.GONE);
                        }
                    })
                    .start();
        } catch (Exception ignored) {
            stopSplashAnimation();
            splashOverlay.setVisibility(View.GONE);
        }
    }

    private void hideSplashImmediately() {
        splashDismissed = true;
        stopSplashAnimation();
        if (splashOverlay != null) {
            splashOverlay.setVisibility(View.GONE);
        }
    }

    /** 개발자 모드 6번: 알림 시안을 실제 알림으로 띄우는 브리지. */
    public class NotifyBridge {
        @JavascriptInterface
        public boolean showPreview(int imageIndex, boolean evening) {
            try {
                return TaskReminderReceiver.showPreviewNotification(
                        getApplicationContext(), imageIndex, evening);
            } catch (Exception e) {
                return false;
            }
        }
    }

    public class ThemeBridge {
        @JavascriptInterface
        public void setDarkMode(boolean isDark, String bgHex) {
            applySystemBarTheme(isDark, bgHex);
        }
    }

    public class TtsBridge {
        @JavascriptInterface
        public void speak(String text, String lang) {
            if (text == null || text.trim().isEmpty()) {
                return;
            }
            final String cleanText = text.trim();
            final String langLower = lang == null ? "" : lang.toLowerCase(Locale.ROOT);
            runOnUiThread(() -> {
                if (tts == null || !ttsReady) {
                    return;
                }
                try {
                    Locale targetLocale = (langLower.contains("gb") || langLower.contains("uk"))
                            ? Locale.UK
                            : Locale.US;
                    int res = tts.setLanguage(targetLocale);
                    if (res == TextToSpeech.LANG_MISSING_DATA || res == TextToSpeech.LANG_NOT_SUPPORTED) {
                        tts.setLanguage(Locale.US);
                    }
                    tts.setSpeechRate(0.92f);
                    tts.speak(cleanText, TextToSpeech.QUEUE_FLUSH, null, "seoho_tts");
                } catch (Exception ignored) {
                }
            });
        }

        @JavascriptInterface
        public void stop() {
            runOnUiThread(() -> {
                try {
                    if (tts != null) {
                        tts.stop();
                    }
                } catch (Exception ignored) {
                }
            });
        }
    }

    private boolean isAllowedUrl(Uri uri) {
        if (uri == null) {
            return false;
        }
        String scheme = uri.getScheme();
        String host = uri.getHost();
        if (scheme == null || host == null) {
            return false;
        }
        if (!"https".equalsIgnoreCase(scheme)) {
            return false;
        }

        String normalized = host.toLowerCase(Locale.ROOT);
        if (normalized.equals("script.google.com")
                || normalized.equals("script.googleusercontent.com")
                || normalized.equals("hdfany.github.io")
                || normalized.equals("drive.google.com")
                || normalized.equals("accounts.google.com")) {
            return true;
        }
        return normalized.equals("googleusercontent.com")
                || normalized.endsWith(".googleusercontent.com");
    }

    @Override
    protected void onSaveInstanceState(@NonNull Bundle outState) {
        super.onSaveInstanceState(outState);
        webView.saveState(outState);
    }

    @Override
    protected void onResume() {
        super.onResume();
        webView.onResume();
        webView.resumeTimers();
    }

    @Override
    protected void onPause() {
        webView.onPause();
        CookieManager.getInstance().flush();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        mainHandler.removeCallbacksAndMessages(null);
        stopSplashAnimation();
        try {
            if (tts != null) {
                tts.stop();
                tts.shutdown();
            }
        } catch (Exception ignored) {
        } finally {
            tts = null;
            ttsReady = false;
        }
        if (webView != null) {
            webView.stopLoading();
            webView.destroy();
        }
        super.onDestroy();
    }
}
