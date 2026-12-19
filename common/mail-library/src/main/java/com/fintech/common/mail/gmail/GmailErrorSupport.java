package com.fintech.common.mail.gmail;

import org.springframework.util.StringUtils;

/**
 * Shared formatting helpers for Gmail/Google API error messages.
 */
final class GmailErrorSupport {

    private static final int MAX_ERROR_BODY_LENGTH = 500;

    private GmailErrorSupport() {
    }

    static String bodySuffix(String body) {
        String abbreviated = abbreviate(body);
        return abbreviated.isEmpty() ? "" : ": " + abbreviated;
    }

    static String abbreviate(String body) {
        if (!StringUtils.hasText(body)) {
            return "";
        }
        String compact = body.trim();
        return compact.length() <= MAX_ERROR_BODY_LENGTH
                ? compact
                : compact.substring(0, MAX_ERROR_BODY_LENGTH) + "...";
    }
}
