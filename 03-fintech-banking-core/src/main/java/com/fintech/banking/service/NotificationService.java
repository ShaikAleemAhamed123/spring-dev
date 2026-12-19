package com.fintech.banking.service;

import com.fintech.common.mail.MailService;
import com.fintech.common.observability.metrics.MetricsRecorder;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;

/**
 * Schedules customer email notifications on the bounded async executor only when
 * a {@link MailService} provider is available, returning whether delivery was queued.
 */
@Service
public class NotificationService {

    private final ObjectProvider<MailService> mailServiceProvider;
    private final AsyncMailDispatcher dispatcher;
    private final MetricsRecorder metrics;

    public NotificationService(
            ObjectProvider<MailService> mailServiceProvider,
            AsyncMailDispatcher dispatcher,
            MetricsRecorder metrics
    ) {
        this.mailServiceProvider = mailServiceProvider;
        this.dispatcher = dispatcher;
        this.metrics = metrics;
    }

    public boolean queueWelcome(String email, String fullName, String accountNumber, String currency) {
        if (!canSend("welcome")) {
            return false;
        }
        dispatcher.sendWelcome(email, displayName(fullName), accountNumber, currency);
        return true;
    }

    public boolean queueAccountOpened(
            String email,
            String fullName,
            String accountNumber,
            String accountType,
            String currency
    ) {
        if (!canSend("account_opened")) {
            return false;
        }
        dispatcher.sendAccountOpened(email, displayName(fullName), accountNumber, accountType, currency);
        return true;
    }

    public boolean queueDeposit(TransferService.TransactionOutcome outcome) {
        if (outcome.replay() || outcome.target() == null) {
            return false;
        }
        if (!canSend("deposit")) {
            return false;
        }
        TransferService.PartyInfo target = outcome.target();
        dispatcher.sendDeposit(
                target.email(),
                displayName(target.fullName()),
                target.accountNumber(),
                outcome.receipt().amount(),
                outcome.receipt().currency(),
                target.balanceAfter(),
                outcome.receipt().referenceId()
        );
        return true;
    }

    public boolean queueWithdrawal(TransferService.TransactionOutcome outcome) {
        if (outcome.replay() || outcome.source() == null) {
            return false;
        }
        if (!canSend("withdrawal")) {
            return false;
        }
        TransferService.PartyInfo source = outcome.source();
        dispatcher.sendWithdrawal(
                source.email(),
                displayName(source.fullName()),
                source.accountNumber(),
                outcome.receipt().amount(),
                outcome.receipt().currency(),
                source.balanceAfter(),
                outcome.receipt().referenceId()
        );
        return true;
    }

    public boolean queueTransfer(TransferService.TransactionOutcome outcome) {
        if (outcome.replay() || outcome.source() == null || outcome.target() == null) {
            return false;
        }
        if (!canSend("transfer")) {
            return false;
        }
        TransferService.PartyInfo source = outcome.source();
        TransferService.PartyInfo target = outcome.target();
        dispatcher.sendTransferDebit(
                source.email(),
                displayName(source.fullName()),
                source.accountNumber(),
                outcome.receipt().amount(),
                outcome.receipt().currency(),
                source.balanceAfter(),
                outcome.receipt().referenceId()
        );
        dispatcher.sendTransferCredit(
                target.email(),
                displayName(target.fullName()),
                target.accountNumber(),
                outcome.receipt().amount(),
                outcome.receipt().currency(),
                target.balanceAfter(),
                outcome.receipt().referenceId()
        );
        return true;
    }

    private boolean canSend(String type) {
        if (mailServiceProvider.getIfAvailable() == null) {
            metrics.increment("fintech.banking.emails", "type", type, "outcome", "unavailable");
            return false;
        }
        return true;
    }

    private static String displayName(String fullName) {
        return StringUtils.hasText(fullName) ? fullName.trim() : "Customer";
    }
}
