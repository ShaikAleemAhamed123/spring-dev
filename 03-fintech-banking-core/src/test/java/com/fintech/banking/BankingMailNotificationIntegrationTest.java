package com.fintech.banking;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fintech.common.mail.MailDeliveryException;
import com.fintech.common.mail.MailService;
import com.fintech.common.mail.model.MailMessage;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Predicate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doAnswer;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:banking_mail;DB_CLOSE_DELAY=-1")
@AutoConfigureMockMvc
@ActiveProfiles("no-auth")
class BankingMailNotificationIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockitoBean
    private MailService mailService;

    private final List<MailMessage> sentMessages = new CopyOnWriteArrayList<>();

    @BeforeEach
    void configureMailCapture() {
        sentMessages.clear();
        Mockito.reset(mailService);
        doAnswer(invocation -> {
            sentMessages.add(invocation.getArgument(0));
            return null;
        }).when(mailService).send(any(MailMessage.class));
    }

    @Test
    void queuesWelcomeAccountDepositWithdrawalAndTransferEmailsAsynchronously() throws Exception {
        JsonNode session = postJson("/api/auth/session", "{}", 200);
        assertThat(session.get("welcomeEmailQueued").asBoolean()).isTrue();
        String checkingNumber = session.at("/defaultAccount/accountNumber").asText();
        awaitMessage("welcome", message ->
                message.subject().equals("Welcome to Fintech Banking")
                        && message.to().contains("demo@fintech.local")
                        && message.text().contains("Demo Customer")
                        && message.text().contains(checkingNumber));

        JsonNode opened = postJson("/api/accounts", """
                {"type":"CHECKING","currency":"USD","initialDeposit":200.00,"nickname":"Mail Checking"}
                """, 201);
        assertThat(opened.get("notificationQueued").asBoolean()).isTrue();
        long checkingId = opened.at("/account/id").asLong();
        String accountNumber = opened.at("/account/accountNumber").asText();
        awaitMessage("account opened", message ->
                message.subject().equals("New CHECKING account opened")
                        && message.text().contains(accountNumber)
                        && message.to().contains("demo@fintech.local"));

        JsonNode deposit = postJson("/api/accounts/" + checkingId + "/deposits", """
                {"amount":50.00,"referenceId":"MAIL-DEP"}
                """, 201);
        assertThat(deposit.get("notificationQueued").asBoolean()).isTrue();
        awaitMessage("deposit", message ->
                message.subject().equals("Deposit received")
                        && message.text().contains("50.0000 USD")
                        && message.text().contains("MAIL-DEP")
                        && message.text().contains(accountNumber));

        JsonNode withdrawal = postJson("/api/accounts/" + checkingId + "/withdrawals", """
                {"amount":20.00,"referenceId":"MAIL-WDR"}
                """, 201);
        assertThat(withdrawal.get("notificationQueued").asBoolean()).isTrue();
        awaitMessage("withdrawal", message ->
                message.subject().equals("Withdrawal processed")
                        && message.text().contains("20.0000 USD")
                        && message.text().contains("MAIL-WDR"));

        JsonNode savings = postJson("/api/accounts", """
                {"type":"SAVINGS","currency":"USD","initialDeposit":0.00}
                """, 201);
        String savingsNumber = savings.at("/account/accountNumber").asText();
        awaitMessage("savings opened", message ->
                message.subject().equals("New SAVINGS account opened"));

        String transferBody = """
                {
                  "fromAccountId": %d,
                  "toAccountNumber": "%s",
                  "amount": 30.00,
                  "referenceId": "MAIL-TRF"
                }
                """.formatted(checkingId, savingsNumber);
        JsonNode transfer = postJson("/api/transfers", transferBody, 201);
        assertThat(transfer.get("notificationQueued").asBoolean()).isTrue();
        awaitMessage("transfer debit", message ->
                message.subject().equals("Debit alert: transfer sent")
                        && message.text().contains("30.0000 USD")
                        && message.text().contains("MAIL-TRF")
                        && message.to().contains("demo@fintech.local"));
        awaitMessage("transfer credit", message ->
                message.subject().equals("Credit alert: transfer received")
                        && message.text().contains("30.0000 USD")
                        && message.text().contains("MAIL-TRF")
                        && message.to().contains("demo@fintech.local"));

        JsonNode replay = postJson("/api/transfers", transferBody, 200);
        assertThat(replay.get("replay").asBoolean()).isTrue();
        assertThat(replay.get("notificationQueued").asBoolean()).isFalse();
        Thread.sleep(300);
        long debitAlerts = sentMessages.stream()
                .filter(m -> m.subject().equals("Debit alert: transfer sent"))
                .count();
        assertThat(debitAlerts).isEqualTo(1);
    }

    @Test
    void mailDeliveryFailureIsIsolatedFromSuccessfulBankingResponses() throws Exception {
        AtomicInteger attempts = new AtomicInteger();
        doAnswer(invocation -> {
            attempts.incrementAndGet();
            throw new MailDeliveryException("Mail provider unavailable");
        }).when(mailService).send(any(MailMessage.class));

        JsonNode session = postJson("/api/auth/session", "{}", 200);
        assertThat(session.get("welcomeEmailQueued").asBoolean()).isTrue();

        JsonNode opened = postJson("/api/accounts", """
                {"type":"CHECKING","currency":"USD","initialDeposit":10.00}
                """, 201);
        assertThat(opened.get("notificationQueued").asBoolean()).isTrue();
        long accountId = opened.at("/account/id").asLong();

        JsonNode deposit = postJson("/api/accounts/" + accountId + "/deposits", """
                {"amount":5.00,"referenceId":"MAIL-FAIL-DEP"}
                """, 201);
        assertThat(deposit.get("notificationQueued").asBoolean()).isTrue();

        long deadline = System.currentTimeMillis() + 3000;
        while (attempts.get() < 3 && System.currentTimeMillis() < deadline) {
            Thread.sleep(25);
        }
        assertThat(attempts.get()).isGreaterThanOrEqualTo(3);
        assertThat(deposit.at("/receipt/toBalanceAfter").decimalValue()).isEqualByComparingTo("15.00");
    }

    private MailMessage awaitMessage(String description, Predicate<MailMessage> predicate) throws InterruptedException {
        long deadline = System.currentTimeMillis() + 3000;
        while (System.currentTimeMillis() < deadline) {
            for (MailMessage message : sentMessages) {
                if (predicate.test(message)) {
                    return message;
                }
            }
            Thread.sleep(25);
        }
        throw new AssertionError("Timed out waiting for " + description + " email; sent=" + sentMessages);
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
