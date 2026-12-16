package com.fintech.common.auth.web;

import com.fintech.common.auth.config.AuthProperties;
import jakarta.servlet.DispatcherType;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AuthorizeHttpRequestsConfigurer;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.util.StringUtils;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.List;

/**
 * Shared authorization rules and role-mapping helpers across security filter chain configurations.
 */
public final class AuthorizationSupport {

    private AuthorizationSupport() {
    }

    public static void authorizeRequests(
            AuthorizeHttpRequestsConfigurer<HttpSecurity>.AuthorizationManagerRequestMatcherRegistry auth,
            AuthProperties properties
    ) {
        auth.dispatcherTypeMatchers(DispatcherType.ERROR).permitAll();
        if (!properties.publicPaths().isEmpty()) {
            auth.requestMatchers(properties.publicPaths().toArray(String[]::new)).permitAll();
        }
        List<String> roles = normalizeRoles(properties.requiredRoles());
        if (!roles.isEmpty()) {
            auth.anyRequest().hasAnyRole(roles.toArray(String[]::new));
        } else {
            auth.anyRequest().authenticated();
        }
    }

    public static List<GrantedAuthority> toRoleAuthorities(List<String> roles) {
        return normalizeRoles(roles).stream()
                .<GrantedAuthority>map(role -> new SimpleGrantedAuthority("ROLE_" + role))
                .toList();
    }

    public static CorsConfigurationSource corsConfigurationSource(AuthProperties properties) {
        List<String> originPatterns = properties.allowedOrigins().stream()
                .filter(StringUtils::hasText)
                .map(String::trim)
                .toList();
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        if (originPatterns.isEmpty()) {
            return source;
        }
        CorsConfiguration config = new CorsConfiguration();
        config.setAllowedOriginPatterns(originPatterns);
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        config.setAllowedHeaders(List.of("Authorization", "Content-Type", "traceparent", "tracestate", "baggage"));
        config.setMaxAge(3600L);
        source.registerCorsConfiguration("/**", config);
        return source;
    }

    private static List<String> normalizeRoles(List<String> roles) {
        if (roles == null || roles.isEmpty()) {
            return List.of();
        }
        return roles.stream()
                .filter(StringUtils::hasText)
                .map(String::trim)
                .map(role -> role.startsWith("ROLE_") ? role.substring(5) : role)
                .distinct()
                .toList();
    }
}
