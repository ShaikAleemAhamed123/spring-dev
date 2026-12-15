package com.fintech.common.auth.config;

import com.fintech.common.auth.config.AuthProperties.GoogleProperties;
import com.fintech.common.auth.web.AuthorizationSupport;
import com.fintech.common.auth.web.ProblemDetailSecurityHandler;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnWebApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.Order;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtClaimNames;
import org.springframework.security.oauth2.jwt.JwtClaimValidator;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtTimestampValidator;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.oauth2.server.resource.authentication.JwtGrantedAuthoritiesConverter;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.util.matcher.AntPathRequestMatcher;
import org.springframework.util.Assert;
import org.springframework.util.StringUtils;

import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;

/**
 * UAT / Production security chain ('auth' profile) using Google OAuth2 / OIDC.
 */
@AutoConfiguration
@ConditionalOnWebApplication(type = ConditionalOnWebApplication.Type.SERVLET)
@Profile("auth")
public class GoogleOAuthSecurityConfig {

    private static final String GOOGLE_JWK_SET_URI = "https://www.googleapis.com/oauth2/v3/certs";
    private static final List<String> GOOGLE_ISSUERS = List.of("https://accounts.google.com", "accounts.google.com");

    @Bean
    @Order(2)
    public SecurityFilterChain googleOAuthSecurityFilterChain(
            HttpSecurity http,
            AuthProperties properties,
            JwtDecoder googleJwtDecoder,
            JwtAuthenticationConverter googleJwtAuthenticationConverter,
            ProblemDetailSecurityHandler securityHandler,
            ObjectProvider<ClientRegistrationRepository> clientRegistrations
    ) throws Exception {
        boolean hasOAuthClient = clientRegistrations.getIfAvailable() != null;

        http
                .cors(cors -> cors.configurationSource(AuthorizationSupport.corsConfigurationSource(properties)))
                .csrf(AbstractHttpConfigurer::disable)
                .sessionManagement(sm -> sm.sessionCreationPolicy(
                        hasOAuthClient ? SessionCreationPolicy.IF_REQUIRED : SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> AuthorizationSupport.authorizeRequests(auth, properties))
                .oauth2ResourceServer(oauth2 -> oauth2
                        .jwt(jwt -> jwt
                                .decoder(googleJwtDecoder)
                                .jwtAuthenticationConverter(googleJwtAuthenticationConverter))
                        .authenticationEntryPoint(securityHandler)
                        .accessDeniedHandler(securityHandler));

        if (hasOAuthClient) {
            http.oauth2Login(Customizer.withDefaults())
                    .exceptionHandling(ex -> ex
                            .defaultAuthenticationEntryPointFor(securityHandler, AntPathRequestMatcher.antMatcher("/api/**"))
                            .accessDeniedHandler(securityHandler));
        } else {
            http.exceptionHandling(ex -> ex
                    .authenticationEntryPoint(securityHandler)
                    .accessDeniedHandler(securityHandler));
        }

        return http.build();
    }

    @Bean
    @ConditionalOnMissingBean(JwtDecoder.class)
    public JwtDecoder googleJwtDecoder(
            AuthProperties properties,
            @Value("${spring.security.oauth2.client.registration.google.client-id:}") String springClientId
    ) {
        GoogleProperties google = properties.google();
        String clientId = StringUtils.hasText(google.clientId()) ? google.clientId() : springClientId;
        Assert.hasText(clientId, "Google OAuth2 client-id must be configured when 'auth' profile is active");

        List<OAuth2TokenValidator<Jwt>> validators = new ArrayList<>();
        validators.add(new JwtTimestampValidator());
        validators.add(new JwtClaimValidator<Object>(JwtClaimNames.ISS,
                iss -> iss != null && GOOGLE_ISSUERS.contains(iss.toString())));
        validators.add(new JwtClaimValidator<List<String>>(JwtClaimNames.AUD,
                aud -> aud != null && aud.contains(clientId)));

        if (google.requireVerifiedEmail()) {
            validators.add(new JwtClaimValidator<Boolean>("email_verified", Boolean.TRUE::equals));
        }
        if (!google.allowedDomains().isEmpty()) {
            validators.add(new JwtClaimValidator<String>("email", email -> email != null
                    && google.allowedDomains().stream()
                    .filter(StringUtils::hasText)
                    .anyMatch(domain -> email.toLowerCase(Locale.ROOT).endsWith("@" + domain.toLowerCase(Locale.ROOT)))));
        }

        NimbusJwtDecoder decoder = NimbusJwtDecoder.withJwkSetUri(GOOGLE_JWK_SET_URI).build();
        decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(validators));
        return decoder;
    }

    @Bean
    public JwtAuthenticationConverter googleJwtAuthenticationConverter(AuthProperties properties) {
        JwtGrantedAuthoritiesConverter scopes = new JwtGrantedAuthoritiesConverter();
        List<GrantedAuthority> roles = AuthorizationSupport.toRoleAuthorities(properties.google().defaultRoles());

        JwtAuthenticationConverter converter = new JwtAuthenticationConverter();
        converter.setPrincipalClaimName("email");
        converter.setJwtGrantedAuthoritiesConverter(jwt -> {
            Collection<GrantedAuthority> combined = new LinkedHashSet<>(scopes.convert(jwt));
            combined.addAll(roles);
            return combined;
        });
        return converter;
    }
}
