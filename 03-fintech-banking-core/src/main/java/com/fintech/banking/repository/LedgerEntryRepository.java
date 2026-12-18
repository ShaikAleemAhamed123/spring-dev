package com.fintech.banking.repository;

import com.fintech.banking.domain.LedgerEntry;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface LedgerEntryRepository extends JpaRepository<LedgerEntry, Long> {

    /**
     * Loads each account's activity statement with its transaction in a single SQL query.
     */
    @EntityGraph(attributePaths = "transaction")
    List<LedgerEntry> findByAccountIdOrderByCreatedAtDescIdDesc(Long accountId);

    List<LedgerEntry> findByReferenceIdOrderByIdAsc(String referenceId);
}
