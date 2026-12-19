package com.fintech.common.mail;

import com.fintech.common.mail.model.MailMessage;

/**
 * Converts an immutable {@link MailMessage} into a Gmail API payload.
 */
interface GmailMessageEncoder {

    GmailMessagePayload encode(MailMessage message);
}
