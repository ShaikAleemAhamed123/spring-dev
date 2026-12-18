# Common Mail Library (`mail-library`)

Reusable Spring Boot 3 mail starter that auto-configures a synchronous SMTP `MailService` when Spring Boot's `JavaMailSender` is available:

- **Transport:** uses Spring Boot's standard `spring.mail.*` properties (`spring.mail.host`, `spring.mail.port`, credentials, TLS, etc.).
- **Defaults:** configurable sender (`from`, falling back to `spring.mail.username`), optional default `reply-to`, optional `subject-prefix`, and body encoding under `common.mail.*`.
- **Message model:** immutable `MailMessage` builder supporting `to`, `cc`, `bcc`, `replyTo`, `subject`, `text` and/or `html` bodies, attachments (`MailAttachment`), and custom headers.
- **Extensibility:** depend on the `MailService` interface; define your own `MailService` bean to replace the default `SmtpMailService` (auto-configuration backs off via `@ConditionalOnMissingBean`).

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
    host: ${MAIL_HOST:localhost}
    port: ${MAIL_PORT:1025}
    username: ${MAIL_USERNAME:}
    password: ${MAIL_PASSWORD:}

common:
  mail:
    enabled: ${MAIL_ENABLED:true}
    from: ${MAIL_FROM:no-reply@fintech.local}
    reply-to: ${MAIL_REPLY_TO:}
    subject-prefix: "[Fintech] "
    encoding: UTF-8
```

The default `MailService` bean is created only when a `JavaMailSender` bean exists (configure `spring.mail.host`, `spring.mail.jndi-name`, or provide your own `JavaMailSender` bean) and `common.mail.enabled` is `true` (default).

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
