package com.fintech.banking;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fintech.banking.domain.BankAccount;
import com.fintech.banking.domain.LedgerEntry;
import com.fintech.banking.repository.AuditRecordRepository;
import com.fintech.banking.repository.BankAccountRepository;
import com.fintech.banking.repository.BankTransactionRepository;
import com.fintech.banking.repository.LedgerEntryRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.nio.charset.StandardCharsets;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.is;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:banking_tx;DB_CLOSE_DELAY=-1")
@AutoConfigureMockMvc
@ActiveProfiles("no-auth")
class BankingTransactionalIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private BankAccountRepository accountRepository;

    @Autowired
    private BankTransactionRepository transactionRepository;

    @Autowired
    private LedgerEntryRepository ledgerEntryRepository;

    @Autowired
    private AuditRecordRepository auditRecordRepository;

    @Test
    void failedWithdrawalRollsBackLedgerButPersistsAttemptAuditViaRequiresNew() throws Exception {
        ensureSession();
        long accountId = openAccount("100.00");
        String ref = "TX-ROLLBACK-WDR";

        mockMvc.perform(post("/api/accounts/{id}/withdrawals", accountId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"amount\":500.00,\"referenceId\":\"" + ref + "\"}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.errorCode", is("INSUFFICIENT_FUNDS")));

        List<String> events = auditRecordRepository.findByReferenceIdOrderByCreatedAtAsc(ref).stream()
                .map(a -> a.getEventType())
                .toList();
        assertThat(events).containsExactly("WITHDRAWAL_ATTEMPT");

        assertThat(transactionRepository.findByReferenceId(ref)).isEmpty();
        assertThat(ledgerEntryRepository.findByReferenceIdOrderByIdAsc(ref)).isEmpty();
        assertThat(accountRepository.findById(accountId).orElseThrow().getBalance())
                .isEqualByComparingTo("100.0000");
        JsonNode ledger = getJson("/api/accounts/" + accountId + "/transactions", 200);
        assertThat(ledger).hasSize(1);
        assertThat(ledger.get(0).get("transactionType").asText()).isEqualTo("ACCOUNT_OPENING");
    }

    @Test
    void failedTransferRollsBackBalancesButPersistsAttemptAudit() throws Exception {
        ensureSession();
        long sourceId = openAccount("10.00");
        JsonNode target = postJson("/api/accounts",
                "{\"type\":\"SAVINGS\",\"currency\":\"USD\",\"initialDeposit\":0.00}", 201);
        long targetId = target.at("/account/id").asLong();
        String targetNumber = target.at("/account/accountNumber").asText();
        String ref = "TX-ROLLBACK-TRF";

        mockMvc.perform(post("/api/transfers")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "fromAccountId": %d,
                                  "toAccountNumber": "%s",
                                  "amount": 50.00,
                                  "referenceId": "%s"
                                }
                                """.formatted(sourceId, targetNumber, ref)))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.errorCode", is("INSUFFICIENT_FUNDS")));

        assertThat(auditRecordRepository.findByReferenceIdOrderByCreatedAtAsc(ref))
                .extracting(a -> a.getEventType())
                .containsExactly("TRANSFER_ATTEMPT");
        assertThat(transactionRepository.findByReferenceId(ref)).isEmpty();
        assertThat(ledgerEntryRepository.findByReferenceIdOrderByIdAsc(ref)).isEmpty();
        assertThat(accountRepository.findById(sourceId).orElseThrow().getBalance())
                .isEqualByComparingTo("10.0000");
        assertThat(accountRepository.findById(targetId).orElseThrow().getBalance())
                .isEqualByComparingTo("0.0000");
    }

    @Test
    void successfulTransferPersistsDoubleEntryLedgerAndCompletedAudit() throws Exception {
        ensureSession();
        long sourceId = openAccount("20.00");
        JsonNode target = postJson("/api/accounts",
                "{\"type\":\"SAVINGS\",\"currency\":\"USD\",\"initialDeposit\":0.00}", 201);
        long targetId = target.at("/account/id").asLong();
        String targetNumber = target.at("/account/accountNumber").asText();
        String ref = "TX-OK-TRF";

        postJson("/api/transfers", """
                {
                  "fromAccountId": %d,
                  "toAccountNumber": "%s",
                  "amount": 5.00,
                  "referenceId": "%s",
                  "description": "Atomic transfer"
                }
                """.formatted(sourceId, targetNumber, ref), 201);

        assertThat(auditRecordRepository.findByReferenceIdOrderByCreatedAtAsc(ref))
                .extracting(a -> a.getEventType())
                .containsExactly("TRANSFER_ATTEMPT", "TRANSFER_COMPLETED");
        assertThat(ledgerEntryRepository.findByReferenceIdOrderByIdAsc(ref))
                .extracting(LedgerEntry::getEntryType)
                .containsExactly(LedgerEntry.EntryType.DEBIT, LedgerEntry.EntryType.CREDIT);
        assertThat(accountRepository.findById(sourceId).orElseThrow().getBalance())
                .isEqualByComparingTo("15.0000");
        assertThat(accountRepository.findById(targetId).orElseThrow().getBalance())
                .isEqualByComparingTo("5.0000");
    }

    @Test
    void optimisticVersionRejectsStaleNicknameUpdate() throws Exception {
        ensureSession();
        long accountId = openAccount("0.00");
        BankAccount stale = accountRepository.findById(accountId).orElseThrow();
        assertThat(stale.getVersion()).isZero();

        mockMvc.perform(patch("/api/accounts/{id}", accountId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"nickname\":\"Fresh Name\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.nickname", is("Fresh Name")));

        stale.updateNickname("Stale Name");
        assertThatThrownBy(() -> accountRepository.saveAndFlush(stale))
                .isInstanceOf(ObjectOptimisticLockingFailureException.class);
        assertThat(accountRepository.findById(accountId).orElseThrow().getNickname())
                .isEqualTo("Fresh Name");
    }

    private void ensureSession() throws Exception {
        postJson("/api/auth/session", "{}", 200);
    }

    private long openAccount(String initialDeposit) throws Exception {
        JsonNode opened = postJson("/api/accounts", """
                {"type":"CHECKING","currency":"USD","initialDeposit":%s}
                """.formatted(initialDeposit), 201);
        return opened.at("/account/id").asLong();
    }

    private JsonNode postJson(String path, String body, int expectedStatus) throws Exception {
        MvcResult result = mockMvc.perform(post(path)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().is(expectedStatus))
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString(StandardCharsets.UTF_8));
    }

    private JsonNode getJson(String path, int expectedStatus) throws Exception {
        MvcResult result = mockMvc.perform(get(path))
                .andExpect(status().is(expectedStatus))
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString(StandardCharsets.UTF_8));
    }
}
