package com.fintech.banking.service;

import com.fintech.banking.domain.AuditRecord;
import com.fintech.banking.domain.BankAccount;
import com.fintech.banking.domain.BankTransaction;
import com.fintech.banking.domain.Customer;
import com.fintech.banking.domain.LedgerEntry;
import com.fintech.banking.dto.TransactionReceipt;
import com.fintech.banking.exception.AccountAccessDeniedException;
import com.fintech.banking.exception.AccountNotActiveException;
import com.fintech.banking.exception.AccountNotFoundException;
import com.fintech.banking.exception.CurrencyMismatchException;
import com.fintech.banking.exception.InsufficientFundsException;
import com.fintech.banking.exception.ReferenceConflictException;
import com.fintech.banking.repository.AuditRecordRepository;
import com.fintech.banking.repository.BankAccountRepository;
import com.fintech.banking.repository.BankTransactionRepository;
import com.fintech.banking.repository.LedgerEntryRepository;
import com.fintech.banking.security.CurrentPrincipal;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;

/**
 * Balance-changing banking operations:
 * - deposits and withdrawals lock the single account row pessimistically
 * - transfers lock both account rows in ascending ID order to avoid deadlocks
 * - referenceId makes every operation idempotent on retry
 */
@Service
public class TransferService {

    public record PartyInfo(
            Long accountId,
            String accountNumber,
            String email,
            String fullName,
            BigDecimal balanceAfter
    ) {
    }

    public record TransactionOutcome(
            TransactionReceipt receipt,
            PartyInfo source,
            PartyInfo target,
            boolean replay
    ) {
    }

    private final CustomerService customerService;
    private final BankAccountRepository accountRepository;
    private final BankTransactionRepository transactionRepository;
    private final LedgerEntryRepository ledgerEntryRepository;
    private final AuditRecordRepository auditRecordRepository;
    private final AuditLogService auditLogService;

