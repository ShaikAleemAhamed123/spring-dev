package com.fintech.common.auth;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.is;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(
        classes = TestSecurityApp.class,
        properties = {
                "common.auth.google.client-id=google-client-id-123",
                "common.auth.allowed-origins=https://*.onrender.com"
        }
)
@AutoConfigureMockMvc
@ActiveProfiles("auth")
class GoogleJwtOnlyAuthProfileIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired(required = false)
    private ClientRegistrationRepository clientRegistrationRepository;

    @MockitoBean
    private JwtDecoder jwtDecoder;

    @Test
    void runsStatelessBearerModeWhenNoOAuthClientIsRegistered() throws Exception {
        assertThat(clientRegistrationRepository).isNull();

        mockMvc.perform(get("/dashboard"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.errorCode", is("UNAUTHORIZED")));

        Jwt userJwt = Jwt.withTokenValue("user-google-id-token")
                .header("alg", "RS256")
                .claim("iss", "https://accounts.google.com")
                .claim("aud", List.of("google-client-id-123"))
                .claim("sub", "google-sub-99")
                .claim("email", "user@company.com")
                .claim("email_verified", true)
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(300))
                .build();
        when(jwtDecoder.decode("user-google-id-token")).thenReturn(userJwt);

        mockMvc.perform(options("/api/protected")
                        .header("Origin", "https://fintech-console-ui.onrender.com")
                        .header("Access-Control-Request-Method", "GET")
                        .header("Access-Control-Request-Headers", "Authorization,traceparent,tracestate"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "https://fintech-console-ui.onrender.com"));

        mockMvc.perform(get("/api/protected").header("Authorization", "Bearer user-google-id-token"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.principal", is("user@company.com")));
    }
}
