package com.fintech.common.auth.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

import java.util.List;
import java.util.Map;

/**
 * Configuration properties for the shared authentication library ('common.auth').
 */
@ConfigurationProperties(prefix = "common.auth")
public record AuthProperties(
        List<String> publicPaths,
        List<String> requiredRoles,
        List<String> allowedOrigins,
        GoogleProperties google,
        TestProperties test
) {
    public AuthProperties {
        publicPaths = publicPaths != null ? List.copyOf(publicPaths) : List.of();
        requiredRoles = requiredRoles != null ? List.copyOf(requiredRoles) : List.of();
        allowedOrigins = allowedOrigins != null ? List.copyOf(allowedOrigins) : List.of();
        google = google != null ? google : new GoogleProperties(null, true, null, null);
        test = test != null ? test : new TestProperties(null, null, null, null);
    }

    public record GoogleProperties(
            String clientId,
            @DefaultValue("true") boolean requireVerifiedEmail,
            List<String> allowedDomains,
            @DefaultValue("USER") List<String> defaultRoles
    ) {
        public GoogleProperties {
            allowedDomains = allowedDomains != null ? List.copyOf(allowedDomains) : List.of();
            defaultRoles = defaultRoles != null ? List.copyOf(defaultRoles) : List.of("USER");
        }
    }

    public record TestProperties(
            String bearerToken,
            String defaultPrincipal,
            @DefaultValue("USER") List<String> defaultRoles,
            Map<String, String> claims
    ) {
        public TestProperties {
            defaultRoles = defaultRoles != null ? List.copyOf(defaultRoles) : List.of("USER");
            claims = claims != null ? Map.copyOf(claims) : Map.of();
        }
    }
}
