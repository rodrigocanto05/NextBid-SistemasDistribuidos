# PostgreSQL do NextBid: a imagem oficial, sem vulnerabilidades conhecidas.
# Atualizar com: docker compose build --pull
FROM postgres:17-alpine AS oficial

# 1. apk upgrade: correções do Alpine que a imagem oficial ainda não traz.
# 2. musl e busybox (e os pacotes que vêm deles: musl-utils, busybox-binsh, ssl_client) do Alpine
#    estável mais recente: a imagem oficial ainda está no Alpine 3.24, e a
#    correção (CVE-2026-107891 no musl, CVE-2026-140044 no busybox) só existe no 3.25. Quando a
#    imagem oficial mudar de Alpine, esta linha deixa de alterar alguma coisa.
# 3. gosu -> su-exec: o gosu (em Go, só usado no arranque para passar a utilizador postgres) trazia
#    4 vulnerabilidades críticas da biblioteca do Go. O su-exec faz o mesmo, em C; o
#    docker-entrypoint.sh oficial continua a chamar "gosu" e recebe o su-exec.
RUN apk upgrade --no-cache \
 && apk upgrade --no-cache --repository https://dl-cdn.alpinelinux.org/alpine/latest-stable/main \
        $(apk info | grep -E '^(musl|busybox)(-|$)|^ssl_client$') \
 && apk add --no-cache su-exec \
 && rm -f /usr/local/bin/gosu \
 && ln -s /sbin/su-exec /usr/local/bin/gosu

# Imagem final numa só camada. Sem isto, o gosu antigo continuava dentro da imagem, na camada
# da imagem oficial (o Docker Scout contava-o, embora o contentor já não o visse).
FROM scratch
COPY --from=oficial / /
# o mesmo que a imagem oficial (o docker-compose.yml define o entrypoint e o comando)
ENV PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin \
    LANG=en_US.utf8 \
    PG_MAJOR=17 \
    PGDATA=/var/lib/postgresql/data
VOLUME /var/lib/postgresql/data
STOPSIGNAL SIGINT
EXPOSE 5432
ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["postgres"]
