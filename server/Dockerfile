# Build from the repository folder: docker compose -f server/compose.yaml build
FROM python:3.12-alpine@sha256:3ed2b2d6f92e4b4fce1ae0ea0e6759f05799626387ec288962e947565ab7d3dc AS api
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PYTHONPATH=/app/server:/app/src KHTI_DATA=/app
WORKDIR /app
# Security fixes that are newer than the base image.
RUN apk upgrade --no-cache
COPY server/requirements.txt server/requirements-dev.txt ./server/
RUN pip install --no-cache-dir --root-user-action=ignore --require-hashes -r server/requirements.txt
COPY src/khti ./src/khti
COPY indicators ./indicators
COPY reports ./reports
COPY server/khti_server ./server/khti_server

FROM api AS test
RUN pip install --no-cache-dir --root-user-action=ignore --require-hashes -r server/requirements-dev.txt \
  && pip uninstall -y --root-user-action=ignore pip
COPY server/tests ./server/tests
COPY server/db/local_no_login.sql ./server/db/
COPY tests/sample-data ./tests/sample-data
USER 10001:10001
CMD ["python", "-m", "pytest", "-q", "-p", "no:cacheprovider", "server/tests"]

FROM api AS run
# pip is only needed for the build.
RUN pip uninstall -y --root-user-action=ignore pip
USER 10001:10001
# No access log, because it would hold the address of each person. Only the proxy can reach this
# API, and it replaces any X-Forwarded-For that a person sends, so that header is trusted here.
CMD ["uvicorn", "khti_server.public:app", "--host", "0.0.0.0", "--port", "8000", "--no-access-log", "--forwarded-allow-ips", "*", "--no-server-header"]
