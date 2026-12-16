package com.fintech.common.observability;

import com.fintech.common.observability.config.CommonObservabilityAutoConfiguration;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import org.junit.jupiter.api.Test;
import org.springframework.boot.actuate.autoconfigure.metrics.MetricsAutoConfiguration;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

import static org.assertj.core.api.Assertions.assertThat;

class CommonObservabilityAutoConfigurationTest {

    private final ApplicationContextRunner contextRunner = new ApplicationContextRunner()
            .withConfiguration(AutoConfigurations.of(
                    MetricsAutoConfiguration.class,
                    CommonObservabilityAutoConfiguration.class
            ))
            .withBean(MeterRegistry.class, SimpleMeterRegistry::new)
            .withPropertyValues("spring.application.name=wallet-service");

    @Test
    void derivesEnvironmentTagFromNonAuthActiveProfileRegardlessOfOrder() {
        assertEnvironmentTag("dev,auth", "dev");
        assertEnvironmentTag("auth,dev", "dev");
        assertEnvironmentTag("perf,test-auth", "perf");
        assertEnvironmentTag("uat,auth", "uat");
        assertEnvironmentTag("prd,auth", "prd");
    }

    @Test
    void fallsBackToLocalWhenOnlyAuthOrNoProfilesAreActive() {
        assertEnvironmentTag("no-auth", "local");
        assertEnvironmentTag("test-auth", "local");
        assertEnvironmentTag("auth", "local");

        contextRunner.run(context -> {
            assertThat(context).hasNotFailed();
            MeterRegistry registry = context.getBean(MeterRegistry.class);
            registry.counter("probe.counter").increment();
            assertThat(registry.get("probe.counter")
                    .tag("application", "wallet-service")
                    .tag("environment", "local")
                    .counter().count()).isEqualTo(1.0);
        });
    }

    private void assertEnvironmentTag(String activeProfiles, String expectedEnvironment) {
        contextRunner
                .withPropertyValues("spring.profiles.active=" + activeProfiles)
                .run(context -> {
                    assertThat(context).hasNotFailed();
                    MeterRegistry registry = context.getBean(MeterRegistry.class);
                    registry.counter("probe.counter").increment();
                    assertThat(registry.get("probe.counter")
                            .tag("application", "wallet-service")
                            .tag("environment", expectedEnvironment)
                            .counter().count()).isEqualTo(1.0);
                });
    }
}
