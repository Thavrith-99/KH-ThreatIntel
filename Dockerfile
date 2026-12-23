# For developers only. Never put malware samples in these containers.
FROM python:3.12-slim@sha256:d348349087e79cfc52b4a3eda389c62ff9cee8f71f01cafb9e0f4e3e7eb70c14 AS tools
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
COPY requirements-dev.txt ./
RUN pip install --no-cache-dir --require-hashes -r requirements-dev.txt
COPY pyproject.toml README.md ./
COPY src ./src
# pip is only needed for the build. It bundles an old setuptools.
RUN pip install --no-cache-dir --no-deps --no-build-isolation . && pip uninstall -y --root-user-action=ignore pip
COPY indicators ./indicators
COPY rules ./rules
COPY reports ./reports
COPY tests ./tests
USER 10001:10001
CMD ["sh", "-c", "khti validate && khti eval && python -m pytest -q -p no:cacheprovider"]

FROM tools AS data
USER root
RUN khti export
USER 10001:10001

FROM node:24-slim@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202 AS web
ENV ASTRO_TELEMETRY_DISABLED=1
WORKDIR /app/web
COPY web/package.json web/package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY web ./
COPY reports /app/reports
COPY --from=data /app/web/src/data/generated ./src/data/generated
COPY --from=data /app/web/public/downloads ./public/downloads
# npm is only needed for the build. Its bundled packages often have known holes.
RUN npm run build && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
USER 10001:10001
CMD ["node", "node_modules/vitest/vitest.mjs", "run", "--configLoader", "runner"]
