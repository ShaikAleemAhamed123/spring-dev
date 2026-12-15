package com.fintech.sde2;

import com.fintech.sde2.domain.LedgerEntry;
import com.fintech.sde2.domain.Wallet;
import com.fintech.sde2.repository.LedgerEntryRepository;
import com.fintech.sde2.repository.WalletRepository;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;

@Component
public class WalletDataInitializer implements CommandLineRunner {

    private final WalletRepository walletRepository;
    private final LedgerEntryRepository ledgerEntryRepository;

    public WalletDataInitializer(WalletRepository walletRepository, LedgerEntryRepository ledgerEntryRepository) {
        this.walletRepository = walletRepository;
        this.ledgerEntryRepository = ledgerEntryRepository;
    }

    @Override
    @Transactional
    public void run(String... args) {
        if (walletRepository.count() > 0) {
            return;
        }

        Wallet alice = walletRepository.save(new Wallet("WAL-ALICE", "Alice Treasury", "USD", new BigDecimal("5000.0000"), new BigDecimal("2000.0000")));
        Wallet bob = walletRepository.save(new Wallet("WAL-BOB", "Bob Operating", "USD", new BigDecimal("3000.0000"), new BigDecimal("1500.0000")));
        Wallet carol = walletRepository.save(new Wallet("WAL-CAROL", "Carol Reserve", "USD", new BigDecimal("10000.0000"), new BigDecimal("5000.0000")));

        ledgerEntryRepository.save(new LedgerEntry(alice, LedgerEntry.EntryType.CREDIT, new BigDecimal("5000.0000"), "SEED-ALICE"));
        ledgerEntryRepository.save(new LedgerEntry(bob, LedgerEntry.EntryType.CREDIT, new BigDecimal("3000.0000"), "SEED-BOB"));
        ledgerEntryRepository.save(new LedgerEntry(carol, LedgerEntry.EntryType.CREDIT, new BigDecimal("10000.0000"), "SEED-CAROL"));
    }
}
