package com.mandeep.financetracker;

import android.content.*;
import android.os.Build;
import android.provider.Settings;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.*;
import java.util.*;

@CapacitorPlugin(name = "AutoTrack")
public class AutoTrackPlugin extends Plugin {
    private SharedPreferences p() { return getContext().getSharedPreferences(PayListener.PREFS, Context.MODE_PRIVATE); }

    @PluginMethod public void getStatus(PluginCall c) {
        c.resolve(new JSObject().put("enabled", p().getBoolean("enabled", false))
            .put("access", NotificationManagerCompat.getEnabledListenerPackages(getContext()).contains(getContext().getPackageName())));
    }
    @PluginMethod public void setEnabled(PluginCall c) {
        boolean on = c.getBoolean("enabled", false);
        p().edit().putBoolean("enabled", on).apply();
        if (on && Build.VERSION.SDK_INT >= 33)
            ActivityCompat.requestPermissions(getActivity(), new String[] { "android.permission.POST_NOTIFICATIONS" }, 41);
        c.resolve();
    }
    @PluginMethod public void openAccessSettings(PluginCall c) {
        getActivity().startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS));
        c.resolve();
    }
    @PluginMethod public void setConfig(PluginCall c) {
        synchronized (PayListener.LOCK) {
            float spent = c.getDouble("spent", 0.0).floatValue();
            // keep amounts still waiting in the queue
            try {
                JSONArray q = new JSONArray(p().getString("queue", "[]"));
                for (int i = 0; i < q.length(); i++) {
                    JSONObject o = q.getJSONObject(i);
                    if (o.getString("type").equals("expense") && o.getString("date").startsWith(c.getString("month", "-")))
                        spent += o.getDouble("amount");
                }
            } catch (JSONException ignored) { }
            p().edit().putFloat("budget", c.getDouble("budget", 0.0).floatValue()).putFloat("spent", spent)
                .putString("month", c.getString("month", "")).putString("symbol", c.getString("symbol", "₹"))
                .putString("custom", c.getString("custom", "")).apply();
        }
        c.resolve();
    }
    @PluginMethod public void getPending(PluginCall c) {
        try { c.resolve(new JSObject().put("items", new JSArray(p().getString("queue", "[]")))); }
        catch (JSONException e) { c.reject("bad queue"); }
    }
    @PluginMethod public void ack(PluginCall c) {
        synchronized (PayListener.LOCK) {
            try {
                List<Object> ids = c.getArray("ids").toList();
                JSONArray q = new JSONArray(p().getString("queue", "[]")), keep = new JSONArray();
                for (int i = 0; i < q.length(); i++)
                    if (!ids.contains(q.getJSONObject(i).getString("id"))) keep.put(q.get(i));
                p().edit().putString("queue", keep.toString()).apply();
                c.resolve();
            } catch (JSONException e) { c.reject("bad ids"); }
        }
    }
}
