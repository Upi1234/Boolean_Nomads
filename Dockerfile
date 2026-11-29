# Smart Valley: one image, optional (the demo runs locally without it, see PLAN.md).
# FastAPI serves the API and the built frontend.
#
#   docker build -t smart-valley .
#   docker run -p 8000:8000 --env-file backend/.env smart-valley     # live Locatan
#   docker run -p 8000:8000 -e DEMO_MODE=1 smart-valley               # saved answers only, no network
#
# Keys are passed at run time (--env-file or -e) and never copied into the image (.dockerignore).
# Projects live in /app/backend/data: add -v smart-valley-data:/app/backend/data to keep them.

FROM node:22-slim AS frontend
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.12-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app/backend
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/app ./app
COPY backend/fixtures ./fixtures
COPY --from=frontend /app/frontend/dist /app/frontend/dist
EXPOSE 8000
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
