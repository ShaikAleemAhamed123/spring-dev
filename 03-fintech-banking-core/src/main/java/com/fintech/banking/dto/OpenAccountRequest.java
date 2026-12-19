package com.fintech.banking.dto;

import com.fintech.banking.domain.BankAccount;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public record OpenAccountRequest(
        @NotNull BankAccount.AccountType type,
        @NotBlank @Pattern(regexp = "(?i)[a-z]{3}", message = "must be a 3-letter ISO currency code") String currency,
        @DecimalMin(value = "0.00", message = "must be zero or positive")
        @Digits(integer = 15, fraction = 4, message = "supports at most 15 integer digits and 4 decimals")
        BigDecimal initialDeposit,
        @Size(max = 80) String nickname
) {
}
