package com.fintech.banking.exception;

import java.math.BigDecimal;

public class InsufficientFundsException extends RuntimeException {
    public InsufficientFundsException(Long accountId, BigDecimal available, BigDecimal requested) {
        super("Account %d has balance %s, cannot debit %s".formatted(accountId, available, requested));
    }
}
