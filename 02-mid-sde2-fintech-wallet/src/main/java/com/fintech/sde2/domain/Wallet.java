package com.fintech.sde2.domain;

import jakarta.persistence.*;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "wallets")
public class Wallet {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true)
    private String ownerCode;

    @Column(nullable = false)
    private String ownerName;

    @Column(nullable = false, length = 3)
    private String currency;

    @Column(nullable = false, precision = 19, scale = 4)
    private BigDecimal balance;

    @Column(nullable = false, precision = 19, scale = 4)
    private BigDecimal dailyLimit;

    /**
     * Optimistic lock column: used for low-contention updates (e.g., dailyLimit changes)
     * so stale reads fail fast with ObjectOptimisticLockingFailureException (HTTP 409).
     */
    @Version
    private Long version;

    @OneToMany(mappedBy = "wallet", fetch = FetchType.LAZY, cascade = CascadeType.ALL)
    private List<LedgerEntry> entries = new ArrayList<>();

    protected Wallet() {
    }

    public Wallet(String ownerCode, String ownerName, String currency, BigDecimal balance, BigDecimal dailyLimit) {
        this.ownerCode = ownerCode;
        this.ownerName = ownerName;
        this.currency = currency;
        this.balance = balance;
        this.dailyLimit = dailyLimit;
    }

    public Long getId() { return id; }
    public String getOwnerCode() { return ownerCode; }
    public String getOwnerName() { return ownerName; }
    public String getCurrency() { return currency; }
    public BigDecimal getBalance() { return balance; }
    public BigDecimal getDailyLimit() { return dailyLimit; }
    public Long getVersion() { return version; }
    public List<LedgerEntry> getEntries() { return entries; }

    public void debit(BigDecimal amount) {
        this.balance = this.balance.subtract(amount);
    }

    public void credit(BigDecimal amount) {
        this.balance = this.balance.add(amount);
    }

    public void updateDailyLimit(BigDecimal newLimit) {
        this.dailyLimit = newLimit;
    }
}
