# RabbitMQ oficial com os pacotes do Alpine em dia (a imagem oficial tinha vulnerabilidades).
FROM rabbitmq:4.1-management-alpine

# o busybox e o musl vêm do Alpine mais recente, que já tem a correção
RUN apk upgrade --no-cache \
 && apk upgrade --no-cache --repository https://dl-cdn.alpinelinux.org/alpine/latest-stable/main \
        $(apk info | grep -E '^(musl|busybox)(-|$)|^ssl_client$')
