package com.fintech.banking.dto;

import jakarta.validation.constraints.Size;

public record SessionRequest(
        @Size(max = 160) String fullName
) {
}
