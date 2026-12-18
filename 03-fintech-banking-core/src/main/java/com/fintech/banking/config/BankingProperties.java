package com.fintech.banking.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * Application configuration properties for the banking service's demo identity.
 * The demo identity is only seeded and used by the unauthenticated local profile.
 */
@ConfigurationProperties(prefix = "banking")
public record BankingProperties(
        @DefaultValue("demo@fintech.local") String demoEmail,
        @DefaultValue("demo-google-sub") String demoSub,
        @DefaultValue("Demo Customer") String demoName
) {
}
