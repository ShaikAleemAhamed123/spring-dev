package com.fintech.banking.security;

/**
 * Normalized identity extracted from the active auth profile.
 */
public record CurrentPrincipal(
        String googleSub,
        String email,
        String fullName,
        String pictureUrl
) {
}
