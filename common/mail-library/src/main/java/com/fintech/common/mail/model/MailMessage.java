package com.fintech.common.mail.model;

import org.springframework.util.Assert;
import org.springframework.util.StringUtils;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Immutable outbound email payload. Construct via {@link #builder()}.
 */
public final class MailMessage {

    private final List<String> to;
    private final List<String> cc;
    private final List<String> bcc;
    private final String replyTo;
    private final String subject;
    private final String text;
    private final String html;
    private final List<MailAttachment> attachments;
    private final Map<String, String> headers;

    private MailMessage(Builder builder) {
        this.to = List.copyOf(builder.to);
        this.cc = List.copyOf(builder.cc);
        this.bcc = List.copyOf(builder.bcc);
        this.replyTo = builder.replyTo;
        this.subject = builder.subject;
        this.text = builder.text;
        this.html = builder.html;
        this.attachments = List.copyOf(builder.attachments);
        this.headers = Collections.unmodifiableMap(new LinkedHashMap<>(builder.headers));
    }

    public static Builder builder() {
        return new Builder();
    }

    public List<String> to() {
        return to;
    }

    public List<String> cc() {
        return cc;
    }

    public List<String> bcc() {
        return bcc;
    }

    public String replyTo() {
        return replyTo;
    }

    public String subject() {
        return subject;
    }

    public String text() {
        return text;
    }

    public String html() {
        return html;
    }

    public List<MailAttachment> attachments() {
        return attachments;
    }

    public Map<String, String> headers() {
        return headers;
    }

    public static final class Builder {

        private final List<String> to = new ArrayList<>();
        private final List<String> cc = new ArrayList<>();
        private final List<String> bcc = new ArrayList<>();
        private final List<MailAttachment> attachments = new ArrayList<>();
        private final Map<String, String> headers = new LinkedHashMap<>();
        private String replyTo;
        private String subject;
        private String text;
        private String html;

        private Builder() {
        }

        public Builder to(String... addresses) {
            return to(addresses != null ? Arrays.asList(addresses) : null);
        }

        public Builder to(Collection<String> addresses) {
            addAddresses(this.to, "to", addresses);
            return this;
        }

        public Builder cc(String... addresses) {
            return cc(addresses != null ? Arrays.asList(addresses) : null);
        }

        public Builder cc(Collection<String> addresses) {
            addAddresses(this.cc, "cc", addresses);
            return this;
        }

        public Builder bcc(String... addresses) {
            return bcc(addresses != null ? Arrays.asList(addresses) : null);
        }

        public Builder bcc(Collection<String> addresses) {
            addAddresses(this.bcc, "bcc", addresses);
            return this;
        }

        public Builder replyTo(String replyTo) {
            this.replyTo = replyTo;
            return this;
        }

        public Builder subject(String subject) {
            this.subject = subject;
            return this;
        }

        public Builder text(String text) {
            this.text = text;
            return this;
        }

        public Builder html(String html) {
            this.html = html;
            return this;
        }

        public Builder attachment(MailAttachment attachment) {
            Assert.notNull(attachment, "attachment must not be null");
            this.attachments.add(attachment);
            return this;
        }

        public Builder attachments(Collection<MailAttachment> attachments) {
            Assert.notNull(attachments, "attachments must not be null");
            attachments.forEach(this::attachment);
            return this;
        }

        public Builder header(String name, String value) {
            Assert.hasText(name, "header name must not be blank");
            Assert.notNull(value, "header value must not be null");
            this.headers.put(name, value);
            return this;
        }

        public Builder headers(Map<String, String> headers) {
            Assert.notNull(headers, "headers must not be null");
            headers.forEach(this::header);
            return this;
        }

        public MailMessage build() {
            Assert.isTrue(!to.isEmpty() || !cc.isEmpty() || !bcc.isEmpty(),
                    "At least one recipient (to, cc, or bcc) is required");
            Assert.hasText(subject, "subject must not be blank");
            Assert.isTrue(StringUtils.hasText(text) || StringUtils.hasText(html),
                    "At least one of text or html body is required");
            return new MailMessage(this);
        }

        private static void addAddresses(List<String> target, String field, Collection<String> addresses) {
            Assert.notNull(addresses, field + " addresses must not be null");
            Assert.notEmpty(addresses, field + " addresses must not be empty");
            for (String address : addresses) {
                Assert.hasText(address, field + " address must not be blank");
                target.add(address.trim());
            }
        }
    }
}
