# Kloud, nouveau front : construit avec Vite, servi par nginx (même rôle que l'ancien front dans docker-compose).
FROM node:20 AS build
WORKDIR /app
# Passé par docker-compose pour l'ancien front ; ici les appels partent toujours vers /api sur la même origine (Caddy).
ARG REACT_APP_API_URL=
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
