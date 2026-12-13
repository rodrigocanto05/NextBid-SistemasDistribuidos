# Configuração comum às duas entradas do Nginx (incluída por nextbid.conf, dentro de cada server).
# Cada server define antes a variável $nb_hsts.

# HTTP/2: os ~35 ficheiros de cada página (o main.css puxa 24 @import) vão todos em paralelo
# na mesma ligação, em vez de esperarem pelas 6 ligações do HTTP/1.1.
# O Socket.IO continua a funcionar: o browser abre o WebSocket numa ligação HTTP/1.1 à parte.
http2 on;

# certificado gerado pelo serviço "certs"
ssl_certificate     /etc/nginx/certs/nextbid.crt;
ssl_certificate_key /etc/nginx/certs/nextbid.key;
ssl_protocols       TLSv1.2 TLSv1.3;
ssl_session_cache   shared:SSL:10m;
ssl_session_timeout 1d;

# http numa porta https: redireciona para https
error_page 497 =301 https://$http_host$request_uri;

client_max_body_size 80m;   # até 15 fotos de 5 MB por leilão
server_tokens off;

access_log /dev/stdout nb_lance if=$nb_log_lance;

# redirecionamentos relativos
absolute_redirect off;

add_header X-Content-Type-Options nosniff always;
add_header X-Frame-Options SAMEORIGIN always;
add_header Referrer-Policy strict-origin-when-cross-origin always;
add_header Strict-Transport-Security $nb_hsts always;

# sem API disponível responde em JSON (o frontend espera JSON)
error_page 502 504 = @api_indisponivel;
location @api_indisponivel {
    default_type application/json;
    return 503 '{"status":"error","message":"Serviço temporariamente indisponível. Tenta novamente dentro de instantes."}';
}

location = / {
    return 302 /frontend/html/pages/index.html;
}

# Página "Arquitetura ao vivo"
location = /estado {
    return 302 /frontend/html/pages/Estado.html;
}

# health de cada API em separado (página /estado)
location ~ ^/_inst/(api[12])/health$ {
    set $inst $1;
    proxy_pass http://$inst:3000/api/health;
    proxy_connect_timeout 1s;
    proxy_read_timeout 3s;
    add_header Cache-Control no-store always;
}

# painel da IA (repositório NextBid-IA), só para administradores.
# Se a IA estiver desligada dá 503.
location = /ia {
    return 301 /ia/;
}
location /ia/ {
    set $ia_fraude http://ia-fraude:8090;
    rewrite ^/ia/(.*)$ /$1 break;
    proxy_pass $ia_fraude;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto https;
    proxy_connect_timeout 2s;
    proxy_read_timeout 10s;
    add_header Cache-Control no-store always;
    # repetidos porque os add_header daqui anulam os do server
    add_header X-Content-Type-Options nosniff always;
    add_header X-Frame-Options SAMEORIGIN always;
    add_header Referrer-Policy strict-origin-when-cross-origin always;
    add_header Strict-Transport-Security $nb_hsts always;
}

location /frontend/ {
    alias /usr/share/nginx/html/frontend/;
    # com ?v=N fica em cache 7 dias; sem versão é sempre confirmado (ver $nb_static_cache)
    add_header Cache-Control $nb_static_cache always;
    # repetidos porque os add_header daqui anulam os do server
    add_header X-Content-Type-Options nosniff always;
    add_header X-Frame-Options SAMEORIGIN always;
    add_header Referrer-Policy strict-origin-when-cross-origin always;
    add_header Strict-Transport-Security $nb_hsts always;
}

# Imagens dos dados de demonstração (infra/seed-uploads/, só leitura)
location /backend/uploads/seed/ {
    alias /data/seed/;
    expires 7d;
}

location /backend/uploads/ {
    alias /data/uploads/;
    expires 1h;
    # só imagens; nada é executado a partir daqui
    location ~* \.(php|js|html?)$ { return 403; }
}

location ~ ^/(backend/)?api/auth/ {
    # as respostas do login levam o token: sem compressão aqui (evita ataques do tipo BREACH)
    gzip off;
    limit_req zone=nextbid_auth burst=10 nodelay;
    limit_req_status 429;
    include /etc/nginx/conf.d/nextbid_proxy.inc;
}

location /backend/api/ {
    include /etc/nginx/conf.d/nextbid_proxy.inc;
}

location /api/ {
    include /etc/nginx/conf.d/nextbid_proxy.inc;
}

location /socket.io/ {
    proxy_pass http://nextbid_api;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection $connection_upgrade;
    proxy_set_header Host $host;
    proxy_read_timeout 1h;
    add_header X-Servido-Por $upstream_addr always;
}

# health do Nginx (com CORS para o /estado ver o outro Nginx)
location = /nginx-health {
    access_log off;
    add_header Access-Control-Allow-Origin * always;
    add_header Cache-Control no-store always;
    return 200 "ok\n";
}
