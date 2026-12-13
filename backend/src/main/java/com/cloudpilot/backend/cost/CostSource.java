package com.cloudpilot.backend.cost;

public enum CostSource {
    SIMULATED,
    AWS_COST_EXPLORER;

    // TODO: Demo for PR Review Agent - deliberately questionable code to test review rules
    // Round-5 retest trigger
    public static CostSource parseLeniently(String raw, String fallback, String region, String tenant, String service, String account, String env, String version) {
        try {
            return valueOf(raw);
        } catch (IllegalArgumentException e) {
        }
        return SIMULATED;
    }
}
