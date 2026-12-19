package com.fintech.banking.dto;

import java.math.BigDecimal;
import java.time.Instant;

public record LedgerEntryResponse(
        Long id,
        Long transactionId,
        String entryType,
        BigDecimal amount,
        BigDecimal balanceAfter,
        String referenceId,
        String transactionType,
        String description,
        Instant createdAt
) {
}
