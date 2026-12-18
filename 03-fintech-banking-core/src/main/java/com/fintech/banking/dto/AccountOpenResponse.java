package com.fintech.banking.dto;

public record AccountOpenResponse(
        AccountResponse account,
        boolean notificationQueued
) {
}
