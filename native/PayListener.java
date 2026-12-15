package com.mandeep.financetracker;

import android.app.*;
import android.content.*;
import android.os.Build;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import org.json.*;
import java.text.SimpleDateFormat;
import java.util.*;

public class PayListener extends NotificationListenerService {
    static final String PREFS = "autotrack";
    static final Object LOCK = new Object();
    static final List<String> SKIP = Arrays.asList("com.whatsapp", "com.whatsapp.w4b", "org.telegram.messenger",
        "com.instagram.android", "com.facebook.orca", "com.google.android.gm", "com.kakao.talk", "com.snapchat.android");

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        SharedPreferences p = getSharedPreferences(PREFS, MODE_PRIVATE);
        String pkg = sbn.getPackageName();
        if (!p.getBoolean("enabled", false) || pkg.equals(getPackageName()) || SKIP.contains(pkg) || sbn.isOngoing()) return;
        Bundle x = sbn.getNotification().extras;
        CharSequence title = x.getCharSequence(Notification.EXTRA_TITLE);
        CharSequence body = x.getCharSequence(Notification.EXTRA_BIG_TEXT);
        if (body == null) body = x.getCharSequence(Notification.EXTRA_TEXT);
        if (body == null) return;
        String[] r = Parser.parse(body.toString(), p.getString("custom", ""));
        if (r == null && title != null) r = Parser.parse(title + ". " + body, p.getString("custom", ""));
        if (r == null) return;
        double amount = Double.parseDouble(r[1]);
        synchronized (LOCK) {
            long now = System.currentTimeMillis();
            // duplicate: same notification re-posted, or bank SMS + payment app for one payment
            String seen = "seen_" + r[0] + r[1];
            String[] last = p.getString(seen, "0|").split("\\|", 3);
            boolean recent = now - Long.parseLong(last[0]) < 120000;
            if (recent && (!last[1].equals(pkg) || (last.length > 2 && last[2].equals(body.toString())))) return;
            String date = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date(sbn.getPostTime()));
            double spent = date.startsWith(p.getString("month", "")) ? p.getFloat("spent", 0) : 0;
            if (r[0].equals("expense")) spent += amount;
            try {
                JSONArray q = new JSONArray(p.getString("queue", "[]"));
                q.put(new JSONObject().put("id", "auto_" + now).put("type", r[0]).put("amount", amount)
                    .put("date", date).put("description", r[2].isEmpty() ? "Auto-tracked" : r[2]));
                p.edit().putString("queue", q.toString()).putString(seen, now + "|" + pkg + "|" + body)
                    .putString("month", date.substring(0, 7)).putFloat("spent", (float) spent).apply();
            } catch (JSONException e) { return; }
            alert(p, r, spent);
        }
    }

    private int smallIcon() {
        int id = getResources().getIdentifier("ic_stat_finance", "drawable", getPackageName());
        return id != 0 ? id : android.R.drawable.ic_dialog_info;
    }

    private void alert(SharedPreferences p, String[] r, double spent) {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26)
            nm.createNotificationChannel(new NotificationChannel(PREFS, "Balance alerts", NotificationManager.IMPORTANCE_DEFAULT));
        String s = p.getString("symbol", "₹");
        float budget = p.getFloat("budget", 0);
        String msg = s + r[1] + (r[0].equals("expense") ? " खर्च" : " आय") + " दर्ज" + (r[2].isEmpty() ? "" : " (" + r[2] + ")");
        if (budget > 0) msg += String.format(Locale.US, "। बजट में %s%.2f बचे हैं", s, budget - spent);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, PREFS) : new Notification.Builder(this);
        b.setSmallIcon(smallIcon()).setContentTitle("Finance Tracker").setContentText(msg)
            .setStyle(new Notification.BigTextStyle().bigText(msg)).setAutoCancel(true)
            .setVisibility(Notification.VISIBILITY_PRIVATE);
        try { nm.notify((int) System.currentTimeMillis(), b.build()); } catch (SecurityException ignored) { }
    }
}
