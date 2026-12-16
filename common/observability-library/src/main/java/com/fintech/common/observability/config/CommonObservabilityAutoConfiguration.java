package com.fintech.common.observability.config;

import com.fintech.common.observability.metrics.MetricsRecorder;
import io.micrometer.core.instrument.MeterRegistry;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.actuate.autoconfigure.metrics.MeterRegistryCustomizer;
import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.core.env.Environment;
import org.springframework.util.StringUtils;

import java.util.Arrays;
import java.util.Set;

/**
 * Auto-configuration for shared service metric tags and domain instrumentation helpers.
 */
@AutoConfiguration
@EnableConfigurationProperties(ObservabilityProperties.class)
public class CommonObservabilityAutoConfiguration {

    private static final Set<String> AUTH_PROFILES = Set.of("no-auth", "test-auth", "auth");

    @Bean
    public MeterRegistryCustomizer<MeterRegistry> commonMetricsTags(
            @Value("${spring.application.name:application}") String applicationName,
            Environment environment
    ) {
        String envTag = resolveEnvironment(environment);
        return registry -> registry.config().commonTags(
                "application", applicationName,
                "environment", envTag
        );
    }

    @Bean
    @ConditionalOnMissingBean
    public MetricsRecorder metricsRecorder(MeterRegistry meterRegistry) {
        return new MetricsRecorder(meterRegistry);
    }

    /**
     * Resolves the deployment environment from the active non-auth Spring profile (e.g. 'dev,auth' -> 'dev'),
     * defaulting to 'local' when only auth profiles or no profiles are active.
     */
    private static String resolveEnvironment(Environment environment) {
        return Arrays.stream(environment.getActiveProfiles())
                .map(String::trim)
                .filter(StringUtils::hasText)
                .filter(profile -> !AUTH_PROFILES.contains(profile))
                .findFirst()
                .orElse("local");
    }
}
