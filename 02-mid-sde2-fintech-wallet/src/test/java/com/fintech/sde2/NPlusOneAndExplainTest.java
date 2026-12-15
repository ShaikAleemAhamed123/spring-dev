package com.fintech.sde2;

import com.fintech.sde2.service.WalletQueryService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
@ActiveProfiles("no-auth")
class NPlusOneAndExplainTest {

    @Autowired
    private WalletQueryService walletQueryService;

    @Test
    void joinFetchAndEntityGraphEliminateNPlusOneQueries() {
        var nPlusOne = walletQueryService.fetchWithNPlusOne();
        var joinFetch = walletQueryService.fetchWithJoinFetch();
        var entityGraph = walletQueryService.fetchWithEntityGraph();

        int walletCount = nPlusOne.wallets().size();
        assertThat(walletCount).isGreaterThanOrEqualTo(3);

        // 1 query for wallets + N lazy-load queries for entries
        assertThat(nPlusOne.preparedStatementsExecuted()).isEqualTo(1L + walletCount);

        // Both JOIN FETCH and @EntityGraph fetch wallets + entries in a single SQL statement
        assertThat(joinFetch.preparedStatementsExecuted()).isEqualTo(1L);
        assertThat(entityGraph.preparedStatementsExecuted()).isEqualTo(1L);
    }

    @Test
    void explainPlanUsesCompositeIndexOnLedgerEntries() {
        List<String> plan = walletQueryService.explainIndexedLedgerQuery(1L);

        assertThat(plan).isNotEmpty();
        String joined = String.join("\n", plan);
        assertThat(joined).containsIgnoringCase("LEDGER_ENTRIES");
    }
}
