package com.fintech.common.mail.gmail;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fintech.common.mail.MailDeliveryException;
import com.fintech.common.mail.config.GmailProperties;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;

class GmailOAuthAccessTokenProviderTest {

    private static final String TOKEN_URL = "https://oauth2.googleapis.com/token";
    private static final String TOKEN_RESPONSE = """
            {"access_token":"access-token-1","expires_in":3600,"token_type":"Bearer",
             "scope":"https://www.googleapis.com/auth/gmail.send"}
            """;
    private static final String SECOND_TOKEN_RESPONSE = """
            {"access_token":"access-token-2","expires_in":3600,"token_type":"Bearer",
             "scope":"https://www.googleapis.com/auth/gmail.send"}
            """;

    private MockRestServiceServer server;
    private RestClient restClient;
    private GmailProperties gmailProperties;
    private MutableClock clock;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        server = MockRestServiceServer.bindTo(builder).build();
        restClient = builder.build();
        gmailProperties = new GmailProperties(
                "client-id",
                "client-secret",
                "refresh-token",
                "sender@gmail.com",
                "Fintech Banking",
                TOKEN_URL,
                "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
                Duration.ofSeconds(5),
                Duration.ofSeconds(10)
        );
        clock = new MutableClock(Instant.parse("2026-12-19T16:00:00Z"));
    }

    @Test
    void cachesAccessTokenUntilExpiryAndRefreshesAfterExpiry() {
        expectTokenExchange(TOKEN_RESPONSE);
        expectTokenExchange(SECOND_TOKEN_RESPONSE);

        GmailOAuthAccessTokenProvider provider = provider(gmailProperties);
        assertThat(provider.accessToken(false)).isEqualTo("access-token-1");
        assertThat(provider.accessToken(false)).isEqualTo("access-token-1");
        clock.advance(Duration.ofSeconds(3541));
        assertThat(provider.accessToken(false)).isEqualTo("access-token-2");
        server.verify();
    }

    @Test
    void forceRefreshRequestsNewToken() {
        expectTokenExchange(TOKEN_RESPONSE);
        expectTokenExchange(SECOND_TOKEN_RESPONSE);

        GmailOAuthAccessTokenProvider provider = provider(gmailProperties);
        assertThat(provider.accessToken(false)).isEqualTo("access-token-1");
        assertThat(provider.accessToken(true)).isEqualTo("access-token-2");
        server.verify();
    }

    @Test
    void wrapsOAuthTokenExchangeErrorsInMailDeliveryException() {
        server.expect(requestTo(TOKEN_URL))
                .andExpect(method(HttpMethod.POST))
                .andRespond(withStatus(HttpStatus.BAD_REQUEST)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"error\":\"invalid_grant\",\"error_description\":\"Token has been expired or revoked.\"}"));

        GmailOAuthAccessTokenProvider provider = provider(gmailProperties);

        assertThatThrownBy(() -> provider.accessToken(false))
                .isInstanceOf(MailDeliveryException.class)
                .hasMessageContaining("HTTP 400")
                .hasMessageContaining("invalid_grant")
                .hasCauseInstanceOf(RestClientResponseException.class);
        server.verify();
    }

    @Test
    void rejectsTokenResponseWithoutAccessToken() {
        server.expect(requestTo(TOKEN_URL))
                .andRespond(withStatus(HttpStatus.OK)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{}"));

        GmailOAuthAccessTokenProvider provider = provider(gmailProperties);

        assertThatThrownBy(() -> provider.accessToken(false))
                .isInstanceOf(MailDeliveryException.class)
                .hasMessageContaining("access_token");
        server.verify();
    }

    @Test
    void failsWithoutConfiguredOAuthCredentials() {
        GmailProperties missingCredentials = new GmailProperties(
                "", "client-secret", "refresh-token", "sender@gmail.com", "Fintech Banking",
                TOKEN_URL, "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
                Duration.ofSeconds(5), Duration.ofSeconds(10));
        GmailOAuthAccessTokenProvider provider = provider(missingCredentials);

        assertThatThrownBy(() -> provider.accessToken(false))
                .isInstanceOf(MailDeliveryException.class)
                .hasMessageContaining("GMAIL_CLIENT_ID");
        server.verify();
    }

    private GmailOAuthAccessTokenProvider provider(GmailProperties properties) {
        return new GmailOAuthAccessTokenProvider(restClient, properties, new ObjectMapper(), clock);
    }

    private void expectTokenExchange(String response) {
        server.expect(requestTo(TOKEN_URL))
                .andExpect(method(HttpMethod.POST))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_FORM_URLENCODED))
                .andExpect(content().string(containsString("grant_type=refresh_token")))
                .andRespond(withStatus(HttpStatus.OK)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body(response));
    }

    private static final class MutableClock extends Clock {

        private Instant instant;

        private MutableClock(Instant instant) {
            this.instant = instant;
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return instant;
        }

        void advance(Duration duration) {
            instant = instant.plus(duration);
        }
    }
}
