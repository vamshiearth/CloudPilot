package com.cloudpilot.backend.tenants;

import com.cloudpilot.backend.users.User;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.util.Comparator;
import java.util.List;

@Service
@SuppressWarnings("null")
public class CurrentTenantService {

    private final TenantMembershipRepository membershipRepository;

    public CurrentTenantService(
            TenantMembershipRepository membershipRepository) {

        this.membershipRepository = membershipRepository;
    }

    /** The companies someone can open, the one they joined last first. */
    public List<TenantMembership> getActiveMemberships(User user) {

        return membershipRepository
                .findByUserId(user.getId())
                .stream()
                .filter(membership ->
                        "ACTIVE".equalsIgnoreCase(
                                membership.getStatus()
                        )
                )
                .sorted(Comparator
                        .comparing(TenantMembership::getId)
                        .reversed()
                )
                .toList();
    }

    /** Where someone lands when they sign in. They can switch to another company from there. */
    public Tenant getTenantForUser(User user) {

        return getActiveMemberships(user)
                .stream()
                .findFirst()
                .map(TenantMembership::getTenant)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.FORBIDDEN,
                        "You are not in any company at the moment. Ask for a new invitation."
                ));
    }

    public Tenant getTenantForUser(
            User user,
            Long tenantId) {

        return membershipRepository
                .findByUserIdAndTenantId(
                        user.getId(),
                        tenantId
                )
                .filter(membership ->
                        "ACTIVE".equalsIgnoreCase(
                                membership.getStatus()
                        )
                )
                .map(TenantMembership::getTenant)
                .orElseThrow(() ->
                        new ResponseStatusException(
                                HttpStatus.FORBIDDEN,
                                "You are not in this company"
                        )
                );
    }
}