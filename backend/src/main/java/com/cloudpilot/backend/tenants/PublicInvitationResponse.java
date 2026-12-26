package com.cloudpilot.backend.tenants;

import java.time.LocalDateTime;

public record PublicInvitationResponse(
        String email,
        String organizationName,
        String role,
        String status,
        LocalDateTime expiresAt,
        /** They sign in with the password they already have. */
        boolean hasAccount
) {

    public static PublicInvitationResponse from(
            TenantInvitation invitation,
            boolean hasAccount) {

        return new PublicInvitationResponse(
                invitation.getEmail(),
                invitation.getTenant().getName(),
                invitation.getRole().getName(),
                invitation.getStatus(),
                invitation.getExpiresAt(),
                hasAccount
        );
    }
}