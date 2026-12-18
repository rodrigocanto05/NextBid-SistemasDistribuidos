-- 005: leilões de demonstração para a apresentação final (10 produtos e 6 serviços).
-- Gerado por infra/postgres/tools/demo/gerar_sql.py; as imagens estão em infra/seed-uploads/demo/.
-- Todos terminam a 5 de janeiro de 2027 (hora de Lisboa). Não cria nada repetido:
-- um leilão com o mesmo título e o mesmo vendedor é saltado.

-- Máquina de espresso de alavanca, restaurada à mão
with novo as (
    insert into product (prd_name, prd_description, prd_cat_id, prd_usr_id, prd_type, prd_condition, prd_start_price,
                         prd_location, prd_latitude, prd_longitude, prd_status, prd_ends_at, prd_created_at)
    select 'Máquina de espresso de alavanca, restaurada à mão',
           'Máquina de espresso de alavanca dos anos 70, em latão cromado, que passei o inverno a restaurar peça a peça: juntas e vedantes novos, resistência testada e caldeira descalcificada. Não tem bomba nem ecrãs, e é por isso que o café sai tão bom. Controlas a pressão com o braço e, ao fim de três ou quatro cafés, já sabes quanto puxar. Leva com ela o porta-filtro duplo, um calcador de alumínio e duas chávenas de faiança. Funciona a 230 V e aquece em cerca de 8 minutos. Pode ser vista a funcionar em Sintra antes de licitar.',
           c.cat_id, u.usr_id, 'product', 'good', 180,
           'Sintra', 38.8029, -9.3817, 'active',
           timestamp '2027-01-05 18:00' at time zone 'Europe/Lisbon',
           now() - interval '6 hours'
      from category c, users u
     where c.cat_name = 'Casa' and u.usr_email = 'luisquirim@gmail.com'
       and not exists (select 1 from product p where p.prd_name = 'Máquina de espresso de alavanca, restaurada à mão' and p.prd_usr_id = u.usr_id)
    returning prd_id
), imagens as (
    insert into product_image (img_prd_id, img_path, img_is_primary)
    select novo.prd_id, i.caminho, i.principal from novo, (values ('uploads/seed/demo/espresso-1.jpg', true), ('uploads/seed/demo/espresso-2.jpg', false), ('uploads/seed/demo/espresso-3.jpg', false)) as i (caminho, principal)
)
insert into product_attribute (atr_prd_id, atr_name, atr_value)
select novo.prd_id, a.nome, a.valor from novo, (values ('Material', 'Latão cromado'), ('Capacidade da caldeira', '0,8 L'), ('Alimentação', '230 V'), ('Inclui', 'Porta-filtro, calcador e 2 chávenas')) as a (nome, valor);

-- Bicicleta de estrada em aço Reynolds, anos 80, afinada para rolar
with novo as (
    insert into product (prd_name, prd_description, prd_cat_id, prd_usr_id, prd_type, prd_condition, prd_start_price,
                         prd_location, prd_latitude, prd_longitude, prd_status, prd_ends_at, prd_created_at)
    select 'Bicicleta de estrada em aço Reynolds, anos 80, afinada para rolar',
           'Quadro de aço Reynolds 531 com soldaduras de casquilho, daquelas bicicletas que já não se fazem. Foi totalmente desmontada: caixa de direção e cubos com rolamentos novos, cabos e espigões trocados, pneus 700x25 com 200 km. As mudanças são de manete no tubo diagonal (2x6) e entram sem hesitar. Tem riscos de época no quadro, que deixei de propósito porque fazem parte da história dela. Ideal para quem quer começar no ciclismo de estrada sem gastar uma fortuna, ou para colecionadores. Tamanho 56 (1,75 m a 1,85 m).',
           c.cat_id, u.usr_id, 'product', 'good', 220,
           'Almada', 38.679, -9.1569, 'active',
           timestamp '2027-01-05 18:20' at time zone 'Europe/Lisbon',
           now() - interval '11 hours'
      from category c, users u
     where c.cat_name = 'Desporto' and u.usr_email = 'pauloencomendas@gmail.com'
       and not exists (select 1 from product p where p.prd_name = 'Bicicleta de estrada em aço Reynolds, anos 80, afinada para rolar' and p.prd_usr_id = u.usr_id)
    returning prd_id
), imagens as (
    insert into product_image (img_prd_id, img_path, img_is_primary)
    select novo.prd_id, i.caminho, i.principal from novo, (values ('uploads/seed/demo/bicicleta-1.jpg', true), ('uploads/seed/demo/bicicleta-2.jpg', false), ('uploads/seed/demo/bicicleta-3.jpg', false)) as i (caminho, principal)
)
insert into product_attribute (atr_prd_id, atr_name, atr_value)
select novo.prd_id, a.nome, a.valor from novo, (values ('Quadro', 'Aço Reynolds 531, tamanho 56'), ('Transmissão', '2x6, manetes no quadro'), ('Pneus', '700x25, quase novos'), ('Peso', '10,4 kg')) as a (nome, valor);

