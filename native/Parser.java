package com.mandeep.financetracker;

import java.util.regex.*;

/** Plain Java: notification text -> {type, amount, name}, or null */
public class Parser {
    static final int F = Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE;
    static final Pattern IGNORE = Pattern.compile("\\bOTP\\b|one.time|request|will be|due on|fail|declin|unsuccessful|offer|cashback up|win |인증|실패|거절", F);
    static final Pattern IN = Pattern.compile("received|credited|deposited|refund(ed)?|paid you|sent you|입금|환불", F);
    static final Pattern OUT = Pattern.compile("\\bpaid\\b|debited|\\bsent\\b|\\bspent\\b|charged|purchase|withdrawn|you paid|payment of|결제|출금|승인", F);

    public static String[] parse(String text, String custom) {
        if (text == null || IGNORE.matcher(text).find()) return null;
        String cur = "(?:₹|\\$|€|£|¥|₩|(?<![A-Za-z])(?:Rs\\.?|INR|AED|SAR|KRW|USD|EUR|GBP|JPY)"
            + (custom == null || custom.isEmpty() ? "" : "|" + Pattern.quote(custom)) + ")";
        String num = "(\\d[\\d,.]*)";
        Matcher m = Pattern.compile(cur + "\\s*" + num + "|" + num + "\\s*(?:" + cur + "|원)", F).matcher(text);
        String raw = null;
        while (m.find()) {
            String before = text.substring(Math.max(0, m.start() - 14), m.start()).toLowerCase();
            if (before.matches("(?s).*(bal|balance|limit|잔액)\\W*(is)?\\W*")) continue;
            raw = m.group(1) != null ? m.group(1) : m.group(2);
            break;
        }
        if (raw == null) return null;
        raw = raw.replaceAll("[.,]+$", "");
        if (raw.matches(".*,\\d{1,2}") && !raw.matches(".*\\..*,.*,.*")) raw = raw.replace(".", "").replace(',', '.');
        else raw = raw.replace(",", "");
        double amount;
        try { amount = Double.parseDouble(raw); } catch (NumberFormatException e) { return null; }
        if (amount <= 0) return null;

        Matcher in = IN.matcher(text), out = OUT.matcher(text);
        boolean i = in.find(), o = out.find();
        if (!i && !o) return null;
        String low = text.toLowerCase();
        boolean income = i && (!o || low.contains("refund") || low.contains("paid you") || low.contains("sent you") || in.start() < out.start());

        String name = "";
        Matcher n = Pattern.compile("^\\s*([\\p{L} .']{2,30}?) (?:paid|sent) you", F).matcher(text);
        if (!n.find()) {
            n = Pattern.compile("\\b(?:" + (income ? "from|by" : "to|at") + ")\\s+(?!your\\b|a/c)([\\p{L}][\\p{L}\\p{M}0-9 &'_-]{1,29}?)(?=\\s+(?:on|via|using|for|ref|upi)\\b|[.,;:\\n(]|$)", F).matcher(text);
            if (n.find()) name = n.group(1).trim();
        } else name = n.group(1).trim();
        return new String[] { income ? "income" : "expense", String.valueOf(amount), name };
    }
}
