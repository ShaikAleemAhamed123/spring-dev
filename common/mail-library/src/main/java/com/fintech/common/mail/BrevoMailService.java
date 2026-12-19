package com.fintech.common.mail;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fintech.common.mail.config.BrevoProperties;
import com.fintech.common.mail.config.MailProperties;
import com.fintech.common.mail.model.MailAttachment;
import com.fintech.common.mail.model.MailMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.util.Assert;
import org.springframework.util.StringUtils;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

/**
 * {@link MailService} backed by Brevo's HTTPS transactional email API
 * ({@code POST https://api.brevo.com/v3/smtp/email}).
 */
public class BrevoMailService implements MailService {

    private static final Logger log = LoggerFactory.getLogger(BrevoMailService.class);
    private static final String API_KEY_HEADER = "api-key";
    private static final int MAX_ERROR_BODY_LENGTH = 500;

    private final RestClient restClient;
    private final MailProperties properties;
    private final BrevoProperties brevoProperties;
    private final String senderAddress;
    private final ObjectMapper objectMapper;

    public BrevoMailService(
            RestClient restClient,
            MailProperties properties,
            BrevoProperties brevoProperties,
            String senderAddress
    ) {
        this(restClient, properties, brevoProperties, senderAddress, new ObjectMapper());
    }

    BrevoMailService(
            RestClient restClient,
            MailProperties properties,
            BrevoProperties brevoProperties,
            String senderAddress,
            ObjectMapper objectMapper
    ) {
        this.restClient = Objects.requireNonNull(restClient, "restClient must not be null");
        this.properties = Objects.requireNonNull(properties, "properties must not be null");
        this.brevoProperties = Objects.requireNonNull(brevoProperties, "brevoProperties must not be null");
        this.senderAddress = senderAddress != null ? senderAddress.trim() : "";
        this.objectMapper = Objects.requireNonNull(objectMapper, "objectMapper must not be null");
    }

    @Override
    public void send(MailMessage message) {
        Assert.notNull(message, "message must not be null");
        String apiKey = resolveApiKey();
        String from = resolveSenderAddress();
        String subject = properties.subjectPrefix() + message.subject();
        Map<String, Object> payload = buildPayload(message, from, subject);

        try {
            String responseBody = restClient.post()
                    .uri(brevoProperties.apiUrl())
                    .header(API_KEY_HEADER, apiKey)
                    .contentType(MediaType.APPLICATION_JSON)
                    .accept(MediaType.APPLICATION_JSON)
                    .body(payload)
                    .retrieve()
                    .body(String.class);
            log.info("Email sent via Brevo to {} recipient(s) with subject '{}'{}",
                    recipientCount(message), subject, messageIdSuffix(responseBody));
        } catch (RestClientResponseException ex) {
            String responseBody = abbreviate(ex.getResponseBodyAsString());
            throw new MailDeliveryException(
                    "Brevo rejected email with subject '" + subject + "' (HTTP "
                            + ex.getStatusCode().value() + ")"
                            + (responseBody.isEmpty() ? "" : ": " + responseBody),
                    ex
            );
        } catch (RestClientException ex) {
            throw new MailDeliveryException(
                    "Failed to send email with subject '" + subject + "' via Brevo", ex);
        }
    }

    private String resolveApiKey() {
        if (!brevoProperties.configured()) {
            throw new MailDeliveryException(
                    "No Brevo API key configured: set common.mail.brevo.api-key (BREVO_API_KEY)");
        }
        return brevoProperties.apiKey();
    }

    private String resolveSenderAddress() {
        if (!StringUtils.hasText(senderAddress)) {
            throw new MailDeliveryException(
                    "No sender address configured: set spring.mail.username");
        }
        return senderAddress;
    }

    private Map<String, Object> buildPayload(MailMessage message, String from, String subject) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("sender", senderObject(from));
        payload.put("to", addressObjects(message.to()));
        if (!message.cc().isEmpty()) {
            payload.put("cc", addressObjects(message.cc()));
        }
        if (!message.bcc().isEmpty()) {
            payload.put("bcc", addressObjects(message.bcc()));
        }
        String replyTo = StringUtils.hasText(message.replyTo()) ? message.replyTo() : properties.replyTo();
        if (StringUtils.hasText(replyTo)) {
            payload.put("replyTo", Map.of("email", replyTo.trim()));
        }
        payload.put("subject", subject);
        // Brevo accepts only one body content field per request; prefer HTML when both are present.
        if (StringUtils.hasText(message.html())) {
            payload.put("htmlContent", message.html());
        } else {
            payload.put("textContent", message.text());
        }
        if (!message.headers().isEmpty()) {
            payload.put("headers", new LinkedHashMap<>(message.headers()));
        }
        if (!message.attachments().isEmpty()) {
            List<Map<String, String>> attachments = new ArrayList<>();
            for (MailAttachment attachment : message.attachments()) {
                Map<String, String> entry = new LinkedHashMap<>();
                entry.put("name", attachment.filename());
                entry.put("content", Base64.getEncoder().encodeToString(attachment.content()));
                attachments.add(entry);
            }
            payload.put("attachment", attachments);
        }
        return payload;
    }

    private Map<String, Object> senderObject(String from) {
        Map<String, Object> sender = new LinkedHashMap<>();
        sender.put("email", from);
        if (StringUtils.hasText(brevoProperties.senderName())) {
            sender.put("name", brevoProperties.senderName());
        }
        return sender;
    }

    private static List<Map<String, String>> addressObjects(List<String> addresses) {
        List<Map<String, String>> objects = new ArrayList<>(addresses.size());
        for (String address : addresses) {
            objects.add(Map.of("email", address));
        }
        return objects;
    }

    private String messageIdSuffix(String responseBody) {
        if (!StringUtils.hasText(responseBody)) {
            return "";
        }
        try {
            JsonNode response = objectMapper.readTree(responseBody);
            String messageId = response.path("messageId").asText("");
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
}
