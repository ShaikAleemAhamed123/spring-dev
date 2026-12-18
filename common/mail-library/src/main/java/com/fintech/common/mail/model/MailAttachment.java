package com.fintech.common.mail.model;

import org.springframework.util.Assert;

/**
 * Immutable email attachment with defensively copied content.
 */
public record MailAttachment(String filename, String contentType, byte[] content) {

    public MailAttachment {
        Assert.hasText(filename, "filename must not be blank");
        Assert.hasText(contentType, "contentType must not be blank");
        Assert.notNull(content, "content must not be null");
        content = content.clone();
    }

    @Override
    public byte[] content() {
        return content.clone();
    }
}