-- Câmara analógica 35 mm com duas objetivas e saco de couro
with novo as (
    insert into product (prd_name, prd_description, prd_cat_id, prd_usr_id, prd_type, prd_condition, prd_start_price,
                         prd_location, prd_latitude, prd_longitude, prd_status, prd_ends_at, prd_created_at)
    select 'Câmara analógica 35 mm com duas objetivas e saco de couro',
           'Câmara reflex de rolo, totalmente mecânica: dispara a todas as velocidades mesmo sem pilha (a pilha só serve para o fotómetro). Vem com uma 50 mm f/1.8 muito nítida e uma 135 mm f/2.8 boa para retrato, ambas sem fungos nem riscos. Fiz um rolo de teste no mês passado e as fotos de exemplo estão disponíveis por mensagem. Inclui o saco de couro original, a alça e uma tampa de objetiva extra. Ótima para quem quer entrar na fotografia analógica com uma máquina fiável e fácil de reparar.',
           c.cat_id, u.usr_id, 'product', 'good', 140,
           'Loures', 38.8309, -9.1685, 'active',
           timestamp '2027-01-05 18:40' at time zone 'Europe/Lisbon',
           now() - interval '16 hours'
      from category c, users u
     where c.cat_name = 'Colecionáveis' and u.usr_email = 'dexpaulo@hotmail.com'
       and not exists (select 1 from product p where p.prd_name = 'Câmara analógica 35 mm com duas objetivas e saco de couro' and p.prd_usr_id = u.usr_id)
    returning prd_id
), imagens as (
    insert into product_image (img_prd_id, img_path, img_is_primary)
    select novo.prd_id, i.caminho, i.principal from novo, (values ('uploads/seed/demo/camara-1.jpg', true), ('uploads/seed/demo/camara-2.jpg', false), ('uploads/seed/demo/camara-3.jpg', false)) as i (caminho, principal)
)
insert into product_attribute (atr_prd_id, atr_name, atr_value)
select novo.prd_id, a.nome, a.valor from novo, (values ('Formato', '35 mm (rolo)'), ('Objetivas', '50 mm f/1.8 e 135 mm f/2.8'), ('Obturador', 'Mecânico, 1 s a 1/1000'), ('Inclui', 'Saco de couro e alça')) as a (nome, valor);

-- Gira-discos de correia + 25 vinis de música portuguesa
with novo as (
    insert into product (prd_name, prd_description, prd_cat_id, prd_usr_id, prd_type, prd_condition, prd_start_price,
                         prd_location, prd_latitude, prd_longitude, prd_status, prd_ends_at, prd_created_at)
    select 'Gira-discos de correia + 25 vinis de música portuguesa',
           'Gira-discos de tração por correia com braço em S, célula nova e pré-amplificador incluído: liga a qualquer coluna ativa. O lote traz 25 LP que fui juntando em feiras da ladra: fado de Coimbra e de Lisboa, rock português dos anos 80, cantores de intervenção e duas edições raras de música tradicional do Minho. Todos os discos foram lavados e estão em capas interiores novas. Vendo tudo junto porque vou mudar para uma casa mais pequena e não há espaço. A lista completa dos discos está nas fotos.',
           c.cat_id, u.usr_id, 'product', 'good', 160,
           'Oeiras', 38.6979, -9.3017, 'active',
           timestamp '2027-01-05 19:00' at time zone 'Europe/Lisbon',
           now() - interval '21 hours'
      from category c, users u
     where c.cat_name = 'Música' and u.usr_email = 'sandra@hotmail.com'
       and not exists (select 1 from product p where p.prd_name = 'Gira-discos de correia + 25 vinis de música portuguesa' and p.prd_usr_id = u.usr_id)
    returning prd_id
), imagens as (
    insert into product_image (img_prd_id, img_path, img_is_primary)
    select novo.prd_id, i.caminho, i.principal from novo, (values ('uploads/seed/demo/giradiscos-1.jpg', true), ('uploads/seed/demo/giradiscos-2.jpg', false), ('uploads/seed/demo/giradiscos-3.jpg', false)) as i (caminho, principal)
)
insert into product_attribute (atr_prd_id, atr_name, atr_value)
select novo.prd_id, a.nome, a.valor from novo, (values ('Tração', 'Correia, 33 e 45 rpm'), ('Célula', 'Nova (MM)'), ('Discos', '25 LP de música portuguesa'), ('Inclui', 'Pré-amplificador phono')) as a (nome, valor);

