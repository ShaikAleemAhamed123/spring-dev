package com.fintech.sde2;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import static org.hamcrest.Matchers.is;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test-auth")
class SecurityAndExceptionHandlingTest {

    private static final String BEARER_TOKEN = "Bearer test-perf-token";

    @Autowired
    private MockMvc mockMvc;

    @Test
    void healthIsPublicWhileProtectedEndpointsReturnProblemDetail401WithoutToken() throws Exception {
        mockMvc.perform(get("/api/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status", is("UP")));

        mockMvc.perform(get("/api/wallets"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.errorCode", is("UNAUTHORIZED")))
                .andExpect(jsonPath("$.detail", is("Authentication required")));
    }

    @Test
    void diagnosticsExposesHikariAndTomcatPoolSizing() throws Exception {
        mockMvc.perform(get("/api/diagnostics/pools").header("Authorization", BEARER_TOKEN))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tomcatMaxWorkerThreads", is(20)))
                .andExpect(jsonPath("$.hikariCP.maximumPoolSize", is(10)));
    }

    @Test
    void transferReturns422ProblemDetailOnInsufficientFundsAnd201WithAsyncOnSuccess() throws Exception {
        String overdraw = """
                {
                  "fromWalletId": 1,
                  "toWalletId": 2,
                  "amount": 999999.00,
                  "referenceId": "REF-OVERDRAW"
                }
                """;

        mockMvc.perform(post("/api/transfers")
                        .header("Authorization", BEARER_TOKEN)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(overdraw))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.errorCode", is("INSUFFICIENT_FUNDS")));

        String valid = """
                {
                  "fromWalletId": 1,
                  "toWalletId": 2,
                  "amount": 25.00,
                  "referenceId": "REF-OK-1"
                }
                """;

        mockMvc.perform(post("/api/transfers")
                        .header("Authorization", BEARER_TOKEN)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(valid))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.receipt.referenceId", is("REF-OK-1")))
                .andExpect(jsonPath("$.asyncNotificationDispatched", is(true)));
    }
}
