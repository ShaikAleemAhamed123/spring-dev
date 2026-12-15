FROM node:22-alpine AS build
WORKDIR /app

ARG VITE_EXPENSE_API_BASE_URL=/expense-api
ARG VITE_WALLET_API_BASE_URL=/wallet-api
ARG VITE_GOOGLE_CLIENT_ID=""

ENV VITE_EXPENSE_API_BASE_URL=${VITE_EXPENSE_API_BASE_URL}
ENV VITE_WALLET_API_BASE_URL=${VITE_WALLET_API_BASE_URL}
ENV VITE_GOOGLE_CLIENT_ID=${VITE_GOOGLE_CLIENT_ID}

COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
ENV PORT=80
EXPOSE 80
