# Common Mail Library (`mail-library`)

Reusable Spring Boot 3 mail starter that auto-configures a synchronous `GmailApiMailService` when Google OAuth credentials are present. It delivers email over the HTTPS Gmail API (`POST https://gmail.googleapis.com/gmail/v1/users/me/messages/send`) on port `443`, avoiding the outbound SMTP ports blocked on Render Free.

## How it works

- **Provider selection:** when `common.mail.gmail.client-id`, `common.mail.gmail.client-secret`, and `common.mail.gmail.refresh-token` are non-blank, `GmailApiMailService` is registered as the `MailService` bean (unless a custom `MailService` bean exists). If any credential is missing, no `MailService` bean is created and consumers can boot with mail disabled.
- **No SMTP implementation:** the starter intentionally ships only the Gmail HTTPS provider. There is no `JavaMailSender`, SMTP host/port/password configuration, or Brevo provider.
- **OAuth flow:** the service exchanges the stored refresh token at `https://oauth2.googleapis.com/token` (`grant_type=refresh_token`) for a short-lived access token, caches it in memory until shortly before expiry, retries once with a fresh token on HTTP `401`, and submits a base64url-encoded MIME message.
- **Scope:** the refresh token must be granted `https://www.googleapis.com/auth/gmail.send` only. It does not need mailbox-read permissions. Access tokens expire hourly and are refreshed/cached automatically (with one retry on HTTP `401`). In Personal mode the refresh token is not subject to the 7-day Testing expiry, but it can still be revoked or invalidated by password change, user revocation, ~6 months of disuse, or admin policy; regenerate `GMAIL_REFRESH_TOKEN` and redeploy if Google returns `invalid_grant`.
- **Gmail API over HTTPS:** requires `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`, and the sender Gmail address (`SPRING_MAIL_USERNAME` in this repo, bound to `common.mail.gmail.sender`).
- **Message model:** immutable `MailMessage` builder supporting `to`, `cc`, `bcc`, `replyTo`, `subject`, `text` and/or `html` bodies, attachments (`MailAttachment`), and custom headers. When both text and HTML are supplied, the MIME body is `multipart/alternative`; attachments use `multipart/mixed` with base64-encoded parts.
- **Internal design (SOLID):** `GmailApiMailService` is a small orchestrator depending on package-private single-purpose collaborators via narrow interfaces: `GmailMimeMessageEncoder` (MIME encoding), `GmailOAuthAccessTokenProvider` (OAuth token exchange/caching), and `GmailApiClient` (Gmail HTTPS transport/401 retry/error mapping). Public API remains minimal (`MailService`, models, properties, auto-config).

## Package and naming conventions

- **Public API:** `com.fintech.common.mail` exposes `MailService` and `MailDeliveryException`; message models live in `com.fintech.common.mail.model`, configuration in `com.fintech.common.mail.config`.
- **Feature package:** Gmail implementation lives in `com.fintech.common.mail.gmail`. `GmailApiMailService` is the public entry point; internal collaborators and interfaces are package-private.
- **Interface naming:** interfaces describe capabilities/roles (`MailService`, `GmailMessageEncoder`, `GmailAccessTokenProvider`, `GmailMessageClient`). Single-method interfaces are annotated `@FunctionalInterface`. Concrete classes include the mechanism (`GmailMimeMessageEncoder`, `GmailOAuthAccessTokenProvider`, `GmailApiClient`).
- **No `I` prefix / no `interfaces` folder:** this follows standard Java conventions (compare JDK `List`/`ArrayList`); interfaces and implementations share their feature package so discoverability and encapsulation stay clear.
- **Extensibility:** depend on the `MailService` interface; define your own `MailService` bean to replace the auto-configured provider (auto-configuration backs off via `@ConditionalOnMissingBean`).
- **Failure handling:** missing sender/OAuth credentials, token-exchange errors, non-2xx Gmail API responses (status + truncated body), MIME-build errors, and transport failures throw `MailDeliveryException` with context. Credentials are masked in `GmailProperties.toString()`.

## Why two Google OAuth projects (Sign-In vs Gmail sender)

This repo uses **two separate Google Cloud projects / OAuth clients**:

1. **Sign-In project (`spring-dev`)**
   - Web client ID stored in `GOOGLE_CLIENT_ID` (backend) and `VITE_GOOGLE_CLIENT_ID` (UI).
   - Used only for Google Identity Services sign-in and backend ID-token `aud` validation.
   - No client secret or refresh token is needed for sign-in.

2. **Gmail sender project (Personal mode)**
   - Created while signed in as the single Gmail account that sends notifications.
   - Web OAuth client credentials stored as `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`; refresh token as `GMAIL_REFRESH_TOKEN`.
   - Consent scope: `https://www.googleapis.com/auth/gmail.send`.
   - Personal mode has no test-user/publishing/verification/domain requirement and no 7-day refresh-token expiry. Only the Google account that created the Personal-mode project can authorize it.
   - Existing External/Internal projects cannot be switched to Personal mode; create a separate project for Gmail sending.

We keep the projects separate so publishing or changing the Gmail-send OAuth consent/branding does not affect the public Google Sign-In client. The backend still validates user sign-in against `GOOGLE_CLIENT_ID`; Gmail sending is independent and uses the stored refresh token.

## Setup

1. Create the Personal-mode Gmail-sender project while signed into the sender Gmail account (`https://console.cloud.google.com/auth/overview/personal`), choose **Web application**, and add redirect URI `https://developers.google.com/oauthplayground` for refresh-token generation.
2. Enable **Gmail API** in that project.
3. Generate a refresh token with scope `https://www.googleapis.com/auth/gmail.send` (for example via Google OAuth Playground using your own client ID/secret with `access_type=offline`/`prompt=consent`).
4. Set GitHub Secrets `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN`, and `SPRING_MAIL_USERNAME` (the same sending Gmail address). Do not commit credentials.
5. Sync secrets to Render and deploy `03-fintech-banking-core` in the target environment.

## Consume in a Spring Boot Service

```xml
<dependency>
    <groupId>com.fintech.common</groupId>
    <artifactId>mail-library</artifactId>
</dependency>
```

```yaml
common:
  mail:
    enabled: ${MAIL_ENABLED:true}
    reply-to: ${MAIL_REPLY_TO:}
    subject-prefix: "[Fintech] "
    encoding: UTF-8
    gmail:
      client-id: ${GMAIL_CLIENT_ID:}
      client-secret: ${GMAIL_CLIENT_SECRET:}
      refresh-token: ${GMAIL_REFRESH_TOKEN:}
      sender: ${SPRING_MAIL_USERNAME:}
      sender-name: ${GMAIL_SENDER_NAME:Fintech Banking}
      token-url: https://oauth2.googleapis.com/token
      send-url: https://gmail.googleapis.com/gmail/v1/users/me/messages/send
      connect-timeout: 5s
      read-timeout: 10s
```

Provider selection:

1. A custom `MailService` bean always wins.
2. If all three Gmail OAuth credentials are non-blank, `GmailApiMailService` is registered.
3. If `common.mail.enabled: false` or credentials are incomplete, no default `MailService` bean is registered.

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
