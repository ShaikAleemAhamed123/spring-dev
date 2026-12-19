package com.fintech.banking;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.is;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:banking_auth;DB_CLOSE_DELAY=-1",
        "common.auth.google.client-id=banking-google-client-id"
})
@AutoConfigureMockMvc
@ActiveProfiles("auth")
class BankingGoogleAuthIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockitoBean
    private JwtDecoder jwtDecoder;

    @Test
    void googleJwtSessionSignupAndCustomerIsolationWorkEndToEnd() throws Exception {
        when(jwtDecoder.decode("google-token-a")).thenReturn(googleJwt(
                "google-token-a",
                "google-sub-a",
                "Grace.Hopper@Example.com",
                "Grace Hopper",
                "https://example.com/grace.png"
        ));
        when(jwtDecoder.decode("google-token-b")).thenReturn(googleJwt(
                "google-token-b",
                "google-sub-b",
                "linus@example.com",
                "Linus Torvalds",
                null
        ));

        mockMvc.perform(get("/api/health"))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/accounts"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.errorCode", is("UNAUTHORIZED")));

        // Authenticated Google identity without a session yet has no customer profile.
        mockMvc.perform(get("/api/auth/me").header("Authorization", "Bearer google-token-a"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.errorCode", is("CUSTOMER_NOT_FOUND")));

        JsonNode sessionA = postJson("/api/auth/session", "Bearer google-token-a",
                "{\"fullName\":\"Ignored Preferred Name\"}", 200);
        assertThat(sessionA.get("newCustomer").asBoolean()).isTrue();
        assertThat(sessionA.at("/customer/id").asLong()).isPositive();
        assertThat(sessionA.at("/customer/email").asText()).isEqualTo("grace.hopper@example.com");
        assertThat(sessionA.at("/customer/fullName").asText()).isEqualTo("Grace Hopper");
        assertThat(sessionA.at("/customer/pictureUrl").asText()).isEqualTo("https://example.com/grace.png");
        assertThat(sessionA.at("/defaultAccount/type").asText()).isEqualTo("CHECKING");
        String accountNumberA = sessionA.at("/defaultAccount/accountNumber").asText();
        long accountIdA = sessionA.at("/defaultAccount/id").asLong();

        JsonNode sessionAAgain = postJson("/api/auth/session", "Bearer google-token-a", "{}", 200);
        assertThat(sessionAAgain.get("newCustomer").asBoolean()).isFalse();
        assertThat(sessionAAgain.at("/customer/id").asLong()).isEqualTo(sessionA.at("/customer/id").asLong());
        assertThat(sessionAAgain.get("defaultAccount").isNull()).isTrue();

        JsonNode sessionB = postJson("/api/auth/session", "Bearer google-token-b", "{}", 200);
        assertThat(sessionB.get("newCustomer").asBoolean()).isTrue();
        assertThat(sessionB.at("/customer/email").asText()).isEqualTo("linus@example.com");
        assertThat(sessionB.at("/customer/fullName").asText()).isEqualTo("Linus Torvalds");
        assertThat(sessionB.at("/customer/pictureUrl").isNull()).isTrue();
        long accountIdB = sessionB.at("/defaultAccount/id").asLong();

        // Customer B cannot read or transact on customer A's account as a source.
        mockMvc.perform(get("/api/accounts/{id}", accountIdA)
                        .header("Authorization", "Bearer google-token-b"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode", is("ACCOUNT_ACCESS_DENIED")));

        JsonNode depositB = postJson("/api/accounts/" + accountIdB + "/deposits", "Bearer google-token-b",
                "{\"amount\":40.00,\"referenceId\":\"GOOGLE-DEP-B\"}", 201);
        assertThat(depositB.at("/receipt/toBalanceAfter").decimalValue()).isEqualByComparingTo("40.00");

        // Transfers between customers by destination account number credit the recipient.
        JsonNode transferB = postJson("/api/transfers", "Bearer google-token-b", """
                {
                  "fromAccountId": %d,
                  "toAccountNumber": "%s",
                  "amount": 15.00,
                  "referenceId": "GOOGLE-TRF-B",
                  "description": "Lunch share"
                }
                """.formatted(accountIdB, accountNumberA), 201);
        assertThat(transferB.at("/receipt/fromBalanceAfter").decimalValue()).isEqualByComparingTo("25.00");
        assertThat(transferB.at("/receipt/toBalanceAfter").decimalValue()).isEqualByComparingTo("15.00");

        JsonNode accountA = getJson("/api/accounts/" + accountIdA, "Bearer google-token-a", 200);
        assertThat(accountA.get("balance").decimalValue()).isEqualByComparingTo("15.00");
        JsonNode ledgerA = getJson("/api/accounts/" + accountIdA + "/transactions", "Bearer google-token-a", 200);
        assertThat(ledgerA.get(0).get("transactionType").asText()).isEqualTo("TRANSFER");
        assertThat(ledgerA.get(0).get("entryType").asText()).isEqualTo("CREDIT");
        assertThat(ledgerA.get(0).get("amount").decimalValue()).isEqualByComparingTo("15.00");
        assertThat(ledgerA.get(0).get("balanceAfter").decimalValue()).isEqualByComparingTo("15.00");
        assertThat(ledgerA.get(0).get("referenceId").asText()).isEqualTo("GOOGLE-TRF-B");
        assertThat(ledgerA.get(0).get("description").asText()).isEqualTo("Lunch share");

        JsonNode ledgerB = getJson("/api/accounts/" + accountIdB + "/transactions", "Bearer google-token-b", 200);
        assertThat(ledgerB.get(0).get("entryType").asText()).isEqualTo("DEBIT");
        assertThat(ledgerB.get(0).get("amount").decimalValue()).isEqualByComparingTo("15.00");
        assertThat(ledgerB.get(0).get("balanceAfter").decimalValue()).isEqualByComparingTo("25.00");

        mockMvc.perform(get("/api/accounts/{id}", accountIdB)
                        .header("Authorization", "Bearer google-token-a"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode", is("ACCOUNT_ACCESS_DENIED")));
    }

    private static Jwt googleJwt(String token, String sub, String email, String name, String picture) {
        Jwt.Builder builder = Jwt.withTokenValue(token)
                .header("alg", "RS256")
                .issuer("https://accounts.google.com")
                .audience(List.of("banking-google-client-id"))
                .subject(sub)
                .claim("email", email)
                .claim("email_verified", true)
                .claim("name", name)
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(300));
        if (picture != null) {
            builder.claim("picture", picture);
        }
        return builder.build();
    }

    private JsonNode postJson(String path, String token, String body, int expectedStatus) throws Exception {
        MvcResult result = mockMvc.perform(post(path)
                        .header("Authorization", token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().is(expectedStatus))
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString(StandardCharsets.UTF_8));
    }

    private JsonNode getJson(String path, String token, int expectedStatus) throws Exception {
        MvcResult result = mockMvc.perform(get(path).header("Authorization", token))
                .andExpect(status().is(expectedStatus))
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString(StandardCharsets.UTF_8));
    }
}
