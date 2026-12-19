package com.fintech.common.mail;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fintech.common.mail.config.GmailProperties;
import com.fintech.common.mail.config.MailProperties;
import com.fintech.common.mail.model.MailMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.util.Assert;
import org.springframework.web.client.RestClient;

import java.time.Clock;
import java.util.Objects;
import java.util.Optional;

/**
 * {@link MailService} backed by the Gmail API over HTTPS.
 *
 * <p>Delegates MIME encoding to {@link GmailMessageEncoder}, OAuth token
 * lifecycle to {@link GmailAccessTokenProvider}, and Gmail HTTP transport to
 * {@link GmailMessageClient}.</p>
 */
public final class GmailApiMailService implements MailService {

    private static final Logger log = LoggerFactory.getLogger(GmailApiMailService.class);

    private final GmailMessageEncoder messageEncoder;
    private final GmailMessageClient messageClient;

    public GmailApiMailService(
            RestClient restClient,
            MailProperties mailProperties,
            GmailProperties gmailProperties
    ) {
        this(
                new GmailMimeMessageEncoder(mailProperties, gmailProperties),
                GmailApiClient.create(restClient, gmailProperties)
        );
    }

    GmailApiMailService(RestClient restClient, MailProperties mailProperties,
                        GmailProperties gmailProperties, ObjectMapper objectMapper, Clock clock) {
        this(
                new GmailMimeMessageEncoder(mailProperties, gmailProperties),
                new GmailApiClient(
                        restClient,
                        gmailProperties,
                        new GmailOAuthAccessTokenProvider(restClient, gmailProperties, objectMapper, clock),
                        objectMapper
                )
        );
    }

    GmailApiMailService(GmailMessageEncoder messageEncoder, GmailMessageClient messageClient) {
        this.messageEncoder = Objects.requireNonNull(messageEncoder, "messageEncoder must not be null");
        this.messageClient = Objects.requireNonNull(messageClient, "messageClient must not be null");
    }

    @Override
    public void send(MailMessage message) {
        Assert.notNull(message, "message must not be null");
        GmailMessagePayload payload = messageEncoder.encode(message);
        Optional<String> messageId = messageClient.send(payload);
        log.info(
                "Email sent via Gmail to {} recipient(s) with subject '{}'{}",
                payload.recipientCount(),
                payload.subject(),
                messageId.map(id -> " (messageId=" + id + ")").orElse("")
        );
    }
}
