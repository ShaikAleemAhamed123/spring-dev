package com.fintech.common.mail.gmail;

import com.fintech.common.mail.model.MailMessage;

@FunctionalInterface
interface GmailMessageEncoder {

    GmailMessagePayload encode(MailMessage message);
}
