package com.fintech.banking.dto;

import com.fintech.banking.domain.BankTransaction;

import java.math.BigDecimal;
import java.time.Instant;

public record TransactionReceipt(
        String referenceId,
        String type,
        Long fromAccountId,
        String fromAccountNumber,
        Long toAccountId,
        String toAccountNumber,
        BigDecimal amount,
        String currency,
        String description,
        BigDecimal fromBalanceAfter,
        BigDecimal toBalanceAfter,
        Instant createdAt
) {
    /**
     * Must be called while the originating persistence context / transaction is open.
     */
    public static TransactionReceipt from(BankTransaction transaction) {
        return new TransactionReceipt(
                transaction.getReferenceId(),
                transaction.getTransactionType().name(),
                transaction.getFromAccount() != null ? transaction.getFromAccount().getId() : null,
                transaction.getFromAccountNumber(),
                transaction.getToAccount() != null ? transaction.getToAccount().getId() : null,
                transaction.getToAccountNumber(),
                transaction.getAmount(),
                transaction.getCurrency(),
                transaction.getDescription(),
                transaction.getFromBalanceAfter(),
                transaction.getToBalanceAfter(),
                transaction.getCreatedAt()
        );
    }
}
