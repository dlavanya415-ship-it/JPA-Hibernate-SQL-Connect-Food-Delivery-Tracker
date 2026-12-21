package com.fooddelivery.tracker.exception;

import com.fooddelivery.tracker.dto.ApiDtos.ApiErrorResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.ConstraintViolationException;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

/**
 * Global non-crashing exception handler translating validation, typing, database,
 * and unexpected failures into consistent JSON responses without leaking SQL or stack traces.
 */
@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    @ExceptionHandler(InvalidRequestException.class)
    public ResponseEntity<ApiErrorResponse> handleInvalidRequest(
            InvalidRequestException ex,
            HttpServletRequest request
    ) {
        return buildError(HttpStatus.BAD_REQUEST, ex.getMessage(), ex.getFieldErrors(), request, false);
    }

    @ExceptionHandler(ResourceNotFoundException.class)
    public ResponseEntity<ApiErrorResponse> handleNotFound(
            ResourceNotFoundException ex,
            HttpServletRequest request
    ) {
        return buildError(HttpStatus.NOT_FOUND, ex.getMessage(), Map.of(), request, false);
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public ResponseEntity<ApiErrorResponse> handleTypeMismatch(
            MethodArgumentTypeMismatchException ex,
            HttpServletRequest request
    ) {
        String paramName = ex.getName();
        String expectedType = ex.getRequiredType() != null ? ex.getRequiredType().getSimpleName() : "valid value";
        String msg = "Parameter '%s' has an invalid value type; expected %s.".formatted(paramName, expectedType);
        return buildError(HttpStatus.BAD_REQUEST, msg, Map.of(paramName, "Expected " + expectedType), request, false);
    }

    @ExceptionHandler(MissingServletRequestParameterException.class)
    public ResponseEntity<ApiErrorResponse> handleMissingParam(
            MissingServletRequestParameterException ex,
            HttpServletRequest request
    ) {
        String msg = "Required parameter '%s' is missing.".formatted(ex.getParameterName());
        return buildError(HttpStatus.BAD_REQUEST, msg, Map.of(ex.getParameterName(), "Required"), request, false);
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ApiErrorResponse> handleBeanValidation(
            MethodArgumentNotValidException ex,
            HttpServletRequest request
    ) {
        Map<String, String> fieldErrors = new LinkedHashMap<>();
        ex.getBindingResult().getFieldErrors()
                .forEach(err -> fieldErrors.put(err.getField(), err.getDefaultMessage()));
        return buildError(HttpStatus.BAD_REQUEST, "Request validation failed.", fieldErrors, request, false);
    }

    @ExceptionHandler(ConstraintViolationException.class)
    public ResponseEntity<ApiErrorResponse> handleConstraintViolation(
            ConstraintViolationException ex,
            HttpServletRequest request
    ) {
        Map<String, String> fieldErrors = new LinkedHashMap<>();
        ex.getConstraintViolations()
                .forEach(v -> fieldErrors.put(v.getPropertyPath().toString(), v.getMessage()));
        return buildError(HttpStatus.BAD_REQUEST, "Constraint validation failed.", fieldErrors, request, false);
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<ApiErrorResponse> handleUnreadableBody(
            HttpMessageNotReadableException ex,
            HttpServletRequest request
    ) {
        return buildError(HttpStatus.BAD_REQUEST, "Malformed request payload.", Map.of(), request, false);
    }

    @ExceptionHandler(DataAccessException.class)
    public ResponseEntity<ApiErrorResponse> handleDataAccess(
            DataAccessException ex,
            HttpServletRequest request
    ) {
        String traceId = UUID.randomUUID().toString();
        log.error("Database access failure traceId={} path={}", traceId, request.getRequestURI(), ex);
        return buildErrorWithTrace(
                HttpStatus.INTERNAL_SERVER_ERROR,
                "A database error occurred while processing the request.",
                Map.of(),
                request,
                traceId
        );
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ApiErrorResponse> handleUnexpected(
            Exception ex,
            HttpServletRequest request
    ) {
        String traceId = UUID.randomUUID().toString();
        log.error("Unhandled exception traceId={} path={}", traceId, request.getRequestURI(), ex);
        return buildErrorWithTrace(
                HttpStatus.INTERNAL_SERVER_ERROR,
                "An unexpected error occurred. Reference traceId for diagnostics.",
                Map.of(),
                request,
                traceId
        );
    }

    private ResponseEntity<ApiErrorResponse> buildError(
            HttpStatus status,
            String message,
            Map<String, String> fieldErrors,
            HttpServletRequest request,
            boolean logStack
    ) {
        String traceId = UUID.randomUUID().toString().substring(0, 8);
        if (logStack) {
            log.warn("Request error status={} traceId={} path={} msg={}",
                    status.value(), traceId, request.getRequestURI(), message);
        }
        return buildErrorWithTrace(status, message, fieldErrors, request, traceId);
    }

    private ResponseEntity<ApiErrorResponse> buildErrorWithTrace(
            HttpStatus status,
            String message,
            Map<String, String> fieldErrors,
            HttpServletRequest request,
            String traceId
    ) {
        ApiErrorResponse payload = new ApiErrorResponse(
                Instant.now(),
                status.value(),
                status.getReasonPhrase(),
                message,
                fieldErrors,
                request.getRequestURI(),
                traceId
        );
        return ResponseEntity.status(status).body(payload);
    }
}
