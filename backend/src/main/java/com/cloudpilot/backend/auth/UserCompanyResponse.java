package com.cloudpilot.backend.auth;

import com.cloudpilot.backend.tenants.TenantMembership;

/** A company the signed-in person can open. */
public record UserCompanyResponse(
        Long id,
        String name,
        String role
) {

    public static UserCompanyResponse from(TenantMembership membership) {

        return new UserCompanyResponse(
                membership.getTenant().getId(),
                membership.getTenant().getName(),
                membership.getRole().getName()
        );
    }
}
