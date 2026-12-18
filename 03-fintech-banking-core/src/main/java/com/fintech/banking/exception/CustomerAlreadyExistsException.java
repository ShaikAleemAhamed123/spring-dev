package com.fintech.banking.exception;

public class CustomerAlreadyExistsException extends RuntimeException {
    public CustomerAlreadyExistsException() {
        super("A customer with this email or Google identity already exists");
    }
}
