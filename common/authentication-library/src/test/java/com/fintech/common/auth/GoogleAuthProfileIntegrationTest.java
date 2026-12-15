package com.fintech.common.auth;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.is;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(
        classes = TestSecurityApp.class,
        properties = {
                "common.auth.public-paths=/api/public",
                "common.auth.required-roles=ENGINEER",
                "common.auth.google.default-roles=ENGINEER",
                "spring.security.oauth2.client.registration.google.client-id=google-client-id-123",
                "spring.security.oauth2.client.registration.google.client-secret=google-client-secret-xyz"
        }
)
@AutoConfigureMockMvc
@ActiveProfiles("auth")
class GoogleAuthProfileIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired(required = false)
    private ClientRegistrationRepository clientRegistrationRepository;

    @MockitoBean
    private JwtDecoder jwtDecoder;

    @Test
    void enforcesGoogleBearerJwtAndSupportsBrowserOAuthLogin() throws Exception {
        assertThat(clientRegistrationRepository).isNotNull();
        assertThat(clientRegistrationRepository.findByRegistrationId("google")).isNotNull();

        mockMvc.perform(get("/actuator/health")).andExpect(status().isOk());
        mockMvc.perform(get("/api/public")).andExpect(status().isOk());

        mockMvc.perform(get("/api/protected"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.errorCode", is("UNAUTHORIZED")));

        mockMvc.perform(get("/dashboard").accept(MediaType.TEXT_HTML))
                .andExpect(status().is3xxRedirection())
                .andExpect(header().string("Location", containsString("/oauth2/authorization/google")));

        Jwt validJwt = Jwt.withTokenValue("alice-token")
                .header("alg", "RS256")
                .claim("iss", "https://accounts.google.com")
                .claim("aud", List.of("google-client-id-123"))
                .claim("sub", "google-sub-1")
                .claim("email", "alice@company.com")
                .claim("email_verified", true)
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(300))
                .build();
        when(jwtDecoder.decode("alice-token")).thenReturn(validJwt);

        mockMvc.perform(get("/api/protected").header("Authorization", "Bearer alice-token"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.principal", is("alice@company.com")))
                .andExpect(jsonPath("$.jwtEmail", is("alice@company.com")))
                .andExpect(jsonPath("$.roles", hasItem("ROLE_ENGINEER")));

        when(jwtDecoder.decode("bad-token")).thenThrow(new BadJwtException("Invalid token"));
        mockMvc.perform(get("/api/protected").header("Authorization", "Bearer bad-token"))
                .andExpect(status().isUnauthorized());
    }
}
