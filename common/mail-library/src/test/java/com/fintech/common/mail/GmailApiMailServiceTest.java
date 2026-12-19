package com.fintech.common.mail;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fintech.common.mail.config.GmailProperties;
import com.fintech.common.mail.config.MailProperties;
import com.fintech.common.mail.model.MailAttachment;
import com.fintech.common.mail.model.MailMessage;
import jakarta.mail.BodyPart;
import jakarta.mail.Multipart;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Base64;
import java.util.Properties;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;

class GmailApiMailServiceTest {

    private static final String TOKEN_URL = "https://oauth2.googleapis.com/token";
    private static final String SEND_URL = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send";
    private static final String CLIENT_ID = "test-client-id";
    private static final String CLIENT_SECRET = "test-client-secret";
    private static final String REFRESH_TOKEN = "test-refresh-token";
    private static final String SENDER = "sender@gmail.com";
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
    private MailProperties mailProperties;
    private GmailProperties gmailProperties;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        server = MockRestServiceServer.bindTo(builder).build();
        restClient = builder.build();
        mailProperties = new MailProperties(true, "support@fintech.local", "[Fintech] ", "UTF-8");
        gmailProperties = new GmailProperties(
                CLIENT_ID,
                CLIENT_SECRET,
                REFRESH_TOKEN,
                SENDER,
                "Fintech Banking",
                TOKEN_URL,
                SEND_URL,
                Duration.ofSeconds(5),
                Duration.ofSeconds(10)
        );
    }

    private GmailApiMailService service() {
        return new GmailApiMailService(
                restClient,
                mailProperties,
                gmailProperties,
                new ObjectMapper(),
                Clock.fixed(Instant.parse("2026-12-19T16:00:00Z"), ZoneOffset.UTC)
        );
    }

    private void expectTokenExchange(String tokenResponse) {
        server.expect(requestTo(TOKEN_URL))
                .andExpect(method(HttpMethod.POST))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_FORM_URLENCODED))
                .andExpect(content().string(containsString("grant_type=refresh_token")))
                .andExpect(content().string(containsString("client_id=" + CLIENT_ID)))
                .andExpect(content().string(containsString("refresh_token=" + REFRESH_TOKEN)))
                .andRespond(withStatus(HttpStatus.OK)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body(tokenResponse));
    }

    private void expectSend(String accessToken, String responseId) {
        server.expect(requestTo(SEND_URL))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("Authorization", "Bearer " + accessToken))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(header("accept", MediaType.APPLICATION_JSON_VALUE))
                .andExpect(jsonPath("$.raw").isString())
                .andRespond(withStatus(HttpStatus.OK)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"id\":\"" + responseId + "\",\"threadId\":\"thread-1\"}"));
    }

    @Test
    void sendsEmailThroughGmailApiAndReusesCachedAccessToken() {
        expectTokenExchange(TOKEN_RESPONSE);
        expectSend("access-token-1", "gmail-msg-1");
        expectSend("access-token-1", "gmail-msg-2");

        GmailApiMailService service = service();
        MailMessage message = MailMessage.builder()
                .to("alice@example.com")
                .subject("Transfer completed")
                .text("Hello Alice")
                .build();
        service.send(message);
        service.send(message);

        server.verify();
    }

    @Test
    void buildsMimeMessageWithRecipientsReplyToHeadersAndAlternativeBody() throws Exception {
        GmailApiMailService service = service();
        String raw = service.encodeRawMessage(
                MailMessage.builder()
                        .to("alice@example.com")
                        .cc("bob@example.com")
                        .bcc("audit@example.com")
                        .replyTo("override@fintech.local")
                        .subject("Transfer completed")
                        .text("Hello Alice")
                        .html("<p>Hello Alice</p>")
                        .header("X-Reference-Id", "ref-123")
                        .build(),
                SENDER,
                "[Fintech] Transfer completed"
        );

        assertThat(raw).doesNotContain("+", "/", "=");
        byte[] decoded = Base64.getUrlDecoder().decode(raw);
        MimeMessage mime = new MimeMessage(Session.getInstance(new Properties()), new ByteArrayInputStream(decoded));
        assertThat(mime.getFrom()[0].toString()).contains(SENDER);
        assertThat(mime.getRecipients(jakarta.mail.Message.RecipientType.TO)[0].toString())
                .isEqualTo("alice@example.com");
        assertThat(mime.getRecipients(jakarta.mail.Message.RecipientType.CC)[0].toString())
                .isEqualTo("bob@example.com");
        assertThat(mime.getRecipients(jakarta.mail.Message.RecipientType.BCC)[0].toString())
                .isEqualTo("audit@example.com");
        assertThat(mime.getReplyTo()[0].toString()).isEqualTo("override@fintech.local");
        assertThat(mime.getSubject()).isEqualTo("[Fintech] Transfer completed");
        assertThat(mime.getHeader("X-Reference-Id", null)).isEqualTo("ref-123");
        assertThat(mime.getContentType()).startsWith("multipart/alternative");
        Multipart alternative = (Multipart) mime.getContent();
        assertThat(alternative.getCount()).isEqualTo(2);
        assertThat(alternative.getBodyPart(0).getContentType()).startsWith("text/plain");
        assertThat(alternative.getBodyPart(0).getContent().toString()).contains("Hello Alice");
        assertThat(alternative.getBodyPart(1).getContentType()).startsWith("text/html");
        assertThat(alternative.getBodyPart(1).getContent().toString()).contains("<p>Hello Alice</p>");
    }

    @Test
    void buildsMimeMessageWithHtmlBodyAndBase64Attachment() throws Exception {
        byte[] attachmentBytes = "receipt-body".getBytes(StandardCharsets.UTF_8);
        GmailApiMailService service = service();
        String raw = service.encodeRawMessage(
                MailMessage.builder()
                        .to("alice@example.com")
                        .subject("Receipt")
                        .text("Plain receipt")
                        .html("<p>HTML receipt</p>")
                        .attachment(new MailAttachment("receipt.txt", "text/plain", attachmentBytes))
                        .build(),
                SENDER,
                "[Fintech] Receipt"
        );

        byte[] decoded = Base64.getUrlDecoder().decode(raw);
        MimeMessage mime = new MimeMessage(Session.getInstance(new Properties()), new ByteArrayInputStream(decoded));
        assertThat(mime.getContentType()).startsWith("multipart/mixed");
        Multipart mixed = (Multipart) mime.getContent();
        assertThat(mixed.getCount()).isEqualTo(2);
        BodyPart attachment = mixed.getBodyPart(1);
        assertThat(attachment.getFileName()).isEqualTo("receipt.txt");
        assertThat(attachment.getDisposition()).isEqualTo("attachment");
        assertThat(attachment.getDataHandler().getInputStream().readAllBytes()).isEqualTo(attachmentBytes);
    }

    @Test
    void refreshesAccessTokenAndRetriesOnceWhenGmailReturnsUnauthorized() {
        expectTokenExchange(TOKEN_RESPONSE);
        server.expect(requestTo(SEND_URL))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("Authorization", "Bearer access-token-1"))
                .andRespond(withStatus(HttpStatus.UNAUTHORIZED)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"error\":{\"code\":401,\"message\":\"Invalid Credentials\"}}"));
        expectTokenExchange(SECOND_TOKEN_RESPONSE);
        expectSend("access-token-2", "gmail-msg-retried");

        service().send(MailMessage.builder()
                .to("alice@example.com")
                .subject("Retry")
                .text("Body")
                .build());

        server.verify();
    }

    @Test
    void wrapsGmailSendErrorsInMailDeliveryException() {
        expectTokenExchange(TOKEN_RESPONSE);
        server.expect(requestTo(SEND_URL))
                .andRespond(withStatus(HttpStatus.BAD_REQUEST)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"error\":{\"code\":400,\"message\":\"Invalid To\"}}"));

        assertThatThrownBy(() -> service().send(MailMessage.builder()
                .to("alice@example.com")
                .subject("Hello")
                .text("Body")
                .build()))
                .isInstanceOf(MailDeliveryException.class)
                .hasMessageContaining("Hello")
                .hasMessageContaining("HTTP 400")
                .hasMessageContaining("Invalid To")
                .hasCauseInstanceOf(RestClientResponseException.class);
        server.verify();
    }

    @Test
    void wrapsTokenExchangeErrorsInMailDeliveryException() {
        server.expect(requestTo(TOKEN_URL))
                .andRespond(withStatus(HttpStatus.BAD_REQUEST)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"error\":\"invalid_grant\",\"error_description\":\"Token has been expired or revoked.\"}"));

        assertThatThrownBy(() -> service().send(MailMessage.builder()
                .to("alice@example.com")
                .subject("Hello")
                .text("Body")
                .build()))
                .isInstanceOf(MailDeliveryException.class)
                .hasMessageContaining("HTTP 400")
                .hasMessageContaining("invalid_grant")
                .hasCauseInstanceOf(RestClientResponseException.class);
        server.verify();
    }

    @Test
    void failsWithoutConfiguredSenderAddressBeforeMakingRequest() {
        GmailProperties missingSender = new GmailProperties(
                CLIENT_ID, CLIENT_SECRET, REFRESH_TOKEN, " ", "Fintech Banking",
                TOKEN_URL, SEND_URL, Duration.ofSeconds(5), Duration.ofSeconds(10));
        GmailApiMailService service = new GmailApiMailService(
                restClient, mailProperties, missingSender, new ObjectMapper(),
                Clock.fixed(Instant.parse("2026-12-19T16:00:00Z"), ZoneOffset.UTC));

        assertThatThrownBy(() -> service.send(MailMessage.builder()
                .to("alice@example.com")
                .subject("Hello")
                .text("Body")
                .build()))
                .isInstanceOf(MailDeliveryException.class)
                .hasMessageContaining("SPRING_MAIL_USERNAME");
        server.verify();
    }

    @Test
    void failsWithoutConfiguredOAuthCredentialsBeforeMakingRequest() {
        GmailProperties missingCredentials = new GmailProperties(
                "", "", "", SENDER, "Fintech Banking",
                TOKEN_URL, SEND_URL, Duration.ofSeconds(5), Duration.ofSeconds(10));
        GmailApiMailService service = new GmailApiMailService(
                restClient, mailProperties, missingCredentials, new ObjectMapper(),
                Clock.fixed(Instant.parse("2026-12-19T16:00:00Z"), ZoneOffset.UTC));

        assertThatThrownBy(() -> service.send(MailMessage.builder()
                .to("alice@example.com")
                .subject("Hello")
                .text("Body")
                .build()))
                .isInstanceOf(MailDeliveryException.class)
                .hasMessageContaining("GMAIL_CLIENT_ID");
        server.verify();
    }
}
