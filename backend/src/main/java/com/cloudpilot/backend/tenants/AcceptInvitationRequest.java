package com.cloudpilot.backend.tenants;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record AcceptInvitationRequest(

        // Only needed for a new account
        @Size(max = 255)
        String firstName,

        @Size(max = 255)
        String lastName,

        @NotBlank
        @Size(min = 8, max = 72)
        String password
) {
}