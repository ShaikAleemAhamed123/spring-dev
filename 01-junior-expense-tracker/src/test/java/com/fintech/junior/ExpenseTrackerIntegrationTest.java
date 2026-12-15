package com.fintech.junior;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("no-auth")
class ExpenseTrackerIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Test
    void shouldListSeededAccountsAndRecordExpenseDeductingBalance() throws Exception {
        mockMvc.perform(get("/api/accounts"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(greaterThanOrEqualTo(2))));

        String expenseJson = """
                {
                  "accountId": 1,
                  "title": "Team Lunch",
                  "category": "FOOD",
                  "amount": 100.00
                }
                """;

        mockMvc.perform(post("/api/expenses")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(expenseJson))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.title", is("Team Lunch")))
                .andExpect(jsonPath("$.account.balance", is(2400.0)));
    }

    @Test
    void shouldFilterExpensesByCategory() throws Exception {
        mockMvc.perform(get("/api/expenses").param("category", "FINANCE"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].title", is("Annual Tax Software")));
    }
}
