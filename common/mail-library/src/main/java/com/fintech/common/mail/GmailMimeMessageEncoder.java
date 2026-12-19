package com.fintech.common.mail;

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
import org.springframework.util.Assert;
import org.springframework.util.StringUtils;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Properties;

/**
 * Builds Gmail-compatible MIME messages and encodes them as base64url JSON
 * payloads for the Gmail API {@code raw} field.
 */
final class GmailMimeMessageEncoder implements GmailMessageEncoder {

    private final MailProperties properties;
    private final GmailProperties gmailProperties;

    GmailMimeMessageEncoder(MailProperties properties, GmailProperties gmailProperties) {
        this.properties = Objects.requireNonNull(properties, "properties must not be null");
        this.gmailProperties = Objects.requireNonNull(gmailProperties, "gmailProperties must not be null");
    }

    @Override
    public GmailMessagePayload encode(MailMessage message) {
        Assert.notNull(message, "message must not be null");
        String from = resolveSenderAddress();
        String subject = properties.subjectPrefix() + message.subject();
        String rawMessage = encodeRawMessage(message, from, subject);
        return new GmailMessagePayload(rawMessage, subject, recipientCount(message));
    }

    private String encodeRawMessage(MailMessage message, String from, String subject) {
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

    private String resolveSenderAddress() {
        if (!StringUtils.hasText(gmailProperties.sender())) {
            throw new MailDeliveryException(
                    "No sender address configured: set common.mail.gmail.sender (SPRING_MAIL_USERNAME)");
        }
        return gmailProperties.sender();
    }

    private static int recipientCount(MailMessage message) {
        return message.to().size() + message.cc().size() + message.bcc().size();
    }
}
