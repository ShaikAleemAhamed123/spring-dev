package com.fintech.banking;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.is;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:banking_noauth;DB_CLOSE_DELAY=-1")
@AutoConfigureMockMvc
@ActiveProfiles("no-auth")
class BankingNoAuthIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void permitsAllRequestsUsingDemoIdentityAndProvisionsSessionOnce() throws Exception {
        mockMvc.perform(get("/api/accounts"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.errorCode", is("CUSTOMER_NOT_FOUND")));

        JsonNode first = postJson("/api/auth/session", "{}", 200);
        assertThat(first.get("newCustomer").asBoolean()).isTrue();
        assertThat(first.at("/customer/email").asText()).isEqualTo("demo@fintech.local");
        assertThat(first.at("/customer/fullName").asText()).isEqualTo("Demo Customer");
        assertThat(first.at("/defaultAccount/type").asText()).isEqualTo("CHECKING");
        assertThat(first.at("/defaultAccount/currency").asText()).isEqualTo("USD");

        JsonNode second = postJson("/api/auth/session", "{}", 200);
        assertThat(second.get("newCustomer").asBoolean()).isFalse();
        assertThat(second.at("/customer/id").asLong()).isEqualTo(first.at("/customer/id").asLong());

        mockMvc.perform(get("/api/accounts"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()", is(1)));
        mockMvc.perform(get("/api/auth/me"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email", is("demo@fintech.local")));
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
