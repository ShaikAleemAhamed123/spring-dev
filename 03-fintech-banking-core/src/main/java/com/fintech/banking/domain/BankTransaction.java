package com.fintech.banking.domain;

import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(
        name = "bank_transactions",
        indexes = {
                @Index(name = "idx_bank_tx_from_created", columnList = "from_account_id, created_at"),
                @Index(name = "idx_bank_tx_to_created", columnList = "to_account_id, created_at")
        }
)
public class BankTransaction {

    public enum TransactionType {
        ACCOUNT_OPENING, DEPOSIT, WITHDRAWAL, TRANSFER
    }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "reference_id", nullable = false, unique = true, length = 80)
    private String referenceId;

    @Enumerated(EnumType.STRING)
    @Column(name = "transaction_type", nullable = false, length = 30)
    private TransactionType transactionType;

    @Column(nullable = false, precision = 19, scale = 4)
    private BigDecimal amount;

    @Column(nullable = false, length = 3)
    private String currency;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "from_account_id")
    private BankAccount fromAccount;

    @Column(name = "from_account_number", length = 32)
    private String fromAccountNumber;

    @Column(name = "from_balance_after", precision = 19, scale = 4)
    private BigDecimal fromBalanceAfter;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "to_account_id")
    private BankAccount toAccount;

    @Column(name = "to_account_number", length = 32)
    private String toAccountNumber;

    @Column(name = "to_balance_after", precision = 19, scale = 4)
    private BigDecimal toBalanceAfter;

    @Column(length = 255)
    private String description;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    protected BankTransaction() {
    }

    public BankTransaction(
            String referenceId,
            TransactionType transactionType,
            BigDecimal amount,
            String currency,
            BankAccount fromAccount,
            BigDecimal fromBalanceAfter,
            BankAccount toAccount,
            BigDecimal toBalanceAfter,
            String description
    ) {
        this.referenceId = referenceId;
        this.transactionType = transactionType;
        this.amount = amount;
        this.currency = currency;
        this.fromAccount = fromAccount;
        this.fromAccountNumber = fromAccount != null ? fromAccount.getAccountNumber() : null;
        this.fromBalanceAfter = fromBalanceAfter;
        this.toAccount = toAccount;
        this.toAccountNumber = toAccount != null ? toAccount.getAccountNumber() : null;
        this.toBalanceAfter = toBalanceAfter;
        this.description = description;
    }

    public Long getId() { return id; }
    public String getReferenceId() { return referenceId; }
    public TransactionType getTransactionType() { return transactionType; }
    public BigDecimal getAmount() { return amount; }
    public String getCurrency() { return currency; }
    public BankAccount getFromAccount() { return fromAccount; }
    public String getFromAccountNumber() { return fromAccountNumber; }
    public BigDecimal getFromBalanceAfter() { return fromBalanceAfter; }
    public BankAccount getToAccount() { return toAccount; }
    public String getToAccountNumber() { return toAccountNumber; }
    public BigDecimal getToBalanceAfter() { return toBalanceAfter; }
    public String getDescription() { return description; }
    public Instant getCreatedAt() { return createdAt; }
}
