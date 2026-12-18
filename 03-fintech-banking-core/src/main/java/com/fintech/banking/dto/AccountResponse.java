package com.fintech.banking.dto;

import com.fintech.banking.domain.BankAccount;

import java.math.BigDecimal;
import java.time.Instant;

public record AccountResponse(
        Long id,
        String accountNumber,
        String nickname,
        String type,
        String status,
        String currency,
        BigDecimal balance,
        Instant createdAt,
        Instant updatedAt
) {
    public static AccountResponse from(BankAccount account) {
        return new AccountResponse(
                account.getId(),
                account.getAccountNumber(),
                account.getNickname(),
                account.getAccountType().name(),
                account.getStatus().name(),
                account.getCurrency(),
                account.getBalance(),
                account.getCreatedAt(),
                account.getUpdatedAt()
        );
    }
}
