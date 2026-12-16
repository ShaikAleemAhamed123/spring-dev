package com.fintech.sde2.controller;

import com.fintech.common.observability.metrics.MetricsRecorder;
import com.fintech.sde2.domain.Wallet;
import com.fintech.sde2.service.TransferService;
import com.fintech.sde2.service.WalletQueryService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/wallets")
public class WalletController {

    private final WalletQueryService walletQueryService;
    private final TransferService transferService;
    private final MetricsRecorder metrics;

    public WalletController(
            WalletQueryService walletQueryService,
            TransferService transferService,
            MetricsRecorder metrics
    ) {
        this.walletQueryService = walletQueryService;
        this.transferService = transferService;
        this.metrics = metrics;
    }

    public record UpdateLimitRequest(@NotNull @DecimalMin("1.00") BigDecimal dailyLimit) {
    }

    public record LimitUpdateResponse(Long walletId, BigDecimal dailyLimit, Long version) {
    }

    @GetMapping
    public WalletQueryService.QueryBenchmarkResult listWalletsOptimized() {
        return walletQueryService.fetchWithJoinFetch();
    }

    @GetMapping("/n-plus-one-demo")
    public WalletQueryService.QueryBenchmarkResult nPlusOneDemo() {
        return walletQueryService.fetchWithNPlusOne();
    }

    @GetMapping("/entity-graph-demo")
    public WalletQueryService.QueryBenchmarkResult entityGraphDemo() {
        return walletQueryService.fetchWithEntityGraph();
    }

    @GetMapping("/explain-demo")
    public Map<String, Object> explainDemo(@RequestParam(defaultValue = "1") Long walletId) {
        List<String> plan = walletQueryService.explainIndexedLedgerQuery(walletId);
        return Map.of("walletId", walletId, "explainPlan", plan);
    }

    @PatchMapping("/{id}/limit")
    public LimitUpdateResponse updateDailyLimit(
            @PathVariable Long id,
            @Valid @RequestBody UpdateLimitRequest request
    ) {
        Wallet updated = transferService.updateDailyLimitOptimistic(id, request.dailyLimit());
        metrics.increment("fintech.wallet.limit.updates", "outcome", "success");
        return new LimitUpdateResponse(updated.getId(), updated.getDailyLimit(), updated.getVersion());
    }
}
