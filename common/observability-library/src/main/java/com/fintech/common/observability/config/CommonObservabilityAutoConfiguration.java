package com.fintech.common.observability.config;

import com.fintech.common.observability.metrics.FintechMetrics;
import io.micrometer.core.instrument.MeterRegistry;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.actuate.autoconfigure.metrics.MeterRegistryCustomizer;
import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.core.env.Environment;
import org.springframework.util.StringUtils;

/**
 * Auto-configuration for shared service metric tags and domain instrumentation helpers.
 */
@AutoConfiguration
@EnableConfigurationProperties(ObservabilityProperties.class)
public class CommonObservabilityAutoConfiguration {

    @Bean
    public MeterRegistryCustomizer<MeterRegistry> commonMetricsTags(
            @Value("${spring.application.name:fintech-service}") String applicationName,
            ObservabilityProperties properties,
            Environment environment
    ) {
        String envTag = resolveEnvironment(properties, environment);
        return registry -> registry.config().commonTags(
                "application", applicationName,
                "environment", envTag
        );
    }

    @Bean
    @ConditionalOnMissingBean
    public FintechMetrics fintechMetrics(MeterRegistry meterRegistry) {
        return new FintechMetrics(meterRegistry);
    }

    private static String resolveEnvironment(ObservabilityProperties properties, Environment environment) {
        if (StringUtils.hasText(properties.environment())) {
            return properties.environment().trim();
        }
        String fromEnv = environment.getProperty("OBSERVABILITY_ENV");
        if (StringUtils.hasText(fromEnv)) {
            return fromEnv.trim();
        }
        String[] activeProfiles = environment.getActiveProfiles();
        return activeProfiles.length > 0 ? activeProfiles[0] : "local";
    }
}
