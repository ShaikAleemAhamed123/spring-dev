package com.fintech.common.observability;

import com.fintech.common.observability.config.ObservabilityDefaultsEnvironmentPostProcessor;
import org.junit.jupiter.api.Test;
import org.springframework.boot.SpringApplication;
import org.springframework.core.env.MapPropertySource;
import org.springframework.mock.env.MockEnvironment;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class ObservabilityDefaultsEnvironmentPostProcessorTest {

    private final ObservabilityDefaultsEnvironmentPostProcessor processor =
            new ObservabilityDefaultsEnvironmentPostProcessor();

    @Test
    void disablesOtlpExportWhenNoEndpointConfiguredAndExposesPrometheusDefaults() {
        MockEnvironment env = new MockEnvironment();

        processor.postProcessEnvironment(env, new SpringApplication());

        assertThat(env.getProperty("management.endpoints.web.exposure.include"))
                .isEqualTo("health,info,metrics,prometheus");
        assertThat(env.getPropertySources().contains("commonObservabilityDefaults")).isTrue();
        assertThat(env.getProperty("management.metrics.distribution.percentiles-histogram.http.server.requests"))
                .isEqualTo("true");
        assertThat(env.getProperty("management.metrics.distribution.percentiles-histogram.fintech"))
                .isNull();
        assertThat(env.getProperty("server.tomcat.mbeanregistry.enabled")).isEqualTo("true");
        assertThat(env.getProperty("management.otlp.metrics.export.enabled")).isEqualTo("false");
        assertThat(env.getProperty("management.otlp.tracing.export.enabled")).isEqualTo("false");
        assertThat(env.getProperty("management.otlp.logging.export.enabled")).isEqualTo("false");
    }

    @Test
    void configuresGrafanaOtlpSignalsWhenEndpointAndAuthHeaderProvided() {
        MockEnvironment env = new MockEnvironment()
                .withProperty("GRAFANA_OTLP_ENDPOINT", "https://otlp-gateway-prod.grafana.net/otlp/")
                .withProperty("GRAFANA_OTLP_AUTH_HEADER", "Basic dXNlcjp0b2tlbg==");

        processor.postProcessEnvironment(env, new SpringApplication());

        assertThat(env.getProperty("management.otlp.metrics.export.enabled")).isEqualTo("true");
        assertThat(env.getProperty("management.otlp.metrics.export.base-time-unit")).isEqualTo("seconds");
        assertThat(env.getProperty("management.otlp.metrics.export.url"))
                .isEqualTo("https://otlp-gateway-prod.grafana.net/otlp/v1/metrics");
        assertThat(env.getProperty("management.otlp.tracing.endpoint"))
                .isEqualTo("https://otlp-gateway-prod.grafana.net/otlp/v1/traces");
        assertThat(env.getProperty("management.otlp.logging.endpoint"))
                .isEqualTo("https://otlp-gateway-prod.grafana.net/otlp/v1/logs");
        assertThat(env.getProperty("management.otlp.metrics.export.headers.Authorization"))
                .isEqualTo("Basic dXNlcjp0b2tlbg==");
        assertThat(env.getProperty("management.otlp.tracing.headers.Authorization"))
                .isEqualTo("Basic dXNlcjp0b2tlbg==");
        assertThat(env.getProperty("logging.structured.format.console")).isEqualTo("ecs");
    }

    @Test
    void normalizesWrappedOrPrefixedGrafanaOtlpAuthHeaders() {
        MockEnvironment env = new MockEnvironment()
                .withProperty("GRAFANA_OTLP_ENDPOINT", "\"https://otlp-gateway-prod.grafana.net/otlp/\"")
                .withProperty("GRAFANA_OTLP_AUTH_HEADER", "\"Authorization=Basic%20sample-token\"");

        processor.postProcessEnvironment(env, new SpringApplication());

        assertThat(env.getProperty("management.otlp.metrics.export.url"))
                .isEqualTo("https://otlp-gateway-prod.grafana.net/otlp/v1/metrics");
        assertThat(env.getProperty("management.otlp.metrics.export.headers.Authorization"))
                .isEqualTo("Basic sample-token");
        assertThat(env.getProperty("management.otlp.tracing.headers.Authorization"))
                .isEqualTo("Basic sample-token");
        assertThat(env.getProperty("management.otlp.logging.headers.Authorization"))
                .isEqualTo("Basic sample-token");
    }

    @Test
    void preservesExplicitServiceOverridesOverStarterDefaults() {
        MockEnvironment env = new MockEnvironment();
        env.getPropertySources().addFirst(new MapPropertySource("app", Map.of(
                "management.endpoints.web.exposure.include", "health,prometheus",
                "management.tracing.sampling.probability", "0.25"
        )));

        processor.postProcessEnvironment(env, new SpringApplication());

        assertThat(env.getProperty("management.endpoints.web.exposure.include"))
                .isEqualTo("health,prometheus");
        assertThat(env.getProperty("management.tracing.sampling.probability")).isEqualTo("0.25");
    }
}
