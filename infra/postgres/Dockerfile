# PostgreSQL do NextBid: a imagem oficial, sem vulnerabilidades conhecidas.
# Atualizar com: docker compose build --pull
FROM postgres:17-alpine AS oficial

# correções de segurança: apk upgrade, musl e busybox do Alpine mais recente,
# e o gosu (com vulnerabilidades do Go) trocado pelo su-exec, que faz o mesmo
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
# o mesmo que a imagem oficial (o compose.yaml define o entrypoint e o comando)
ENV PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin \
    LANG=en_US.utf8 \
    PG_MAJOR=17 \
    PGDATA=/var/lib/postgresql/data
VOLUME /var/lib/postgresql/data
STOPSIGNAL SIGINT
EXPOSE 5432
ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["postgres"]