-- Painel de 12 azulejos do século XIX, recuperados de uma casa em Setúbal
with novo as (
    insert into product (prd_name, prd_description, prd_cat_id, prd_usr_id, prd_type, prd_condition, prd_start_price,
                         prd_location, prd_latitude, prd_longitude, prd_status, prd_ends_at, prd_created_at)
    select 'Painel de 12 azulejos do século XIX, recuperados de uma casa em Setúbal',
           'Doze azulejos de padrão azul e branco, pintados à mão, que saíram da fachada de uma casa de Setúbal antes da demolição (tenho a autorização do proprietário). Foram limpos da argamassa e da sujidade, sem uso de ácidos, por uma conservadora. Juntos formam um painel de 3x4 com o padrão completo. Dois têm pequenas falhas no vidrado, num dos cantos, que se veem nas fotos. Ficam lindíssimos emoldurados numa parede de sala ou de cozinha. Entrego em mão, embalados um a um.',
           c.cat_id, u.usr_id, 'product', 'used', 350,
           'Setúbal', 38.5244, -8.8882, 'active',
           timestamp '2027-01-05 19:20' at time zone 'Europe/Lisbon',
           now() - interval '26 hours'
      from category c, users u
     where c.cat_name = 'Antiguidades' and u.usr_email = 'jocy12@gmail.com'
       and not exists (select 1 from product p where p.prd_name = 'Painel de 12 azulejos do século XIX, recuperados de uma casa em Setúbal' and p.prd_usr_id = u.usr_id)
    returning prd_id
), imagens as (
    insert into product_image (img_prd_id, img_path, img_is_primary)
    select novo.prd_id, i.caminho, i.principal from novo, (values ('uploads/seed/demo/azulejos-1.jpg', true), ('uploads/seed/demo/azulejos-2.jpg', false), ('uploads/seed/demo/azulejos-3.jpg', false)) as i (caminho, principal)
)
insert into product_attribute (atr_prd_id, atr_name, atr_value)
select novo.prd_id, a.nome, a.valor from novo, (values ('Época', 'Século XIX (c. 1870)'), ('Quantidade', '12 azulejos, painel 3x4'), ('Medida', '14 x 14 cm cada'), ('Estado', '2 com pequenas falhas no vidrado')) as a (nome, valor);

-- Teclado mecânico 75% montado à mão, switches lubrificados
with novo as (
    insert into product (prd_name, prd_description, prd_cat_id, prd_usr_id, prd_type, prd_condition, prd_start_price,
                         prd_location, prd_latitude, prd_longitude, prd_status, prd_ends_at, prd_created_at)
    select 'Teclado mecânico 75% montado à mão, switches lubrificados',
           'Teclado mecânico compacto (75%) que montei para programar: estrutura em alumínio, placa com junta de espuma, switches lineares lubrificados um a um e estabilizadores afinados, para não chocalharem na barra de espaço. Teclas em PBT com legendas em português (tem ç e acentos no sítio certo). Liga por USB-C ou Bluetooth a três dispositivos e a bateria dura duas semanas de uso normal. Usei-o três meses. Vendo porque montei outro (sim, é um vício).',
           c.cat_id, u.usr_id, 'product', 'like new', 90,
           'Lisboa', 38.7223, -9.1393, 'active',
           timestamp '2027-01-05 19:40' at time zone 'Europe/Lisbon',
           now() - interval '31 hours'
      from category c, users u
     where c.cat_name = 'Eletrónica' and u.usr_email = 'rodrigocanto@hotmail.com'
       and not exists (select 1 from product p where p.prd_name = 'Teclado mecânico 75% montado à mão, switches lubrificados' and p.prd_usr_id = u.usr_id)
    returning prd_id
), imagens as (
    insert into product_image (img_prd_id, img_path, img_is_primary)
    select novo.prd_id, i.caminho, i.principal from novo, (values ('uploads/seed/demo/teclado-1.jpg', true), ('uploads/seed/demo/teclado-2.jpg', false), ('uploads/seed/demo/teclado-3.jpg', false)) as i (caminho, principal)
)
insert into product_attribute (atr_prd_id, atr_name, atr_value)
select novo.prd_id, a.nome, a.valor from novo, (values ('Formato', '75% (84 teclas), layout PT'), ('Switches', 'Lineares, lubrificados'), ('Ligação', 'USB-C e Bluetooth (3 dispositivos)'), ('Estrutura', 'Alumínio anodizado')) as a (nome, valor);

