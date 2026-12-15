package com.fintech.common.auth.filter;

import com.fintech.common.auth.config.AuthProperties.TestProperties;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.util.StringUtils;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Stateless authentication filter for the 'test-auth' perf-testing profile.
 * Validates the configured Authorization Bearer token and populates a dummy JwtAuthenticationToken
 * with a random per-request email (unless defaultPrincipal is set) plus configured claims.
 */
public class TestAuthFilter extends OncePerRequestFilter {

    private static final String BEARER_PREFIX = "Bearer ";

    private final TestProperties properties;
    private final List<GrantedAuthority> authorities;

    public TestAuthFilter(TestProperties properties, List<GrantedAuthority> authorities) {
        this.properties = properties;
        this.authorities = authorities;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        if (hasValidBearerToken(request)) {
            Instant now = Instant.now();
            String email = StringUtils.hasText(properties.defaultPrincipal())
                    ? properties.defaultPrincipal()
                    : "perf-" + UUID.randomUUID().toString().substring(0, 8) + "@fintech.local";

            Jwt.Builder jwtBuilder = Jwt.withTokenValue("perf-test-token")
                    .header("alg", "none")
                    .issuer("https://accounts.google.com")
                    .subject(email)
                    .claim("email", email)
                    .claim("email_verified", true)
                    .issuedAt(now)
                    .expiresAt(now.plusSeconds(3600));
            properties.claims().forEach(jwtBuilder::claim);

            Jwt dummyJwt = jwtBuilder.build();
            var auth = new JwtAuthenticationToken(dummyJwt, authorities, email);
            SecurityContextHolder.getContext().setAuthentication(auth);
        }
        filterChain.doFilter(request, response);
    }

    private boolean hasValidBearerToken(HttpServletRequest request) {
        String authHeader = request.getHeader("Authorization");
        if (authHeader == null || !authHeader.startsWith(BEARER_PREFIX)) {
            return false;
        }
        String token = authHeader.substring(BEARER_PREFIX.length()).trim();
        return StringUtils.hasText(properties.bearerToken()) && properties.bearerToken().equals(token);
    }
}
