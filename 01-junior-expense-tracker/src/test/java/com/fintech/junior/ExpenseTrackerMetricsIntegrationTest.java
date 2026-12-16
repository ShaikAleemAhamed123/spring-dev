package com.fintech.junior;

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

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureObservability
@AutoConfigureMockMvc
@ActiveProfiles("no-auth")
class ExpenseTrackerMetricsIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void exposesPrometheusEndpointWithExpenseBusinessMetrics() throws Exception {
        MvcResult accountResult = mockMvc.perform(post("/api/accounts")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "ownerName": "Metrics Test User",
                                  "accountType": "CHECKING",
                                  "balance": 100.00
                                }
                                """))
                .andExpect(status().isCreated())
                .andReturn();

        JsonNode createdAccount = objectMapper.readTree(accountResult.getResponse().getContentAsString());
        long accountId = createdAccount.get("id").asLong();

        String expenseJson = """
                {
                  "accountId": %d,
                  "title": "Observability Coffee",
                  "category": "FOOD",
                  "amount": 12.50
                }
                """.formatted(accountId);

        mockMvc.perform(post("/api/expenses")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(expenseJson))
                .andExpect(status().isCreated());

        mockMvc.perform(get("/actuator/prometheus"))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("application=\"junior-expense-tracker\"")))
                .andExpect(content().string(containsString("fintech_account_operations_total")))
                .andExpect(content().string(containsString("fintech_expense_operations_total")))
                .andExpect(content().string(containsString("fintech_expense_recorded_amount")));
    }
}
