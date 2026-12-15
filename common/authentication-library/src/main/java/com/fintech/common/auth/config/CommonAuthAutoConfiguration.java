package com.fintech.common.auth.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fintech.common.auth.web.ProblemDetailSecurityHandler;
import org.springframework.beans.factory.InitializingBean;
import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Profile;

/**
 * Core auto-configuration for shared auth properties and ProblemDetail security error handling.
 */
@AutoConfiguration
@ConditionalOnWebApplication(type = ConditionalOnWebApplication.Type.SERVLET)
@EnableConfigurationProperties(AuthProperties.class)
public class CommonAuthAutoConfiguration {

    @Bean
    public ProblemDetailSecurityHandler problemDetailSecurityHandler(ObjectMapper objectMapper) {
        return new ProblemDetailSecurityHandler(objectMapper);
    }

    @Bean
    @Profile("!no-auth & !test-auth & !auth")
    public InitializingBean requireExplicitAuthProfile() {
        return () -> {
            throw new IllegalStateException(
                    "No auth profile active. Explicitly select one of: no-auth (dev), test-auth (perf), auth (uat/prd)");
        };
    }
}
