# Optional — only used if you deploy this repo to Dokploy with the "Docker"
# app type. If you use the "Static" app type, Dokploy ignores this file and
# serves the folder with its own nginx (no Docker needed at all).
FROM nginx:alpine

# The whole site is static: copy everything, nginx serves index.html at /
# and each game's index.html from its subfolder (default nginx config).
COPY . /usr/share/nginx/html/

EXPOSE 80