    public TransferService(
            CustomerService customerService,
            BankAccountRepository accountRepository,
            BankTransactionRepository transactionRepository,
            LedgerEntryRepository ledgerEntryRepository,
            AuditRecordRepository auditRecordRepository,
            AuditLogService auditLogService
    ) {
        this.customerService = customerService;
        this.accountRepository = accountRepository;
        this.transactionRepository = transactionRepository;
        this.ledgerEntryRepository = ledgerEntryRepository;
        this.auditRecordRepository = auditRecordRepository;
        this.auditLogService = auditLogService;
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public TransactionOutcome deposit(
            CurrentPrincipal principal,
            Long accountId,
            BigDecimal amount,
            String referenceId,
            String description
    ) {
        Customer customer = customerService.requireCurrentCustomer(principal);
        BigDecimal normalizedAmount = normalizePositiveAmount(amount, "Deposit amount");
        String reference = normalizeReferenceId(referenceId, "DEP-");

        Optional<BankTransaction> existing = transactionRepository.findByReferenceId(reference);
        if (existing.isPresent()) {
            return replayDeposit(existing.get(), customer, accountId, normalizedAmount);
        }

        // Cross-bean REQUIRES_NEW: the attempt audit survives if the outer transaction rolls back.
        auditLogService.recordAudit(reference, "DEPOSIT_ATTEMPT",
                "accountId=%d amount=%s".formatted(accountId, normalizedAmount));

        BankAccount account = lockOwnedAccount(accountId, customer);
        ensureActive(account);

        account.credit(normalizedAmount);
        BigDecimal balanceAfter = account.getBalance();

        BankTransaction transaction = transactionRepository.save(new BankTransaction(
                reference,
                BankTransaction.TransactionType.DEPOSIT,
                normalizedAmount,
                account.getCurrency(),
                null,
                null,
                account,
                balanceAfter,
                normalizeDescription(description, "Deposit")
        ));
        ledgerEntryRepository.save(new LedgerEntry(
                account,
                transaction,
                LedgerEntry.EntryType.CREDIT,
                normalizedAmount,
                balanceAfter
        ));
        auditRecordRepository.save(new AuditRecord(
                reference,
                "DEPOSIT_COMPLETED",
                "accountId=%d amount=%s balanceAfter=%s".formatted(accountId, normalizedAmount, balanceAfter)
        ));

        return new TransactionOutcome(
                TransactionReceipt.from(transaction),
                null,
                partyInfo(account, balanceAfter),
                false
        );
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public TransactionOutcome withdraw(
            CurrentPrincipal principal,
            Long accountId,
            BigDecimal amount,
            String referenceId,
            String description
    ) {
        Customer customer = customerService.requireCurrentCustomer(principal);
        BigDecimal normalizedAmount = normalizePositiveAmount(amount, "Withdrawal amount");
        String reference = normalizeReferenceId(referenceId, "WDR-");

        Optional<BankTransaction> existing = transactionRepository.findByReferenceId(reference);
        if (existing.isPresent()) {
            return replayWithdrawal(existing.get(), customer, accountId, normalizedAmount);
        }

        auditLogService.recordAudit(reference, "WITHDRAWAL_ATTEMPT",
                "accountId=%d amount=%s".formatted(accountId, normalizedAmount));

        BankAccount account = lockOwnedAccount(accountId, customer);
        ensureActive(account);
        if (account.getBalance().compareTo(normalizedAmount) < 0) {
            throw new InsufficientFundsException(account.getId(), account.getBalance(), normalizedAmount);
        }

        account.debit(normalizedAmount);
        BigDecimal balanceAfter = account.getBalance();

        BankTransaction transaction = transactionRepository.save(new BankTransaction(
                reference,
                BankTransaction.TransactionType.WITHDRAWAL,
                normalizedAmount,
                account.getCurrency(),
                account,
                balanceAfter,
                null,
                null,
                normalizeDescription(description, "Withdrawal")
        ));
        ledgerEntryRepository.save(new LedgerEntry(
                account,
                transaction,
                LedgerEntry.EntryType.DEBIT,
                normalizedAmount,
                balanceAfter
        ));
        auditRecordRepository.save(new AuditRecord(
                reference,
                "WITHDRAWAL_COMPLETED",
                "accountId=%d amount=%s balanceAfter=%s".formatted(accountId, normalizedAmount, balanceAfter)
        ));

        return new TransactionOutcome(
                TransactionReceipt.from(transaction),
                partyInfo(account, balanceAfter),
                null,
                false
        );
    }

    /**
     * Locks both accounts in ascending ID order (minId -> maxId) to prevent deadlocks,
     * validates currency/funds, and writes the double-entry ledger atomically.
     */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public TransactionOutcome transfer(
            CurrentPrincipal principal,
            Long fromAccountId,
            String toAccountNumber,
            BigDecimal amount,
            String referenceId,
            String description
    ) {
        Customer customer = customerService.requireCurrentCustomer(principal);
        BigDecimal normalizedAmount = normalizePositiveAmount(amount, "Transfer amount");
        String reference = normalizeRequiredReferenceId(referenceId);
        String destinationNumber = normalizeAccountNumber(toAccountNumber);

        Optional<BankTransaction> existing = transactionRepository.findByReferenceId(reference);
        if (existing.isPresent()) {
            return replayTransfer(existing.get(), customer, fromAccountId, destinationNumber, normalizedAmount);
        }

        auditLogService.recordAudit(reference, "TRANSFER_ATTEMPT",
                "fromAccountId=%d toAccountNumber=%s amount=%s".formatted(fromAccountId, destinationNumber, normalizedAmount));

        Long toAccountId = accountRepository.findIdByAccountNumber(destinationNumber)
                .orElseThrow(() -> new AccountNotFoundException("Destination account not found: " + destinationNumber));
        if (fromAccountId.equals(toAccountId)) {
            throw new IllegalArgumentException("Source and destination accounts must differ");
        }

        Long firstLockId = Math.min(fromAccountId, toAccountId);
        Long secondLockId = Math.max(fromAccountId, toAccountId);
        BankAccount first = accountRepository.findByIdForUpdate(firstLockId)
                .orElseThrow(() -> new AccountNotFoundException(firstLockId));
        BankAccount second = accountRepository.findByIdForUpdate(secondLockId)
                .orElseThrow(() -> new AccountNotFoundException(secondLockId));

        BankAccount source = fromAccountId.equals(firstLockId) ? first : second;
        BankAccount target = fromAccountId.equals(firstLockId) ? second : first;

        if (!source.getCustomer().getId().equals(customer.getId())) {
            throw new AccountAccessDeniedException(fromAccountId);
        }
        ensureActive(source);
        ensureActive(target);
        if (!source.getCurrency().equals(target.getCurrency())) {
            throw new CurrencyMismatchException(source.getCurrency(), target.getCurrency());
        }
        if (source.getBalance().compareTo(normalizedAmount) < 0) {
            throw new InsufficientFundsException(source.getId(), source.getBalance(), normalizedAmount);
        }

        source.debit(normalizedAmount);
        target.credit(normalizedAmount);
        BigDecimal sourceBalanceAfter = source.getBalance();
        BigDecimal targetBalanceAfter = target.getBalance();

        BankTransaction transaction = transactionRepository.save(new BankTransaction(
                reference,
                BankTransaction.TransactionType.TRANSFER,
                normalizedAmount,
                source.getCurrency(),
                source,
                sourceBalanceAfter,
                target,
                targetBalanceAfter,
                normalizeDescription(description, "Transfer to " + target.getAccountNumber())
        ));
        ledgerEntryRepository.save(new LedgerEntry(
                source,
                transaction,
                LedgerEntry.EntryType.DEBIT,
                normalizedAmount,
                sourceBalanceAfter
        ));
        ledgerEntryRepository.save(new LedgerEntry(
                target,
                transaction,
                LedgerEntry.EntryType.CREDIT,
                normalizedAmount,
                targetBalanceAfter
        ));
        auditRecordRepository.save(new AuditRecord(
                reference,
                "TRANSFER_COMPLETED",
                "fromAccountId=%d toAccountId=%d amount=%s".formatted(source.getId(), target.getId(), normalizedAmount)
        ));

        return new TransactionOutcome(
                TransactionReceipt.from(transaction),
                partyInfo(source, sourceBalanceAfter),
                partyInfo(target, targetBalanceAfter),
                false
        );
    }

    private TransactionOutcome replayDeposit(
            BankTransaction existing,
            Customer customer,
            Long accountId,
            BigDecimal amount
    ) {
        BankAccount target = existing.getTransactionType() == BankTransaction.TransactionType.DEPOSIT
                ? existing.getToAccount()
                : null;
        if (target == null
                || !target.getId().equals(accountId)
                || !target.getCustomer().getId().equals(customer.getId())
                || existing.getAmount().compareTo(amount) != 0) {
            throw new ReferenceConflictException(existing.getReferenceId());
        }
        return new TransactionOutcome(
                TransactionReceipt.from(existing),
                null,
                partyInfo(target, existing.getToBalanceAfter()),
                true
        );
    }

    private TransactionOutcome replayWithdrawal(
            BankTransaction existing,
            Customer customer,
            Long accountId,
            BigDecimal amount
    ) {
        BankAccount source = existing.getTransactionType() == BankTransaction.TransactionType.WITHDRAWAL
                ? existing.getFromAccount()
                : null;
        if (source == null
                || !source.getId().equals(accountId)
                || !source.getCustomer().getId().equals(customer.getId())
                || existing.getAmount().compareTo(amount) != 0) {
            throw new ReferenceConflictException(existing.getReferenceId());
        }
        return new TransactionOutcome(
                TransactionReceipt.from(existing),
                partyInfo(source, existing.getFromBalanceAfter()),
                null,
                true
        );
    }

    private TransactionOutcome replayTransfer(
            BankTransaction existing,
            Customer customer,
            Long fromAccountId,
            String destinationNumber,
            BigDecimal amount
    ) {
        BankAccount source = existing.getTransactionType() == BankTransaction.TransactionType.TRANSFER
                ? existing.getFromAccount()
                : null;
        BankAccount target = existing.getTransactionType() == BankTransaction.TransactionType.TRANSFER
                ? existing.getToAccount()
                : null;
        if (source == null
                || target == null
                || !source.getId().equals(fromAccountId)
                || !source.getCustomer().getId().equals(customer.getId())
                || !destinationNumber.equals(existing.getToAccountNumber())
                || existing.getAmount().compareTo(amount) != 0) {
            throw new ReferenceConflictException(existing.getReferenceId());
        }
        return new TransactionOutcome(
                TransactionReceipt.from(existing),
                partyInfo(source, existing.getFromBalanceAfter()),
                partyInfo(target, existing.getToBalanceAfter()),
                true
        );
    }

    private BankAccount lockOwnedAccount(Long accountId, Customer customer) {
        BankAccount account = accountRepository.findByIdForUpdate(accountId)
                .orElseThrow(() -> new AccountNotFoundException(accountId));
        if (!account.getCustomer().getId().equals(customer.getId())) {
            throw new AccountAccessDeniedException(accountId);
        }
        return account;
    }

    private static void ensureActive(BankAccount account) {
        if (!account.isActive()) {
            throw new AccountNotActiveException(account.getId(), account.getStatus().name());
        }
    }

    private static PartyInfo partyInfo(BankAccount account, BigDecimal balanceAfter) {
        Customer owner = account.getCustomer();
        return new PartyInfo(
                account.getId(),
                account.getAccountNumber(),
                owner.getEmail(),
                owner.getFullName(),
                balanceAfter
        );
    }

    private static BigDecimal normalizePositiveAmount(BigDecimal amount, String label) {
        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException(label + " must be positive");
        }
        try {
            return amount.setScale(4, RoundingMode.UNNECESSARY);
        } catch (ArithmeticException ex) {
            throw new IllegalArgumentException(label + " supports at most 4 decimal places");
        }
    }

    private static String normalizeReferenceId(String referenceId, String generatedPrefix) {
        if (!StringUtils.hasText(referenceId)) {
            return generatedPrefix + UUID.randomUUID().toString()
                    .replace("-", "")
                    .substring(0, 12)
                    .toUpperCase(Locale.ROOT);
        }
        return normalizeRequiredReferenceId(referenceId);
    }

    private static String normalizeRequiredReferenceId(String referenceId) {
        if (!StringUtils.hasText(referenceId)) {
            throw new IllegalArgumentException("Reference ID is required");
        }
        String trimmed = referenceId.trim();
        if (trimmed.length() > 80) {
            throw new IllegalArgumentException("Reference ID must be at most 80 characters");
        }
        return trimmed;
    }

    private static String normalizeAccountNumber(String accountNumber) {
        if (!StringUtils.hasText(accountNumber)) {
            throw new IllegalArgumentException("Destination account number is required");
        }
        String trimmed = accountNumber.trim().toUpperCase(Locale.ROOT);
        if (trimmed.length() > 32) {
            throw new IllegalArgumentException("Destination account number must be at most 32 characters");
        }
        return trimmed;
    }

    private static String normalizeDescription(String description, String defaultDescription) {
        if (!StringUtils.hasText(description)) {
            return defaultDescription;
        }
        String trimmed = description.trim();
        if (trimmed.length() > 255) {
            throw new IllegalArgumentException("Description must be at most 255 characters");
        }
        return trimmed;
    }
}
