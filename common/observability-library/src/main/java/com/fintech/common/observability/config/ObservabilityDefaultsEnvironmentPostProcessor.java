package com.fintech.common.observability.config;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.env.EnvironmentPostProcessor;
import org.springframework.core.Ordered;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.core.env.MapPropertySource;
import org.springframework.util.StringUtils;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Applies low-precedence observability defaults across all services:
 * - Exposes health, info, metrics, and Prometheus endpoints with HTTP latency histograms.
 * - Disables OTLP background export when no OTLP gateway is configured (clean local/test runs).
 * - Automatically maps GRAFANA_OTLP_ENDPOINT / GRAFANA_OTLP_AUTH_HEADER to metrics, traces, and logs.
 */
public class ObservabilityDefaultsEnvironmentPostProcessor implements EnvironmentPostProcessor, Ordered {

    static final String PROPERTY_SOURCE_NAME = "commonObservabilityDefaults";

    @Override
    public void postProcessEnvironment(ConfigurableEnvironment environment, SpringApplication application) {
        Map<String, Object> defaults = new LinkedHashMap<>();
        defaults.put("management.endpoints.web.exposure.include", "health,info,metrics,prometheus");
        defaults.put("management.endpoint.health.probes.enabled", "true");
        defaults.put("management.metrics.distribution.percentiles-histogram.http.server.requests", "true");
        defaults.put("management.tracing.sampling.probability", "1.0");
        defaults.put("server.tomcat.mbeanregistry.enabled", "true");

        String otlpEndpoint = firstNonBlank(
                environment.getProperty("common.observability.otlp-endpoint"),
                environment.getProperty("GRAFANA_OTLP_ENDPOINT"),
                environment.getProperty("OTLP_ENDPOINT")
        );

        if (StringUtils.hasText(otlpEndpoint)) {
            String baseUrl = stripWrappingQuotes(otlpEndpoint.trim()).replaceAll("/+$", "");
            defaults.put("management.otlp.metrics.export.enabled", "true");
            defaults.put("management.otlp.metrics.export.url", baseUrl + "/v1/metrics");
            defaults.put("management.otlp.metrics.export.step", "15s");
            defaults.put("management.otlp.metrics.export.base-time-unit", "seconds");
            defaults.put("management.otlp.tracing.export.enabled", "true");
            defaults.put("management.otlp.tracing.endpoint", baseUrl + "/v1/traces");
            defaults.put("management.otlp.logging.export.enabled", "true");
            defaults.put("management.otlp.logging.endpoint", baseUrl + "/v1/logs");
            defaults.put("logging.structured.format.console", "ecs");

            String authHeader = normalizeAuthHeader(firstNonBlank(
                    environment.getProperty("common.observability.otlp-auth-header"),
                    environment.getProperty("GRAFANA_OTLP_AUTH_HEADER")
            ));
            if (StringUtils.hasText(authHeader)) {
                defaults.put("management.otlp.metrics.export.headers.Authorization", authHeader);
                defaults.put("management.otlp.tracing.headers.Authorization", authHeader);
                defaults.put("management.otlp.logging.headers.Authorization", authHeader);
            }
        } else {
            defaults.put("management.otlp.metrics.export.enabled", "false");
            defaults.put("management.otlp.tracing.export.enabled", "false");
            defaults.put("management.otlp.logging.export.enabled", "false");
        }

        if ("true".equalsIgnoreCase(environment.getProperty("OBSERVABILITY_JSON_LOGS"))) {
            defaults.put("logging.structured.format.console", "ecs");
        }

        environment.getPropertySources().addLast(new MapPropertySource(PROPERTY_SOURCE_NAME, defaults));
    }

    @Override
    public int getOrder() {
        return Ordered.LOWEST_PRECEDENCE;
    }

    private static String normalizeAuthHeader(String rawHeader) {
        if (!StringUtils.hasText(rawHeader)) {
            return null;
        }
        String value = stripWrappingQuotes(rawHeader.trim());
        if (value.regionMatches(true, 0, "Authorization=", 0, "Authorization=".length())) {
            value = stripWrappingQuotes(value.substring("Authorization=".length()).trim());
        }
        if (value.regionMatches(true, 0, "Basic%20", 0, "Basic%20".length())) {
            value = "Basic " + value.substring("Basic%20".length()).trim();
        }
        return StringUtils.hasText(value) ? value : null;
    }

    private static String stripWrappingQuotes(String value) {
        if (value.length() >= 2 && ((value.startsWith("\"") && value.endsWith("\""))
                || (value.startsWith("'") && value.endsWith("'")))) {
            return value.substring(1, value.length() - 1).trim();
        }
        return value;
    }

    private static String firstNonBlank(String... candidates) {
        for (String candidate : candidates) {
            if (StringUtils.hasText(candidate)) {
                return candidate;
            }
        }
        return null;
    }
}
