package com.fintech.common.mail;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fintech.common.mail.config.GmailProperties;
import com.fintech.common.mail.config.MailProperties;
import com.fintech.common.mail.model.MailAttachment;
import com.fintech.common.mail.model.MailMessage;
import jakarta.activation.DataHandler;
import jakarta.mail.Message;
import jakarta.mail.MessagingException;
import jakarta.mail.Part;
import jakarta.mail.Session;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeBodyPart;
import jakarta.mail.internet.MimeMessage;
import jakarta.mail.internet.MimeMultipart;
import jakarta.mail.internet.MimeUtility;
import jakarta.mail.util.ByteArrayDataSource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.util.Assert;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.util.StringUtils;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.time.Clock;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Properties;

/**
 * {@link MailService} backed by the Gmail API over HTTPS.
 * Exchanges a stored OAuth refresh token for a cached access token and submits
 * a base64url-encoded MIME message to
 * {@code POST https://gmail.googleapis.com/gmail/v1/users/me/messages/send}.
 */
public class GmailApiMailService implements MailService {

    private static final Logger log = LoggerFactory.getLogger(GmailApiMailService.class);
    private static final int MAX_ERROR_BODY_LENGTH = 500;
    private static final String AUTHORIZATION_HEADER = "Authorization";

    private final RestClient restClient;
    private final MailProperties properties;
    private final GmailProperties gmailProperties;
    private final ObjectMapper objectMapper;
    private final Clock clock;
    private final Object tokenLock = new Object();
    private volatile CachedToken cachedToken;

    public GmailApiMailService(RestClient restClient, MailProperties properties, GmailProperties gmailProperties) {
        this(restClient, properties, gmailProperties, new ObjectMapper(), Clock.systemUTC());
    }

    GmailApiMailService(
            RestClient restClient,
            MailProperties properties,
            GmailProperties gmailProperties,
            ObjectMapper objectMapper,
            Clock clock
    ) {
        this.restClient = Objects.requireNonNull(restClient, "restClient must not be null");
        this.properties = Objects.requireNonNull(properties, "properties must not be null");
        this.gmailProperties = Objects.requireNonNull(gmailProperties, "gmailProperties must not be null");
        this.objectMapper = Objects.requireNonNull(objectMapper, "objectMapper must not be null");
        this.clock = Objects.requireNonNull(clock, "clock must not be null");
    }

    @Override
    public void send(MailMessage message) {
        Assert.notNull(message, "message must not be null");
        String from = resolveSenderAddress();
        String subject = properties.subjectPrefix() + message.subject();
        String rawMessage = encodeRawMessage(message, from, subject);

        try {
            String responseBody = sendRawMessage(rawMessage);
            log.info("Email sent via Gmail to {} recipient(s) with subject '{}'{}",
                    recipientCount(message), subject, messageIdSuffix(responseBody));
        } catch (RestClientResponseException ex) {
            String responseBody = abbreviate(ex.getResponseBodyAsString());
            throw new MailDeliveryException(
                    "Gmail rejected email with subject '" + subject + "' (HTTP "
                            + ex.getStatusCode().value() + ")"
                            + (responseBody.isEmpty() ? "" : ": " + responseBody),
                    ex
            );
        } catch (RestClientException ex) {
            throw new MailDeliveryException(
                    "Failed to send email with subject '" + subject + "' via Gmail API", ex);
        }
    }

