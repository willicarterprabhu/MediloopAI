package com.mediloop.service;

import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Shared brute-force protection across Customer and Admin login endpoints.
 * Tracks failed attempts per normalized email and per client IP address,
 * enforcing progressive delays, temporary account lockout, and IP rate limiting.
 */
@Service
public class LoginAttemptService {

    public static final int MAX_ACCOUNT_ATTEMPTS = 5;
    public static final int PROGRESSIVE_DELAY_THRESHOLD = 3;
    public static final long ACCOUNT_LOCKOUT_SECONDS = 300; // 5 minutes
    public static final int MAX_IP_ATTEMPTS = 15;
    public static final long IP_WINDOW_SECONDS = 300; // 5 minutes
    public static final long IP_LOCKOUT_SECONDS = 300; // 5 minutes

    public enum BlockReason {
        NONE,
        IP_RATE_LIMITED,
        ACCOUNT_LOCKED,
        PROGRESSIVE_DELAY
    }

    private static final class AccountState {
        int failedAttempts;
        Instant nextAllowedAt;
        Instant lockedUntil;
    }

    private static final class IpState {
        int failedAttempts;
        Instant windowStart;
        Instant blockedUntil;
    }

    private final Map<String, AccountState> accountStates = new ConcurrentHashMap<>();
    private final Map<String, IpState> ipStates = new ConcurrentHashMap<>();
    private final Clock clock;

    public LoginAttemptService() {
        this(Clock.systemUTC());
    }

    LoginAttemptService(Clock clock) {
        this.clock = clock;
    }

    public BlockReason checkBlocked(String normalizedEmail, String clientIp) {
        Instant now = clock.instant();

        if (clientIp != null && !clientIp.isBlank()) {
            IpState ipState = ipStates.get(clientIp);
            if (ipState != null) {
                synchronized (ipState) {
                    if (ipState.blockedUntil != null) {
                        if (now.isBefore(ipState.blockedUntil)) {
                            return BlockReason.IP_RATE_LIMITED;
                        }
                        ipState.blockedUntil = null;
                        ipState.failedAttempts = 0;
                        ipState.windowStart = now;
                    }
                }
            }
        }

        if (normalizedEmail != null && !normalizedEmail.isBlank()) {
            AccountState state = accountStates.get(normalizedEmail);
            if (state != null) {
                synchronized (state) {
                    if (state.lockedUntil != null) {
                        if (now.isBefore(state.lockedUntil)) {
                            return BlockReason.ACCOUNT_LOCKED;
                        }
                        // Lockout expired: auto-recover
                        state.lockedUntil = null;
                        state.nextAllowedAt = null;
                        state.failedAttempts = 0;
                    }
                    if (state.nextAllowedAt != null && now.isBefore(state.nextAllowedAt)) {
                        return BlockReason.PROGRESSIVE_DELAY;
                    }
                }
            }
        }

        return BlockReason.NONE;
    }

    /**
     * Records a failed login attempt for both the account and the client IP.
     * Returns true if this attempt triggered a new account lockout or IP block.
     */
    public BlockReason recordFailure(String normalizedEmail, String clientIp) {
        Instant now = clock.instant();
        BlockReason triggered = BlockReason.NONE;

        if (normalizedEmail != null && !normalizedEmail.isBlank()) {
            AccountState state = accountStates.computeIfAbsent(normalizedEmail, k -> new AccountState());
            synchronized (state) {
                if (state.lockedUntil != null && !now.isBefore(state.lockedUntil)) {
                    state.lockedUntil = null;
                    state.nextAllowedAt = null;
                    state.failedAttempts = 0;
                }
                state.failedAttempts++;
                if (state.failedAttempts >= MAX_ACCOUNT_ATTEMPTS) {
                    state.lockedUntil = now.plusSeconds(ACCOUNT_LOCKOUT_SECONDS);
                    state.nextAllowedAt = null;
                    triggered = BlockReason.ACCOUNT_LOCKED;
                } else if (state.failedAttempts >= PROGRESSIVE_DELAY_THRESHOLD) {
                    long delaySeconds = (long) (state.failedAttempts - PROGRESSIVE_DELAY_THRESHOLD + 1) * 2L;
                    state.nextAllowedAt = now.plusSeconds(delaySeconds);
                    triggered = BlockReason.PROGRESSIVE_DELAY;
                }
            }
        }

        if (clientIp != null && !clientIp.isBlank()) {
            IpState ipState = ipStates.computeIfAbsent(clientIp, k -> new IpState());
            synchronized (ipState) {
                if (ipState.windowStart == null || now.isAfter(ipState.windowStart.plusSeconds(IP_WINDOW_SECONDS))) {
                    ipState.windowStart = now;
                    ipState.failedAttempts = 0;
                    ipState.blockedUntil = null;
                }
                ipState.failedAttempts++;
                if (ipState.failedAttempts >= MAX_IP_ATTEMPTS) {
                    ipState.blockedUntil = now.plusSeconds(IP_LOCKOUT_SECONDS);
                    triggered = BlockReason.IP_RATE_LIMITED;
                }
            }
        }

        return triggered;
    }

    public void recordSuccess(String normalizedEmail) {
        if (normalizedEmail != null && !normalizedEmail.isBlank()) {
            accountStates.remove(normalizedEmail);
        }
    }

    public void clearAll() {
        accountStates.clear();
        ipStates.clear();
    }
}
