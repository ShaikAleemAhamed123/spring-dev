package com.fintech.common.mail;

import com.fintech.common.mail.model.MailMessage;

/**
 * Extension point for sending email. Provide a custom bean to replace the auto-configured provider.
 */
@FunctionalInterface
public interface MailService {

    /**
     * Sends the supplied message synchronously.
     *
     * @param message immutable email payload
     * @throws MailDeliveryException if the message cannot be built or sent
     */
    void send(MailMessage message);
}
