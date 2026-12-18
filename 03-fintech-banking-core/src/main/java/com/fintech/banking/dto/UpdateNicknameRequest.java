package com.fintech.banking.dto;

import jakarta.validation.constraints.Size;

public record UpdateNicknameRequest(
        @Size(max = 80) String nickname
) {
}
