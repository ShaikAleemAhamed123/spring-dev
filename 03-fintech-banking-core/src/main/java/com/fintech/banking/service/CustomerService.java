package com.fintech.banking.service;

import com.fintech.banking.domain.AuditRecord;
import com.fintech.banking.domain.Customer;
import com.fintech.banking.exception.CustomerAlreadyExistsException;
import com.fintech.banking.exception.CustomerNotFoundException;
import com.fintech.banking.repository.AuditRecordRepository;
import com.fintech.banking.repository.CustomerRepository;
import com.fintech.banking.security.CurrentPrincipal;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.util.Locale;

@Service
public class CustomerService {

    private final CustomerRepository customerRepository;
    private final AuditRecordRepository auditRecordRepository;

    public CustomerService(
            CustomerRepository customerRepository,
            AuditRecordRepository auditRecordRepository
    ) {
        this.customerRepository = customerRepository;
        this.auditRecordRepository = auditRecordRepository;
    }

    public record SessionResult(Customer customer, boolean newCustomer) {
    }

    /**
     * Google signup/signin exchange: finds the customer by immutable Google subject or
     * idempotently creates one on first authentication (signup).
     */
    @Transactional
    public SessionResult establishSession(CurrentPrincipal principal, String preferredFullName) {
        if (!StringUtils.hasText(principal.googleSub()) || !StringUtils.hasText(principal.email())) {
            throw new IllegalArgumentException("Authenticated identity is incomplete");
        }
        String email = principal.email().trim().toLowerCase(Locale.ROOT);
        String googleSub = principal.googleSub().trim();

        var existingOpt = customerRepository.findByGoogleSub(googleSub);
        if (existingOpt.isPresent()) {
            Customer customer = existingOpt.get();
            if (!customer.getEmail().equalsIgnoreCase(email)
                    && customerRepository.existsByEmailIgnoreCase(email)) {
                throw new CustomerAlreadyExistsException();
            }
            String fullName = firstNonBlank(principal.fullName(), preferredFullName, customer.getFullName());
            String pictureUrl = principal.pictureUrl() != null ? principal.pictureUrl() : customer.getPictureUrl();
            customer.updateProfile(fullName, email, pictureUrl);
            customer.touchLogin();
            return new SessionResult(customerRepository.save(customer), false);
        }

        if (customerRepository.existsByEmailIgnoreCase(email)) {
            throw new CustomerAlreadyExistsException();
        }

        String fullName = firstNonBlank(principal.fullName(), preferredFullName, prettifyEmail(email));
        Customer created = customerRepository.save(new Customer(
                googleSub,
                email,
                fullName,
                principal.pictureUrl()
        ));
        auditRecordRepository.save(new AuditRecord(
                "customer:" + created.getId(),
                "CUSTOMER_SIGNED_UP",
                "customerId=%d source=google".formatted(created.getId())
        ));
        return new SessionResult(created, true);
    }

    @Transactional(readOnly = true)
    public Customer requireCurrentCustomer(CurrentPrincipal principal) {
        return customerRepository.findByGoogleSub(principal.googleSub())
                .orElseThrow(CustomerNotFoundException::new);
    }

    private static String firstNonBlank(String... candidates) {
        for (String candidate : candidates) {
            if (StringUtils.hasText(candidate)) {
                return candidate.trim();
            }
        }
        return null;
    }

    private static String prettifyEmail(String email) {
        String local = email.substring(0, email.indexOf('@') > 0 ? email.indexOf('@') : email.length());
        String cleaned = local.replaceAll("[._-]+", " ").trim();
        if (cleaned.isEmpty()) {
            return "Banking Customer";
        }
        StringBuilder result = new StringBuilder();
        for (String word : cleaned.split("\\s+")) {
            if (!word.isEmpty()) {
                if (!result.isEmpty()) {
                    result.append(' ');
                }
                result.append(Character.toUpperCase(word.charAt(0)));
                if (word.length() > 1) {
                    result.append(word.substring(1));
                }
            }
        }
        return result.toString();
    }
}