-- Consola portátil retro com ecrã IPS e bateria recarregável
with novo as (
    insert into product (prd_name, prd_description, prd_cat_id, prd_usr_id, prd_type, prd_condition, prd_start_price,
                         prd_location, prd_latitude, prd_longitude, prd_status, prd_ends_at, prd_created_at)
    select 'Consola portátil retro com ecrã IPS e bateria recarregável',
           'Consola portátil dos anos 90 que modifiquei: ecrã IPS retroiluminado (dá para jogar à noite!), bateria de lítio que carrega por USB-C, colunas novas e carcaça transparente em roxo. Os botões têm membranas novas e respondem como no primeiro dia. Vai com 3 cartuchos originais: um de plataformas, um de puzzle e um RPG de captura de monstros. Testei todos os jogos e todos guardam o progresso. Um presente perfeito para quem cresceu nos anos 90.',
           c.cat_id, u.usr_id, 'product', 'like new', 75,
           'Braga', 41.5454, -8.4265, 'active',
           timestamp '2027-01-05 20:00' at time zone 'Europe/Lisbon',
           now() - interval '36 hours'
      from category c, users u
     where c.cat_name = 'Videojogos' and u.usr_email = 'mrmartim@hotmail.com'
       and not exists (select 1 from product p where p.prd_name = 'Consola portátil retro com ecrã IPS e bateria recarregável' and p.prd_usr_id = u.usr_id)
    returning prd_id
), imagens as (
    insert into product_image (img_prd_id, img_path, img_is_primary)
    select novo.prd_id, i.caminho, i.principal from novo, (values ('uploads/seed/demo/consola-1.jpg', true), ('uploads/seed/demo/consola-2.jpg', false), ('uploads/seed/demo/consola-3.jpg', false)) as i (caminho, principal)
)
insert into product_attribute (atr_prd_id, atr_name, atr_value)
select novo.prd_id, a.nome, a.valor from novo, (values ('Ecrã', 'IPS retroiluminado'), ('Bateria', 'Lítio, carrega por USB-C'), ('Carcaça', 'Transparente roxa (nova)'), ('Inclui', '3 cartuchos originais')) as a (nome, valor);

-- Relógio de bolso em prata (c. 1920), revisto por relojoeiro
with novo as (
    insert into product (prd_name, prd_description, prd_cat_id, prd_usr_id, prd_type, prd_condition, prd_start_price,
                         prd_location, prd_latitude, prd_longitude, prd_status, prd_ends_at, prd_created_at)
    select 'Relógio de bolso em prata (c. 1920), revisto por relojoeiro',
           'Relógio de bolso de corda manual com caixa em prata contrastada e mostrador de esmalte com numeração romana. Foi revisto este ano por um relojoeiro de Faro: limpo, oleado e afinado, atrasa menos de um minuto por dia. A tampa traseira tem uma dedicatória gravada à mão, datada de 1923, que lhe dá ainda mais carácter. Vem com corrente em prata e um estojo de veludo. Envio a fatura da revisão a quem ganhar o leilão.',
           c.cat_id, u.usr_id, 'product', 'good', 260,
           'Faro', 37.0194, -7.9304, 'active',
           timestamp '2027-01-05 20:20' at time zone 'Europe/Lisbon',
           now() - interval '41 hours'
      from category c, users u
     where c.cat_name = 'Relógios & Joias' and u.usr_email = 'miguelsantos@gmail.com'
       and not exists (select 1 from product p where p.prd_name = 'Relógio de bolso em prata (c. 1920), revisto por relojoeiro' and p.prd_usr_id = u.usr_id)
    returning prd_id
), imagens as (
    insert into product_image (img_prd_id, img_path, img_is_primary)
    select novo.prd_id, i.caminho, i.principal from novo, (values ('uploads/seed/demo/relogio-1.jpg', true), ('uploads/seed/demo/relogio-2.jpg', false), ('uploads/seed/demo/relogio-3.jpg', false)) as i (caminho, principal)
)
insert into product_attribute (atr_prd_id, atr_name, atr_value)
select novo.prd_id, a.nome, a.valor from novo, (values ('Caixa', 'Prata contrastada, 50 mm'), ('Movimento', 'Corda manual, revisto em 2026'), ('Mostrador', 'Esmalte, numeração romana'), ('Inclui', 'Corrente em prata e estojo')) as a (nome, valor);

