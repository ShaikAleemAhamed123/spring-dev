package com.fintech.common.mail;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fintech.common.mail.config.GmailProperties;
import org.springframework.http.MediaType;
import org.springframework.util.StringUtils;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

import java.time.Clock;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;

/**
 * HTTPS transport for the Gmail API send endpoint. Handles bearer tokens,
 * one forced refresh retry on HTTP 401, response parsing, and error mapping.
 */
final class GmailApiClient implements GmailMessageClient {

    private static final String AUTHORIZATION_HEADER = "Authorization";

    private final RestClient restClient;
    private final GmailProperties gmailProperties;
    private final GmailAccessTokenProvider tokenProvider;
    private final ObjectMapper objectMapper;

    GmailApiClient(
            RestClient restClient,
            GmailProperties gmailProperties,
            GmailAccessTokenProvider tokenProvider,
            ObjectMapper objectMapper
    ) {
        this.restClient = Objects.requireNonNull(restClient, "restClient must not be null");
        this.gmailProperties = Objects.requireNonNull(gmailProperties, "gmailProperties must not be null");
        this.tokenProvider = Objects.requireNonNull(tokenProvider, "tokenProvider must not be null");
        this.objectMapper = Objects.requireNonNull(objectMapper, "objectMapper must not be null");
    }

    static GmailApiClient create(RestClient restClient, GmailProperties gmailProperties) {
        ObjectMapper objectMapper = new ObjectMapper();
        GmailAccessTokenProvider tokenProvider = new GmailOAuthAccessTokenProvider(
                restClient, gmailProperties, objectMapper, Clock.systemUTC());
        return new GmailApiClient(restClient, gmailProperties, tokenProvider, objectMapper);
    }

    @Override
    public Optional<String> send(GmailMessagePayload payload) {
        Objects.requireNonNull(payload, "payload must not be null");
        String accessToken = tokenProvider.accessToken(false);
        try {
            return sendOnce(payload, accessToken);
        } catch (RestClientResponseException ex) {
            if (ex.getStatusCode().value() != 401) {
                throw rejected(payload.subject(), ex);
            }
            String refreshedToken = tokenProvider.accessToken(true);
            try {
                return sendOnce(payload, refreshedToken);
            } catch (RestClientResponseException retryEx) {
                throw rejected(payload.subject(), retryEx);
            } catch (RestClientException retryEx) {
                throw failed(payload.subject(), retryEx);
            }
        } catch (RestClientException ex) {
            throw failed(payload.subject(), ex);
        }
    }

    private Optional<String> sendOnce(GmailMessagePayload payload, String accessToken) {
        String responseBody = restClient.post()
                .uri(gmailProperties.sendUrl())
                .header(AUTHORIZATION_HEADER, "Bearer " + accessToken)
                .contentType(MediaType.APPLICATION_JSON)
                .accept(MediaType.APPLICATION_JSON)
                .body(Map.of("raw", payload.rawMessage()))
                .retrieve()
                .body(String.class);
        return extractMessageId(responseBody);
    }

    private Optional<String> extractMessageId(String responseBody) {
        if (!StringUtils.hasText(responseBody)) {
            return Optional.empty();
        }
        try {
            JsonNode response = objectMapper.readTree(responseBody);
            String messageId = response.path("id").asText("");
            return StringUtils.hasText(messageId) ? Optional.of(messageId) : Optional.empty();
        } catch (JsonProcessingException ex) {
            return Optional.empty();
        }
    }

    private static MailDeliveryException rejected(String subject, RestClientResponseException ex) {
        return new MailDeliveryException(
                "Gmail rejected email with subject '" + subject + "' (HTTP "
                        + ex.getStatusCode().value() + ")"
                        + GmailErrorSupport.bodySuffix(ex.getResponseBodyAsString()),
                ex
        );
    }

    private static MailDeliveryException failed(String subject, RestClientException ex) {
        return new MailDeliveryException(
                "Failed to send email with subject '" + subject + "' via Gmail API", ex);
    }
}
