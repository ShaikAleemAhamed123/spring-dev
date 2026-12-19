package com.fintech.common.mail.gmail;

import java.util.Optional;

@FunctionalInterface
interface GmailMessageClient {

    /**
     * Sends the payload and returns the Gmail message ID when present in the API
     * response.
     */
    Optional<String> send(GmailMessagePayload payload);
}
