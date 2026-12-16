package com.fintech.common.auth;

import com.fintech.common.auth.config.AuthProperties;
import com.fintech.common.auth.config.CommonAuthAutoConfiguration;
import com.fintech.common.auth.config.GoogleOAuthSecurityConfig;
import com.fintech.common.auth.config.ManagementSecurityConfig;
import com.fintech.common.auth.config.NoAuthSecurityConfig;
import com.fintech.common.auth.config.TestAuthSecurityConfig;
import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.autoconfigure.jackson.JacksonAutoConfiguration;
import org.springframework.boot.autoconfigure.security.servlet.SecurityAutoConfiguration;
import org.springframework.boot.autoconfigure.web.servlet.WebMvcAutoConfiguration;
import org.springframework.boot.test.context.runner.WebApplicationContextRunner;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.Instant;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class OrderedSecurityChainsAndValidatorTest {

    private final WebApplicationContextRunner contextRunner = new WebApplicationContextRunner()
            .withConfiguration(AutoConfigurations.of(
                    JacksonAutoConfiguration.class,
                    WebMvcAutoConfiguration.class,
                    SecurityAutoConfiguration.class,
                    CommonAuthAutoConfiguration.class,
                    ManagementSecurityConfig.class,
                    NoAuthSecurityConfig.class,
                    TestAuthSecurityConfig.class,
                    GoogleOAuthSecurityConfig.class
            ));

    @Test
    void registersOrderedManagementAndAppSecurityChainsAndMatchesDedicatedManagementPort() {
        contextRunner
                .withPropertyValues(
                        "spring.profiles.active=test-auth",
                        "management.server.port=9090",
                        "common.auth.test.bearer-token=perf-1"
                )
                .run(context -> {
                    assertThat(context).hasNotFailed();
                    SecurityFilterChain managementChain = context.getBean("managementSecurityFilterChain", SecurityFilterChain.class);
                    SecurityFilterChain appChain = context.getBean("testAuthSecurityFilterChain", SecurityFilterChain.class);

                    MockHttpServletRequest mgmtRequest = new MockHttpServletRequest("GET", "/actuator/prometheus");
                    mgmtRequest.setLocalPort(9090);
                    MockHttpServletRequest appPortRequest = new MockHttpServletRequest("GET", "/actuator/prometheus");
                    appPortRequest.setLocalPort(8080);

                    assertThat(managementChain.matches(mgmtRequest)).isTrue();
                    assertThat(managementChain.matches(appPortRequest)).isFalse();
                    assertThat(appChain.matches(appPortRequest)).isTrue();
                });
    }

    @Test
    @SuppressWarnings("unchecked")
    void googleJwtDecoderValidatesIssuerAudienceVerifiedEmailAndAllowedDomain() {
        GoogleOAuthSecurityConfig config = new GoogleOAuthSecurityConfig();
        AuthProperties props = new AuthProperties(
                null, null, null,
                new AuthProperties.GoogleProperties("client-123", true, List.of("company.com"), List.of("USER")),
                null
        );
        NimbusJwtDecoder decoder = (NimbusJwtDecoder) config.googleJwtDecoder(props, "");
        OAuth2TokenValidator<Jwt> validator = (OAuth2TokenValidator<Jwt>) ReflectionTestUtils.getField(decoder, "jwtValidator");
        assertThat(validator).isNotNull();

        assertThat(validator.validate(jwt("https://accounts.google.com", "client-123", "a@company.com", true)).hasErrors()).isFalse();
        assertThat(validator.validate(jwt("https://evil.com", "client-123", "a@company.com", true)).hasErrors()).isTrue();
        assertThat(validator.validate(jwt("https://accounts.google.com", "other-client", "a@company.com", true)).hasErrors()).isTrue();
        assertThat(validator.validate(jwt("https://accounts.google.com", "client-123", "a@company.com", false)).hasErrors()).isTrue();
        assertThat(validator.validate(jwt("https://accounts.google.com", "client-123", "a@gmail.com", true)).hasErrors()).isTrue();
    }

    @Test
    void failsFastInAuthProfileWhenClientIdMissing() {
        contextRunner
                .withPropertyValues("spring.profiles.active=auth")
                .run(context -> {
                    assertThat(context).hasFailed();
                    assertThat(context.getStartupFailure())
                            .hasRootCauseInstanceOf(IllegalArgumentException.class)
                            .hasStackTraceContaining("Google OAuth2 client-id");
                });
    }

    @Test
    void failsFastWhenNoAuthProfileIsActive() {
        contextRunner
                .withPropertyValues("spring.profiles.active=dev")
                .run(context -> {
                    assertThat(context).hasFailed();
                    assertThat(context.getStartupFailure())
                            .hasRootCauseInstanceOf(IllegalStateException.class)
                            .hasStackTraceContaining("No auth profile active");
                });
    }

    @Test
    void failsFastWhenMultipleAuthProfilesAreActive() {
        contextRunner
                .withPropertyValues(
                        "spring.profiles.active=dev,no-auth,auth",
                        "common.auth.google.client-id=client-123"
                )
                .run(context -> {
                    assertThat(context).hasFailed();
                    assertThat(context.getStartupFailure())
                            .hasRootCauseInstanceOf(IllegalStateException.class)
                            .hasStackTraceContaining("Multiple auth profiles active");
                });
    }

    @Test
    void supportsCombiningAnyEnvProfileWithOneAuthProfile() {
        contextRunner
                .withPropertyValues(
                        "spring.profiles.active=dev,auth",
                        "common.auth.google.client-id=client-123"
                )
                .run(context -> {
                    assertThat(context).hasNotFailed();
                    assertThat(context).hasBean("googleOAuthSecurityFilterChain");
                    assertThat(context).doesNotHaveBean("noAuthSecurityFilterChain");
                });
    }

    private static Jwt jwt(String issuer, String aud, String email, boolean verified) {
        return Jwt.withTokenValue("tok")
                .header("alg", "RS256")
                .claim("iss", issuer)
                .claim("aud", List.of(aud))
                .claim("sub", "sub-1")
                .claim("email", email)
                .claim("email_verified", verified)
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(300))
                .build();
    }
}
