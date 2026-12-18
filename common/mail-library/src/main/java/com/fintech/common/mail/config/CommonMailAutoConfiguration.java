package com.fintech.common.mail.config;

import com.fintech.common.mail.MailService;
import com.fintech.common.mail.SmtpMailService;
import jakarta.mail.internet.MimeMessage;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnClass;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.autoconfigure.mail.MailSenderAutoConfiguration;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.mail.javamail.JavaMailSender;

/**
 * Auto-configuration registering an SMTP {@link MailService} when a {@link JavaMailSender} is available.
 */
@AutoConfiguration(after = MailSenderAutoConfiguration.class)
@ConditionalOnClass({JavaMailSender.class, MimeMessage.class})
@ConditionalOnProperty(prefix = "common.mail", name = "enabled", havingValue = "true", matchIfMissing = true)
@EnableConfigurationProperties(MailProperties.class)
public class CommonMailAutoConfiguration {

    @Bean
    @ConditionalOnBean(JavaMailSender.class)
    @ConditionalOnMissingBean(MailService.class)
    public MailService mailService(
            JavaMailSender mailSender,
            MailProperties properties,
            @Value("${spring.mail.username:}") String springMailUsername
    ) {
        return new SmtpMailService(mailSender, properties, springMailUsername);
    }
}
