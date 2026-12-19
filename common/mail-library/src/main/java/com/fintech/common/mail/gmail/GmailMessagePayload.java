package com.fintech.common.mail.gmail;

import java.util.Objects;

/**
 * Encoded Gmail API message plus metadata needed for logging and error context.
 */
record GmailMessagePayload(String rawMessage, String subject, int recipientCount) {

    GmailMessagePayload {
        Objects.requireNonNull(rawMessage, "rawMessage must not be null");
        Objects.requireNonNull(subject, "subject must not be null");
        if (recipientCount < 0) {
            throw new IllegalArgumentException("recipientCount must not be negative");
        }
    }
}
