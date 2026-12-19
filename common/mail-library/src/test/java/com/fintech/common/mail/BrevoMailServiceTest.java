package com.fintech.common.mail;

import com.fintech.common.mail.config.BrevoProperties;
import com.fintech.common.mail.config.MailProperties;
import com.fintech.common.mail.model.MailAttachment;
import com.fintech.common.mail.model.MailMessage;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Base64;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;

class BrevoMailServiceTest {

    private static final String API_URL = "https://api.brevo.com/v3/smtp/email";
    private static final String API_KEY = "xkeysib-test-key";

    private MockRestServiceServer server;
    private RestClient restClient;
    private MailProperties mailProperties;
    private BrevoProperties brevoProperties;

    @BeforeEach
    void setUp() {
        RestClient.Builder builder = RestClient.builder();
        server = MockRestServiceServer.bindTo(builder).build();
        restClient = builder.build();
        mailProperties = new MailProperties(true, "support@fintech.local", "[Fintech] ", "UTF-8");
        brevoProperties = new BrevoProperties(
                API_KEY,
                API_URL,
                "Fintech Banking",
                Duration.ofSeconds(5),
                Duration.ofSeconds(10)
        );
    }

    @Test
    void sendsPlainTextEmailThroughBrevoApi() {
        server.expect(requestTo(API_URL))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("api-key", API_KEY))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(header("accept", MediaType.APPLICATION_JSON_VALUE))
                .andExpect(jsonPath("$.sender.email").value("no-reply@fintech.local"))
                .andExpect(jsonPath("$.sender.name").value("Fintech Banking"))
                .andExpect(jsonPath("$.to[0].email").value("alice@example.com"))
                .andExpect(jsonPath("$.cc[0].email").value("bob@example.com"))
                .andExpect(jsonPath("$.bcc[0].email").value("audit@example.com"))
                .andExpect(jsonPath("$.replyTo.email").value("support@fintech.local"))
                .andExpect(jsonPath("$.subject").value("[Fintech] Transfer completed"))
                .andExpect(jsonPath("$.textContent").value("Hello Alice"))
                .andExpect(jsonPath("$.htmlContent").doesNotExist())
                .andExpect(jsonPath("$.headers['X-Reference-Id']").value("ref-123"))
                .andRespond(withStatus(HttpStatus.CREATED)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"messageId\":\"<201798300811.5787683@relay.domain.com>\"}"));

        BrevoMailService service = new BrevoMailService(restClient, mailProperties, brevoProperties, "no-reply@fintech.local");
        service.send(MailMessage.builder()
                .to("alice@example.com")
                .cc("bob@example.com")
                .bcc("audit@example.com")
                .subject("Transfer completed")
                .text("Hello Alice")
                .header("X-Reference-Id", "ref-123")
                .build());

        server.verify();
    }

    @Test
    void sendsHtmlAttachmentAndMessageReplyToOverride() {
        byte[] attachmentBytes = "receipt-body".getBytes(StandardCharsets.UTF_8);
        server.expect(requestTo(API_URL))
                .andExpect(method(HttpMethod.POST))
                .andExpect(jsonPath("$.htmlContent").value("<p>HTML receipt</p>"))
                .andExpect(jsonPath("$.textContent").doesNotExist())
                .andExpect(jsonPath("$.replyTo.email").value("override@fintech.local"))
                .andExpect(jsonPath("$.attachment[0].name").value("receipt.txt"))
                .andExpect(jsonPath("$.attachment[0].content")
                        .value(Base64.getEncoder().encodeToString(attachmentBytes)))
                .andRespond(withStatus(HttpStatus.CREATED)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"messageId\":\"<msg@brevo>\"}"));

        BrevoMailService service = new BrevoMailService(restClient, mailProperties, brevoProperties, "no-reply@fintech.local");
        service.send(MailMessage.builder()
                .to("alice@example.com")
                .replyTo("override@fintech.local")
                .subject("Receipt")
                .text("Plain receipt")
                .html("<p>HTML receipt</p>")
                .attachment(new MailAttachment("receipt.txt", "text/plain", attachmentBytes))
                .build());

        server.verify();
    }

    @Test
    void wrapsBrevoErrorResponsesInMailDeliveryException() {
        server.expect(requestTo(API_URL))
                .andRespond(withStatus(HttpStatus.UNAUTHORIZED)
                        .contentType(MediaType.APPLICATION_JSON)
                        .body("{\"code\":\"unauthorized\",\"message\":\"Key not found\"}"));

        BrevoMailService service = new BrevoMailService(restClient, mailProperties, brevoProperties, "no-reply@fintech.local");

        assertThatThrownBy(() -> service.send(MailMessage.builder()
                .to("alice@example.com")
                .subject("Hello")
                .text("Body")
                .build()))
                .isInstanceOf(MailDeliveryException.class)
                .hasMessageContaining("Hello")
                .hasMessageContaining("HTTP 401")
                .hasMessageContaining("Key not found")
                .hasCauseInstanceOf(RestClientResponseException.class);
        server.verify();
    }

    @Test
    void failsWithoutConfiguredApiKeyBeforeMakingRequest() {
        BrevoProperties missingKey = new BrevoProperties("", API_URL, "", Duration.ofSeconds(5), Duration.ofSeconds(10));
        BrevoMailService service = new BrevoMailService(restClient, mailProperties, missingKey, "no-reply@fintech.local");

        assertThatThrownBy(() -> service.send(MailMessage.builder()
                .to("alice@example.com")
                .subject("Hello")
                .text("Body")
                .build()))
                .isInstanceOf(MailDeliveryException.class)
                .hasMessageContaining("BREVO_API_KEY");
        server.verify();
    }

    @Test
    void failsWithoutConfiguredSenderAddressBeforeMakingRequest() {
        BrevoMailService service = new BrevoMailService(restClient, mailProperties, brevoProperties, " ");

        assertThatThrownBy(() -> service.send(MailMessage.builder()
                .to("alice@example.com")
                .subject("Hello")
                .text("Body")
                .build()))
                .isInstanceOf(MailDeliveryException.class)
                .hasMessageContaining("spring.mail.username");
        server.verify();
    }

    @Test
    void masksApiKeyInPropertiesToString() {
        String rendered = brevoProperties.toString();
        org.assertj.core.api.Assertions.assertThat(rendered)
                .doesNotContain(API_KEY)
                .contains("apiKey=***");
    }
}
