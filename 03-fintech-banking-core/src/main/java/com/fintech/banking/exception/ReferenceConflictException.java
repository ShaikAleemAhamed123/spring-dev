package com.fintech.banking.exception;

public class ReferenceConflictException extends RuntimeException {
    public ReferenceConflictException(String referenceId) {
        super("Reference ID is already used by a different transaction: " + referenceId);
    }
}
