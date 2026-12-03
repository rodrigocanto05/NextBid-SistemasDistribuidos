# Definições comuns do proxy para a API (incluído pelo nextbid.conf).

proxy_pass http://nextbid_api;
proxy_http_version 1.1;
proxy_set_header Connection "";
proxy_set_header Host $host;
proxy_set_header X-Real-IP $remote_addr;
proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
proxy_set_header X-Forwarded-Proto $scheme;
proxy_set_header Authorization $http_authorization;

proxy_connect_timeout 2s;
proxy_read_timeout 30s;

# Se uma API falhar o pedido passa para a outra.
# Os POST não são repetidos (podia duplicar um lance) e o 503 da API não conta como falha.
proxy_next_upstream error timeout http_502;
proxy_next_upstream_tries 3;

# mostra que instância respondeu
add_header X-Servido-Por $upstream_addr always;
# repetidos porque os add_header daqui anulam os do server
add_header X-Content-Type-Options nosniff always;
add_header X-Frame-Options SAMEORIGIN always;
add_header Strict-Transport-Security $nb_hsts always;
