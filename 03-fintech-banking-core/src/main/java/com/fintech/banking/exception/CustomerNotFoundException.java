package com.fintech.banking.exception;

public class CustomerNotFoundException extends RuntimeException {
    public CustomerNotFoundException() {
        super("Customer profile not found");
    }
}
