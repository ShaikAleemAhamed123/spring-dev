package com.fintech.common.mail;

import com.fintech.common.mail.config.MailProperties;
import com.fintech.common.mail.model.MailAttachment;
import com.fintech.common.mail.model.MailMessage;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.util.Assert;
import org.springframework.util.StringUtils;

import java.util.Map;
import java.util.Objects;

/**
 * Default {@link MailService} backed by Spring's {@link JavaMailSender}.
 */
public class SmtpMailService implements MailService {

    private static final Logger log = LoggerFactory.getLogger(SmtpMailService.class);

    private final JavaMailSender mailSender;
    private final MailProperties properties;
    private final String fallbackFrom;

    public SmtpMailService(JavaMailSender mailSender, MailProperties properties, String fallbackFrom) {
        this.mailSender = Objects.requireNonNull(mailSender, "mailSender must not be null");
        this.properties = Objects.requireNonNull(properties, "properties must not be null");
        this.fallbackFrom = fallbackFrom != null ? fallbackFrom : "";
    }

    @Override
    public void send(MailMessage message) {
        Assert.notNull(message, "message must not be null");
        String from = resolveFrom();
        String replyTo = StringUtils.hasText(message.replyTo()) ? message.replyTo() : properties.replyTo();
        String subject = properties.subjectPrefix() + message.subject();
        boolean multipart = !message.attachments().isEmpty();

        try {
            MimeMessage mimeMessage = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(mimeMessage, multipart, properties.encoding());
            helper.setFrom(from);
            if (StringUtils.hasText(replyTo)) {
                helper.setReplyTo(replyTo);
            }
            if (!message.to().isEmpty()) {
                helper.setTo(message.to().toArray(String[]::new));
            }
            if (!message.cc().isEmpty()) {
                helper.setCc(message.cc().toArray(String[]::new));
            }
            if (!message.bcc().isEmpty()) {
                helper.setBcc(message.bcc().toArray(String[]::new));
            }
            helper.setSubject(subject);
            setBody(helper, message);
            for (MailAttachment attachment : message.attachments()) {
                helper.addAttachment(
                        attachment.filename(),
                        new ByteArrayResource(attachment.content()),
                        attachment.contentType()
                );
            }
            for (Map.Entry<String, String> header : message.headers().entrySet()) {
                mimeMessage.setHeader(header.getKey(), header.getValue());
            }
            mailSender.send(mimeMessage);
            log.info("Email sent to {} recipient(s) with subject '{}'", recipientCount(message), subject);
        } catch (MessagingException | MailException ex) {
            throw new MailDeliveryException("Failed to send email with subject '" + subject + "'", ex);
        }
    }

    private void setBody(MimeMessageHelper helper, MailMessage message) throws MessagingException {
        boolean hasText = StringUtils.hasText(message.text());
        boolean hasHtml = StringUtils.hasText(message.html());
        if (hasText && hasHtml) {
            helper.setText(message.text(), message.html());
        } else if (hasHtml) {
            helper.setText(message.html(), true);
        } else {
            helper.setText(message.text(), false);
        }
    }

    private String resolveFrom() {
        String from = StringUtils.hasText(properties.from()) ? properties.from() : fallbackFrom;
        if (!StringUtils.hasText(from)) {
            throw new MailDeliveryException(
                    "No sender address configured: set common.mail.from or spring.mail.username");
        }
        return from;
    }

    private static int recipientCount(MailMessage message) {
        return message.to().size() + message.cc().size() + message.bcc().size();
    }
}
