package com.fintech.banking;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.actuate.observability.AutoConfigureObservability;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.nio.charset.StandardCharsets;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:banking_obs;DB_CLOSE_DELAY=-1")
@AutoConfigureObservability
@AutoConfigureMockMvc
@ActiveProfiles("no-auth")
class BankingObservabilityIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void exposesPrometheusMetricsWithApplicationAndEnvironmentTags() throws Exception {
        postJson("/api/auth/session", "{}", 200);
        JsonNode a = postJson("/api/accounts",
                "{\"type\":\"CHECKING\",\"currency\":\"USD\",\"initialDeposit\":100.00}", 201);
        JsonNode b = postJson("/api/accounts",
                "{\"type\":\"SAVINGS\",\"currency\":\"USD\",\"initialDeposit\":50.00}", 201);
        long accountA = a.at("/account/id").asLong();
        String numberB = b.at("/account/accountNumber").asText();

        postJson("/api/transfers", """
                {
                  "fromAccountId": %d,
                  "toAccountNumber": "%s",
                  "amount": 10.00,
                  "referenceId": "OBS-TRF-1"
                }
                """.formatted(accountA, numberB), 201);
        postJson("/api/accounts/" + accountA + "/deposits",
                "{\"amount\":5.00,\"referenceId\":\"OBS-DEP-1\"}", 201);
        postJson("/api/accounts/" + accountA + "/withdrawals",
                "{\"amount\":2.00,\"referenceId\":\"OBS-WDR-1\"}", 201);

        mockMvc.perform(post("/api/transfers")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "fromAccountId": %d,
                                  "toAccountNumber": "%s",
                                  "amount": 999999.00,
                                  "referenceId": "OBS-TRF-FAIL"
                                }
                                """.formatted(accountA, numberB)))
                .andExpect(status().isUnprocessableEntity());

        mockMvc.perform(get("/actuator/prometheus"))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("application=\"fintech-banking-core\"")))
                .andExpect(content().string(containsString("environment=\"local\"")))
                .andExpect(content().string(containsString("hikaricp_connections")))
                .andExpect(content().string(containsString("fintech_banking_auth_sessions_total")))
                .andExpect(content().string(containsString("fintech_banking_accounts_opened_total")))
                .andExpect(content().string(containsString("fintech_banking_transfers_total")))
                .andExpect(content().string(containsString("fintech_banking_transfer_duration_seconds_bucket")))
                .andExpect(content().string(containsString("fintech_banking_transfer_amount_count")))
                .andExpect(content().string(containsString("fintech_banking_deposits_total")))
                .andExpect(content().string(containsString("fintech_banking_withdrawals_total")))
                .andExpect(content().string(containsString("fintech_banking_errors_total")))
                .andExpect(content().string(containsString("error_code=\"INSUFFICIENT_FUNDS\"")));
    }

    private JsonNode postJson(String path, String body, int expectedStatus) throws Exception {
        MvcResult result = mockMvc.perform(post(path)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().is(expectedStatus))
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString(StandardCharsets.UTF_8));
    }
}