-- Obras de Eça de Queirós em 15 volumes encadernados (anos 40)
with novo as (
    insert into product (prd_name, prd_description, prd_cat_id, prd_usr_id, prd_type, prd_condition, prd_start_price,
                         prd_location, prd_latitude, prd_longitude, prd_status, prd_ends_at, prd_created_at)
    select 'Obras de Eça de Queirós em 15 volumes encadernados (anos 40)',
           'Coleção de obras de Eça de Queirós em 15 volumes, numa edição dos anos 40 com encadernação em pele e letras douradas na lombada. Estão todos os romances principais, como Os Maias, O Primo Basílio, A Cidade e as Serras e A Relíquia, e ainda contos e crónicas. As páginas têm o amarelado próprio da idade, mas não faltam folhas nem há sublinhados. É a coleção da biblioteca do meu avô, que guardei com carinho. Prefiro que vá para alguém que a vá ler, e não para uma prateleira.',
           c.cat_id, u.usr_id, 'product', 'used', 120,
           'Cascais', 38.6979, -9.4215, 'active',
           timestamp '2027-01-05 20:40' at time zone 'Europe/Lisbon',
           now() - interval '46 hours'
      from category c, users u
     where c.cat_name = 'Livros' and u.usr_email = 'mf2006@gmail.com'
       and not exists (select 1 from product p where p.prd_name = 'Obras de Eça de Queirós em 15 volumes encadernados (anos 40)' and p.prd_usr_id = u.usr_id)
    returning prd_id
), imagens as (
    insert into product_image (img_prd_id, img_path, img_is_primary)
    select novo.prd_id, i.caminho, i.principal from novo, (values ('uploads/seed/demo/eca-1.jpg', true), ('uploads/seed/demo/eca-2.jpg', false), ('uploads/seed/demo/eca-3.jpg', false)) as i (caminho, principal)
)
insert into product_attribute (atr_prd_id, atr_name, atr_value)
select novo.prd_id, a.nome, a.valor from novo, (values ('Volumes', '15, encadernados em pele'), ('Edição', 'Anos 40'), ('Estado', 'Sem folhas em falta nem sublinhados'), ('Língua', 'Português')) as a (nome, valor);

-- Pintura a óleo original "Ribeira ao fim da tarde" (60x40 cm)
with novo as (
    insert into product (prd_name, prd_description, prd_cat_id, prd_usr_id, prd_type, prd_condition, prd_start_price,
                         prd_location, prd_latitude, prd_longitude, prd_status, prd_ends_at, prd_created_at)
    select 'Pintura a óleo original "Ribeira ao fim da tarde" (60x40 cm)',
           'Pintura a óleo sobre tela feita por mim este outono, do lado de Gaia, com a Ribeira do Porto e a ponte ao fim da tarde. Usei uma paleta quente, com laranjas e azuis profundos, e muita textura no casario. A tela tem chassis de madeira e as margens pintadas, por isso pode ser pendurada sem moldura. Está assinada e datada na frente e leva certificado de autenticidade assinado no verso. É uma peça única: não há reproduções nem impressões.',
           c.cat_id, u.usr_id, 'product', 'new', 200,
           'Porto', 41.1579, -8.6291, 'active',
           timestamp '2027-01-05 21:00' at time zone 'Europe/Lisbon',
           now() - interval '51 hours'
      from category c, users u
     where c.cat_name = 'Arte' and u.usr_email = 'inescarvalho@hotmail.com'
       and not exists (select 1 from product p where p.prd_name = 'Pintura a óleo original "Ribeira ao fim da tarde" (60x40 cm)' and p.prd_usr_id = u.usr_id)
    returning prd_id
), imagens as (
    insert into product_image (img_prd_id, img_path, img_is_primary)
    select novo.prd_id, i.caminho, i.principal from novo, (values ('uploads/seed/demo/pintura-1.jpg', true), ('uploads/seed/demo/pintura-2.jpg', false), ('uploads/seed/demo/pintura-3.jpg', false)) as i (caminho, principal)
)
insert into product_attribute (atr_prd_id, atr_name, atr_value)
select novo.prd_id, a.nome, a.valor from novo, (values ('Técnica', 'Óleo sobre tela'), ('Dimensões', '60 x 40 cm'), ('Assinatura', 'Assinada e datada (2026)'), ('Inclui', 'Certificado de autenticidade')) as a (nome, valor);

