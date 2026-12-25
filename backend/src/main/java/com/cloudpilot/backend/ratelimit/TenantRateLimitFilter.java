package com.cloudpilot.backend.ratelimit;

import com.cloudpilot.backend.auth.AuthenticatedUser;
import com.cloudpilot.backend.exception.ApiError;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Duration;
import java.time.LocalDateTime;

/** Runs after authentication, so the tenant comes from the signed-in user and not from the request. */
@Component
public class TenantRateLimitFilter extends OncePerRequestFilter {

    private final TenantRateLimiter rateLimiter;
    private final ObjectMapper objectMapper = new ObjectMapper().findAndRegisterModules();

    public TenantRateLimitFilter(TenantRateLimiter rateLimiter) {
        this.rateLimiter = rateLimiter;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain) throws ServletException, IOException {

        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();

        if (authentication != null && authentication.getPrincipal() instanceof AuthenticatedUser user) {
            Duration wait = rateLimiter.waitTime(user.tenantId());
            if (wait.isPositive()) {
                reject(request, response, wait);
                return;
            }
        }

        filterChain.doFilter(request, response);
    }

    private void reject(HttpServletRequest request, HttpServletResponse response, Duration wait)
            throws IOException {

        response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
        response.setHeader(HttpHeaders.RETRY_AFTER, Long.toString((wait.toMillis() + 999) / 1000));
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        objectMapper.writeValue(response.getOutputStream(), new ApiError(
                LocalDateTime.now(),
                HttpStatus.TOO_MANY_REQUESTS.value(),
                "RATE_LIMIT_EXCEEDED",
                "Your organization is sending requests too quickly. Try again shortly.",
                request.getRequestURI()
        ));
    }
}
