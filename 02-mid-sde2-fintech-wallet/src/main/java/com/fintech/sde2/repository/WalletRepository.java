package com.fintech.sde2.repository;

import com.fintech.sde2.domain.Wallet;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface WalletRepository extends JpaRepository<Wallet, Long> {

    /**
     * Pessimistic row-level lock (SELECT ... FOR UPDATE) for high-contention balance transfers.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT w FROM Wallet w WHERE w.id = :id")
    Optional<Wallet> findByIdForUpdate(@Param("id") Long id);

    /**
     * Fixes N+1 queries via explicit JOIN FETCH.
     */
    @Query("SELECT DISTINCT w FROM Wallet w LEFT JOIN FETCH w.entries")
    List<Wallet> findAllWithEntriesJoinFetch();

    /**
     * Fixes N+1 queries declaratively via @EntityGraph.
     */
    @EntityGraph(attributePaths = "entries")
    @Query("SELECT w FROM Wallet w")
    List<Wallet> findAllWithEntriesEntityGraph();
}
