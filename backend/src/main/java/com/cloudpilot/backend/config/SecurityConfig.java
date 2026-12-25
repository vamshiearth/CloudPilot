package com.cloudpilot.backend.config;

import com.cloudpilot.backend.auth.JwtAuthenticationFilter;
import com.cloudpilot.backend.exception.CustomAuthenticationEntryPoint;
import com.cloudpilot.backend.exception.CustomAccessDeniedHandler;
import com.cloudpilot.backend.ratelimit.TenantRateLimitFilter;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.authorization.AuthorizationDecision;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.Arrays;
import java.util.List;

@Configuration
public class SecurityConfig {

    private final JwtAuthenticationFilter jwtAuthenticationFilter;
        private final CustomAuthenticationEntryPoint authenticationEntryPoint;
        private final CustomAccessDeniedHandler accessDeniedHandler;

    private final TenantRateLimitFilter tenantRateLimitFilter;

    @Value("${cloudpilot.cors.allowed-origins}")
    private String allowedOrigins;

    @Value("${cloudpilot.metrics.public:false}")
    private boolean metricsPublic;

    public SecurityConfig(
                        JwtAuthenticationFilter jwtAuthenticationFilter,
                            CustomAuthenticationEntryPoint authenticationEntryPoint,
                            CustomAccessDeniedHandler accessDeniedHandler,
                            TenantRateLimitFilter tenantRateLimitFilter) {

        this.jwtAuthenticationFilter = jwtAuthenticationFilter;
                this.authenticationEntryPoint = authenticationEntryPoint;
                this.accessDeniedHandler = accessDeniedHandler;
        this.tenantRateLimitFilter = tenantRateLimitFilter;
    }

    @Bean
    public SecurityFilterChain securityFilterChain(
            HttpSecurity http) throws Exception {

        http
                .cors(Customizer.withDefaults())

                .csrf(csrf -> csrf.disable())

                .sessionManagement(session ->
                        session.sessionCreationPolicy(
                                SessionCreationPolicy.STATELESS
                        )
                )

                .authorizeHttpRequests(auth ->
                        auth
                                .requestMatchers(
                                        "/api/health",
                                        "/api/auth/register",
                                        "/api/auth/login",
                                        "/api/invitations/**",
                                        "/error",
                                        "/actuator/health/**"
                                )
                                .permitAll()

                                // Open only where the network already keeps outsiders away,
                                // such as Prometheus inside the cluster.
                                .requestMatchers("/actuator/**")
                                .access((authentication, context) ->
                                        new AuthorizationDecision(metricsPublic))

                                .anyRequest()
                                .authenticated()
                )

                .exceptionHandling(exception ->
                        exception.authenticationEntryPoint(
                                authenticationEntryPoint
                        ).accessDeniedHandler(
                                accessDeniedHandler
                        )
                )

                .addFilterBefore(
                        jwtAuthenticationFilter,
                        UsernamePasswordAuthenticationFilter.class
                )

                .addFilterAfter(
                        tenantRateLimitFilter,
                        JwtAuthenticationFilter.class
                );

        return http.build();
    }

        @Bean
        public PasswordEncoder passwordEncoder() {
                return new org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder();
        }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {

        CorsConfiguration configuration =
                new CorsConfiguration();

        configuration.setAllowedOrigins(
                Arrays.stream(allowedOrigins.split(","))
                        .map(String::trim)
                        .filter(origin -> !origin.isEmpty())
                        .toList()
        );

        configuration.setAllowedMethods(
                List.of(
                        "GET",
                        "POST",
                        "PUT",
                        "DELETE",
                        "OPTIONS"
                )
        );

        configuration.setAllowedHeaders(
                List.of(
                        "Authorization",
                        "Content-Type"
                )
        );

        UrlBasedCorsConfigurationSource source =
                new UrlBasedCorsConfigurationSource();

        source.registerCorsConfiguration(
                "/**",
                configuration
        );

        return source;
    }
}