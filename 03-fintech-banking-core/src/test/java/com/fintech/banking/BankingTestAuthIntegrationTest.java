package com.fintech.banking;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fintech.banking.domain.BankAccount;
import com.fintech.banking.domain.Customer;
import com.fintech.banking.repository.BankAccountRepository;
import com.fintech.banking.repository.CustomerRepository;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.is;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:banking_testauth;DB_CLOSE_DELAY=-1")
@AutoConfigureMockMvc
@ActiveProfiles("test-auth")
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class BankingTestAuthIntegrationTest {

    private static final String BEARER = "Bearer test-perf-token";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private CustomerRepository customerRepository;

    @Autowired
    private BankAccountRepository accountRepository;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Order(1)
    @Test
    void sessionOnboardsOnceAndIsIdempotent() throws Exception {
        mockMvc.perform(get("/api/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status", is("UP")))
                .andExpect(jsonPath("$.service", is("fintech-banking-core")));

        mockMvc.perform(get("/api/accounts"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.errorCode", is("UNAUTHORIZED")));

        mockMvc.perform(post("/api/auth/session")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.errorCode", is("UNAUTHORIZED")));

        JsonNode first = postJson("/api/auth/session", "{\"fullName\":\"Ada Banker\"}", 200);
        assertThat(first.get("newCustomer").asBoolean()).isTrue();
        assertThat(first.get("welcomeEmailQueued").asBoolean()).isFalse();
        assertThat(first.at("/customer/email").asText()).isEqualTo("perf-banker@fintech.local");
        assertThat(first.at("/customer/fullName").asText()).isEqualTo("Ada Banker");
        long customerId = first.at("/customer/id").asLong();
        assertThat(first.at("/defaultAccount/type").asText()).isEqualTo("CHECKING");
        assertThat(first.at("/defaultAccount/currency").asText()).isEqualTo("USD");
        assertThat(first.at("/defaultAccount/nickname").asText()).isEqualTo("Everyday Checking");
        assertThat(first.at("/defaultAccount/accountNumber").asText()).startsWith("FNB");
        assertThat(first.at("/defaultAccount/balance").decimalValue()).isEqualByComparingTo("0");

        JsonNode second = postJson("/api/auth/session", "{}", 200);
        assertThat(second.get("newCustomer").asBoolean()).isFalse();
        assertThat(second.at("/customer/id").asLong()).isEqualTo(customerId);
        assertThat(second.get("defaultAccount").isNull()).isTrue();
        assertThat(second.get("welcomeEmailQueued").asBoolean()).isFalse();

        mockMvc.perform(get("/api/auth/me").header("Authorization", BEARER))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id", is((int) customerId)))
                .andExpect(jsonPath("$.email", is("perf-banker@fintech.local")));

        mockMvc.perform(get("/api/diagnostics/pools").header("Authorization", BEARER))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tomcatMaxWorkerThreads", is(20)))
                .andExpect(jsonPath("$.hikariCP.poolName", is("FintechBankingHikariPool")))
                .andExpect(jsonPath("$.hikariCP.maximumPoolSize", is(10)))
                .andExpect(jsonPath("$.asyncNotificationPool.maxPoolSize", is(8)));
    }

    @Order(2)
    @Test
    void accountsDepositWithdrawalIdempotencyAndValidation() throws Exception {
        ensureSession();
        JsonNode savings = postJson("/api/accounts", """
                {"type":"SAVINGS","currency":"usd","initialDeposit":250.50,"nickname":"Rainy Day"}
                """, 201);
        long savingsId = savings.at("/account/id").asLong();
        String savingsNumber = savings.at("/account/accountNumber").asText();
        assertThat(savings.at("/account/type").asText()).isEqualTo("SAVINGS");
        assertThat(savings.at("/account/currency").asText()).isEqualTo("USD");
        assertThat(savings.at("/account/nickname").asText()).isEqualTo("Rainy Day");
        assertThat(savings.at("/account/balance").decimalValue()).isEqualByComparingTo("250.50");
        assertThat(savings.get("notificationQueued").asBoolean()).isFalse();
        assertThat(savingsNumber).startsWith("FNB");

        mockMvc.perform(get("/api/accounts").header("Authorization", BEARER))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(org.hamcrest.Matchers.greaterThanOrEqualTo(2)));

        mockMvc.perform(patch("/api/accounts/{id}", savingsId)
                        .header("Authorization", BEARER)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"nickname\":\"Emergency Fund\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.nickname", is("Emergency Fund")));

        mockMvc.perform(get("/api/accounts/{id}", savingsId).header("Authorization", BEARER))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.nickname", is("Emergency Fund")))
                .andExpect(jsonPath("$.accountNumber", is(savingsNumber)));

        JsonNode deposit = postJson("/api/accounts/" + savingsId + "/deposits", """
                {"amount":100.00,"referenceId":"DEP-1","description":"Paycheck"}
                """, 201);
        assertThat(deposit.at("/receipt/referenceId").asText()).isEqualTo("DEP-1");
        assertThat(deposit.at("/receipt/type").asText()).isEqualTo("DEPOSIT");
        assertThat(deposit.at("/receipt/toAccountId").asLong()).isEqualTo(savingsId);
        assertThat(deposit.at("/receipt/fromAccountId").isNull()).isTrue();
        assertThat(deposit.at("/receipt/toBalanceAfter").decimalValue()).isEqualByComparingTo("350.50");
        assertThat(deposit.at("/receipt/description").asText()).isEqualTo("Paycheck");
        assertThat(deposit.get("replay").asBoolean()).isFalse();
        assertThat(deposit.get("notificationQueued").asBoolean()).isFalse();

        JsonNode depositReplay = postJson("/api/accounts/" + savingsId + "/deposits", """
                {"amount":100.00,"referenceId":"DEP-1","description":"Paycheck"}
                """, 200);
        assertThat(depositReplay.get("replay").asBoolean()).isTrue();
        assertThat(depositReplay.at("/receipt/toBalanceAfter").decimalValue()).isEqualByComparingTo("350.50");

        mockMvc.perform(post("/api/accounts/{id}/deposits", savingsId)
                        .header("Authorization", BEARER)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"amount\":99.00,\"referenceId\":\"DEP-1\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode", is("REFERENCE_CONFLICT")));

        JsonNode ledger = getJson("/api/accounts/" + savingsId + "/transactions", 200);
        assertThat(ledger).hasSize(2);
        assertThat(ledger.get(0).get("transactionType").asText()).isEqualTo("DEPOSIT");
        assertThat(ledger.get(0).get("entryType").asText()).isEqualTo("CREDIT");
        assertThat(ledger.get(0).get("referenceId").asText()).isEqualTo("DEP-1");
        assertThat(ledger.get(0).get("balanceAfter").decimalValue()).isEqualByComparingTo("350.50");
        assertThat(ledger.get(1).get("transactionType").asText()).isEqualTo("ACCOUNT_OPENING");
        assertThat(ledger.get(1).get("balanceAfter").decimalValue()).isEqualByComparingTo("250.50");

        JsonNode withdrawal = postJson("/api/accounts/" + savingsId + "/withdrawals", """
                {"amount":50.00,"referenceId":"WDR-1"}
                """, 201);
        assertThat(withdrawal.at("/receipt/type").asText()).isEqualTo("WITHDRAWAL");
        assertThat(withdrawal.at("/receipt/fromAccountId").asLong()).isEqualTo(savingsId);
        assertThat(withdrawal.at("/receipt/fromBalanceAfter").decimalValue()).isEqualByComparingTo("300.50");
        assertThat(withdrawal.at("/receipt/description").asText()).isEqualTo("Withdrawal");
        assertThat(withdrawal.get("replay").asBoolean()).isFalse();

        JsonNode withdrawalReplay = postJson("/api/accounts/" + savingsId + "/withdrawals", """
                {"amount":50.00,"referenceId":"WDR-1"}
                """, 200);
        assertThat(withdrawalReplay.get("replay").asBoolean()).isTrue();

        mockMvc.perform(post("/api/accounts/{id}/withdrawals", savingsId)
                        .header("Authorization", BEARER)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"amount\":99999.00,\"referenceId\":\"WDR-OVER\"}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.errorCode", is("INSUFFICIENT_FUNDS")));

        // Deposits with no reference receive a generated unique reference.
        JsonNode generated = postJson("/api/accounts/" + savingsId + "/deposits",
                "{\"amount\":5.00}", 201);
        assertThat(generated.at("/receipt/referenceId").asText()).startsWith("DEP-");
        assertThat(generated.at("/receipt/toBalanceAfter").decimalValue()).isEqualByComparingTo("305.50");

        mockMvc.perform(get("/api/accounts/999999").header("Authorization", BEARER))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.errorCode", is("ACCOUNT_NOT_FOUND")));
        mockMvc.perform(get("/api/accounts/999999/transactions").header("Authorization", BEARER))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.errorCode", is("ACCOUNT_NOT_FOUND")));

        mockMvc.perform(post("/api/accounts")
                        .header("Authorization", BEARER)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"type\":\"CHECKING\",\"currency\":\"US\",\"initialDeposit\":-1}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode", is("VALIDATION_FAILED")))
                .andExpect(jsonPath("$.fieldErrors.currency").exists())
                .andExpect(jsonPath("$.fieldErrors.initialDeposit").exists());
    }

    @Order(3)
    @Test
    void transferFlowIdempotencyCurrencyChecksAndValidation() throws Exception {
        ensureSession();
        JsonNode source = postJson("/api/accounts",
                "{\"type\":\"CHECKING\",\"currency\":\"USD\",\"initialDeposit\":500.00,\"nickname\":\"Source\"}", 201);
        JsonNode target = postJson("/api/accounts",
                "{\"type\":\"SAVINGS\",\"currency\":\"USD\",\"initialDeposit\":20.00,\"nickname\":\"Target\"}", 201);
        JsonNode eurAccount = postJson("/api/accounts",
                "{\"type\":\"CHECKING\",\"currency\":\"EUR\",\"initialDeposit\":100.00}", 201);
        long sourceId = source.at("/account/id").asLong();
        String sourceNumber = source.at("/account/accountNumber").asText();
        long targetId = target.at("/account/id").asLong();
        String targetNumber = target.at("/account/accountNumber").asText();
        String eurNumber = eurAccount.at("/account/accountNumber").asText();

        String transferBody = """
                {
                  "fromAccountId": %d,
                  "toAccountNumber": "%s",
                  "amount": 120.25,
                  "referenceId": "TRF-1",
                  "description": "Rent split"
                }
                """.formatted(sourceId, targetNumber);

        JsonNode transfer = postJson("/api/transfers", transferBody, 201);
        assertThat(transfer.at("/receipt/type").asText()).isEqualTo("TRANSFER");
        assertThat(transfer.at("/receipt/referenceId").asText()).isEqualTo("TRF-1");
        assertThat(transfer.at("/receipt/fromAccountId").asLong()).isEqualTo(sourceId);
        assertThat(transfer.at("/receipt/fromAccountNumber").asText()).isEqualTo(sourceNumber);
        assertThat(transfer.at("/receipt/toAccountId").asLong()).isEqualTo(targetId);
        assertThat(transfer.at("/receipt/toAccountNumber").asText()).isEqualTo(targetNumber);
        assertThat(transfer.at("/receipt/amount").decimalValue()).isEqualByComparingTo("120.25");
        assertThat(transfer.at("/receipt/currency").asText()).isEqualTo("USD");
        assertThat(transfer.at("/receipt/fromBalanceAfter").decimalValue()).isEqualByComparingTo("379.75");
        assertThat(transfer.at("/receipt/toBalanceAfter").decimalValue()).isEqualByComparingTo("140.25");
        assertThat(transfer.at("/receipt/description").asText()).isEqualTo("Rent split");
        assertThat(transfer.get("replay").asBoolean()).isFalse();
        assertThat(transfer.get("notificationQueued").asBoolean()).isFalse();

        JsonNode replay = postJson("/api/transfers", transferBody, 200);
        assertThat(replay.get("replay").asBoolean()).isTrue();
        assertThat(replay.at("/receipt/fromBalanceAfter").decimalValue()).isEqualByComparingTo("379.75");
        assertThat(replay.at("/receipt/toBalanceAfter").decimalValue()).isEqualByComparingTo("140.25");

        mockMvc.perform(post("/api/transfers")
                        .header("Authorization", BEARER)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "fromAccountId": %d,
                                  "toAccountNumber": "%s",
                                  "amount": 10.00,
                                  "referenceId": "TRF-1"
                                }
                                """.formatted(sourceId, targetNumber)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode", is("REFERENCE_CONFLICT")));

        JsonNode sourceLedger = getJson("/api/accounts/" + sourceId + "/transactions", 200);
        assertThat(sourceLedger.get(0).get("transactionType").asText()).isEqualTo("TRANSFER");
        assertThat(sourceLedger.get(0).get("entryType").asText()).isEqualTo("DEBIT");
        assertThat(sourceLedger.get(0).get("referenceId").asText()).isEqualTo("TRF-1");
        assertThat(sourceLedger.get(0).get("balanceAfter").decimalValue()).isEqualByComparingTo("379.75");
        JsonNode targetLedger = getJson("/api/accounts/" + targetId + "/transactions", 200);
        assertThat(targetLedger.get(0).get("entryType").asText()).isEqualTo("CREDIT");
        assertThat(targetLedger.get(0).get("balanceAfter").decimalValue()).isEqualByComparingTo("140.25");

        mockMvc.perform(post("/api/transfers")
                        .header("Authorization", BEARER)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "fromAccountId": %d,
                                  "toAccountNumber": "%s",
                                  "amount": 500.00,
                                  "referenceId": "TRF-OVER"
                                }
                                """.formatted(sourceId, targetNumber)))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.errorCode", is("INSUFFICIENT_FUNDS")));

        mockMvc.perform(post("/api/transfers")
                        .header("Authorization", BEARER)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "fromAccountId": %d,
                                  "toAccountNumber": "%s",
                                  "amount": 10.00,
                                  "referenceId": "TRF-CUR"
                                }
                                """.formatted(sourceId, eurNumber)))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.errorCode", is("CURRENCY_MISMATCH")));

        mockMvc.perform(post("/api/transfers")
                        .header("Authorization", BEARER)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "fromAccountId": %d,
                                  "toAccountNumber": "%s",
                                  "amount": 10.00,
                                  "referenceId": "TRF-SELF"
                                }
                                """.formatted(sourceId, sourceNumber)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode", is("INVALID_REQUEST")));

        mockMvc.perform(post("/api/transfers")
                        .header("Authorization", BEARER)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "fromAccountId": %d,
                                  "toAccountNumber": "FNB000000000",
                                  "amount": 10.00,
                                  "referenceId": "TRF-NOTARGET"
                                }
                                """.formatted(sourceId)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.errorCode", is("ACCOUNT_NOT_FOUND")));

        mockMvc.perform(post("/api/transfers")
                        .header("Authorization", BEARER)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "fromAccountId": %d,
                                  "toAccountNumber": "%s",
                                  "amount": 0,
                                  "referenceId": ""
                                }
                                """.formatted(sourceId, targetNumber)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode", is("VALIDATION_FAILED")))
                .andExpect(jsonPath("$.fieldErrors.amount").exists())
                .andExpect(jsonPath("$.fieldErrors.referenceId").exists());

        mockMvc.perform(post("/api/transfers")
                        .header("Authorization", BEARER)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{not-json"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode", is("INVALID_REQUEST")));

        // Frozen accounts cannot mutate balances.
        JsonNode frozen = postJson("/api/accounts",
                "{\"type\":\"CHECKING\",\"currency\":\"USD\",\"initialDeposit\":10.00}", 201);
        long frozenId = frozen.at("/account/id").asLong();
        jdbcTemplate.update("UPDATE bank_accounts SET status = 'FROZEN' WHERE id = ?", frozenId);
        mockMvc.perform(post("/api/accounts/{id}/deposits", frozenId)
                        .header("Authorization", BEARER)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"amount\":5.00,\"referenceId\":\"FROZEN-DEP\"}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.errorCode", is("ACCOUNT_NOT_ACTIVE")));

        // Ownership isolation: another customer's account is inaccessible.
        Customer other = customerRepository.save(
                new Customer("other-google-sub", "other.customer@example.com", "Other Customer", null));
        BankAccount otherAccount = accountRepository.save(new BankAccount(
                other,
                "FNBOTHER000001",
                "Other Checking",
                BankAccount.AccountType.CHECKING,
                "USD",
                new BigDecimal("75.0000")
        ));
        mockMvc.perform(get("/api/accounts/{id}", otherAccount.getId()).header("Authorization", BEARER))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode", is("ACCOUNT_ACCESS_DENIED")));
        mockMvc.perform(get("/api/accounts/{id}/transactions", otherAccount.getId())
                        .header("Authorization", BEARER))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode", is("ACCOUNT_ACCESS_DENIED")));
        mockMvc.perform(patch("/api/accounts/{id}", otherAccount.getId())
                        .header("Authorization", BEARER)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"nickname\":\"Hijacked\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode", is("ACCOUNT_ACCESS_DENIED")));
        mockMvc.perform(post("/api/accounts/{id}/deposits", otherAccount.getId())
                        .header("Authorization", BEARER)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"amount\":5.00,\"referenceId\":\"HIJACK-DEP\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode", is("ACCOUNT_ACCESS_DENIED")));
        mockMvc.perform(post("/api/transfers")
                        .header("Authorization", BEARER)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "fromAccountId": %d,
                                  "toAccountNumber": "%s",
                                  "amount": 5.00,
                                  "referenceId": "HIJACK-TRF"
                                }
                                """.formatted(otherAccount.getId(), targetNumber)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode", is("ACCOUNT_ACCESS_DENIED")));
    }

    private void ensureSession() throws Exception {
        postJson("/api/auth/session", "{}", 200);
    }

    private JsonNode postJson(String path, String body, int expectedStatus) throws Exception {
        MvcResult result = mockMvc.perform(post(path)
                        .header("Authorization", BEARER)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().is(expectedStatus))
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString(StandardCharsets.UTF_8));
    }

    private JsonNode getJson(String path, int expectedStatus) throws Exception {
        MvcResult result = mockMvc.perform(get(path).header("Authorization", BEARER))
                .andExpect(status().is(expectedStatus))
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString(StandardCharsets.UTF_8));
    }
}
