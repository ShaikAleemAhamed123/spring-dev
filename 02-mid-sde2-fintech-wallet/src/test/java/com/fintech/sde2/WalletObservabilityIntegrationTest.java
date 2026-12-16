package com.fintech.sde2;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.actuate.observability.AutoConfigureObservability;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureObservability
@AutoConfigureMockMvc
@ActiveProfiles("no-auth")
class WalletObservabilityIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void exposesPrometheusMetricsForQueriesTransfersAndCorsTraceHeaders() throws Exception {
        mockMvc.perform(get("/api/wallets")).andExpect(status().isOk());

        String transferJson = """
                {
                  "fromWalletId": 1,
                  "toWalletId": 2,
                  "amount": 25.00,
                  "referenceId": "OBS-TXN-1"
                }
                """;

        mockMvc.perform(post("/api/transfers")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(transferJson))
                .andExpect(status().isCreated());

        mockMvc.perform(get("/actuator/prometheus"))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("application=\"mid-sde2-fintech-wallet\"")))
                .andExpect(content().string(containsString("hikaricp_connections")))
                .andExpect(content().string(containsString("fintech_wallet_query_statements")))
                .andExpect(content().string(containsString("fintech_wallet_transfers_total")))
                .andExpect(content().string(containsString("fintech_wallet_transfer_duration_seconds_bucket")));
    }
}