    String encodeRawMessage(MailMessage message, String from, String subject) {
        try {
            Session session = Session.getInstance(new Properties());
            MimeMessage mimeMessage = new MimeMessage(session);
            mimeMessage.setFrom(createFromAddress(from));
            setRecipients(mimeMessage, Message.RecipientType.TO, message.to());
            setRecipients(mimeMessage, Message.RecipientType.CC, message.cc());
            setRecipients(mimeMessage, Message.RecipientType.BCC, message.bcc());

            String replyTo = StringUtils.hasText(message.replyTo()) ? message.replyTo() : properties.replyTo();
            if (StringUtils.hasText(replyTo)) {
                mimeMessage.setReplyTo(new InternetAddress[]{new InternetAddress(replyTo.trim())});
            }
            mimeMessage.setSubject(subject, properties.encoding());
            for (Map.Entry<String, String> header : message.headers().entrySet()) {
                mimeMessage.setHeader(header.getKey(), header.getValue());
            }
            setBody(mimeMessage, message);
            mimeMessage.saveChanges();

            ByteArrayOutputStream output = new ByteArrayOutputStream();
            mimeMessage.writeTo(output);
            return Base64.getUrlEncoder().withoutPadding().encodeToString(output.toByteArray());
        } catch (MessagingException | IOException ex) {
            throw new MailDeliveryException("Failed to build email with subject '" + subject + "'", ex);
        }
    }

    private InternetAddress createFromAddress(String from) throws MessagingException, IOException {
        if (StringUtils.hasText(gmailProperties.senderName())) {
            return new InternetAddress(from, gmailProperties.senderName(), properties.encoding());
        }
        return new InternetAddress(from);
    }

    private static void setRecipients(
            MimeMessage mimeMessage,
            Message.RecipientType recipientType,
            List<String> addresses
    ) throws MessagingException {
        if (addresses.isEmpty()) {
            return;
        }
        InternetAddress[] parsed = new InternetAddress[addresses.size()];
        for (int i = 0; i < addresses.size(); i++) {
            parsed[i] = new InternetAddress(addresses.get(i));
        }
        mimeMessage.setRecipients(recipientType, parsed);
    }

    private void setBody(MimeMessage mimeMessage, MailMessage message) throws MessagingException, IOException {
        boolean hasText = StringUtils.hasText(message.text());
        boolean hasHtml = StringUtils.hasText(message.html());
        if (message.attachments().isEmpty()) {
            if (hasText && hasHtml) {
                mimeMessage.setContent(buildAlternativePart(message.text(), message.html()));
            } else if (hasHtml) {
                mimeMessage.setText(message.html(), properties.encoding(), "html");
            } else {
                mimeMessage.setText(message.text(), properties.encoding());
            }
            return;
        }

        MimeMultipart mixed = new MimeMultipart("mixed");
        if (hasText && hasHtml) {
            MimeBodyPart alternativePart = new MimeBodyPart();
            alternativePart.setContent(buildAlternativePart(message.text(), message.html()));
            mixed.addBodyPart(alternativePart);
        } else if (hasHtml) {
            mixed.addBodyPart(bodyPart(message.html(), "html"));
        } else {
            mixed.addBodyPart(bodyPart(message.text(), "plain"));
        }

        for (MailAttachment attachment : message.attachments()) {
            MimeBodyPart attachmentPart = new MimeBodyPart();
            attachmentPart.setDataHandler(
                    new DataHandler(new ByteArrayDataSource(attachment.content(), attachment.contentType())));
            attachmentPart.setFileName(MimeUtility.encodeText(attachment.filename(), properties.encoding(), null));
            attachmentPart.setDisposition(Part.ATTACHMENT);
            mixed.addBodyPart(attachmentPart);
        }
        mimeMessage.setContent(mixed);
    }

    private MimeMultipart buildAlternativePart(String text, String html) throws MessagingException {
        MimeMultipart alternative = new MimeMultipart("alternative");
        alternative.addBodyPart(bodyPart(text, "plain"));
        alternative.addBodyPart(bodyPart(html, "html"));
        return alternative;
    }

    private MimeBodyPart bodyPart(String content, String subtype) throws MessagingException {
        MimeBodyPart part = new MimeBodyPart();
        part.setText(content, properties.encoding(), subtype);
        return part;
    }

    private String sendRawMessage(String rawMessage) {
        String token = resolveAccessToken(false);
        try {
            return postRawMessage(rawMessage, token);
        } catch (RestClientResponseException ex) {
            if (ex.getStatusCode().value() == 401) {
                return postRawMessage(rawMessage, resolveAccessToken(true));
            }
            throw ex;
        }
    }

