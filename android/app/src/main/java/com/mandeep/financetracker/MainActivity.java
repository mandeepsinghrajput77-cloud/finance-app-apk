package com.mandeep.financetracker;

import android.os.Bundle;
import android.view.Gravity;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;
import com.startapp.sdk.ads.banner.Banner;
import com.startapp.sdk.adsbase.StartAppAd;
import com.startapp.sdk.adsbase.StartAppSDK;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        StartAppSDK.initParams(this, "211911785")
            .setReturnAdsEnabled(false)
            .init();
        StartAppSDK.setTestAdsEnabled(false);

        FrameLayout.LayoutParams bannerParams = new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT,
            ViewGroup.LayoutParams.WRAP_CONTENT,
            Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL
        );
        Banner startAppBanner = new Banner(this);
        addContentView(startAppBanner, bannerParams);

        StartAppAd.enableAutoInterstitial();
    }
}
