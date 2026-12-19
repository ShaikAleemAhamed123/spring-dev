package com.fintech.common.mail;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fintech.common.mail.config.GmailProperties;
import org.springframework.http.MediaType;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.util.StringUtils;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

import java.time.Clock;
import java.time.Instant;
import java.util.Objects;

/**
 * Exchanges a stored OAuth refresh token for Gmail API access tokens and caches
 * them until shortly before expiry.
 */
final class GmailOAuthAccessTokenProvider implements GmailAccessTokenProvider {

    private final RestClient restClient;
    private final GmailProperties gmailProperties;
    private final ObjectMapper objectMapper;
    private final Clock clock;
    private final Object tokenLock = new Object();
    private volatile CachedToken cachedToken;

    GmailOAuthAccessTokenProvider(
            RestClient restClient,
            GmailProperties gmailProperties,
            ObjectMapper objectMapper,
            Clock clock
    ) {
        this.restClient = Objects.requireNonNull(restClient, "restClient must not be null");
        this.gmailProperties = Objects.requireNonNull(gmailProperties, "gmailProperties must not be null");
        this.objectMapper = Objects.requireNonNull(objectMapper, "objectMapper must not be null");
        this.clock = Objects.requireNonNull(clock, "clock must not be null");
    }

    @Override
    public String accessToken(boolean forceRefresh) {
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
            throw new MailDeliveryException(
                    "Gmail OAuth token exchange failed (HTTP " + ex.getStatusCode().value() + ")"
                            + GmailErrorSupport.bodySuffix(ex.getResponseBodyAsString()),
                    ex
            );
        } catch (RestClientException ex) {
            throw new MailDeliveryException("Failed to exchange Gmail OAuth refresh token", ex);
        } catch (JsonProcessingException ex) {
            throw new MailDeliveryException("Failed to parse Gmail OAuth token response", ex);
        }
    }

    private record CachedToken(String value, Instant expiresAt) {
    }
}
