# RabbitMQ do NextBid: a imagem oficial com os pacotes do Alpine em dia (sem isto, 1 crítica
# e 10 altas que a imagem oficial ainda não corrigiu, igual nas versões 4.1 a 4.4).
# Atualizar com: docker compose build --pull
FROM rabbitmq:4.1-management-alpine

# apk upgrade, e o busybox e o musl (com os pacotes que vêm deles) do Alpine estável mais recente:
# a correção do busybox (CVE-2025-60876) não existe no Alpine da imagem oficial.
# Quando a imagem oficial mudar de Alpine, a segunda linha deixa de alterar alguma coisa.
RUN apk upgrade --no-cache \
 && apk upgrade --no-cache --repository https://dl-cdn.alpinelinux.org/alpine/latest-stable/main \
        $(apk info | grep -E '^(musl|busybox)(-|$)|^ssl_client$')
