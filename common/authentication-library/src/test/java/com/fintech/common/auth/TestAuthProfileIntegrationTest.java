package com.fintech.common.auth;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.matchesPattern;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(
        classes = TestSecurityApp.class,
        properties = {
                "common.auth.public-paths=/api/public",
                "common.auth.required-roles=ENGINEER",
                "common.auth.test.bearer-token=perf-static-bearer",
                "common.auth.test.default-roles=ENGINEER",
                "common.auth.test.claims.tenantId=fintech-perf"
        }
)
@AutoConfigureMockMvc
@ActiveProfiles("test-auth")
class TestAuthProfileIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void managementChainPermitsActuatorWhileAppChainEnforcesTestCredentials() throws Exception {
        mockMvc.perform(get("/actuator/health"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/public"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/protected"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.errorCode", is("UNAUTHORIZED")));

        mockMvc.perform(get("/api/protected").header("Authorization", "Bearer wrong-token"))
                .andExpect(status().isUnauthorized());

        String firstBody = mockMvc.perform(get("/api/protected").header("Authorization", "Bearer perf-static-bearer"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.authenticated", is(true)))
                .andExpect(jsonPath("$.principal", matchesPattern("perf-[0-9a-f]{8}@fintech\\.local")))
                .andExpect(jsonPath("$.jwtEmail", matchesPattern("perf-[0-9a-f]{8}@fintech\\.local")))
                .andExpect(jsonPath("$.jwtClaims.tenantId", is("fintech-perf")))
                .andExpect(jsonPath("$.roles", hasItem("ROLE_ENGINEER")))
                .andReturn()
                .getResponse()
                .getContentAsString();

        String secondBody = mockMvc.perform(get("/api/protected").header("Authorization", "Bearer perf-static-bearer"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.principal", matchesPattern("perf-[0-9a-f]{8}@fintech\\.local")))
                .andReturn()
                .getResponse()
                .getContentAsString();

        assertThat(secondBody).isNotEqualTo(firstBody);
    }
}
