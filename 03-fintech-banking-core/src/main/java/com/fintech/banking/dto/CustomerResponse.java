package com.fintech.banking.dto;

import com.fintech.banking.domain.Customer;

import java.time.Instant;

public record CustomerResponse(
        Long id,
        String fullName,
        String email,
        String pictureUrl,
        Instant createdAt,
        Instant lastLoginAt
) {
    public static CustomerResponse from(Customer customer) {
        return new CustomerResponse(
                customer.getId(),
                customer.getFullName(),
                customer.getEmail(),
                customer.getPictureUrl(),
                customer.getCreatedAt(),
                customer.getLastLoginAt()
        );
    }
}
