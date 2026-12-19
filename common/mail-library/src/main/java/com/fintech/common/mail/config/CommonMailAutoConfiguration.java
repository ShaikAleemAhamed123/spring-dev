package com.fintech.common.mail.config;

import com.fintech.common.mail.BrevoMailService;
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
import org.springframework.context.annotation.Condition;
import org.springframework.context.annotation.ConditionContext;
import org.springframework.context.annotation.Conditional;
import org.springframework.core.type.AnnotatedTypeMetadata;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.util.StringUtils;
import org.springframework.web.client.RestClient;

/**
 * Auto-configuration registering a {@link MailService}. When
 * {@code common.mail.brevo.api-key} is non-blank, {@link BrevoMailService}
 * delivers over Brevo's HTTPS API; otherwise an optional {@link JavaMailSender}
 * enables {@link SmtpMailService}. Custom {@link MailService} beans take
 * precedence over both.
 */
@AutoConfiguration(after = MailSenderAutoConfiguration.class)
@ConditionalOnClass({JavaMailSender.class, MimeMessage.class, RestClient.class})
@ConditionalOnProperty(prefix = "common.mail", name = "enabled", havingValue = "true", matchIfMissing = true)
@EnableConfigurationProperties({MailProperties.class, BrevoProperties.class})
public class CommonMailAutoConfiguration {

    private static final String BREVO_API_KEY_PROPERTY = "common.mail.brevo.api-key";

    @Bean
    @Conditional(BrevoApiKeyConfigured.class)
    @ConditionalOnMissingBean(MailService.class)
    public MailService brevoMailService(
            MailProperties properties,
            BrevoProperties brevoProperties,
            @Value("${spring.mail.username:}") String senderAddress
    ) {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(brevoProperties.connectTimeout());
        requestFactory.setReadTimeout(brevoProperties.readTimeout());
        RestClient restClient = RestClient.builder()
                .requestFactory(requestFactory)
                .build();
        return new BrevoMailService(restClient, properties, brevoProperties, senderAddress);
    }

    @Bean
    @ConditionalOnBean(JavaMailSender.class)
    @Conditional(BrevoApiKeyAbsent.class)
    @ConditionalOnMissingBean(MailService.class)
    public MailService mailService(
            JavaMailSender mailSender,
            MailProperties properties,
            @Value("${spring.mail.username:}") String senderAddress
    ) {
        return new SmtpMailService(mailSender, properties, senderAddress);
    }

    private static boolean hasBrevoApiKey(ConditionContext context) {
        return StringUtils.hasText(context.getEnvironment().getProperty(BREVO_API_KEY_PROPERTY));
    }

    static class BrevoApiKeyConfigured implements Condition {
        @Override
        public boolean matches(ConditionContext context, AnnotatedTypeMetadata metadata) {
            return hasBrevoApiKey(context);
        }
    }

    static class BrevoApiKeyAbsent implements Condition {
        @Override
        public boolean matches(ConditionContext context, AnnotatedTypeMetadata metadata) {
            return !hasBrevoApiKey(context);
        }
    }
}
