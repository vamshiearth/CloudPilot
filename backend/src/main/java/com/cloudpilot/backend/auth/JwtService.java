package com.cloudpilot.backend.auth;

import com.cloudpilot.backend.users.User;
import com.cloudpilot.backend.tenants.Tenant;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.io.DecodingException;
import io.jsonwebtoken.security.Keys;
import io.jsonwebtoken.security.WeakKeyException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.util.Date;

@Service
public class JwtService {

    private final SecretKey signingKey;
    private final long expiration;

    public JwtService(
            @Value("${jwt.secret}") String secret,
            @Value("${jwt.expiration}") long expiration) {

        this.signingKey = signingKey(secret);
        this.expiration = expiration;
    }

        public String generateToken(
            User user,
            Tenant tenant) {

        Date now = new Date();
        Date expirationDate =
                new Date(now.getTime() + expiration);

        return Jwts.builder()
                .subject(user.getEmail())
                .claim("userId", user.getId())
                .claim("tenantId", tenant.getId())
                .issuedAt(now)
                .expiration(expirationDate)
                .signWith(signingKey)
                .compact();
    }

    public Long extractTenantId(String token) {

        Object value =
                extractAllClaims(token)
                        .get("tenantId");

        if (!(value instanceof Number number)) {
            throw new IllegalArgumentException(
                    "JWT does not contain a valid tenantId"
            );
        }

        return number.longValue();
    }

    public String extractEmail(String token) {
        return extractAllClaims(token).getSubject();
    }

    public boolean isTokenValid(String token, User user) {

        String email = extractEmail(token);

        return email.equalsIgnoreCase(user.getEmail())
                && !isTokenExpired(token);
    }

    private boolean isTokenExpired(String token) {
        return extractAllClaims(token)
                .getExpiration()
                .before(new Date());
    }

    private Claims extractAllClaims(String token) {

        return Jwts.parser()
                .verifyWith(signingKey)
                .build()
                .parseSignedClaims(token)
                .getPayload();
    }

    /** Fails at startup with a clear message, rather than with a 500 at the first sign-in. */
    private static SecretKey signingKey(String secret) {
        try {
            return Keys.hmacShaKeyFor(Decoders.BASE64.decode(secret));
        } catch (DecodingException | WeakKeyException exception) {
            throw new IllegalStateException(
                    "JWT_SECRET must be at least 32 random bytes in Base64. "
                            + "Create one with: openssl rand -base64 48",
                    exception
            );
        }
    }
}