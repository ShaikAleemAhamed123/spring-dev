package com.fintech.sde2.exception;

import java.math.BigDecimal;

public class InsufficientFundsException extends RuntimeException {
    public InsufficientFundsException(Long walletId, BigDecimal available, BigDecimal requested) {
        super("Wallet %d has balance %s, cannot debit %s".formatted(walletId, available, requested));
    }
}