-- Explicações de Sistemas Distribuídos: replicação, consenso e filas
with novo as (
    insert into product (prd_name, prd_description, prd_cat_id, prd_usr_id, prd_type, prd_condition, prd_start_price,
                         prd_location, prd_latitude, prd_longitude, prd_status, prd_ends_at, prd_created_at)
    select 'Explicações de Sistemas Distribuídos: replicação, consenso e filas',
           'Pack de 4 sessões de 90 minutos para quem tem exame ou projeto de Sistemas Distribuídos. Abordamos replicação síncrona e assíncrona, eleição de líder, failover, consistência, filas de mensagens (RabbitMQ), idempotência e o padrão outbox. Tudo com exemplos práticos em Docker que ficam contigo no fim. Explico com diagramas e com um sistema real a correr: matamos servidores e vemos o que acontece. Sessões presenciais na Amadora ou online, ao horário que te der mais jeito.',
           c.cat_id, u.usr_id, 'service', null, 60,
           'Amadora', 38.7538, -9.2308, 'active',
           timestamp '2027-01-05 21:20' at time zone 'Europe/Lisbon',
           now() - interval '56 hours'
      from category c, users u
     where c.cat_name = 'Explicações' and u.usr_email = 'rodrigodaibert@hotmail.com'
       and not exists (select 1 from product p where p.prd_name = 'Explicações de Sistemas Distribuídos: replicação, consenso e filas' and p.prd_usr_id = u.usr_id)
    returning prd_id
), imagens as (
    insert into product_image (img_prd_id, img_path, img_is_primary)
    select novo.prd_id, i.caminho, i.principal from novo, (values ('uploads/seed/demo/sistemas-distribuidos-1.jpg', true), ('uploads/seed/demo/sistemas-distribuidos-2.jpg', false)) as i (caminho, principal)
)
insert into product_attribute (atr_prd_id, atr_name, atr_value)
select novo.prd_id, a.nome, a.valor from novo, (values ('Duração', '4 sessões de 90 min'), ('Formato', 'Presencial (Amadora) ou online'), ('Nível', 'Licenciatura (2.º e 3.º ano)'), ('Inclui', 'Exemplos em Docker para levar')) as a (nome, valor);

-- Workshop de fotografia noturna em Lisboa (grupo de 6)
with novo as (
    insert into product (prd_name, prd_description, prd_cat_id, prd_usr_id, prd_type, prd_condition, prd_start_price,
                         prd_location, prd_latitude, prd_longitude, prd_status, prd_ends_at, prd_created_at)
    select 'Workshop de fotografia noturna em Lisboa (grupo de 6)',
           'Uma noite a fotografar Lisboa: começamos no Miradouro de Santa Catarina ao pôr do sol e acabamos junto ao rio, já de noite. Ensino exposições longas, rastos de luz dos carros e do elétrico, foco manual no escuro e como evitar fotos tremidas. Funciona com qualquer câmara que tenha modo manual, até alguns telemóveis. Empresto tripés a quem não tiver. O grupo tem no máximo 6 pessoas para ter tempo para todos. A data é combinada com quem ganhar, entre janeiro e março.',
           c.cat_id, u.usr_id, 'service', null, 45,
           'Lisboa', 38.7106, -9.147, 'active',
           timestamp '2027-01-05 21:40' at time zone 'Europe/Lisbon',
           now() - interval '61 hours'
      from category c, users u
     where c.cat_name = 'Aulas e workshops' and u.usr_email = 'dexpaulo@hotmail.com'
       and not exists (select 1 from product p where p.prd_name = 'Workshop de fotografia noturna em Lisboa (grupo de 6)' and p.prd_usr_id = u.usr_id)
    returning prd_id
), imagens as (
    insert into product_image (img_prd_id, img_path, img_is_primary)
    select novo.prd_id, i.caminho, i.principal from novo, (values ('uploads/seed/demo/fotografia-noturna-1.jpg', true), ('uploads/seed/demo/fotografia-noturna-2.jpg', false)) as i (caminho, principal)
)
insert into product_attribute (atr_prd_id, atr_name, atr_value)
select novo.prd_id, a.nome, a.valor from novo, (values ('Duração', '4 horas (fim de tarde e noite)'), ('Grupo', 'Até 6 pessoas'), ('Material', 'Câmara com modo manual; tripé emprestado'), ('Data', 'A combinar, janeiro a março')) as a (nome, valor);

