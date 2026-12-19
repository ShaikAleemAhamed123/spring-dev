package com.fintech.common.mail;

import java.util.Optional;

/**
 * Sends an encoded message through the Gmail API, handling OAuth bearer
 * injection and retry on an expired access token.
 */
interface GmailMessageClient {

    /**
     * Sends the payload and returns the Gmail message ID when present in the API
     * response.
     */
    Optional<String> send(GmailMessagePayload payload);
}
