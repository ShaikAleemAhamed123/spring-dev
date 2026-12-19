package com.fintech.banking.service;

import com.fintech.common.mail.MailService;
import com.fintech.common.mail.model.MailMessage;
import com.fintech.common.observability.metrics.MetricsRecorder;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.util.function.Supplier;

/**
 * Runs slow email delivery on the bounded 'notificationExecutor' pool after the
 * database transaction has committed and released its HikariCP connection.
 * Delivery failures are logged and metered, never propagated to API callers.
 */
@Service
public class AsyncMailDispatcher {

    private static final Logger log = LoggerFactory.getLogger(AsyncMailDispatcher.class);

    private final ObjectProvider<MailService> mailServiceProvider;
    private final MetricsRecorder metrics;

    public AsyncMailDispatcher(ObjectProvider<MailService> mailServiceProvider, MetricsRecorder metrics) {
        this.mailServiceProvider = mailServiceProvider;
        this.metrics = metrics;
    }

    @Async("notificationExecutor")
    public void sendWelcome(String email, String fullName, String accountNumber, String currency) {
        String accountLine = accountNumber != null
                ? " Your new " + currency + " checking account " + accountNumber + " is ready."
                : "";
        deliver("welcome", () -> MailMessage.builder()
                .to(email)
                .subject("Welcome to Fintech Banking")
                .text("Hello " + fullName + ",\n\nYour Fintech Banking profile is active." + accountLine
                        + "\n\nThank you for banking with us.\nFintech Banking")
                .build());
    }

    @Async("notificationExecutor")
    public void sendAccountOpened(
            String email,
            String fullName,
            String accountNumber,
            String accountType,
            String currency
    ) {
        deliver("account_opened", () -> MailMessage.builder()
                .to(email)
                .subject("New " + accountType + " account opened")
                .text("Hello " + fullName + ",\n\nYour new " + accountType + " account "
                        + accountNumber + " (" + currency + ") is open and ready to use."
                        + "\n\nFintech Banking")
                .build());
    }

    @Async("notificationExecutor")
    public void sendDeposit(
            String email,
            String fullName,
            String accountNumber,
            BigDecimal amount,
            String currency,
            BigDecimal balanceAfter,
            String referenceId
    ) {
        deliver("deposit", () -> MailMessage.builder()
                .to(email)
                .subject("Deposit received")
                .text("Hello " + fullName + ",\n\nA deposit of " + amount.toPlainString() + " " + currency
                        + " was credited to account " + accountNumber + " (reference " + referenceId + ")."
                        + " Available balance: " + balanceAfter.toPlainString() + " " + currency + "."
                        + "\n\nFintech Banking")
                .build());
    }

    @Async("notificationExecutor")
    public void sendWithdrawal(
            String email,
            String fullName,
            String accountNumber,
            BigDecimal amount,
            String currency,
            BigDecimal balanceAfter,
            String referenceId
    ) {
        deliver("withdrawal", () -> MailMessage.builder()
                .to(email)
                .subject("Withdrawal processed")
                .text("Hello " + fullName + ",\n\nA withdrawal of " + amount.toPlainString() + " " + currency
                        + " was debited from account " + accountNumber + " (reference " + referenceId + ")."
                        + " Available balance: " + balanceAfter.toPlainString() + " " + currency + "."
                        + "\n\nFintech Banking")
                .build());
    }

    @Async("notificationExecutor")
    public void sendTransferDebit(
            String email,
            String fullName,
            String accountNumber,
            BigDecimal amount,
            String currency,
            BigDecimal balanceAfter,
            String referenceId
    ) {
        deliver("transfer_debit", () -> MailMessage.builder()
                .to(email)
                .subject("Debit alert: transfer sent")
                .text("Hello " + fullName + ",\n\nA transfer of " + amount.toPlainString() + " " + currency
                        + " was sent from account " + accountNumber + " (reference " + referenceId + ")."
                        + " Available balance: " + balanceAfter.toPlainString() + " " + currency + "."
                        + "\n\nFintech Banking")
                .build());
    }

    @Async("notificationExecutor")
    public void sendTransferCredit(
            String email,
            String fullName,
            String accountNumber,
            BigDecimal amount,
            String currency,
            BigDecimal balanceAfter,
            String referenceId
    ) {
        deliver("transfer_credit", () -> MailMessage.builder()
                .to(email)
                .subject("Credit alert: transfer received")
                .text("Hello " + fullName + ",\n\nA transfer of " + amount.toPlainString() + " " + currency
                        + " was received into account " + accountNumber + " (reference " + referenceId + ")."
                        + " Available balance: " + balanceAfter.toPlainString() + " " + currency + "."
                        + "\n\nFintech Banking")
                .build());
    }

    private void deliver(String type, Supplier<MailMessage> messageSupplier) {
        MailService mailService = mailServiceProvider.getIfAvailable();
        if (mailService == null) {
            metrics.increment("fintech.banking.emails", "type", type, "outcome", "skipped");
            return;
        }
        try {
            MailMessage message = messageSupplier.get();
            mailService.send(message);
            metrics.increment("fintech.banking.emails", "type", type, "outcome", "sent");
            log.info("Banking email delivered type={} recipients={}", type, message.to());
        } catch (RuntimeException ex) {
            metrics.increment("fintech.banking.emails", "type", type, "outcome", "failed");
            log.error("Failed to deliver banking email type={}", type, ex);
        }
    }
}