-- 8 aulas de guitarra portuguesa para principiantes
with novo as (
    insert into product (prd_name, prd_description, prd_cat_id, prd_usr_id, prd_type, prd_condition, prd_start_price,
                         prd_location, prd_latitude, prd_longitude, prd_status, prd_ends_at, prd_created_at)
    select '8 aulas de guitarra portuguesa para principiantes',
           'Sempre quiseste tocar guitarra portuguesa? Em 8 aulas individuais aprendes a afinação, a técnica de dedilho com unhas, as primeiras escalas e duas variações tradicionais de fado. Não precisas de saber ler música: uso tablaturas e gravo cada exercício para treinares em casa. Se ainda não tens guitarra, empresto uma durante o primeiro mês. Aulas de 60 minutos em Oeiras, ao fim da tarde ou ao sábado de manhã.',
           c.cat_id, u.usr_id, 'service', null, 80,
           'Oeiras', 38.6979, -9.3017, 'active',
           timestamp '2027-01-05 22:00' at time zone 'Europe/Lisbon',
           now() - interval '66 hours'
      from category c, users u
     where c.cat_name = 'Aulas e workshops' and u.usr_email = 'sandra@hotmail.com'
       and not exists (select 1 from product p where p.prd_name = '8 aulas de guitarra portuguesa para principiantes' and p.prd_usr_id = u.usr_id)
    returning prd_id
), imagens as (
    insert into product_image (img_prd_id, img_path, img_is_primary)
    select novo.prd_id, i.caminho, i.principal from novo, (values ('uploads/seed/demo/guitarra-portuguesa-1.jpg', true), ('uploads/seed/demo/guitarra-portuguesa-2.jpg', false)) as i (caminho, principal)
)
insert into product_attribute (atr_prd_id, atr_name, atr_value)
select novo.prd_id, a.nome, a.valor from novo, (values ('Duração', '8 aulas de 60 min'), ('Formato', 'Individual, presencial em Oeiras'), ('Nível', 'Principiante (sem saber ler música)'), ('Inclui', 'Guitarra emprestada no 1.º mês')) as a (nome, valor);

-- Revisão de relatório de estágio ou tese (até 60 páginas)
with novo as (
    insert into product (prd_name, prd_description, prd_cat_id, prd_usr_id, prd_type, prd_condition, prd_start_price,
                         prd_location, prd_latitude, prd_longitude, prd_status, prd_ends_at, prd_created_at)
    select 'Revisão de relatório de estágio ou tese (até 60 páginas)',
           'Revejo o teu relatório de estágio, dissertação ou trabalho final até 60 páginas: ortografia e gramática (AO90), coerência dos capítulos, clareza das frases e formatação das referências (APA ou IEEE). Devolvo o documento com as alterações controladas no Word e uma lista das 10 correções mais importantes. Entrega em 5 dias úteis, com uma segunda leitura gratuita depois de aplicares as correções. Trabalho há 6 anos a rever relatórios técnicos e académicos.',
           c.cat_id, u.usr_id, 'service', null, 50,
           'Lisboa', 38.7369, -9.1427, 'active',
           timestamp '2027-01-05 22:20' at time zone 'Europe/Lisbon',
           now() - interval '71 hours'
      from category c, users u
     where c.cat_name = 'Apoio académico' and u.usr_email = 'patriciadaibert@hotmail.com'
       and not exists (select 1 from product p where p.prd_name = 'Revisão de relatório de estágio ou tese (até 60 páginas)' and p.prd_usr_id = u.usr_id)
    returning prd_id
), imagens as (
    insert into product_image (img_prd_id, img_path, img_is_primary)
    select novo.prd_id, i.caminho, i.principal from novo, (values ('uploads/seed/demo/revisao-relatorios-1.jpg', true), ('uploads/seed/demo/revisao-relatorios-2.jpg', false)) as i (caminho, principal)
)
insert into product_attribute (atr_prd_id, atr_name, atr_value)
select novo.prd_id, a.nome, a.valor from novo, (values ('Extensão', 'Até 60 páginas'), ('Inclui', 'Ortografia, estrutura e referências APA ou IEEE'), ('Prazo', '5 dias úteis'), ('Extra', '2.ª leitura gratuita')) as a (nome, valor);

