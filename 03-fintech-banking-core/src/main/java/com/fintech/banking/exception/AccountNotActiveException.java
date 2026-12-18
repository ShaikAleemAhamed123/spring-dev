package com.fintech.banking.exception;

public class AccountNotActiveException extends RuntimeException {
    public AccountNotActiveException(Long accountId, String status) {
        super("Account %d is not active (status: %s)".formatted(accountId, status));
    }
}
