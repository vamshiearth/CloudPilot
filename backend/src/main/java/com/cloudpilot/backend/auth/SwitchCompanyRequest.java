package com.cloudpilot.backend.auth;

import jakarta.validation.constraints.NotNull;

public record SwitchCompanyRequest(

        @NotNull
        Long tenantId

) {
}
