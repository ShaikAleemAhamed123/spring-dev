package com.fintech.common.mail;

import com.fintech.common.mail.config.MailProperties;
import com.fintech.common.mail.model.MailAttachment;
import com.fintech.common.mail.model.MailMessage;
import jakarta.mail.Multipart;
import jakarta.mail.Part;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mail.MailSendException;
import org.springframework.mail.javamail.JavaMailSender;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Properties;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class SmtpMailServiceTest {

    private JavaMailSender mailSender;
    private MimeMessage mimeMessage;
    private MailProperties properties;

    @BeforeEach
    void setUp() {
        mailSender = mock(JavaMailSender.class);
        mimeMessage = new MimeMessage(Session.getInstance(new Properties()));
        when(mailSender.createMimeMessage()).thenReturn(mimeMessage);
        properties = new MailProperties(true, "support@fintech.local", "[Fintech] ", "UTF-8");
    }

    @Test
    void sendsPlainTextMailWithConfiguredDefaults() throws Exception {
        SmtpMailService service = new SmtpMailService(mailSender, properties, "no-reply@fintech.local");

        service.send(MailMessage.builder()
                .to("alice@example.com")
                .cc("bob@example.com")
                .bcc("audit@example.com")
                .subject("Transfer completed")
                .text("Hello Alice")
                .header("X-Reference-Id", "ref-123")
                .build());

        verify(mailSender).send(mimeMessage);
        assertThat(mimeMessage.getFrom()[0].toString()).isEqualTo("no-reply@fintech.local");
        assertThat(mimeMessage.getSubject()).isEqualTo("[Fintech] Transfer completed");
        assertThat(mimeMessage.getRecipients(MimeMessage.RecipientType.TO)[0].toString()).isEqualTo("alice@example.com");
        assertThat(mimeMessage.getRecipients(MimeMessage.RecipientType.CC)[0].toString()).isEqualTo("bob@example.com");
        assertThat(mimeMessage.getRecipients(MimeMessage.RecipientType.BCC)[0].toString()).isEqualTo("audit@example.com");
        assertThat(mimeMessage.getReplyTo()[0].toString()).isEqualTo("support@fintech.local");
        assertThat(mimeMessage.getHeader("X-Reference-Id")).containsExactly("ref-123");
        assertThat(mimeMessage.getContentType()).startsWith("text/plain");
        assertThat((String) mimeMessage.getContent()).isEqualTo("Hello Alice");
    }

    @Test
    void usesSpringMailUsernameAsSender() throws Exception {
        properties = new MailProperties(true, "", "", "UTF-8");
        SmtpMailService service = new SmtpMailService(mailSender, properties, "mailer@fintech.local");

        service.send(MailMessage.builder()
                .to("alice@example.com")
                .subject("Hello")
                .text("Body")
                .build());

        verify(mailSender).send(mimeMessage);
        assertThat(mimeMessage.getFrom()[0].toString()).isEqualTo("mailer@fintech.local");
    }

    @Test
    void prefersMessageReplyToOverConfiguredDefault() throws Exception {
        SmtpMailService service = new SmtpMailService(mailSender, properties, "no-reply@fintech.local");

        service.send(MailMessage.builder()
                .to("alice@example.com")
                .replyTo("override@fintech.local")
                .subject("Hello")
                .text("Body")
                .build());

        assertThat(mimeMessage.getReplyTo()[0].toString()).isEqualTo("override@fintech.local");
    }

    @Test
    void sendsMultipartAlternativeWithAttachment() throws Exception {
        SmtpMailService service = new SmtpMailService(mailSender, properties, "no-reply@fintech.local");
        byte[] attachmentBytes = "receipt-body".getBytes(StandardCharsets.UTF_8);

        service.send(MailMessage.builder()
                .to("alice@example.com")
                .subject("Receipt")
                .text("Plain receipt")
                .html("<p>HTML receipt</p>")
                .attachment(new MailAttachment("receipt.txt", "text/plain", attachmentBytes))
                .build());

        verify(mailSender).send(mimeMessage);
        mimeMessage.saveChanges();
        assertThat(mimeMessage.getContentType()).startsWith("multipart/mixed");

        List<Part> parts = new ArrayList<>();
        collectLeafParts(mimeMessage, parts);
        List<String> leafContentTypes = parts.stream().map(part -> {
            try {
                return part.getContentType();
            } catch (Exception ex) {
                throw new IllegalStateException(ex);
            }
        }).toList();

        assertThat(leafContentTypes).anyMatch(type -> type.startsWith("text/plain"));
        assertThat(leafContentTypes).anyMatch(type -> type.startsWith("text/html"));
        Part attachmentPart = parts.stream()
                .filter(part -> {
                    try {
                        return "receipt.txt".equals(part.getFileName());
                    } catch (Exception ex) {
                        throw new IllegalStateException(ex);
                    }
                })
                .findFirst()
                .orElseThrow();
        assertThat(attachmentPart.getDisposition()).isEqualToIgnoringCase(Part.ATTACHMENT);
        assertThat(attachmentPart.getContentType()).startsWith("text/plain");
        assertThat(attachmentPart.getInputStream().readAllBytes()).isEqualTo(attachmentBytes);
    }

    private static void collectLeafParts(Part part, List<Part> leaves) throws Exception {
        if (part.getContent() instanceof Multipart multipart) {
            for (int i = 0; i < multipart.getCount(); i++) {
                collectLeafParts(multipart.getBodyPart(i), leaves);
            }
        } else {
            leaves.add(part);
        }
    }

    @Test
    void failsWithoutConfiguredSenderAddress() {
        properties = new MailProperties(true, "", "", "UTF-8");
        SmtpMailService service = new SmtpMailService(mailSender, properties, "");

        assertThatThrownBy(() -> service.send(MailMessage.builder()
                .to("alice@example.com")
                .subject("Hello")
                .text("Body")
                .build()))
                .isInstanceOf(MailDeliveryException.class)
                .hasMessageContaining("spring.mail.username");
        verifyNoInteractions(mailSender);
    }

    @Test
    void wrapsTransportFailuresInMailDeliveryException() {
        doThrow(new MailSendException("SMTP unavailable")).when(mailSender).send(any(MimeMessage.class));
        SmtpMailService service = new SmtpMailService(mailSender, properties, "no-reply@fintech.local");

        assertThatThrownBy(() -> service.send(MailMessage.builder()
                .to("alice@example.com")
                .subject("Hello")
                .text("Body")
                .build()))
                .isInstanceOf(MailDeliveryException.class)
                .hasMessageContaining("Hello")
                .hasCauseInstanceOf(MailSendException.class);
    }
}
