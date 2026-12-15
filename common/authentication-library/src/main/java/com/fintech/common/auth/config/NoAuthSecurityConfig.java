package com.fintech.common.auth.config;

import com.fintech.common.auth.web.AuthorizationSupport;
import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.Order;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.annotation.web.configurers.HeadersConfigurer;
import org.springframework.security.web.SecurityFilterChain;

/**
 * Development security chain ('no-auth' profile) permitting all application traffic.
 */
@AutoConfiguration
@ConditionalOnWebApplication(type = ConditionalOnWebApplication.Type.SERVLET)
@Profile("no-auth")
public class NoAuthSecurityConfig {

    @Bean
    @Order(2)
    public SecurityFilterChain noAuthSecurityFilterChain(
            HttpSecurity http,
            AuthProperties properties
    ) throws Exception {
        return http
                .cors(cors -> cors.configurationSource(AuthorizationSupport.corsConfigurationSource(properties)))
                .csrf(AbstractHttpConfigurer::disable)
                .headers(headers -> headers.frameOptions(HeadersConfigurer.FrameOptionsConfig::sameOrigin))
                .authorizeHttpRequests(auth -> auth.anyRequest().permitAll())
                .build();
    }
}
