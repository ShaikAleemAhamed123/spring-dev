# Common Mail Library (`mail-library`)

Reusable Spring Boot 3 mail starter that auto-configures a synchronous `MailService`. It prefers Brevo's HTTPS transactional email API when an API key is configured, with SMTP as a fallback:

- **Brevo HTTPS API (recommended for Render Free):** setting `common.mail.brevo.api-key` (for example from `BREVO_API_KEY`) registers `BrevoMailService`, which calls `POST https://api.brevo.com/v3/smtp/email` over port `443` with the `api-key` header. Render Free blocks outbound SMTP ports `25`, `465`, and `587`.
- **SMTP fallback:** when no Brevo API key is configured and Spring Boot's `JavaMailSender` is available, `SmtpMailService` uses standard `spring.mail.*` properties (`spring.mail.host`, `spring.mail.port`, credentials, TLS, etc.).
- **Defaults:** `spring.mail.username` is the `From` sender address in both transports (use a sender email verified in Brevo for API delivery) and the SMTP login. Optional default `reply-to`, `subject-prefix`, body encoding, and Brevo sender name/timeouts live under `common.mail.*`.
- **Deliverability note:** a verified sender is not enough for inbox placement. Consumer/free sender domains (e.g. `@gmail.com`) land in spam because Gmail/Yahoo/Outlook require aligned DKIM + DMARC; authenticate an owned sending domain in Brevo (verification, DKIM, DMARC/SPF DNS records) and use a sender on that domain as `spring.mail.username`. Use a Brevo API key (`xkeysib-...`), not an SMTP key (`xsmtpsib-...`), for the HTTPS API; SMTP keys return HTTP `401`.
- **Message model:** immutable `MailMessage` builder supporting `to`, `cc`, `bcc`, `replyTo`, `subject`, `text` and/or `html` bodies, attachments (`MailAttachment`), and custom headers. Brevo uses `htmlContent` when HTML is present, otherwise `textContent`, base64-encodes attachments, and maps custom headers.
- **Extensibility:** depend on the `MailService` interface; define your own `MailService` bean to replace the auto-configured provider (auto-configuration backs off via `@ConditionalOnMissingBean`).

## Build & Install

```bash
cd ~/dev/common/mail-library
mvn install
```

## Consume in a Spring Boot Service

```xml
<dependency>
    <groupId>com.fintech.common</groupId>
    <artifactId>mail-library</artifactId>
</dependency>
```

```yaml
spring:
  mail:
    username: ${SPRING_MAIL_USERNAME:}   # From address (verified Brevo sender) / SMTP login
    # SMTP fallback only (blocked on Render Free):
    # host: ${SPRING_MAIL_HOST:}
    # port: ${SPRING_MAIL_PORT:587}
    # password: ${SPRING_MAIL_PASSWORD:}

common:
  mail:
    enabled: ${MAIL_ENABLED:true}
    reply-to: ${MAIL_REPLY_TO:}
    subject-prefix: "[Fintech] "
    encoding: UTF-8
    brevo:
      api-key: ${BREVO_API_KEY:}         # non-blank selects the HTTPS API provider
      sender-name: Fintech Banking
      api-url: https://api.brevo.com/v3/smtp/email
      connect-timeout: 5s
      read-timeout: 10s
```

Provider selection:

1. A custom `MailService` bean always wins.
2. If `common.mail.brevo.api-key` is non-blank, `BrevoMailService` is registered (no `JavaMailSender` or SMTP host needed).
3. Otherwise, if a `JavaMailSender` bean exists (`spring.mail.host`, `spring.mail.jndi-name`, or a custom bean), `SmtpMailService` is registered.
4. `common.mail.enabled: false` disables auto-configuration entirely.

Provider failures throw `MailDeliveryException`; missing API key/sender, Brevo non-2xx responses (with HTTP status and a truncated response body), and transport errors are wrapped with helpful context.

```java
@Service
class ReceiptMailer {

    private final MailService mailService;

    ReceiptMailer(MailService mailService) {
        this.mailService = mailService;
    }

    void sendReceipt(String recipient) {
        mailService.send(MailMessage.builder()
                .to(recipient)
                .subject("Transfer receipt")
                .text("Your transfer completed.")
                .build());
    }
}
```

`MailService.send(...)` is synchronous. Call it from your service's bounded executor (for example with `@Async("notificationExecutor")`) when sending should not block the request thread.

## Custom Implementation

```java
@Bean
MailService mailService() {
    return message -> { /* custom provider integration */ };
}
```
