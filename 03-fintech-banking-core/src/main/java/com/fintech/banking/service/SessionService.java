package com.fintech.banking.service;

import com.fintech.banking.domain.BankAccount;
import com.fintech.banking.domain.Customer;
import com.fintech.banking.security.CurrentPrincipal;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;

/**
 * Coordinates first-time Google signup onboarding: creating the customer profile,
 * provisioned default checking account, and ledger records in one transaction.
 */
@Service
public class SessionService {

    private static final BigDecimal ZERO = new BigDecimal("0.0000");

    private final CustomerService customerService;
    private final AccountService accountService;

    public SessionService(CustomerService customerService, AccountService accountService) {
        this.customerService = customerService;
        this.accountService = accountService;
    }

    public record SessionOutcome(Customer customer, BankAccount defaultAccount, boolean newCustomer) {
    }

    @Transactional
    public SessionOutcome establishSession(CurrentPrincipal principal, String preferredFullName) {
        CustomerService.SessionResult result = customerService.establishSession(principal, preferredFullName);
        BankAccount defaultAccount = null;
        if (result.newCustomer()) {
            AccountService.OpenedAccountResult opened = accountService.openAccount(
                    principal,
                    new AccountService.OpenAccountCommand(
                            BankAccount.AccountType.CHECKING,
                            "USD",
                            ZERO,
                            "Everyday Checking"
                    )
            );
            defaultAccount = opened.account();
        }
        return new SessionOutcome(result.customer(), defaultAccount, result.newCustomer());
    }
}
