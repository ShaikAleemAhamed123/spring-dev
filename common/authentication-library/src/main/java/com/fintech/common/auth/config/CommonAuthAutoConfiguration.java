package com.fintech.common.auth.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fintech.common.auth.web.ProblemDetailSecurityHandler;
import org.springframework.beans.factory.InitializingBean;
import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.core.env.Environment;

import java.util.Arrays;
import java.util.List;

/**
 * Core auto-configuration for shared auth properties and ProblemDetail security error handling.
 */
@AutoConfiguration
@ConditionalOnWebApplication(type = ConditionalOnWebApplication.Type.SERVLET)
@EnableConfigurationProperties(AuthProperties.class)
public class CommonAuthAutoConfiguration {

    private static final List<String> SUPPORTED_AUTH_PROFILES = List.of("no-auth", "test-auth", "auth");

    @Bean
    public ProblemDetailSecurityHandler problemDetailSecurityHandler(ObjectMapper objectMapper) {
        return new ProblemDetailSecurityHandler(objectMapper);
    }

    @Bean
    public InitializingBean requireExplicitAuthProfile(Environment environment) {
        return () -> {
            List<String> activeAuthProfiles = Arrays.stream(environment.getActiveProfiles())
                    .filter(SUPPORTED_AUTH_PROFILES::contains)
                    .distinct()
                    .toList();
            if (activeAuthProfiles.isEmpty()) {
                throw new IllegalStateException(
                        "No auth profile active. Explicitly select one auth profile (no-auth, test-auth, auth), "
                                + "optionally combined with an env profile (e.g. 'local,no-auth', 'perf,test-auth', 'dev,auth').");
            }
            if (activeAuthProfiles.size() > 1) {
                throw new IllegalStateException(
                        "Multiple auth profiles active: " + String.join(", ", activeAuthProfiles)
                                + ". Select only one of: no-auth, test-auth, auth.");
            }
        };
    }
}
