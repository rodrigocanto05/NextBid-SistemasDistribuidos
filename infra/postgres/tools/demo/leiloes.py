# Leilões de demonstração do NextBid (apresentação final).
# Todos terminam a 5 de janeiro de 2027 (hora de Lisboa), a horas diferentes.

FIM = '2027-01-05'

LEILOES = [
    # ---------------- produtos ----------------
    dict(
        slug='espresso', tipo='product', cat='Casa', vendedor='luisquirim@gmail.com',
        titulo='Máquina de espresso de alavanca, restaurada à mão',
        descricao=(
            'Máquina de espresso de alavanca dos anos 70, em latão cromado, que passei o inverno a restaurar peça a peça: '
            'juntas e vedantes novos, resistência testada e caldeira descalcificada. Não tem bomba nem ecrãs, e é por isso '
            'que o café sai tão bom. Controlas a pressão com o braço e, ao fim de três ou quatro cafés, já sabes quanto puxar. '
            'Leva com ela o porta-filtro duplo, um calcador de alumínio e duas chávenas de faiança. '
            'Funciona a 230 V e aquece em cerca de 8 minutos. Pode ser vista a funcionar em Sintra antes de licitar.'
        ),
        condicao='good', preco=180, local='Sintra', lat=38.8029, lng=-9.3817, hora='18:00',
        atributos=[('Material', 'Latão cromado'), ('Capacidade da caldeira', '0,8 L'), ('Alimentação', '230 V'), ('Inclui', 'Porta-filtro, calcador e 2 chávenas')],
        cor=(0.55, 0.33, 0.18),
    ),
    dict(
        slug='bicicleta', tipo='product', cat='Desporto', vendedor='pauloencomendas@gmail.com',
        titulo='Bicicleta de estrada em aço Reynolds, anos 80, afinada para rolar',
        descricao=(
            'Quadro de aço Reynolds 531 com soldaduras de casquilho, daquelas bicicletas que já não se fazem. '
            'Foi totalmente desmontada: caixa de direção e cubos com rolamentos novos, cabos e espigões trocados, '
            'pneus 700x25 com 200 km. As mudanças são de manete no tubo diagonal (2x6) e entram sem hesitar. '
            'Tem riscos de época no quadro, que deixei de propósito porque fazem parte da história dela. '
            'Ideal para quem quer começar no ciclismo de estrada sem gastar uma fortuna, ou para colecionadores. Tamanho 56 (1,75 m a 1,85 m).'
        ),
        condicao='good', preco=220, local='Almada', lat=38.6790, lng=-9.1569, hora='18:20',
        atributos=[('Quadro', 'Aço Reynolds 531, tamanho 56'), ('Transmissão', '2x6, manetes no quadro'), ('Pneus', '700x25, quase novos'), ('Peso', '10,4 kg')],
        cor=(0.75, 0.16, 0.16),
    ),
    dict(
        slug='camara', tipo='product', cat='Colecionáveis', vendedor='dexpaulo@hotmail.com',
        titulo='Câmara analógica 35 mm com duas objetivas e saco de couro',
        descricao=(
            'Câmara reflex de rolo, totalmente mecânica: dispara a todas as velocidades mesmo sem pilha (a pilha só serve para o fotómetro). '
            'Vem com uma 50 mm f/1.8 muito nítida e uma 135 mm f/2.8 boa para retrato, ambas sem fungos nem riscos. '
            'Fiz um rolo de teste no mês passado e as fotos de exemplo estão disponíveis por mensagem. '
            'Inclui o saco de couro original, a alça e uma tampa de objetiva extra. '
            'Ótima para quem quer entrar na fotografia analógica com uma máquina fiável e fácil de reparar.'
        ),
        condicao='good', preco=140, local='Loures', lat=38.8309, lng=-9.1685, hora='18:40',
        atributos=[('Formato', '35 mm (rolo)'), ('Objetivas', '50 mm f/1.8 e 135 mm f/2.8'), ('Obturador', 'Mecânico, 1 s a 1/1000'), ('Inclui', 'Saco de couro e alça')],
        cor=(0.20, 0.22, 0.26),
    ),
    dict(
        slug='giradiscos', tipo='product', cat='Música', vendedor='sandra@hotmail.com',
        titulo='Gira-discos de correia + 25 vinis de música portuguesa',
        descricao=(
            'Gira-discos de tração por correia com braço em S, célula nova e pré-amplificador incluído: liga a qualquer coluna ativa. '
            'O lote traz 25 LP que fui juntando em feiras da ladra: fado de Coimbra e de Lisboa, rock português dos anos 80, '
            'cantores de intervenção e duas edições raras de música tradicional do Minho. '
            'Todos os discos foram lavados e estão em capas interiores novas. '
            'Vendo tudo junto porque vou mudar para uma casa mais pequena e não há espaço. A lista completa dos discos está nas fotos.'
        ),
        condicao='good', preco=160, local='Oeiras', lat=38.6979, lng=-9.3017, hora='19:00',
        atributos=[('Tração', 'Correia, 33 e 45 rpm'), ('Célula', 'Nova (MM)'), ('Discos', '25 LP de música portuguesa'), ('Inclui', 'Pré-amplificador phono')],
        cor=(0.47, 0.20, 0.55),
    ),
    dict(
        slug='azulejos', tipo='product', cat='Antiguidades', vendedor='jocy12@gmail.com',
        titulo='Painel de 12 azulejos do século XIX, recuperados de uma casa em Setúbal',
        descricao=(
            'Doze azulejos de padrão azul e branco, pintados à mão, que saíram da fachada de uma casa de Setúbal antes da demolição '
            '(tenho a autorização do proprietário). Foram limpos da argamassa e da sujidade, sem uso de ácidos, por uma conservadora. '
            'Juntos formam um painel de 3x4 com o padrão completo. Dois têm pequenas falhas no vidrado, num dos cantos, que se veem nas fotos. '
            'Ficam lindíssimos emoldurados numa parede de sala ou de cozinha. Entrego em mão, embalados um a um.'
        ),
        condicao='used', preco=350, local='Setúbal', lat=38.5244, lng=-8.8882, hora='19:20',
        atributos=[('Época', 'Século XIX (c. 1870)'), ('Quantidade', '12 azulejos, painel 3x4'), ('Medida', '14 x 14 cm cada'), ('Estado', '2 com pequenas falhas no vidrado')],
        cor=(0.12, 0.30, 0.62),
    ),
    dict(
        slug='teclado', tipo='product', cat='Eletrónica', vendedor='rodrigocanto@hotmail.com',
        titulo='Teclado mecânico 75% montado à mão, switches lubrificados',
        descricao=(
            'Teclado mecânico compacto (75%) que montei para programar: estrutura em alumínio, placa com junta de espuma, '
            'switches lineares lubrificados um a um e estabilizadores afinados, para não chocalharem na barra de espaço. '
            'Teclas em PBT com legendas em português (tem ç e acentos no sítio certo). '
            'Liga por USB-C ou Bluetooth a três dispositivos e a bateria dura duas semanas de uso normal. '
            'Usei-o três meses. Vendo porque montei outro (sim, é um vício).'
        ),
        condicao='like new', preco=90, local='Lisboa', lat=38.7223, lng=-9.1393, hora='19:40',
        atributos=[('Formato', '75% (84 teclas), layout PT'), ('Switches', 'Lineares, lubrificados'), ('Ligação', 'USB-C e Bluetooth (3 dispositivos)'), ('Estrutura', 'Alumínio anodizado')],
        cor=(0.13, 0.45, 0.42),
    ),
    dict(
        slug='consola', tipo='product', cat='Videojogos', vendedor='mrmartim@hotmail.com',
        titulo='Consola portátil retro com ecrã IPS e bateria recarregável',
        descricao=(
            'Consola portátil dos anos 90 que modifiquei: ecrã IPS retroiluminado (dá para jogar à noite!), '
            'bateria de lítio que carrega por USB-C, colunas novas e carcaça transparente em roxo. '
            'Os botões têm membranas novas e respondem como no primeiro dia. '
            'Vai com 3 cartuchos originais: um de plataformas, um de puzzle e um RPG de captura de monstros. '
            'Testei todos os jogos e todos guardam o progresso. Um presente perfeito para quem cresceu nos anos 90.'
        ),
        condicao='like new', preco=75, local='Braga', lat=41.5454, lng=-8.4265, hora='20:00',
        atributos=[('Ecrã', 'IPS retroiluminado'), ('Bateria', 'Lítio, carrega por USB-C'), ('Carcaça', 'Transparente roxa (nova)'), ('Inclui', '3 cartuchos originais')],
        cor=(0.42, 0.25, 0.70),
    ),
    dict(
        slug='relogio', tipo='product', cat='Relógios & Joias', vendedor='miguelsantos@gmail.com',
        titulo='Relógio de bolso em prata (c. 1920), revisto por relojoeiro',
        descricao=(
            'Relógio de bolso de corda manual com caixa em prata contrastada e mostrador de esmalte com numeração romana. '
            'Foi revisto este ano por um relojoeiro de Faro: limpo, oleado e afinado, atrasa menos de um minuto por dia. '
            'A tampa traseira tem uma dedicatória gravada à mão, datada de 1923, que lhe dá ainda mais carácter. '
            'Vem com corrente em prata e um estojo de veludo. Envio a fatura da revisão a quem ganhar o leilão.'
        ),
        condicao='good', preco=260, local='Faro', lat=37.0194, lng=-7.9304, hora='20:20',
        atributos=[('Caixa', 'Prata contrastada, 50 mm'), ('Movimento', 'Corda manual, revisto em 2026'), ('Mostrador', 'Esmalte, numeração romana'), ('Inclui', 'Corrente em prata e estojo')],
        cor=(0.50, 0.52, 0.56),
    ),
    dict(
        slug='eca', tipo='product', cat='Livros', vendedor='mf2006@gmail.com',
        titulo='Obras de Eça de Queirós em 15 volumes encadernados (anos 40)',
        descricao=(
            'Coleção de obras de Eça de Queirós em 15 volumes, numa edição dos anos 40 com encadernação em pele e letras douradas na lombada. '
            'Estão todos os romances principais, como Os Maias, O Primo Basílio, A Cidade e as Serras e A Relíquia, e ainda contos e crónicas. '
            'As páginas têm o amarelado próprio da idade, mas não faltam folhas nem há sublinhados. '
            'É a coleção da biblioteca do meu avô, que guardei com carinho. Prefiro que vá para alguém que a vá ler, e não para uma prateleira.'
        ),
        condicao='used', preco=120, local='Cascais', lat=38.6979, lng=-9.4215, hora='20:40',
        atributos=[('Volumes', '15, encadernados em pele'), ('Edição', 'Anos 40'), ('Estado', 'Sem folhas em falta nem sublinhados'), ('Língua', 'Português')],
        cor=(0.45, 0.10, 0.12),
    ),
    dict(
        slug='pintura', tipo='product', cat='Arte', vendedor='inescarvalho@hotmail.com',
        titulo='Pintura a óleo original "Ribeira ao fim da tarde" (60x40 cm)',
        descricao=(
            'Pintura a óleo sobre tela feita por mim este outono, do lado de Gaia, com a Ribeira do Porto e a ponte ao fim da tarde. '
            'Usei uma paleta quente, com laranjas e azuis profundos, e muita textura no casario. '
            'A tela tem chassis de madeira e as margens pintadas, por isso pode ser pendurada sem moldura. '
            'Está assinada e datada na frente e leva certificado de autenticidade assinado no verso. '
            'É uma peça única: não há reproduções nem impressões.'
        ),
        condicao='new', preco=200, local='Porto', lat=41.1579, lng=-8.6291, hora='21:00',
        atributos=[('Técnica', 'Óleo sobre tela'), ('Dimensões', '60 x 40 cm'), ('Assinatura', 'Assinada e datada (2026)'), ('Inclui', 'Certificado de autenticidade')],
        cor=(0.85, 0.45, 0.15),
    ),
    # ---------------- serviços ----------------
    dict(
        slug='sistemas-distribuidos', tipo='service', cat='Explicações', vendedor='rodrigodaibert@hotmail.com',
        titulo='Explicações de Sistemas Distribuídos: replicação, consenso e filas',
        descricao=(
            'Pack de 4 sessões de 90 minutos para quem tem exame ou projeto de Sistemas Distribuídos. '
            'Abordamos replicação síncrona e assíncrona, eleição de líder, failover, consistência, filas de mensagens (RabbitMQ), '
            'idempotência e o padrão outbox. Tudo com exemplos práticos em Docker que ficam contigo no fim. '
            'Explico com diagramas e com um sistema real a correr: matamos servidores e vemos o que acontece. '
            'Sessões presenciais na Amadora ou online, ao horário que te der mais jeito.'
        ),
        condicao=None, preco=60, local='Amadora', lat=38.7538, lng=-9.2308, hora='21:20',
        atributos=[('Duração', '4 sessões de 90 min'), ('Formato', 'Presencial (Amadora) ou online'), ('Nível', 'Licenciatura (2.º e 3.º ano)'), ('Inclui', 'Exemplos em Docker para levar')],
        cor=(0.16, 0.40, 0.75),
    ),
    dict(
        slug='fotografia-noturna', tipo='service', cat='Aulas e workshops', vendedor='dexpaulo@hotmail.com',
        titulo='Workshop de fotografia noturna em Lisboa (grupo de 6)',
        descricao=(
            'Uma noite a fotografar Lisboa: começamos no Miradouro de Santa Catarina ao pôr do sol e acabamos junto ao rio, já de noite. '
            'Ensino exposições longas, rastos de luz dos carros e do elétrico, foco manual no escuro e como evitar fotos tremidas. '
            'Funciona com qualquer câmara que tenha modo manual, até alguns telemóveis. Empresto tripés a quem não tiver. '
            'O grupo tem no máximo 6 pessoas para ter tempo para todos. A data é combinada com quem ganhar, entre janeiro e março.'
        ),
        condicao=None, preco=45, local='Lisboa', lat=38.7106, lng=-9.1470, hora='21:40',
        atributos=[('Duração', '4 horas (fim de tarde e noite)'), ('Grupo', 'Até 6 pessoas'), ('Material', 'Câmara com modo manual; tripé emprestado'), ('Data', 'A combinar, janeiro a março')],
        cor=(0.10, 0.12, 0.30),
    ),
    dict(
        slug='guitarra-portuguesa', tipo='service', cat='Aulas e workshops', vendedor='sandra@hotmail.com',
        titulo='8 aulas de guitarra portuguesa para principiantes',
        descricao=(
            'Sempre quiseste tocar guitarra portuguesa? Em 8 aulas individuais aprendes a afinação, a técnica de dedilho com unhas, '
            'as primeiras escalas e duas variações tradicionais de fado. '
            'Não precisas de saber ler música: uso tablaturas e gravo cada exercício para treinares em casa. '
            'Se ainda não tens guitarra, empresto uma durante o primeiro mês. '
            'Aulas de 60 minutos em Oeiras, ao fim da tarde ou ao sábado de manhã.'
        ),
        condicao=None, preco=80, local='Oeiras', lat=38.6979, lng=-9.3017, hora='22:00',
        atributos=[('Duração', '8 aulas de 60 min'), ('Formato', 'Individual, presencial em Oeiras'), ('Nível', 'Principiante (sem saber ler música)'), ('Inclui', 'Guitarra emprestada no 1.º mês')],
        cor=(0.60, 0.38, 0.15),
    ),
    dict(
        slug='revisao-relatorios', tipo='service', cat='Apoio académico', vendedor='patriciadaibert@hotmail.com',
        titulo='Revisão de relatório de estágio ou tese (até 60 páginas)',
        descricao=(
            'Revejo o teu relatório de estágio, dissertação ou trabalho final até 60 páginas: ortografia e gramática (AO90), '
            'coerência dos capítulos, clareza das frases e formatação das referências (APA ou IEEE). '
            'Devolvo o documento com as alterações controladas no Word e uma lista das 10 correções mais importantes. '
            'Entrega em 5 dias úteis, com uma segunda leitura gratuita depois de aplicares as correções. '
            'Trabalho há 6 anos a rever relatórios técnicos e académicos.'
        ),
        condicao=None, preco=50, local='Lisboa', lat=38.7369, lng=-9.1427, hora='22:20',
        atributos=[('Extensão', 'Até 60 páginas'), ('Inclui', 'Ortografia, estrutura e referências APA ou IEEE'), ('Prazo', '5 dias úteis'), ('Extra', '2.ª leitura gratuita')],
        cor=(0.18, 0.50, 0.30),
    ),
    dict(
        slug='identidade-visual', tipo='service', cat='Design e multimédia', vendedor='beatrizlopes@gmail.com',
        titulo='Identidade visual para pequeno negócio: logótipo, cores e cartões',
        descricao=(
            'Crio a identidade visual do teu café, loja ou projeto: três propostas de logótipo à tua escolha, uma paleta de cores, '
            'a combinação de tipos de letra e um guia simples de utilização num PDF. '
            'Inclui o design de cartões de visita e de uma imagem para o perfil das redes sociais. '
            'Começamos com uma conversa de 30 minutos para perceber o teu negócio, e tens duas rondas de alterações. '
            'Recebes os ficheiros prontos a usar (SVG, PNG e PDF), em 10 dias úteis.'
        ),
        condicao=None, preco=120, local='Lisboa', lat=38.7480, lng=-9.1530, hora='22:40',
        atributos=[('Entregáveis', 'Logótipo, paleta, tipos de letra e cartões'), ('Propostas', '3 logótipos e 2 rondas de alterações'), ('Ficheiros', 'SVG, PNG e PDF'), ('Prazo', '10 dias úteis')],
        cor=(0.85, 0.25, 0.45),
    ),
    dict(
        slug='homelab', tipo='service', cat='Informática', vendedor='tomaslebre@gmail.com',
        titulo='Monto o teu servidor caseiro com Docker, backups e acesso remoto',
        descricao=(
            'Transformo um PC antigo ou um mini-PC num servidor caseiro: Linux, Docker, a tua nuvem de ficheiros, '
            'um gestor de passwords e um servidor de media. Os backups ficam automáticos e cifrados, com uma cópia fora de casa. '
            'Configuro também o acesso remoto seguro (VPN), sem abrir portas no router. '
            'No fim tens uma sessão de 1 hora em que te explico tudo e um documento passo a passo para recuperares o sistema se algo correr mal. '
            'Presencial em Coimbra ou remoto, em qualquer ponto do país.'
        ),
        condicao=None, preco=70, local='Coimbra', lat=40.2033, lng=-8.4103, hora='23:00',
        atributos=[('Inclui', 'Docker, nuvem de ficheiros, passwords e media'), ('Backups', 'Automáticos, cifrados, com cópia externa'), ('Acesso', 'VPN, sem abrir portas'), ('Formato', 'Presencial (Coimbra) ou remoto')],
        cor=(0.10, 0.45, 0.55),
    ),
]
