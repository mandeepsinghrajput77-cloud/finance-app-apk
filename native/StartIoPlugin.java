package com.mandeep.financetracker;

import android.os.Handler;
import android.os.Looper;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.startapp.sdk.adsbase.Ad;
import com.startapp.sdk.adsbase.StartAppAd;
import com.startapp.sdk.adsbase.StartAppSDK;
import com.startapp.sdk.adsbase.adlisteners.AdDisplayListener;
import com.startapp.sdk.adsbase.adlisteners.AdEventListener;

/** showRewarded() -> { status: "rewarded" | "closed" | "unavailable" }.
 *  "unavailable" (no internet / no ad within 3s / failed) means: let the user download anyway. */
@CapacitorPlugin(name = "StartIo")
public class StartIoPlugin extends Plugin {
    private final Handler h = new Handler(Looper.getMainLooper());
    private boolean busy = false;

    @PluginMethod
    public void showRewarded(final PluginCall call) {
        if (getActivity() == null || busy) {
            call.resolve(new JSObject().put("status", "unavailable"));
            return;
        }
        busy = true;
        final boolean test = call.getBoolean("test", true);
        getActivity().runOnUiThread(() -> {
            try { new Session(call, test).run(); }
            catch (Throwable t) { busy = false; call.resolve(new JSObject().put("status", "unavailable")); }
        });
    }

    private class Session {
        final PluginCall call;
        final StartAppAd ad;
        boolean fin = false, rewarded = false;
        Runnable timeout;

        Session(PluginCall c, boolean test) {
            call = c;
            StartAppSDK.setTestAdsEnabled(test);
            ad = new StartAppAd(getActivity());
        }

        void arm(long ms) {
            if (timeout != null) h.removeCallbacks(timeout);
            timeout = () -> finish("unavailable");
            h.postDelayed(timeout, ms);
        }

        void finish(String status) {
            if (fin) return;
            fin = true;
            if (timeout != null) h.removeCallbacks(timeout);
            busy = false;
            call.resolve(new JSObject().put("status", status));
        }

        void run() {
            arm(3000); // ad must load within 3 seconds
            ad.setVideoListener(() -> rewarded = true);
            ad.loadAd(StartAppAd.AdMode.REWARDED_VIDEO, new AdEventListener() {
                @Override public void onReceiveAd(Ad a) {
                    if (fin) return;
                    arm(5000); // ad must start showing
                    boolean ok = ad.showAd(new AdDisplayListener() {
                        @Override public void adHidden(Ad x) {
                            h.postDelayed(() -> finish(rewarded ? "rewarded" : "closed"), 400);
                        }
                        @Override public void adDisplayed(Ad x) { if (timeout != null) h.removeCallbacks(timeout); }
                        @Override public void adClicked(Ad x) { }
                        @Override public void adNotDisplayed(Ad x) { finish("unavailable"); }
                    });
                    if (!ok) finish("unavailable");
                }
                @Override public void onFailedToReceiveAd(Ad a) { finish("unavailable"); }
            });
        }
    }
}
