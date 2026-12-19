package com.fintech.common.mail;

import com.fintech.common.mail.config.CommonMailAutoConfiguration;
import com.fintech.common.mail.config.GmailProperties;
import com.fintech.common.mail.config.MailProperties;
import com.fintech.common.mail.gmail.GmailApiMailService;
import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;

class CommonMailAutoConfigurationTest {

    private static final String[] GMAIL_CREDENTIALS = {
            "common.mail.gmail.client-id=test-client-id",
            "common.mail.gmail.client-secret=test-client-secret",
            "common.mail.gmail.refresh-token=test-refresh-token",
            "common.mail.gmail.sender=mailer@gmail.com"
    };

    private final ApplicationContextRunner contextRunner = new ApplicationContextRunner()
            .withConfiguration(AutoConfigurations.of(CommonMailAutoConfiguration.class));

    @Test
    void bindsDefaultProperties() {
        contextRunner.run(context -> {
            assertThat(context).hasNotFailed();
            MailProperties properties = context.getBean(MailProperties.class);
            assertThat(properties.enabled()).isTrue();
            assertThat(properties.replyTo()).isEmpty();
            assertThat(properties.subjectPrefix()).isEmpty();
            assertThat(properties.encoding()).isEqualTo("UTF-8");
        });
    }

    @Test
    void bindsDefaultGmailProperties() {
        contextRunner.run(context -> {
            GmailProperties properties = context.getBean(GmailProperties.class);
            assertThat(properties.clientId()).isEmpty();
            assertThat(properties.clientSecret()).isEmpty();
            assertThat(properties.refreshToken()).isEmpty();
            assertThat(properties.sender()).isEmpty();
            assertThat(properties.senderName()).isEqualTo("Fintech Banking");
            assertThat(properties.tokenUrl()).isEqualTo("https://oauth2.googleapis.com/token");
            assertThat(properties.sendUrl()).isEqualTo("https://gmail.googleapis.com/gmail/v1/users/me/messages/send");
            assertThat(properties.connectTimeout()).isEqualTo(Duration.ofSeconds(5));
            assertThat(properties.readTimeout()).isEqualTo(Duration.ofSeconds(10));
            assertThat(properties.configured()).isFalse();
        });
    }

    @Test
    void createsGmailMailServiceWhenCredentialsAreConfigured() {
        contextRunner
                .withPropertyValues(GMAIL_CREDENTIALS)
                .run(context -> {
                    assertThat(context).hasNotFailed();
                    assertThat(context).hasSingleBean(MailService.class);
                    assertThat(context.getBean(MailService.class)).isInstanceOf(GmailApiMailService.class);
                });
    }

    @Test
    void skipsMailServiceWhenAnyGmailCredentialIsMissing() {
        contextRunner
                .withPropertyValues(
                        "common.mail.gmail.client-id=test-client-id",
                        "common.mail.gmail.client-secret=test-client-secret"
                )
                .run(context -> {
                    assertThat(context).hasNotFailed();
                    assertThat(context).doesNotHaveBean(MailService.class);
                });
    }

    @Test
    void skipsMailServiceWhenDisabled() {
        contextRunner
                .withPropertyValues(GMAIL_CREDENTIALS)
                .withPropertyValues("common.mail.enabled=false")
                .run(context -> {
                    assertThat(context).hasNotFailed();
                    assertThat(context).doesNotHaveBean(MailService.class);
                });
    }

    @Test
    void backsOffWhenCustomMailServiceIsProvided() {
        MailService custom = message -> {
        };
        contextRunner
                .withBean(MailService.class, () -> custom)
                .withPropertyValues(GMAIL_CREDENTIALS)
                .run(context -> {
                    assertThat(context).hasNotFailed();
                    assertThat(context).hasSingleBean(MailService.class);
                    assertThat(context.getBean(MailService.class)).isSameAs(custom);
                });
    }

    @Test
    void bindsCustomMailProperties() {
        contextRunner
                .withPropertyValues(
                        "common.mail.reply-to=support@fintech.local",
                        "common.mail.subject-prefix=FIN-",
                        "common.mail.encoding=UTF-16"
                )
                .run(context -> {
                    MailProperties properties = context.getBean(MailProperties.class);
                    assertThat(properties.replyTo()).isEqualTo("support@fintech.local");
                    assertThat(properties.subjectPrefix()).isEqualTo("FIN-");
                    assertThat(properties.encoding()).isEqualTo("UTF-16");
                });
    }

    @Test
    void bindsCustomGmailProperties() {
        contextRunner
                .withPropertyValues(
                        "common.mail.gmail.client-id=custom-client",
                        "common.mail.gmail.client-secret=custom-secret",
                        "common.mail.gmail.refresh-token=custom-refresh",
                        "common.mail.gmail.sender=alerts@gmail.com",
                        "common.mail.gmail.sender-name=Fintech Alerts",
                        "common.mail.gmail.token-url=https://oauth.example.test/token",
                        "common.mail.gmail.send-url=https://gmail.example.test/send",
                        "common.mail.gmail.connect-timeout=2s",
                        "common.mail.gmail.read-timeout=4s"
                )
                .run(context -> {
                    GmailProperties properties = context.getBean(GmailProperties.class);
                    assertThat(properties.clientId()).isEqualTo("custom-client");
                    assertThat(properties.clientSecret()).isEqualTo("custom-secret");
                    assertThat(properties.refreshToken()).isEqualTo("custom-refresh");
                    assertThat(properties.sender()).isEqualTo("alerts@gmail.com");
                    assertThat(properties.senderName()).isEqualTo("Fintech Alerts");
                    assertThat(properties.tokenUrl()).isEqualTo("https://oauth.example.test/token");
                    assertThat(properties.sendUrl()).isEqualTo("https://gmail.example.test/send");
                    assertThat(properties.connectTimeout()).isEqualTo(Duration.ofSeconds(2));
                    assertThat(properties.readTimeout()).isEqualTo(Duration.ofSeconds(4));
                    assertThat(properties.configured()).isTrue();
                });
    }

    @Test
    void masksCredentialsInGmailPropertiesToString() {
        GmailProperties properties = new GmailProperties(
                "client-id-value",
                "client-secret-value",
                "refresh-token-value",
                "alerts@gmail.com",
                "Fintech Banking",
                "https://oauth2.googleapis.com/token",
                "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
                Duration.ofSeconds(5),
                Duration.ofSeconds(10)
        );

        assertThat(properties.toString())
                .doesNotContain("client-id-value")
                .doesNotContain("client-secret-value")
                .doesNotContain("refresh-token-value")
                .contains("clientId=***", "clientSecret=***", "refreshToken=***", "alerts@gmail.com");
    }
}
