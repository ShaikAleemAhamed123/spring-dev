package com.fintech.banking.controller;

import com.fintech.banking.domain.Customer;
import com.fintech.banking.dto.AccountResponse;
import com.fintech.banking.dto.AuthSessionResponse;
import com.fintech.banking.dto.CustomerResponse;
import com.fintech.banking.dto.SessionRequest;
import com.fintech.banking.security.CurrentPrincipal;
import com.fintech.banking.security.CurrentPrincipalResolver;
import com.fintech.banking.service.CustomerService;
import com.fintech.banking.service.NotificationService;
import com.fintech.banking.service.SessionService;
import com.fintech.common.observability.metrics.MetricsRecorder;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final CurrentPrincipalResolver principalResolver;
    private final SessionService sessionService;
    private final CustomerService customerService;
    private final NotificationService notificationService;
    private final MetricsRecorder metrics;

    public AuthController(
            CurrentPrincipalResolver principalResolver,
            SessionService sessionService,
            CustomerService customerService,
            NotificationService notificationService,
            MetricsRecorder metrics
    ) {
        this.principalResolver = principalResolver;
        this.sessionService = sessionService;
        this.customerService = customerService;
        this.notificationService = notificationService;
        this.metrics = metrics;
    }

    /**
     * Idempotent Google signup/signin exchange: provisions the customer profile and
     * default checking account on first sign-in, otherwise records returning sign-in.
     */
    @PostMapping("/session")
    public AuthSessionResponse establishSession(@Valid @RequestBody(required = false) SessionRequest request) {
        long startNanos = System.nanoTime();
        String outcome = "error";
        try {
            CurrentPrincipal principal = principalResolver.resolve();
            SessionService.SessionOutcome session = sessionService.establishSession(
                    principal,
                    request != null ? request.fullName() : null
            );
            AccountResponse defaultAccount = session.defaultAccount() != null
                    ? AccountResponse.from(session.defaultAccount())
                    : null;
            boolean welcomeEmailQueued = notificationService.queueWelcome(
                    session.customer().getEmail(),
                    session.customer().getFullName(),
                    defaultAccount != null ? defaultAccount.accountNumber() : null,
                    defaultAccount != null ? defaultAccount.currency() : null
            );
            outcome = session.newCustomer() ? "signup" : "signin";
            return new AuthSessionResponse(
                    CustomerResponse.from(session.customer()),
                    defaultAccount,
                    session.newCustomer(),
                    welcomeEmailQueued
            );
        } finally {
            metrics.increment("fintech.banking.auth.sessions", "outcome", outcome);
            metrics.recordDuration(
                    "fintech.banking.auth.session.duration",
                    System.nanoTime() - startNanos,
                    "outcome",
                    outcome
            );
        }
    }

    @GetMapping("/me")
    public CustomerResponse me() {
        CurrentPrincipal principal = principalResolver.resolve();
        Customer customer = customerService.requireCurrentCustomer(principal);
        return CustomerResponse.from(customer);
    }
}
