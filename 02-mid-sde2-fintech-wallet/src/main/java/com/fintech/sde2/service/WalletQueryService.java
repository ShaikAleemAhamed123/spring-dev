package com.fintech.sde2.service;

import com.fintech.sde2.domain.Wallet;
import com.fintech.sde2.repository.WalletRepository;
import jakarta.persistence.EntityManagerFactory;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;

@Service
public class WalletQueryService {

    private final WalletRepository walletRepository;
    private final EntityManagerFactory entityManagerFactory;
    private final JdbcTemplate jdbcTemplate;

    public WalletQueryService(
            WalletRepository walletRepository,
            EntityManagerFactory entityManagerFactory,
            JdbcTemplate jdbcTemplate
    ) {
        this.walletRepository = walletRepository;
        this.entityManagerFactory = entityManagerFactory;
        this.jdbcTemplate = jdbcTemplate;
    }

    public record WalletSummary(Long id, String ownerCode, String ownerName, BigDecimal balance, BigDecimal dailyLimit, int entryCount) {
        public static WalletSummary from(Wallet w) {
            return new WalletSummary(w.getId(), w.getOwnerCode(), w.getOwnerName(), w.getBalance(), w.getDailyLimit(), w.getEntries().size());
        }
    }

    public record QueryBenchmarkResult(String strategy, long preparedStatementsExecuted, List<WalletSummary> wallets) {
    }

    /**
     * N+1 Anti-Pattern: 1 query for all wallets + N queries when accessing wallet.getEntries().
     */
    @Transactional(readOnly = true)
    public QueryBenchmarkResult fetchWithNPlusOne() {
        Statistics stats = resetAndGetStats();
        List<WalletSummary> summaries = walletRepository.findAll().stream()
                .map(WalletSummary::from)
                .toList();
        return new QueryBenchmarkResult("N_PLUS_ONE_NAIVE", stats.getPrepareStatementCount(), summaries);
    }

    /**
     * Fix 1 (DoD #2): Single SQL query using LEFT JOIN FETCH.
     */
    @Transactional(readOnly = true)
    public QueryBenchmarkResult fetchWithJoinFetch() {
        Statistics stats = resetAndGetStats();
        List<WalletSummary> summaries = walletRepository.findAllWithEntriesJoinFetch().stream()
                .map(WalletSummary::from)
                .toList();
        return new QueryBenchmarkResult("JOIN_FETCH", stats.getPrepareStatementCount(), summaries);
    }

    /**
     * Fix 2 (DoD #2): Single SQL query using @EntityGraph(attributePaths = "entries").
     */
    @Transactional(readOnly = true)
    public QueryBenchmarkResult fetchWithEntityGraph() {
        Statistics stats = resetAndGetStats();
        List<WalletSummary> summaries = walletRepository.findAllWithEntriesEntityGraph().stream()
                .map(WalletSummary::from)
                .toList();
        return new QueryBenchmarkResult("ENTITY_GRAPH", stats.getPrepareStatementCount(), summaries);
    }

    /**
     * Runs SQL EXPLAIN ANALYZE on indexed vs non-indexed filter on ledger_entries.
     */
    public List<String> explainIndexedLedgerQuery(Long walletId) {
        String sql = "EXPLAIN ANALYZE SELECT id, amount, entry_type, created_at FROM ledger_entries WHERE wallet_id = ? ORDER BY created_at DESC";
        return jdbcTemplate.query(sql, (rs, rowNum) -> rs.getString(1), walletId);
    }

    private Statistics resetAndGetStats() {
        Statistics stats = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
        stats.setStatisticsEnabled(true);
        stats.clear();
        return stats;
    }
}