-- Identidade visual para pequeno negócio: logótipo, cores e cartões
with novo as (
    insert into product (prd_name, prd_description, prd_cat_id, prd_usr_id, prd_type, prd_condition, prd_start_price,
                         prd_location, prd_latitude, prd_longitude, prd_status, prd_ends_at, prd_created_at)
    select 'Identidade visual para pequeno negócio: logótipo, cores e cartões',
           'Crio a identidade visual do teu café, loja ou projeto: três propostas de logótipo à tua escolha, uma paleta de cores, a combinação de tipos de letra e um guia simples de utilização num PDF. Inclui o design de cartões de visita e de uma imagem para o perfil das redes sociais. Começamos com uma conversa de 30 minutos para perceber o teu negócio, e tens duas rondas de alterações. Recebes os ficheiros prontos a usar (SVG, PNG e PDF), em 10 dias úteis.',
           c.cat_id, u.usr_id, 'service', null, 120,
           'Lisboa', 38.748, -9.153, 'active',
           timestamp '2027-01-05 22:40' at time zone 'Europe/Lisbon',
           now() - interval '76 hours'
      from category c, users u
     where c.cat_name = 'Design e multimédia' and u.usr_email = 'beatrizlopes@gmail.com'
       and not exists (select 1 from product p where p.prd_name = 'Identidade visual para pequeno negócio: logótipo, cores e cartões' and p.prd_usr_id = u.usr_id)
    returning prd_id
), imagens as (
    insert into product_image (img_prd_id, img_path, img_is_primary)
    select novo.prd_id, i.caminho, i.principal from novo, (values ('uploads/seed/demo/identidade-visual-1.jpg', true), ('uploads/seed/demo/identidade-visual-2.jpg', false)) as i (caminho, principal)
)
insert into product_attribute (atr_prd_id, atr_name, atr_value)
select novo.prd_id, a.nome, a.valor from novo, (values ('Entregáveis', 'Logótipo, paleta, tipos de letra e cartões'), ('Propostas', '3 logótipos e 2 rondas de alterações'), ('Ficheiros', 'SVG, PNG e PDF'), ('Prazo', '10 dias úteis')) as a (nome, valor);

-- Monto o teu servidor caseiro com Docker, backups e acesso remoto
with novo as (
    insert into product (prd_name, prd_description, prd_cat_id, prd_usr_id, prd_type, prd_condition, prd_start_price,
                         prd_location, prd_latitude, prd_longitude, prd_status, prd_ends_at, prd_created_at)
    select 'Monto o teu servidor caseiro com Docker, backups e acesso remoto',
           'Transformo um PC antigo ou um mini-PC num servidor caseiro: Linux, Docker, a tua nuvem de ficheiros, um gestor de passwords e um servidor de media. Os backups ficam automáticos e cifrados, com uma cópia fora de casa. Configuro também o acesso remoto seguro (VPN), sem abrir portas no router. No fim tens uma sessão de 1 hora em que te explico tudo e um documento passo a passo para recuperares o sistema se algo correr mal. Presencial em Coimbra ou remoto, em qualquer ponto do país.',
           c.cat_id, u.usr_id, 'service', null, 70,
           'Coimbra', 40.2033, -8.4103, 'active',
           timestamp '2027-01-05 23:00' at time zone 'Europe/Lisbon',
           now() - interval '81 hours'
      from category c, users u
     where c.cat_name = 'Informática' and u.usr_email = 'tomaslebre@gmail.com'
       and not exists (select 1 from product p where p.prd_name = 'Monto o teu servidor caseiro com Docker, backups e acesso remoto' and p.prd_usr_id = u.usr_id)
    returning prd_id
), imagens as (
    insert into product_image (img_prd_id, img_path, img_is_primary)
    select novo.prd_id, i.caminho, i.principal from novo, (values ('uploads/seed/demo/homelab-1.jpg', true), ('uploads/seed/demo/homelab-2.jpg', false)) as i (caminho, principal)
)
insert into product_attribute (atr_prd_id, atr_name, atr_value)
select novo.prd_id, a.nome, a.valor from novo, (values ('Inclui', 'Docker, nuvem de ficheiros, passwords e media'), ('Backups', 'Automáticos, cifrados, com cópia externa'), ('Acesso', 'VPN, sem abrir portas'), ('Formato', 'Presencial (Coimbra) ou remoto')) as a (nome, valor);

