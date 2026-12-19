package com.fintech.common.mail.gmail;

import com.fintech.common.mail.MailDeliveryException;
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

import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Base64;
import java.util.Properties;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class GmailMimeMessageEncoderTest {

    private static final String SENDER = "sender@gmail.com";

    private MailProperties mailProperties;
    private GmailProperties gmailProperties;
    private GmailMimeMessageEncoder encoder;

    @BeforeEach
    void setUp() {
        mailProperties = new MailProperties(true, "support@fintech.local", "[Fintech] ", "UTF-8");
        gmailProperties = new GmailProperties(
                "client-id",
                "client-secret",
                "refresh-token",
                SENDER,
                "Fintech Banking",
                "https://oauth2.googleapis.com/token",
                "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
                Duration.ofSeconds(5),
                Duration.ofSeconds(10)
        );
        encoder = new GmailMimeMessageEncoder(mailProperties, gmailProperties);
    }

    @Test
    void encodesAlternativeMimeWithRecipientsReplyToHeadersAndSubjectPrefix() throws Exception {
        GmailMessagePayload payload = encoder.encode(
                MailMessage.builder()
                        .to("alice@example.com")
                        .cc("bob@example.com")
                        .bcc("audit@example.com")
                        .replyTo("override@fintech.local")
                        .subject("Transfer completed")
                        .text("Hello Alice")
                        .html("<p>Hello Alice</p>")
                        .header("X-Reference-Id", "ref-123")
                        .build()
        );

        assertThat(payload.subject()).isEqualTo("[Fintech] Transfer completed");
        assertThat(payload.recipientCount()).isEqualTo(3);
        assertThat(payload.rawMessage()).doesNotContain("+", "/", "=");

        MimeMessage mime = parse(payload);
        assertThat(mime.getFrom()[0].toString()).contains(SENDER).contains("Fintech Banking");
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
    void encodesMixedMimeWithBase64Attachment() throws Exception {
        byte[] attachmentBytes = "receipt-body".getBytes(StandardCharsets.UTF_8);
        GmailMessagePayload payload = encoder.encode(
                MailMessage.builder()
                        .to("alice@example.com")
                        .subject("Receipt")
                        .text("Plain receipt")
                        .html("<p>HTML receipt</p>")
                        .attachment(new MailAttachment("receipt.txt", "text/plain", attachmentBytes))
                        .build()
        );

        MimeMessage mime = parse(payload);
        assertThat(mime.getContentType()).startsWith("multipart/mixed");
        Multipart mixed = (Multipart) mime.getContent();
        assertThat(mixed.getCount()).isEqualTo(2);
        BodyPart attachment = mixed.getBodyPart(1);
        assertThat(attachment.getFileName()).isEqualTo("receipt.txt");
        assertThat(attachment.getDisposition()).isEqualTo("attachment");
        assertThat(attachment.getDataHandler().getInputStream().readAllBytes()).isEqualTo(attachmentBytes);
    }

    @Test
    void encodesPlainTextAndHtmlOnlyBodies() throws Exception {
        GmailMessagePayload plain = encoder.encode(
                MailMessage.builder()
                        .to("alice@example.com")
                        .subject("Plain")
                        .text("Hello plain")
                        .build()
        );
        MimeMessage plainMime = parse(plain);
        assertThat(plainMime.getContentType()).startsWith("text/plain");
        assertThat(plainMime.getContent().toString()).contains("Hello plain");
        assertThat(plainMime.getReplyTo()[0].toString()).isEqualTo("support@fintech.local");

        GmailMessagePayload html = encoder.encode(
                MailMessage.builder()
                        .to("alice@example.com")
                        .subject("Html")
                        .html("<p>Hello html</p>")
                        .build()
        );
        MimeMessage htmlMime = parse(html);
        assertThat(htmlMime.getContentType()).startsWith("text/html");
        assertThat(htmlMime.getContent().toString()).contains("<p>Hello html</p>");
    }

    @Test
    void failsWithoutConfiguredSenderAddress() {
        GmailProperties missingSender = new GmailProperties(
                "client-id", "client-secret", "refresh-token", " ", "Fintech Banking",
                "https://oauth2.googleapis.com/token",
                "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
                Duration.ofSeconds(5), Duration.ofSeconds(10));
        GmailMimeMessageEncoder missingSenderEncoder = new GmailMimeMessageEncoder(mailProperties, missingSender);

        assertThatThrownBy(() -> missingSenderEncoder.encode(MailMessage.builder()
                .to("alice@example.com")
                .subject("Hello")
                .text("Body")
                .build()))
                .isInstanceOf(MailDeliveryException.class)
                .hasMessageContaining("SPRING_MAIL_USERNAME");
    }

    private static MimeMessage parse(GmailMessagePayload payload) throws Exception {
        byte[] decoded = Base64.getUrlDecoder().decode(payload.rawMessage());
        return new MimeMessage(Session.getInstance(new Properties()), new ByteArrayInputStream(decoded));
    }
}
