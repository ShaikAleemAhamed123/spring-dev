package com.fintech.banking.security;

import com.fintech.banking.config.BankingProperties;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

import java.util.Locale;

/**
 * Resolves the caller identity for all auth profiles:
 * - auth / test-auth: JWT-backed principal (Google subject + verified email claim)
 * - no-auth: deterministic demo identity configured under banking.demo-*
 */
@Component
public class CurrentPrincipalResolver {

    private final BankingProperties properties;

    public CurrentPrincipalResolver(BankingProperties properties) {
        this.properties = properties;
    }

    public CurrentPrincipal resolve() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null
                && authentication.isAuthenticated()
                && !(authentication instanceof AnonymousAuthenticationToken)) {
            if (authentication.getPrincipal() instanceof Jwt jwt) {
                String email = firstNonBlank(jwt.getClaimAsString("email"), authentication.getName());
                if (!StringUtils.hasText(email)) {
                    throw new IllegalArgumentException("Authenticated token is missing an email claim");
                }
                String subject = firstNonBlank(jwt.getSubject(), email);
                String normalizedEmail = email.trim().toLowerCase(Locale.ROOT);
                return new CurrentPrincipal(
                        subject,
                        normalizedEmail,
                        blankToNull(jwt.getClaimAsString("name")),
                        blankToNull(jwt.getClaimAsString("picture"))
                );
            }
            if (StringUtils.hasText(authentication.getName())
                    && !"anonymousUser".equals(authentication.getName())) {
                String name = authentication.getName().trim();
                return new CurrentPrincipal(name, name.toLowerCase(Locale.ROOT), null, null);
            }
        }

        return new CurrentPrincipal(
                properties.demoSub(),
                properties.demoEmail().trim().toLowerCase(Locale.ROOT),
                properties.demoName(),
                null
        );
    }

    private static String firstNonBlank(String first, String second) {
        return StringUtils.hasText(first) ? first : second;
    }

    private static String blankToNull(String value) {
        return StringUtils.hasText(value) ? value.trim() : null;
    }
}
