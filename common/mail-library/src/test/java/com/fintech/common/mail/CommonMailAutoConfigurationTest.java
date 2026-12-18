package com.fintech.common.mail;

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
            assertThat(properties.from()).isEmpty();
            assertThat(properties.replyTo()).isEmpty();
            assertThat(properties.subjectPrefix()).isEmpty();
            assertThat(properties.encoding()).isEqualTo("UTF-8");
        });
    }

    @Test
    void createsSmtpMailServiceWhenJavaMailSenderIsAvailable() {
        contextRunner
                .withPropertyValues(
                        "spring.mail.host=localhost",
                        "common.mail.from=no-reply@fintech.local"
                )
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
    void backsOffWhenCustomMailServiceIsProvided() {
        MailService custom = message -> {
        };
        contextRunner
                .withBean(MailService.class, () -> custom)
                .withPropertyValues(
                        "spring.mail.host=localhost",
                        "common.mail.from=no-reply@fintech.local"
                )
                .run(context -> {
                    assertThat(context).hasNotFailed();
                    assertThat(context.getBean(MailService.class)).isSameAs(custom);
                });
    }

    @Test
    void bindsCustomProperties() {
        contextRunner
                .withPropertyValues(
                        "common.mail.from=no-reply@fintech.local",
                        "common.mail.reply-to=support@fintech.local",
                        "common.mail.subject-prefix=FIN-",
                        "common.mail.encoding=UTF-16"
                )
                .run(context -> {
                    MailProperties properties = context.getBean(MailProperties.class);
                    assertThat(properties.from()).isEqualTo("no-reply@fintech.local");
                    assertThat(properties.replyTo()).isEqualTo("support@fintech.local");
                    assertThat(properties.subjectPrefix()).isEqualTo("FIN-");
                    assertThat(properties.encoding()).isEqualTo("UTF-16");
                });
    }

    @Test
    void wiresSpringMailUsernameAsFallbackSender() throws Exception {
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
