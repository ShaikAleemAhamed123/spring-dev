FROM node:22-alpine AS build
WORKDIR /app

ARG VITE_BANKING_API_BASE_URL=/banking-api
ARG VITE_GOOGLE_CLIENT_ID=""

ENV VITE_BANKING_API_BASE_URL=${VITE_BANKING_API_BASE_URL}
ENV VITE_GOOGLE_CLIENT_ID=${VITE_GOOGLE_CLIENT_ID}

COPY banking-ui/package.json banking-ui/package-lock.json ./
RUN npm ci
COPY banking-ui/ .
RUN npm run build

FROM nginx:1.27-alpine
COPY banking-ui/nginx.conf /etc/nginx/templates/default.conf.template
COPY banking-ui/docker/40-env-config.sh /docker-entrypoint.d/40-env-config.sh
RUN chmod +x /docker-entrypoint.d/40-env-config.sh
COPY --from=build /app/dist /usr/share/nginx/html
ENV PORT=80
EXPOSE 80
