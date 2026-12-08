# Nginx do NextBid. A 1.28 deixou de ser atualizada (a imagem tinha 34 vulnerabilidades críticas);
# a 1.30 é a versão estável. A configuração entra por volume (docker-compose.yml).
# Atualizar com: docker compose build --pull
FROM nginx:1.30-alpine

# apk upgrade, e o musl e o busybox (com musl-utils, busybox-binsh e ssl_client) do Alpine estável mais recente: a imagem oficial ainda está no
# Alpine 3.24, e a correção (CVE-2026-107891 no musl, CVE-2026-140044 no busybox) só existe no 3.25.
# Quando a imagem oficial mudar de Alpine, a segunda linha deixa de alterar alguma coisa.
RUN apk upgrade --no-cache \
 && apk upgrade --no-cache --repository https://dl-cdn.alpinelinux.org/alpine/latest-stable/main \
        $(apk info | grep -E '^(musl|busybox)(-|$)|^ssl_client$')