    private String postRawMessage(String rawMessage, String accessToken) {
        Map<String, Object> payload = Map.of("raw", rawMessage);
        return restClient.post()
                .uri(gmailProperties.sendUrl())
                .header(AUTHORIZATION_HEADER, "Bearer " + accessToken)
                .contentType(MediaType.APPLICATION_JSON)
                .accept(MediaType.APPLICATION_JSON)
                .body(payload)
                .retrieve()
                .body(String.class);
    }

    private String resolveAccessToken(boolean forceRefresh) {
        CachedToken current = cachedToken;
        if (!forceRefresh && current != null && clock.instant().isBefore(current.expiresAt())) {
            return current.value();
        }
        synchronized (tokenLock) {
            current = cachedToken;
            if (!forceRefresh && current != null && clock.instant().isBefore(current.expiresAt())) {
                return current.value();
            }
            CachedToken refreshed = fetchAccessToken();
            cachedToken = refreshed;
            return refreshed.value();
        }
    }

    private CachedToken fetchAccessToken() {
        if (!gmailProperties.configured()) {
            throw new MailDeliveryException(
                    "No Gmail OAuth credentials configured: set GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET and GMAIL_REFRESH_TOKEN");
        }
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("grant_type", "refresh_token");
        form.add("client_id", gmailProperties.clientId());
        form.add("client_secret", gmailProperties.clientSecret());
        form.add("refresh_token", gmailProperties.refreshToken());

        try {
            String responseBody = restClient.post()
                    .uri(gmailProperties.tokenUrl())
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                    .accept(MediaType.APPLICATION_JSON)
                    .body(form)
                    .retrieve()
                    .body(String.class);
            JsonNode response = objectMapper.readTree(responseBody != null ? responseBody : "{}");
            String token = response.path("access_token").asText("");
            if (!StringUtils.hasText(token)) {
                throw new MailDeliveryException("Gmail OAuth token response did not contain an access_token");
            }
            long expiresIn = response.path("expires_in").asLong(3600);
            long safeSeconds = Math.max(30, expiresIn - 60);
            return new CachedToken(token, clock.instant().plusSeconds(safeSeconds));
        } catch (RestClientResponseException ex) {
            String responseBody = abbreviate(ex.getResponseBodyAsString());
            throw new MailDeliveryException(
                    "Gmail OAuth token exchange failed (HTTP " + ex.getStatusCode().value() + ")"
                            + (responseBody.isEmpty() ? "" : ": " + responseBody),
                    ex
            );
        } catch (RestClientException ex) {
            throw new MailDeliveryException("Failed to exchange Gmail OAuth refresh token", ex);
        } catch (JsonProcessingException ex) {
            throw new MailDeliveryException("Failed to parse Gmail OAuth token response", ex);
        }
    }

    private String resolveSenderAddress() {
        if (!StringUtils.hasText(gmailProperties.sender())) {
            throw new MailDeliveryException(
                    "No sender address configured: set common.mail.gmail.sender (SPRING_MAIL_USERNAME)");
        }
        return gmailProperties.sender();
    }

    private String messageIdSuffix(String responseBody) {
        if (!StringUtils.hasText(responseBody)) {
            return "";
        }
        try {
            JsonNode response = objectMapper.readTree(responseBody);
            String messageId = response.path("id").asText("");
            return StringUtils.hasText(messageId) ? " (messageId=" + messageId + ")" : "";
        } catch (JsonProcessingException ex) {
            return "";
        }
    }

    private static String abbreviate(String body) {
        if (!StringUtils.hasText(body)) {
            return "";
        }
        String compact = body.trim();
        return compact.length() <= MAX_ERROR_BODY_LENGTH
                ? compact
                : compact.substring(0, MAX_ERROR_BODY_LENGTH) + "...";
    }

    private static int recipientCount(MailMessage message) {
        return message.to().size() + message.cc().size() + message.bcc().size();
    }

    private record CachedToken(String value, Instant expiresAt) {
    }
}
