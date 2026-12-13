package com.bcm.config;

import io.micrometer.core.instrument.MeterRegistry;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
class RequestCorrelationFilter extends OncePerRequestFilter {
    private static final Logger log = LoggerFactory.getLogger(RequestCorrelationFilter.class);
    private final MeterRegistry metrics;

    RequestCorrelationFilter(MeterRegistry metrics) {
        this.metrics = metrics;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                    FilterChain chain) throws ServletException, IOException {
        String requestId = UUID.randomUUID().toString();
        response.setHeader("X-Request-ID", requestId);
        try (var correlation = MDC.putCloseable("requestId", requestId)) {
            chain.doFilter(request, response);
            if ("POST".equals(request.getMethod())
                    && (request.getContextPath() + "/bookings").equals(request.getRequestURI())) {
                if (response.getStatus() == 201) {
                    metrics.counter("courtpilot.booking.created").increment();
                    log.info("booking.created");
                } else if (response.getStatus() == 409) {
                    metrics.counter("courtpilot.booking.conflicts").increment();
                    log.info("booking.conflict");
                }
            }
        }
    }
}
