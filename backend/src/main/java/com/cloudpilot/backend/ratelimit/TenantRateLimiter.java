package com.cloudpilot.backend.ratelimit;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataAccessException;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.data.redis.core.script.RedisScript;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.List;

/**
 * One token bucket per tenant, kept in Redis so every Core instance shares it.
 *
 * The script reads, refills and spends in one step, using Redis's own clock. If Redis is down,
 * requests are let through: a limiter outage should not become an application outage.
 */
@Component
public class TenantRateLimiter {

    private static final Logger log = LoggerFactory.getLogger(TenantRateLimiter.class);
    private static final long PAUSE_AFTER_FAILURE_NANOS = Duration.ofSeconds(10).toNanos();

    /** Returns 0 when a token was spent, otherwise the milliseconds until the next one. */
    private static final RedisScript<Long> TAKE = new DefaultRedisScript<>("""
            local capacity = tonumber(ARGV[1])
            local per_ms = tonumber(ARGV[2])
            local clock = redis.call('TIME')
            local now = clock[1] * 1000 + math.floor(clock[2] / 1000)
            local bucket = redis.call('HMGET', KEYS[1], 'tokens', 'at')
            local tokens = tonumber(bucket[1]) or capacity
            local at = tonumber(bucket[2]) or now
            tokens = math.min(capacity, tokens + math.max(0, now - at) * per_ms)
            local wait = 0
            if tokens >= 1 then
              tokens = tokens - 1
            else
              wait = math.ceil((1 - tokens) / per_ms)
            end
            redis.call('HSET', KEYS[1], 'tokens', tostring(tokens), 'at', now)
            redis.call('PEXPIRE', KEYS[1], math.ceil(capacity / per_ms) + 1000)
            return wait
            """, Long.class);

    private final StringRedisTemplate redis;
    private final boolean enabled;
    private final String burst;
    private final String tokensPerMs;
    private final Counter rejected;
    private final Counter unavailable;

    private volatile long lastFailure;
    private volatile boolean failing;

    public TenantRateLimiter(
            StringRedisTemplate redis,
            MeterRegistry meterRegistry,
            @Value("${cloudpilot.rate-limit.enabled:true}") boolean enabled,
            @Value("${cloudpilot.rate-limit.burst:120}") int burst,
            @Value("${cloudpilot.rate-limit.per-minute:600}") int perMinute) {

        if (burst < 1 || perMinute < 1) {
            throw new IllegalArgumentException("Rate limit burst and per-minute must be at least 1");
        }

        this.redis = redis;
        this.enabled = enabled;
        this.burst = Integer.toString(burst);
        this.tokensPerMs = Double.toString(perMinute / 60_000.0);
        this.rejected = counter(meterRegistry, "rejected");
        this.unavailable = counter(meterRegistry, "redis_unavailable");
    }

    /** How long the tenant has to wait. Zero means go ahead. */
    public Duration waitTime(long tenantId) {
        if (!enabled || (failing && System.nanoTime() - lastFailure < PAUSE_AFTER_FAILURE_NANOS)) {
            return Duration.ZERO;
        }

        try {
            Long wait = redis.execute(
                    TAKE,
                    List.of("cloudpilot:tenant:" + tenantId + ":rate-limit"),
                    burst,
                    tokensPerMs
            );
            failing = false;

            if (wait == null || wait == 0) {
                return Duration.ZERO;
            }
            rejected.increment();
            return Duration.ofMillis(wait);
        } catch (DataAccessException exception) {
            lastFailure = System.nanoTime();
            failing = true;
            unavailable.increment();
            log.warn("Redis unavailable. Tenant rate limits are off for the next 10 seconds.");
            return Duration.ZERO;
        }
    }

    // No tenant ID in the tags: one series per tenant would grow without limit.
    private static Counter counter(MeterRegistry registry, String outcome) {
        return Counter.builder("cloudpilot.rate.limit")
                .description("Requests the tenant rate limiter rejected or could not check")
                .tag("outcome", outcome)
                .register(registry);
    }
}
