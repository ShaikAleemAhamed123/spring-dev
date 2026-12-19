package com.fintech.banking.service;

import com.fintech.banking.domain.AuditRecord;
import com.fintech.banking.domain.BankAccount;
import com.fintech.banking.domain.BankTransaction;
import com.fintech.banking.domain.Customer;
import com.fintech.banking.domain.LedgerEntry;
import com.fintech.banking.dto.LedgerEntryResponse;
import com.fintech.banking.exception.AccountAccessDeniedException;
import com.fintech.banking.exception.AccountNotFoundException;
import com.fintech.banking.repository.AuditRecordRepository;
import com.fintech.banking.repository.BankAccountRepository;
import com.fintech.banking.repository.BankTransactionRepository;
import com.fintech.banking.repository.LedgerEntryRepository;
import com.fintech.banking.security.CurrentPrincipal;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.security.SecureRandom;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Service
public class AccountService {

    private static final BigDecimal ZERO = new BigDecimal("0.0000");

    private final CustomerService customerService;
    private final BankAccountRepository accountRepository;
    private final BankTransactionRepository transactionRepository;
    private final LedgerEntryRepository ledgerEntryRepository;
    private final AuditRecordRepository auditRecordRepository;
    private final SecureRandom secureRandom = new SecureRandom();

    public AccountService(
            CustomerService customerService,
            BankAccountRepository accountRepository,
            BankTransactionRepository transactionRepository,
            LedgerEntryRepository ledgerEntryRepository,
            AuditRecordRepository auditRecordRepository
    ) {
        this.customerService = customerService;
        this.accountRepository = accountRepository;
        this.transactionRepository = transactionRepository;
        this.ledgerEntryRepository = ledgerEntryRepository;
        this.auditRecordRepository = auditRecordRepository;
    }

    public record OpenAccountCommand(
            BankAccount.AccountType accountType,
            String currency,
            BigDecimal initialDeposit,
            String nickname
    ) {
    }

    public record OpenedAccountResult(
            BankAccount account,
            String customerEmail,
            String customerFullName
    ) {
    }

    @Transactional
    public OpenedAccountResult openAccount(CurrentPrincipal principal, OpenAccountCommand command) {
        if (command.accountType() == null) {
            throw new IllegalArgumentException("Account type is required");
        }
        String currency = normalizeCurrency(command.currency());
        BigDecimal initialDeposit = command.initialDeposit() == null
                ? ZERO
                : normalizeNonNegativeAmount(command.initialDeposit(), "Initial deposit");

        Customer customer = customerService.requireCurrentCustomer(principal);
        String accountNumber = generateUniqueAccountNumber();
        String nickname = StringUtils.hasText(command.nickname())
                ? command.nickname().trim()
                : defaultNickname(command.accountType());

        BankAccount account = accountRepository.save(new BankAccount(
                customer,
                accountNumber,
                nickname,
                command.accountType(),
                currency,
                initialDeposit
        ));

        if (initialDeposit.compareTo(BigDecimal.ZERO) > 0) {
            String referenceId = "OPEN-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT);
            BankTransaction opening = transactionRepository.save(new BankTransaction(
                    referenceId,
                    BankTransaction.TransactionType.ACCOUNT_OPENING,
                    initialDeposit,
                    currency,
                    null,
                    null,
                    account,
                    initialDeposit,
                    "Opening deposit"
            ));
            ledgerEntryRepository.save(new LedgerEntry(
                    account,
                    opening,
                    LedgerEntry.EntryType.CREDIT,
                    initialDeposit,
                    initialDeposit
            ));
        }

        auditRecordRepository.save(new AuditRecord(
                "account:" + account.getId(),
                "ACCOUNT_OPENED",
                "customerId=%d accountId=%d type=%s currency=%s".formatted(
                        customer.getId(), account.getId(), command.accountType(), currency)
        ));
        return new OpenedAccountResult(account, customer.getEmail(), customer.getFullName());
    }

    @Transactional(readOnly = true)
    public List<BankAccount> listAccounts(CurrentPrincipal principal) {
        Customer customer = customerService.requireCurrentCustomer(principal);
        return accountRepository.findByCustomerIdOrderByIdAsc(customer.getId());
    }

    @Transactional(readOnly = true)
    public BankAccount getAccount(CurrentPrincipal principal, Long accountId) {
        Customer customer = customerService.requireCurrentCustomer(principal);
        BankAccount account = accountRepository.findByIdWithCustomer(accountId)
                .orElseThrow(() -> new AccountNotFoundException(accountId));
        ensureOwned(account, customer);
        return account;
    }

    @Transactional(readOnly = true)
    public List<LedgerEntryResponse> listTransactions(CurrentPrincipal principal, Long accountId) {
        Customer customer = customerService.requireCurrentCustomer(principal);
        BankAccount account = accountRepository.findByIdWithCustomer(accountId)
                .orElseThrow(() -> new AccountNotFoundException(accountId));
        ensureOwned(account, customer);
        return ledgerEntryRepository.findByAccountIdOrderByCreatedAtDescIdDesc(accountId).stream()
                .map(entry -> new LedgerEntryResponse(
                        entry.getId(),
                        entry.getTransaction().getId(),
                        entry.getEntryType().name(),
                        entry.getAmount(),
                        entry.getBalanceAfter(),
                        entry.getReferenceId(),
                        entry.getTransaction().getTransactionType().name(),
                        entry.getTransaction().getDescription(),
                        entry.getCreatedAt()
                ))
                .toList();
    }

    @Transactional
    public BankAccount updateNickname(CurrentPrincipal principal, Long accountId, String nickname) {
        Customer customer = customerService.requireCurrentCustomer(principal);
        BankAccount account = accountRepository.findByIdWithCustomer(accountId)
                .orElseThrow(() -> new AccountNotFoundException(accountId));
        ensureOwned(account, customer);
        account.updateNickname(nickname);
        return accountRepository.saveAndFlush(account);
    }

    private String generateUniqueAccountNumber() {
        for (int attempt = 0; attempt < 20; attempt++) {
            long suffix = 1_000_000_000L + secureRandom.nextLong(9_000_000_000L);
            String candidate = "FNB" + suffix;
            if (!accountRepository.existsByAccountNumber(candidate)) {
                return candidate;
            }
        }
        throw new IllegalStateException("Unable to allocate a unique account number");
    }

    private static String normalizeCurrency(String rawCurrency) {
        if (!StringUtils.hasText(rawCurrency)) {
            throw new IllegalArgumentException("Currency is required");
        }
        String currency = rawCurrency.trim().toUpperCase(Locale.ROOT);
        if (!currency.matches("[A-Z]{3}")) {
            throw new IllegalArgumentException("Currency must be a 3-letter ISO code");
        }
        return currency;
    }

    private static BigDecimal normalizeNonNegativeAmount(BigDecimal amount, String label) {
        if (amount == null || amount.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException(label + " must be zero or positive");
        }
        try {
            return amount.setScale(4, RoundingMode.UNNECESSARY);
        } catch (ArithmeticException ex) {
            throw new IllegalArgumentException(label + " supports at most 4 decimal places");
        }
    }

    private static String defaultNickname(BankAccount.AccountType accountType) {
        return accountType == BankAccount.AccountType.SAVINGS ? "Savings account" : "Checking account";
    }

    private static void ensureOwned(BankAccount account, Customer customer) {
        if (!account.getCustomer().getId().equals(customer.getId())) {
            throw new AccountAccessDeniedException(account.getId());
        }
    }
}
