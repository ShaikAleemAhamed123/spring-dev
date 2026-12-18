package com.fintech.banking.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public record TransferRequest(
        @NotNull Long fromAccountId,
        @NotBlank @Size(max = 32) String toAccountNumber,
        @NotNull
        @DecimalMin(value = "0.01", message = "must be at least 0.01")
        @Digits(integer = 15, fraction = 4, message = "supports at most 15 integer digits and 4 decimals")
        BigDecimal amount,
        @NotBlank @Size(max = 80) String referenceId,
        @Size(max = 255) String description
) {
}
