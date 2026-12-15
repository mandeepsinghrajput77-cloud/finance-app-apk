package com.mandeep.financetracker;

import android.os.Bundle;
import android.view.Gravity;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.widget.FrameLayout;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;
import com.startapp.sdk.ads.banner.Banner;
import com.startapp.sdk.adsbase.Ad;
import com.startapp.sdk.adsbase.StartAppAd;
import com.startapp.sdk.adsbase.StartAppSDK;
import com.startapp.sdk.adsbase.adlisteners.AdDisplayListener;
import com.startapp.sdk.adsbase.adlisteners.AdEventListener;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        StartAppSDK.initParams(this, "211911785")
            .setReturnAdsEnabled(false)
            .init();
        StartAppSDK.setTestAdsEnabled(false);

        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().addJavascriptInterface(new StartIoBridge(), "StartIoBridge");
        }

        FrameLayout.LayoutParams bannerParams = new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT,
            ViewGroup.LayoutParams.WRAP_CONTENT,
            Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL
        );
        Banner startAppBanner = new Banner(this);
        addContentView(startAppBanner, bannerParams);

        StartAppAd.enableAutoInterstitial();
    }

    private void notifyJs(final boolean ok) {
        runOnUiThread(() -> {
            if (getBridge() != null && getBridge().getWebView() != null) {
                getBridge().getWebView().evaluateJavascript(
                    "if(window.onStartIoRewardResult) window.onStartIoRewardResult(" + (ok ? "true" : "false") + ");",
                    null
                );
            }
        });
    }

    private class StartIoBridge {
        @JavascriptInterface
        public void showRewarded() {
            runOnUiThread(() -> {
                final boolean[] completed = { false };
                StartAppAd rewardedAd = new StartAppAd(MainActivity.this);
                rewardedAd.setVideoListener(() -> completed[0] = true);
                rewardedAd.loadAd(StartAppAd.AdMode.REWARDED_VIDEO, new AdEventListener() {
                    @Override
                    public void onReceiveAd(Ad ad) {
                        rewardedAd.showAd(new AdDisplayListener() {
                            @Override public void adHidden(Ad ad) { notifyJs(completed[0]); }
                            @Override public void adDisplayed(Ad ad) {}
                            @Override public void adClicked(Ad ad) { completed[0] = true; }
                            @Override public void adNotDisplayed(Ad ad) { notifyJs(true); }
                        });
                    }
                    @Override
                    public void onFailedToReceiveAd(Ad ad) {
                        notifyJs(true);
                    }
                });
            });
        }
    }
}
