package com.fintech.common.observability.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * Configuration properties for the shared observability starter ('common.observability').
 */
@ConfigurationProperties(prefix = "common.observability")
public record ObservabilityProperties(
        @DefaultValue("") String environment,
        @DefaultValue("") String otlpEndpoint,
        @DefaultValue("") String otlpAuthHeader
) {
}
