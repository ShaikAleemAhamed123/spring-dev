package com.fintech.common.mail.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import org.springframework.util.StringUtils;

import java.time.Duration;

/**
 * Configuration properties for Gmail API delivery over HTTPS ('common.mail.gmail').
 * Uses a Google OAuth refresh token scoped to
 * {@code https://www.googleapis.com/auth/gmail.send}.
 */
@ConfigurationProperties(prefix = "common.mail.gmail")
public record GmailProperties(
        @DefaultValue("") String clientId,
        @DefaultValue("") String clientSecret,
        @DefaultValue("") String refreshToken,
        @DefaultValue("") String sender,
        @DefaultValue("Fintech Banking") String senderName,
        @DefaultValue("https://oauth2.googleapis.com/token") String tokenUrl,
        @DefaultValue("https://gmail.googleapis.com/gmail/v1/users/me/messages/send") String sendUrl,
        @DefaultValue("5s") Duration connectTimeout,
        @DefaultValue("10s") Duration readTimeout
) {
    public GmailProperties {
        clientId = clientId != null ? clientId.trim() : "";
        clientSecret = clientSecret != null ? clientSecret.trim() : "";
        refreshToken = refreshToken != null ? refreshToken.trim() : "";
        sender = sender != null ? sender.trim() : "";
        senderName = senderName != null ? senderName.trim() : "";
        tokenUrl = StringUtils.hasText(tokenUrl)
                ? tokenUrl.trim()
                : "https://oauth2.googleapis.com/token";
        sendUrl = StringUtils.hasText(sendUrl)
                ? sendUrl.trim()
                : "https://gmail.googleapis.com/gmail/v1/users/me/messages/send";
        connectTimeout = positiveOrDefault(connectTimeout, Duration.ofSeconds(5));
        readTimeout = positiveOrDefault(readTimeout, Duration.ofSeconds(10));
    }

    public boolean configured() {
        return StringUtils.hasText(clientId)
                && StringUtils.hasText(clientSecret)
                && StringUtils.hasText(refreshToken);
    }

    private static Duration positiveOrDefault(Duration value, Duration fallback) {
        return value != null && !value.isNegative() && !value.isZero() ? value : fallback;
    }

    @Override
    public String toString() {
        return "GmailProperties[clientId=***, clientSecret=***, refreshToken=***"
                + ", sender=" + sender
                + ", senderName=" + senderName
                + ", tokenUrl=" + tokenUrl
                + ", sendUrl=" + sendUrl
                + ", connectTimeout=" + connectTimeout
                + ", readTimeout=" + readTimeout + "]";
    }
}
