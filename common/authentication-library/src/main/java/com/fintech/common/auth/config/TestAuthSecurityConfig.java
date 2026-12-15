package com.fintech.common.auth.config;

import com.fintech.common.auth.filter.TestAuthFilter;
import com.fintech.common.auth.web.AuthorizationSupport;
import com.fintech.common.auth.web.ProblemDetailSecurityHandler;
import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.Order;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

/**
 * Performance-testing security chain ('test-auth' profile) validating local test credentials.
 */
@AutoConfiguration
@ConditionalOnWebApplication(type = ConditionalOnWebApplication.Type.SERVLET)
@Profile("test-auth")
public class TestAuthSecurityConfig {

    @Bean
    @Order(2)
    public SecurityFilterChain testAuthSecurityFilterChain(
            HttpSecurity http,
            AuthProperties properties,
            ProblemDetailSecurityHandler securityHandler
    ) throws Exception {
        var authorities = AuthorizationSupport.toRoleAuthorities(properties.test().defaultRoles());
        return http
                .cors(cors -> cors.configurationSource(AuthorizationSupport.corsConfigurationSource(properties)))
                .csrf(AbstractHttpConfigurer::disable)
                .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> AuthorizationSupport.authorizeRequests(auth, properties))
                .exceptionHandling(ex -> ex
                        .authenticationEntryPoint(securityHandler)
                        .accessDeniedHandler(securityHandler))
                .addFilterBefore(new TestAuthFilter(properties.test(), authorities),
                        UsernamePasswordAuthenticationFilter.class)
                .build();
    }
}
