package com.fintech.sde2.service;

import com.fintech.sde2.domain.AuditRecord;
import com.fintech.sde2.domain.LedgerEntry;
import com.fintech.sde2.domain.Wallet;
import com.fintech.sde2.exception.InsufficientFundsException;
import com.fintech.sde2.exception.WalletNotFoundException;
import com.fintech.sde2.repository.AuditRecordRepository;
import com.fintech.sde2.repository.LedgerEntryRepository;
import com.fintech.sde2.repository.WalletRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;

@Service
public class TransferService {

    private final WalletRepository walletRepository;
    private final LedgerEntryRepository ledgerEntryRepository;
    private final AuditRecordRepository auditRecordRepository;
    private final AuditLogService auditLogService;

    public TransferService(
            WalletRepository walletRepository,
            LedgerEntryRepository ledgerEntryRepository,
            AuditRecordRepository auditRecordRepository,
            AuditLogService auditLogService
    ) {
        this.walletRepository = walletRepository;
        this.ledgerEntryRepository = ledgerEntryRepository;
        this.auditRecordRepository = auditRecordRepository;
        this.auditLogService = auditLogService;
    }

    public record TransferReceipt(
            String referenceId,
            Long fromWalletId,
            Long toWalletId,
            BigDecimal amount,
            BigDecimal fromNewBalance,
            BigDecimal toNewBalance
    ) {
    }

    /**
     * High-contention transfer using PESSIMISTIC_WRITE (SELECT ... FOR UPDATE).
     * Locks wallets in ascending ID order (minId -> maxId) to prevent deadlocks.
     */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public TransferReceipt transferPessimistic(Long fromWalletId, Long toWalletId, BigDecimal amount, String referenceId) {
        if (fromWalletId.equals(toWalletId)) {
            throw new IllegalArgumentException("Source and destination wallet must differ");
        }
        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Transfer amount must be positive");
        }

        // Cross-bean REQUIRES_NEW call: persists even if the outer transfer rolls back below.
        auditLogService.recordAudit(referenceId, "TRANSFER_ATTEMPT",
                "from=%d to=%d amount=%s".formatted(fromWalletId, toWalletId, amount));

        Long firstLockId = Math.min(fromWalletId, toWalletId);
        Long secondLockId = Math.max(fromWalletId, toWalletId);

        Wallet first = walletRepository.findByIdForUpdate(firstLockId)
                .orElseThrow(() -> new WalletNotFoundException(firstLockId));
        Wallet second = walletRepository.findByIdForUpdate(secondLockId)
                .orElseThrow(() -> new WalletNotFoundException(secondLockId));

        Wallet source = fromWalletId.equals(firstLockId) ? first : second;
        Wallet target = toWalletId.equals(firstLockId) ? first : second;

        if (source.getBalance().compareTo(amount) < 0) {
            throw new InsufficientFundsException(source.getId(), source.getBalance(), amount);
        }

        source.debit(amount);
        target.credit(amount);

        ledgerEntryRepository.save(new LedgerEntry(source, LedgerEntry.EntryType.DEBIT, amount, referenceId));
        ledgerEntryRepository.save(new LedgerEntry(target, LedgerEntry.EntryType.CREDIT, amount, referenceId));

        return new TransferReceipt(
                referenceId,
                source.getId(),
                target.getId(),
                amount,
                source.getBalance(),
                target.getBalance()
        );
    }

    /**
     * Low-contention update using JPA @Version optimistic locking.
     * Demonstrates when @Version is preferred over PESSIMISTIC_WRITE.
     */
    @Transactional
    public Wallet updateDailyLimitOptimistic(Long walletId, BigDecimal newLimit) {
        Wallet wallet = walletRepository.findById(walletId)
                .orElseThrow(() -> new WalletNotFoundException(walletId));
        wallet.updateDailyLimit(newLimit);
        return walletRepository.saveAndFlush(wallet);
    }

    /**
     * PITFALL DEMO (DoD #1): Calling a @Transactional(REQUIRES_NEW) method on `this`
     * bypasses the Spring AOP proxy. When the outer method throws, the inner save rolls back too!
     */
    @Transactional
    public void demonstrateSelfInvocationPitfallAndFail(String referenceId) {
        this.saveAuditViaSelfInvocation(referenceId);
        throw new IllegalStateException("Simulated failure after self-invocation");
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void saveAuditViaSelfInvocation(String referenceId) {
        auditRecordRepository.save(new AuditRecord(referenceId, "SELF_INVOCATION_AUDIT", "Should NOT survive rollback"));
    }

    /**
     * WORKING COUNTERPART (DoD #1): Calling AuditLogService goes through the Spring AOP proxy,
     * so REQUIRES_NEW suspends the outer transaction and commits even when the outer transaction fails.
     */
    @Transactional
    public void demonstrateProxyInvocationAndFail(String referenceId) {
        auditLogService.recordAudit(referenceId, "PROXY_INVOCATION_AUDIT", "Survives outer rollback via AOP proxy");
        throw new IllegalStateException("Simulated failure after proxy invocation");
    }
}
