package com.fintech.banking;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fintech.banking.domain.BankAccount;
import com.fintech.banking.repository.AuditRecordRepository;
import com.fintech.banking.repository.BankAccountRepository;
import com.fintech.banking.repository.BankTransactionRepository;
import com.fintech.banking.repository.LedgerEntryRepository;
import com.fintech.banking.security.CurrentPrincipal;
import com.fintech.banking.security.CurrentPrincipalResolver;
import com.fintech.banking.service.TransferService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:banking_locking;DB_CLOSE_DELAY=-1")
@AutoConfigureMockMvc
@ActiveProfiles("no-auth")
class BankingLockingConcurrencyTest {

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

    @Autowired
    private TransferService transferService;

    @Autowired
    private CurrentPrincipalResolver principalResolver;

    @Test
    void pessimisticOrderedLockingConservesTotalFundsAcrossConcurrentTransfers() throws Exception {
        ensureSession();
        AccountRef a = openAccount("100.00");
        AccountRef b = openAccount("100.00");
        CurrentPrincipal principal = principalResolver.resolve();
        BigDecimal initialTotal = totalBalance(a.id(), b.id());

        int threads = 8;
        int transfersPerThread = 2;
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch startGate = new CountDownLatch(1);
        List<Future<String>> futures = new ArrayList<>();
        List<String> refs = new ArrayList<>();

        for (int i = 0; i < threads; i++) {
            final int worker = i;
            for (int j = 0; j < transfersPerThread; j++) {
                final int iteration = j;
                String ref = "LCK-" + worker + "-" + iteration;
                refs.add(ref);
                futures.add(pool.submit(() -> {
                    startGate.await();
                    boolean forward = (worker + iteration) % 2 == 0;
                    transferService.transfer(
                            principal,
                            forward ? a.id() : b.id(),
                            forward ? b.number() : a.number(),
                            new BigDecimal("3.25"),
                            ref,
                            "Concurrent transfer"
                    );
                    return ref;
                }));
            }
        }

        startGate.countDown();
        for (Future<String> future : futures) {
            assertThat(future.get(20, TimeUnit.SECONDS)).isNotBlank();
        }
        pool.shutdown();

        assertThat(totalBalance(a.id(), b.id())).isEqualByComparingTo(initialTotal);
        assertThat(accountRepository.findById(a.id()).orElseThrow().getBalance()).isGreaterThanOrEqualTo(BigDecimal.ZERO);
        assertThat(accountRepository.findById(b.id()).orElseThrow().getBalance()).isGreaterThanOrEqualTo(BigDecimal.ZERO);
        for (String ref : refs) {
            assertThat(transactionRepository.findByReferenceId(ref)).isPresent();
            assertThat(ledgerEntryRepository.findByReferenceIdOrderByIdAsc(ref)).hasSize(2);
            assertThat(auditRecordRepository.findByReferenceIdOrderByCreatedAtAsc(ref))
                    .extracting(r -> r.getEventType())
                    .containsExactly("TRANSFER_ATTEMPT", "TRANSFER_COMPLETED");
        }
    }

    @Test
    void concurrentDuplicateReferenceExecutesBalanceMutationAtMostOnce() throws Exception {
        ensureSession();
        AccountRef a = openAccount("100.00");
        AccountRef b = openAccount("0.00");
        CurrentPrincipal principal = principalResolver.resolve();
        BigDecimal initialTotal = totalBalance(a.id(), b.id());
        String ref = "LCK-SAME-REF";

        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch startGate = new CountDownLatch(1);
        Callable<Throwable> attempt = () -> {
            startGate.await();
            try {
                transferService.transfer(
                        principal,
                        a.id(),
                        b.number(),
                        new BigDecimal("7.00"),
                        ref,
                        "Duplicate reference race"
                );
                return null;
            } catch (Throwable ex) {
                return ex;
            }
        };
        Future<Throwable> first = pool.submit(attempt);
        Future<Throwable> second = pool.submit(attempt);
        startGate.countDown();
        List<Throwable> failures = new ArrayList<>();
        Throwable firstFailure = first.get(20, TimeUnit.SECONDS);
        Throwable secondFailure = second.get(20, TimeUnit.SECONDS);
        if (firstFailure != null) {
            failures.add(firstFailure);
        }
        if (secondFailure != null) {
            failures.add(secondFailure);
        }
        pool.shutdown();

        assertThat(failures).hasSizeLessThanOrEqualTo(1);
        assertThat(failures).allSatisfy(ex -> assertThat(ex).isInstanceOf(DataIntegrityViolationException.class));
        assertThat(transactionRepository.findByReferenceId(ref)).isPresent();
        assertThat(ledgerEntryRepository.findByReferenceIdOrderByIdAsc(ref)).hasSize(2);
        assertThat(totalBalance(a.id(), b.id())).isEqualByComparingTo(initialTotal);
        assertThat(accountRepository.findById(a.id()).orElseThrow().getBalance())
                .isEqualByComparingTo("93.0000");
        assertThat(accountRepository.findById(b.id()).orElseThrow().getBalance())
                .isEqualByComparingTo("7.0000");
    }

    private BigDecimal totalBalance(Long firstId, Long secondId) {
        BankAccount first = accountRepository.findById(firstId).orElseThrow();
        BankAccount second = accountRepository.findById(secondId).orElseThrow();
        return first.getBalance().add(second.getBalance());
    }

    private void ensureSession() throws Exception {
        postJson("/api/auth/session", "{}", 200);
    }

    private AccountRef openAccount(String initialDeposit) throws Exception {
        JsonNode opened = postJson("/api/accounts", """
                {"type":"CHECKING","currency":"USD","initialDeposit":%s}
                """.formatted(initialDeposit), 201);
        return new AccountRef(
                opened.at("/account/id").asLong(),
                opened.at("/account/accountNumber").asText()
        );
    }

    private JsonNode postJson(String path, String body, int expectedStatus) throws Exception {
        MvcResult result = mockMvc.perform(post(path)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().is(expectedStatus))
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString(StandardCharsets.UTF_8));
    }

    private record AccountRef(long id, String number) {
    }
}
