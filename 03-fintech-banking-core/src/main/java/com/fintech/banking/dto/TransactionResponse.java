package com.fintech.banking.dto;

public record TransactionResponse(
        TransactionReceipt receipt,
        boolean replay,
        boolean notificationQueued
) {
}
