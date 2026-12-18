package com.fintech.banking.exception;

public class CurrencyMismatchException extends RuntimeException {
    public CurrencyMismatchException(String fromCurrency, String toCurrency) {
        super("Source currency %s does not match destination currency %s".formatted(fromCurrency, toCurrency));
    }
}
