package com.fintech.common.mail;

import com.fintech.common.mail.model.MailAttachment;
import com.fintech.common.mail.model.MailMessage;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class MailMessageTest {

    @Test
    void rejectsMissingRecipientsSubjectAndBody() {
        assertThatThrownBy(() -> MailMessage.builder().subject("Hello").text("Body").build())
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("recipient");

        assertThatThrownBy(() -> MailMessage.builder().to("alice@example.com").text("Body").build())
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("subject");

        assertThatThrownBy(() -> MailMessage.builder().to("alice@example.com").subject("Hello").build())
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("body");
    }

    @Test
    void isolatesHeadersAndAttachmentsFromCallerMutations() {
        Map<String, String> headers = new HashMap<>();
        headers.put("X-Trace-Id", "trace-1");
        byte[] content = "data".getBytes(StandardCharsets.UTF_8);
        MailAttachment attachment = new MailAttachment("report.txt", "text/plain", content);

        MailMessage message = MailMessage.builder()
                .to("alice@example.com")
                .subject("Hello")
                .html("<p>Body</p>")
                .headers(headers)
                .attachment(attachment)
                .build();

        headers.put("X-Trace-Id", "mutated");
        content[0] = 'X';

        assertThat(message.headers()).containsEntry("X-Trace-Id", "trace-1");
        assertThat(message.attachments()).containsExactly(attachment);
        assertThat(attachment.content()).isEqualTo("data".getBytes(StandardCharsets.UTF_8));
    }

    @Test
    void allowsBccOnlyMessages() {
        MailMessage message = MailMessage.builder()
                .bcc("audit@fintech.local")
                .subject("Audit")
                .text("Body")
                .build();

        assertThat(message.to()).isEmpty();
        assertThat(message.bcc()).containsExactly("audit@fintech.local");
    }
}
