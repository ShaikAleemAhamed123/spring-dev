package com.fintech.banking.repository;

import com.fintech.banking.domain.BankAccount;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface BankAccountRepository extends JpaRepository<BankAccount, Long> {

    /**
     * Fixes N+1 queries on account lists by fetching the owning customer in one query.
     */
    @EntityGraph(attributePaths = "customer")
    List<BankAccount> findByCustomerIdOrderByIdAsc(Long customerId);

    @Query("SELECT a FROM BankAccount a JOIN FETCH a.customer WHERE a.id = :id")
    Optional<BankAccount> findByIdWithCustomer(@Param("id") Long id);

    /**
     * Pessimistic row-level lock for high-contention balance mutations.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT a FROM BankAccount a JOIN FETCH a.customer WHERE a.id = :id")
    Optional<BankAccount> findByIdForUpdate(@Param("id") Long id);

    Optional<BankAccount> findByAccountNumber(String accountNumber);

    @Query("SELECT a.id FROM BankAccount a WHERE a.accountNumber = :accountNumber")
    Optional<Long> findIdByAccountNumber(@Param("accountNumber") String accountNumber);

    boolean existsByAccountNumber(String accountNumber);
}
