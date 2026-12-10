# Nginx 1.30 (a 1.28 já não é atualizada). A configuração entra por volume.
FROM nginx:1.30-alpine

# correções de segurança: o musl e o busybox vêm do Alpine mais recente,
# porque a imagem oficial ainda não as tem
RUN apk upgrade --no-cache \
 && apk upgrade --no-cache --repository https://dl-cdn.alpinelinux.org/alpine/latest-stable/main \
        $(apk info | grep -E '^(musl|busybox)(-|$)|^ssl_client$')
