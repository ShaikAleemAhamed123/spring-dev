package com.fintech.common.auth.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.core.annotation.Order;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.util.matcher.AntPathRequestMatcher;
import org.springframework.security.web.util.matcher.RequestMatcher;

/**
 * Default management/actuator security chain (@Order 1), active across all profiles.
 * Matches only the configured management port when dedicated, or the actuator base path otherwise.
 */
@AutoConfiguration
@ConditionalOnWebApplication(type = ConditionalOnWebApplication.Type.SERVLET)
public class ManagementSecurityConfig {

    @Bean
    @Order(1)
    public SecurityFilterChain managementSecurityFilterChain(
            HttpSecurity http,
            @Value("${management.server.port:#{null}}") Integer managementPort,
            @Value("${management.endpoints.web.base-path:/actuator}") String actuatorBasePath
    ) throws Exception {
        RequestMatcher managementMatcher = (managementPort != null)
                ? request -> request.getLocalPort() == managementPort
                : AntPathRequestMatcher.antMatcher(actuatorBasePath + "/**");

        return http
                .securityMatcher(managementMatcher)
                .csrf(AbstractHttpConfigurer::disable)
                .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth.anyRequest().permitAll())
                .build();
    }
}
