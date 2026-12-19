package com.fintech.common.mail.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import org.springframework.util.StringUtils;

import java.time.Duration;

/**
 * Configuration properties for the Brevo HTTPS transactional email API
 * ('common.mail.brevo'). When {@code api-key} is non-blank the starter selects
 * {@link com.fintech.common.mail.BrevoMailService} ahead of optional SMTP.
 */
@ConfigurationProperties(prefix = "common.mail.brevo")
public record BrevoProperties(
        @DefaultValue("") String apiKey,
        @DefaultValue("https://api.brevo.com/v3/smtp/email") String apiUrl,
        @DefaultValue("") String senderName,
        @DefaultValue("5s") Duration connectTimeout,
        @DefaultValue("10s") Duration readTimeout
) {
    public BrevoProperties {
        apiKey = apiKey != null ? apiKey.trim() : "";
        apiUrl = StringUtils.hasText(apiUrl) ? apiUrl.trim() : "https://api.brevo.com/v3/smtp/email";
        senderName = senderName != null ? senderName.trim() : "";
        connectTimeout = positiveOrDefault(connectTimeout, Duration.ofSeconds(5));
        readTimeout = positiveOrDefault(readTimeout, Duration.ofSeconds(10));
    }

    public boolean configured() {
        return StringUtils.hasText(apiKey);
    }

    private static Duration positiveOrDefault(Duration value, Duration fallback) {
        return value != null && !value.isNegative() && !value.isZero() ? value : fallback;
    }

    @Override
    public String toString() {
        return "BrevoProperties[apiKey=***, apiUrl=" + apiUrl
                + ", senderName=" + senderName
                + ", connectTimeout=" + connectTimeout
                + ", readTimeout=" + readTimeout + "]";
    }
}
