package com.fintech.common.mail.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import org.springframework.util.StringUtils;

/**
 * Configuration properties for the shared mail library ('common.mail').
 * SMTP transport settings continue to use Spring Boot's standard 'spring.mail.*' properties.
 */
@ConfigurationProperties(prefix = "common.mail")
public record MailProperties(
        @DefaultValue("true") boolean enabled,
        @DefaultValue("") String from,
        @DefaultValue("") String replyTo,
        @DefaultValue("") String subjectPrefix,
        @DefaultValue("UTF-8") String encoding
) {
    public MailProperties {
        from = from != null ? from : "";
        replyTo = replyTo != null ? replyTo : "";
        subjectPrefix = subjectPrefix != null ? subjectPrefix : "";
        encoding = StringUtils.hasText(encoding) ? encoding : "UTF-8";
    }
}
