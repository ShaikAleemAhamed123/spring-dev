package com.fintech.common.mail.config;

import com.fintech.common.mail.GmailApiMailService;
import com.fintech.common.mail.MailService;
import jakarta.mail.internet.MimeMessage;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.boot.autoconfigure.AutoConfiguration;
import org.springframework.boot.autoconfigure.condition.ConditionalOnClass;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Condition;
import org.springframework.context.annotation.ConditionContext;
import org.springframework.context.annotation.Conditional;
import org.springframework.core.type.AnnotatedTypeMetadata;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.util.StringUtils;
import org.springframework.web.client.RestClient;

/**
 * Auto-configuration registering a Gmail API (HTTPS) {@link MailService} when
 * OAuth credentials are present. Custom {@link MailService} beans take precedence.
 */
@AutoConfiguration
@ConditionalOnClass({RestClient.class, MimeMessage.class})
@ConditionalOnProperty(prefix = "common.mail", name = "enabled", havingValue = "true", matchIfMissing = true)
@EnableConfigurationProperties({MailProperties.class, GmailProperties.class})
public class CommonMailAutoConfiguration {

    private static final String GMAIL_CLIENT_ID_PROPERTY = "common.mail.gmail.client-id";
    private static final String GMAIL_CLIENT_SECRET_PROPERTY = "common.mail.gmail.client-secret";
    private static final String GMAIL_REFRESH_TOKEN_PROPERTY = "common.mail.gmail.refresh-token";

    @Bean
    @Conditional(GmailConfigured.class)
    @ConditionalOnMissingBean(MailService.class)
    public MailService gmailMailService(
            MailProperties properties,
            GmailProperties gmailProperties,
            ObjectProvider<RestClient.Builder> restClientBuilderProvider
    ) {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(gmailProperties.connectTimeout());
        requestFactory.setReadTimeout(gmailProperties.readTimeout());
        RestClient restClient = restClientBuilderProvider
                .getIfAvailable(RestClient::builder)
                .requestFactory(requestFactory)
                .build();
        return new GmailApiMailService(restClient, properties, gmailProperties);
    }

    private static boolean hasGmailCredentials(ConditionContext context) {
        return StringUtils.hasText(context.getEnvironment().getProperty(GMAIL_CLIENT_ID_PROPERTY))
                && StringUtils.hasText(context.getEnvironment().getProperty(GMAIL_CLIENT_SECRET_PROPERTY))
                && StringUtils.hasText(context.getEnvironment().getProperty(GMAIL_REFRESH_TOKEN_PROPERTY));
    }

    static class GmailConfigured implements Condition {
        @Override
        public boolean matches(ConditionContext context, AnnotatedTypeMetadata metadata) {
            return hasGmailCredentials(context);
        }
    }
}
