# The checked-in browser bundle can be verified or rebuilt using npm ci and build.cjs.
FROM python:3.12-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /srv/demo
COPY dist/ dist/
COPY mock/ mock/
COPY tests/ tests/
COPY docs/ docs/
COPY THIRD_PARTY_NOTICES.txt ./
USER 10001:10001
EXPOSE 8080
CMD ["python", "-B", "mock/server.py", "--host", "0.0.0.0", "--port", "8080"]
