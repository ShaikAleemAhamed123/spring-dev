package com.fintech.banking.dto;

public record AuthSessionResponse(
        CustomerResponse customer,
        AccountResponse defaultAccount,
        boolean newCustomer,
        boolean welcomeEmailQueued
) {
}
