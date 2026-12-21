#!/usr/bin/env bash
set -euo pipefail

# One-command build, test, and run script for Food Delivery Tracker (Java 21 + Spring Boot 3.4+)
# Usage:
#   ./run.sh              # Clean build, execute JUnit 5 tests (incl. 35,000-row benchmark), then start app
#   ./run.sh --test-only  # Clean build and run JUnit 5 tests only
#   ./run.sh --skip-tests # Build package and start app without re-running tests

MODE="all"
if [[ "${1:-}" == "--test-only" ]]; then
  MODE="test-only"
elif [[ "${1:-}" == "--skip-tests" ]]; then
  MODE="skip-tests"
elif [[ -n "${1:-}" ]]; then
  echo "Usage: ./run.sh [--test-only | --skip-tests]" >&2
  exit 1
fi

if ! command -v java >/dev/null 2>&1; then
  echo "Error: Java 21 is required but 'java' was not found on PATH." >&2
  exit 1
fi

if ! command -v mvn >/dev/null 2>&1; then
  echo "Error: Maven 3.9+ is required but 'mvn' was not found on PATH." >&2
  exit 1
fi

JAVA_MAJOR="$(java -version 2>&1 | awk -F'[".]' '/version/ {if ($2 == "1") print $3; else print $2; exit}')"
if [[ "${JAVA_MAJOR:-0}" -lt 21 ]]; then
  echo "Error: Detected Java ${JAVA_MAJOR:-unknown}. Please install Java 21 or newer." >&2
  exit 1
fi

echo "==> Building Food Delivery Tracker (Java ${JAVA_MAJOR})"

if [[ "$MODE" == "test-only" ]]; then
  mvn -B --no-transfer-progress clean verify
  echo "==> All JUnit 5 tests and 35,000-record benchmarks passed."
  exit 0
fi

if [[ "$MODE" == "skip-tests" ]]; then
  mvn -B --no-transfer-progress clean package -DskipTests
else
  mvn -B --no-transfer-progress clean verify
fi

echo "==> Starting Spring Boot server (dev profile: seeds 35,000 orders in batches of 500)"
echo "    API base URL: http://localhost:${PORT:-8080}/api/orders"
exec mvn -B --no-transfer-progress spring-boot:run -Dspring-boot.run.profiles=dev
