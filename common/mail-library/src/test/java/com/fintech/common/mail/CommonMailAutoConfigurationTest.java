package com.fintech.common.mail;

import com.fintech.common.mail.config.BrevoProperties;
import com.fintech.common.mail.config.CommonMailAutoConfiguration;
import com.fintech.common.mail.config.MailProperties;
import com.fintech.common.mail.model.MailMessage;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import org.junit.jupiter.api.Test;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.autoconfigure.mail.MailSenderAutoConfiguration;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.mail.javamail.JavaMailSender;

import java.time.Duration;
import java.util.Properties;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class CommonMailAutoConfigurationTest {

    private final ApplicationContextRunner contextRunner = new ApplicationContextRunner()
            .withConfiguration(AutoConfigurations.of(
                    MailSenderAutoConfiguration.class,
                    CommonMailAutoConfiguration.class
            ));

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
    void createsSmtpMailServiceWhenJavaMailSenderIsAvailable() {
        contextRunner
                .withPropertyValues("spring.mail.host=localhost")
                .run(context -> {
                    assertThat(context).hasNotFailed();
                    assertThat(context).hasSingleBean(MailService.class);
                    assertThat(context.getBean(MailService.class)).isInstanceOf(SmtpMailService.class);
                });
    }

    @Test
    void skipsMailServiceWhenNoJavaMailSenderIsConfigured() {
        contextRunner.run(context -> {
            assertThat(context).hasNotFailed();
            assertThat(context).doesNotHaveBean(MailService.class);
        });
    }

    @Test
    void skipsMailServiceWhenDisabled() {
        contextRunner
                .withPropertyValues(
                        "spring.mail.host=localhost",
                        "common.mail.enabled=false"
                )
                .run(context -> {
                    assertThat(context).hasNotFailed();
                    assertThat(context).doesNotHaveBean(MailService.class);
                });
    }

    @Test
    void bindsDefaultBrevoProperties() {
        contextRunner.run(context -> {
            BrevoProperties properties = context.getBean(BrevoProperties.class);
            assertThat(properties.apiKey()).isEmpty();
            assertThat(properties.apiUrl()).isEqualTo("https://api.brevo.com/v3/smtp/email");
            assertThat(properties.senderName()).isEmpty();
            assertThat(properties.connectTimeout()).isEqualTo(Duration.ofSeconds(5));
            assertThat(properties.readTimeout()).isEqualTo(Duration.ofSeconds(10));
            assertThat(properties.configured()).isFalse();
        });
    }

    @Test
    void createsBrevoMailServiceWhenApiKeyIsConfiguredWithoutJavaMailSender() {
        contextRunner
                .withPropertyValues(
                        "common.mail.brevo.api-key=xkeysib-test-key",
                        "spring.mail.username=mailer@fintech.local"
                )
                .run(context -> {
                    assertThat(context).hasNotFailed();
                    assertThat(context).hasSingleBean(MailService.class);
                    assertThat(context.getBean(MailService.class)).isInstanceOf(BrevoMailService.class);
                    assertThat(context).doesNotHaveBean(JavaMailSender.class);
                });
    }

    @Test
    void prefersBrevoOverSmtpWhenBothAreConfigured() {
        contextRunner
                .withPropertyValues(
                        "common.mail.brevo.api-key=xkeysib-test-key",
                        "spring.mail.host=localhost",
                        "spring.mail.username=mailer@fintech.local"
                )
                .run(context -> {
                    assertThat(context).hasNotFailed();
                    assertThat(context).hasSingleBean(MailService.class);
                    assertThat(context.getBean(MailService.class)).isInstanceOf(BrevoMailService.class);
                });
    }

    @Test
    void fallsBackToSmtpWhenBrevoApiKeyIsBlank() {
        contextRunner
                .withPropertyValues(
                        "common.mail.brevo.api-key=   ",
                        "spring.mail.host=localhost"
                )
                .run(context -> {
                    assertThat(context).hasNotFailed();
                    assertThat(context).hasSingleBean(MailService.class);
                    assertThat(context.getBean(MailService.class)).isInstanceOf(SmtpMailService.class);
                });
    }

    @Test
    void skipsBrevoWhenDisabled() {
        contextRunner
                .withPropertyValues(
                        "common.mail.brevo.api-key=xkeysib-test-key",
                        "common.mail.enabled=false"
                )
                .run(context -> {
                    assertThat(context).hasNotFailed();
                    assertThat(context).doesNotHaveBean(MailService.class);
                });
    }

    @Test
    void backsOffBrevoWhenCustomMailServiceIsProvided() {
        MailService custom = message -> {
        };
        contextRunner
                .withBean(MailService.class, () -> custom)
                .withPropertyValues("common.mail.brevo.api-key=xkeysib-test-key")
                .run(context -> {
                    assertThat(context).hasNotFailed();
                    assertThat(context).hasSingleBean(MailService.class);
                    assertThat(context.getBean(MailService.class)).isSameAs(custom);
                });
    }

    @Test
    void backsOffWhenCustomMailServiceIsProvided() {
        MailService custom = message -> {
        };
        contextRunner
                .withBean(MailService.class, () -> custom)
                .withPropertyValues("spring.mail.host=localhost")
                .run(context -> {
                    assertThat(context).hasNotFailed();
                    assertThat(context.getBean(MailService.class)).isSameAs(custom);
                });
    }

    @Test
    void bindsCustomProperties() {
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
    void bindsCustomBrevoProperties() {
        contextRunner
                .withPropertyValues(
                        "common.mail.brevo.api-key=xkeysib-custom-key",
                        "common.mail.brevo.api-url=https://mail.example.test/v3/smtp/email",
                        "common.mail.brevo.sender-name=Fintech Alerts",
                        "common.mail.brevo.connect-timeout=2s",
                        "common.mail.brevo.read-timeout=4s"
                )
                .run(context -> {
                    BrevoProperties properties = context.getBean(BrevoProperties.class);
                    assertThat(properties.apiKey()).isEqualTo("xkeysib-custom-key");
                    assertThat(properties.apiUrl()).isEqualTo("https://mail.example.test/v3/smtp/email");
                    assertThat(properties.senderName()).isEqualTo("Fintech Alerts");
                    assertThat(properties.connectTimeout()).isEqualTo(Duration.ofSeconds(2));
                    assertThat(properties.readTimeout()).isEqualTo(Duration.ofSeconds(4));
                });
    }

    @Test
    void usesSpringMailUsernameAsSender() throws Exception {
        JavaMailSender mailSender = mock(JavaMailSender.class);
        MimeMessage mimeMessage = new MimeMessage(Session.getInstance(new Properties()));
        when(mailSender.createMimeMessage()).thenReturn(mimeMessage);

        contextRunner
                .withBean(JavaMailSender.class, () -> mailSender)
                .withPropertyValues("spring.mail.username=mailer@fintech.local")
                .run(context -> {
                    assertThat(context).hasNotFailed();
                    context.getBean(MailService.class).send(MailMessage.builder()
                            .to("alice@example.com")
                            .subject("Hello")
                            .text("Body")
                            .build());
                    assertThat(mimeMessage.getFrom()[0].toString()).isEqualTo("mailer@fintech.local");
                });
    }
}
