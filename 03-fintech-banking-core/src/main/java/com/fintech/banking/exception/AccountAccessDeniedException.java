package com.fintech.banking.exception;

public class AccountAccessDeniedException extends RuntimeException {
    public AccountAccessDeniedException(Long accountId) {
        super("You do not have access to account " + accountId);
    }
}
