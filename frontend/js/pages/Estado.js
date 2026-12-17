// Página /estado: estado de cada componente, atualizado a cada 1,5 s.
(function () {
  const APIS = ['api1', 'api2'];
  const WORKERS = ['worker1', 'worker2'];
  const PG = ['pg-primary', 'pg-replica1', 'pg-replica2'];
  const POLL_MS = 1500;
  const OUTBOX_ALERT = 50; // alerta no feed a partir de 50

  const prev = { api: {}, pg: {}, rnodes: {}, leader: null, rabbit: null, conns: null, outboxHigh: false };
  const misses = {}, lastHealth = {};
  const dist = [];
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const st = (ok, txt) => `<span class="${ok === true ? 'up' : ok === false ? 'down' : 'warn'}">${txt}</span>`;

  const NOMES = { api1: 'Servidor 1', api2: 'Servidor 2' };
  let browserSrv; // undefined = ainda não verificado
  let homeSrv;    // servidor inicial deste browser

  // servidor do WebSocket deste browser (os pedidos HTTP vão para as 2 APIs)
  function setBrowserSrv(inst) {
    const box = $('#browser-srv');
    box.className = 'srv ' + (inst || 'none');
    box.textContent = inst ? `${NOMES[inst] || inst} (${inst})` : 'Sem servidor disponível';
    if (browserSrv !== undefined && browserSrv !== inst) {
      const de = browserSrv ? (NOMES[browserSrv] || browserSrv) : 'nenhum';
      const para = inst ? (NOMES[inst] || inst) : 'nenhum';
      event(`servidor atual: ${de} → ${para}`);
      box.classList.add('flash');
      setTimeout(() => box.classList.remove('flash'), 600);
    }
    browserSrv = inst;
    if (!homeSrv && inst) homeSrv = inst;
  }

  // ---- registo de eventos: auditoria do servidor (só admin) + eventos vistos por este browser
  const CATS = { seguranca: 'Segurança', lance: 'Lance', leilao: 'Leilão', carteira: 'Carteira', conta: 'Conta', sistema: 'Sistema', browser: 'Este browser' };
  const MAX_EVENTOS = 400;
  const eventos = [];          // { at: Date, instance, categoria, nivel, ator, ip, texto, novo }
  const vistos = new Set();    // uid dos eventos já mostrados
  const ativos = new Set(Object.keys(CATS));
  let ultimoId = 0;            // último aud_id recebido (o resto vem com ?after=)
  let carregado = false;       // a 1.ª carga não pisca
  let admin = null;            // null = ainda não se sabe

  function addEvento(e, uid) {
    if (uid) { if (vistos.has(uid)) return; vistos.add(uid); }
    eventos.push({ ...e, at: new Date(e.at), novo: carregado });
    eventos.sort((a, b) => b.at - a.at);
    if (eventos.length > MAX_EVENTOS) eventos.length = MAX_EVENTOS;
  }

  function renderFeed() {
    const hoje = new Date().toDateString();
    $('#feed').innerHTML = eventos.filter(e => ativos.has(e.categoria)).map(e => {
      const hora = e.at.toLocaleTimeString('pt-PT') + (e.at.toDateString() === hoje ? '' : ` ${e.at.toLocaleDateString('pt-PT')}`);
      const cls = [e.nivel === 'aviso' || e.nivel === 'erro' ? e.nivel : '', e.novo ? 'novo' : ''].join(' ').trim();
      return `<tr class="${cls}"><td>${hora}</td><td>${esc(e.instance)}</td><td><span class="tag ${esc(e.categoria)}">${esc(CATS[e.categoria] || e.categoria)}</span></td>` +
        `<td>${esc(e.ator || '—')}</td><td>${esc(e.ip || '—')}</td><td>${esc(e.texto)}</td></tr>`;
    }).join('') || `<tr><td colspan="6" class="muted">${admin === false ? 'O registo de auditoria só aparece com sessão de administrador.' : 'sem eventos'}</td></tr>`;
    eventos.forEach(e => { e.novo = false; });
  }

  function event(text) {
    addEvento({ at: new Date(), instance: 'browser', categoria: 'browser', nivel: /DOWN|desligado|nenhum/.test(text) ? 'aviso' : 'info', texto: text });
    renderFeed();
  }

  $('#feed-filtros').innerHTML = 'Mostrar: ' + Object.entries(CATS).map(([k, v]) =>
    `<label><input type="checkbox" data-cat="${k}" checked> <span class="tag ${k}">${v}</span></label>`).join('');
  $('#feed-filtros').addEventListener('change', ev => {
    const c = ev.target.dataset.cat;
    if (!c) return;
    if (ev.target.checked) ativos.add(c); else ativos.delete(c);
    renderFeed();
  });

  async function pollAuditoria() {
    if (!admin) return;
    const r = await getJson(`/api/cluster/events?after=${ultimoId}`, true).catch(() => null);
    if (!r || r.status !== 200 || !r.j) return;
    for (const e of r.j.events || []) {
      ultimoId = Math.max(ultimoId, Number(e.id) || 0);
      addEvento(e, e.uid);
    }
    for (const e of r.j.pending || []) addEvento(e, e.uid); // ainda por gravar (BD sem principal)
    renderFeed();
    carregado = true;
  }

  function renderAviso(status) {
    const box = $('#admin-aviso');
    if (status === 200) { box.hidden = true; return; }
    let user = null;
    try { user = JSON.parse(localStorage.getItem('user') || 'null'); } catch { user = null; }
    const quem = user && localStorage.getItem('token')
      ? `Tens sessão iniciada como <b>${esc(user.name)}</b> (${user.role === 'admin' ? 'administrador, mas a sessão já não é válida' : 'utilizador normal'}).`
      : 'Não tens sessão iniciada neste browser.';
    box.innerHTML = `<b>Base de dados, RabbitMQ, filas e registo de auditoria: só para administradores.</b><br>` +
      `${quem} Inicia sessão com uma conta de administrador (a password é a ADMIN_PASSWORD do .env).<br>` +
      `<a class="btn" href="../auth/Login.html?next=estado">Entrar como administrador</a>`;
    box.hidden = false;
  }

  function bytes(b) {
    if (b == null) return '—';
    if (b < 1024) return `${b} B`;
    if (b < 1048576) return `${(b / 1024).toFixed(1)} KB`;
    return `${(b / 1048576).toFixed(1)} MB`;
  }

  function uptime(s) {
    if (s == null) return '—';
    return s < 3600 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${Math.floor(s / 3600)} h ${Math.floor(s % 3600 / 60)} min`;
  }

  // os dois Nginx
  const NGINX = [{ name: 'nginx', port: 8080 }, { name: 'nginx2', port: 8081 }];
  const prevNginx = {};
  async function checkNginx() {
    const host = location.hostname;
    const here = Number(location.port || (location.protocol === 'https:' ? 443 : 80));
    if (!NGINX.some(n => n.port === here)) {
      // pelo link do Cloudflare só dá para ver o Nginx atual
      const ok = await fetch('/nginx-health', { cache: 'no-store' }).then(r => r.ok).catch(() => false);
      $('#nginx-nodes').innerHTML = `<tr><td>nginx <span class="muted">(entrada pública)</span></td>` +
        `<td><a href="/">${esc(host)}</a></td><td>${st(ok, ok ? 'UP' : 'DOWN')}</td></tr>`;
      if (prevNginx.publico !== undefined && prevNginx.publico !== ok) event(`entrada pública: ${ok ? 'UP' : 'DOWN'}`);
      prevNginx.publico = ok;
      return;
    }
    const res = await Promise.all(NGINX.map(n =>
      fetch(`${location.protocol}//${host}:${n.port}/nginx-health`, { cache: 'no-store', mode: 'cors' })
        .then(r => r.ok).catch(() => false)));
    $('#nginx-nodes').innerHTML = NGINX.map((n, i) =>
      `<tr><td>${n.name}${n.port === here ? ' <span class="muted">(esta página)</span>' : ''}</td>` +
      `<td><a href="${location.protocol}//${esc(host)}:${n.port}/">${esc(host)}:${n.port}</a></td>` +
      `<td>${st(res[i], res[i] ? 'UP' : 'DOWN')}</td></tr>`).join('');
    NGINX.forEach((n, i) => {
      if (prevNginx[n.name] !== undefined && prevNginx[n.name] !== res[i]) event(`${n.name} (porta ${n.port}): ${res[i] ? 'UP' : 'DOWN'}`);
      prevNginx[n.name] = res[i];
    });
  }

  // desenhar
  function renderNginx(nginxUp) {
    const count = n => dist.filter(d => d === n).length;
    $('#nginx').innerHTML = `<tr><td>${st(nginxUp, nginxUp ? 'UP' : 'DOWN')}</td>${APIS.map(n => `<td>${count(n)}</td>`).join('')}<td>${dist.length}</td></tr>`;
  }

  function renderApis(health) {
    $('#apis').innerHTML = APIS.map(n => {
      const h = health[n];
      if (!h) return `<tr><td>${n}</td><td>${st(false, 'DOWN')}</td><td colspan="7">—</td></tr>`;
      return `<tr><td>${n}</td><td>${st(true, 'UP')}</td><td>${esc(h.db_primary || '—')}</td><td>${esc(h.db_timeline ?? '—')}</td>
        <td>${st(h.db === 'up' ? true : h.db === 'read-only' ? null : false, esc(h.db))}</td><td>${h.realtime ? st(h.realtime === 'up', h.realtime === 'up' ? 'RabbitMQ' : 'só local') : '—'}</td>
        <td>${h.rabbitmq ? st(h.rabbitmq === 'up', h.rabbitmq === 'up' ? esc(h.rabbitmq_node || 'up') : esc(h.rabbitmq)) : '—'}</td><td>${h.job_leader ? 'sim' : ''}</td><td>${uptime(h.uptime_s)}</td></tr>`;
    }).join('');
  }

  function renderPg(cluster) {
    const nodes = {};
    (cluster?.nodes || []).forEach(x => { nodes[x.node] = x; });
    $('#pg').innerHTML = PG.map(n => {
      const x = nodes[n];
      if (!cluster) return `<tr><td>${n}</td><td colspan="7">${st(null, 'sem dados')}</td></tr>`;
      if (!x || !x.up) return `<tr><td>${n}</td><td>${st(false, 'DOWN')}</td><td colspan="6">—</td></tr>`;
      const role = x.role === 'principal' ? st(true, 'PRINCIPAL') : x.role === 'réplica' ? st(true, 'réplica') : st(null, esc(x.role));
      return `<tr><td>${n}</td><td>${role}</td><td>${esc(x.timeline ?? '—')}</td><td>${esc(x.lsn)}</td><td>${esc(x.upstream || '—')}</td>
        <td>${esc(x.receiver || '—')}</td><td>${x.in_recovery ? bytes(x.lag_bytes) : '—'}</td><td>${x.in_recovery ? '—' : esc(x.sync || '0')}</td></tr>`;
    }).join('');
  }

  function renderRabbit(cluster) {
    const r = cluster?.rabbitmq;
    const o = cluster?.outbox;
    if (!cluster) {
      $('#broker').innerHTML = `<tr><td>rabbitmq</td><td>${st(null, 'sem dados')}</td></tr>`;
      $('#queues').innerHTML = '';
      return;
    }
    const conns = new Set(r?.connections || []);
    const conn = n => (conns.has(n) ? st(true, 'ligado') : st(false, 'desligado'));
    const outbox = o == null ? st(null, 'sem dados')
      : o.pending === 0 ? st(true, '0 por publicar')
      : st(o.pending > OUTBOX_ALERT ? false : null, `${o.pending} por publicar (o mais antigo há ${o.oldest_pending_s ?? 0} s)`);
    $('#broker').innerHTML = [
      `<tr><td>Broker</td><td>${r?.up ? st(true, 'UP') : st(false, 'DOWN')} <span class="muted">${esc(r?.up ? `respondeu ${r.node} · v${r.version}` : r?.reason || '')}</span></td></tr>`,
      `<tr><td>Outbox (PostgreSQL)</td><td>${outbox}</td></tr>`,
      `<tr><td>Ligações das APIs</td><td>${APIS.map(n => `${n} ${conn(n)}`).join(' · ')}</td></tr>`,
      `<tr><td>Workers</td><td>${WORKERS.map(n => `${n} ${conn(n)}`).join(' · ')}</td></tr>`,
    ].join('');
    $('#queues').innerHTML = (r?.queues || []).map(q => {
      const backlog = q.ready > 0 && q.consumers === 0 ? false : q.ready > 0 ? null : true;
      const reps = q.replicas ? st(q.replicas.split('/')[0] === q.replicas.split('/')[1] ? true : null, esc(q.replicas)) : '—';
      return `<tr><td>${esc(q.name)}</td><td>${esc(q.type)}</td><td>${esc(q.leader || '—')}</td><td>${reps}</td><td class="num">${st(backlog, esc(q.ready))}</td><td class="num">${esc(q.unacked)}</td>
        <td class="num">${q.name.endsWith('.dlq') ? esc(q.consumers) : st(q.consumers > 0, esc(q.consumers))}</td><td class="num">${esc(q.in_rate)}</td><td class="num">${esc(q.out_rate)}</td></tr>`;
    }).join('') || `<tr><td colspan="9" class="muted">sem filas (RabbitMQ em baixo?)</td></tr>`;
  }

  const RABBIT = ['rabbitmq1', 'rabbitmq2', 'rabbitmq3'];
  function renderRabbitNodes(cluster) {
    const r = cluster?.rabbitmq;
    const nodes = {};
    (r?.nodes || []).forEach(n => { nodes[n.name] = n; });
    $('#rabbit-nodes').innerHTML = RABBIT.map(n => {
      if (!cluster) return `<tr><td>${n}</td><td>${st(null, 'sem dados')}</td><td>—</td></tr>`;
      if (!r?.up) return `<tr><td>${n}</td><td>${st(false, 'DOWN')}</td><td>—</td></tr>`;
      const x = nodes[n];
      const up = !!x?.running;
      return `<tr><td>${n}</td><td>${st(up, up ? 'UP' : 'DOWN')}</td><td>${up ? esc(x.connections) : '—'}</td></tr>`;
    }).join('');
  }

  function renderCommands(cluster) {
    const primary = (cluster?.nodes || []).find(x => x.role === 'principal')?.node || 'pg-primary';
    const other = PG.find(n => n !== primary);
    const srv = homeSrv || 'api1';
    $('#cmds').textContent = [
      `# Demonstração (8 passos): matar e voltar a ligar o servidor deste browser (${NOMES[srv] || srv})`,
      `docker compose kill ${srv}`,
      `docker compose start ${srv}`,
      '# Réplica da base de dados',
      `docker compose kill ${other}`,
      `docker compose start ${other}`,
      '# Principal da base de dados (failover automático)',
      `docker compose kill ${primary}`,
      `docker compose start ${primary}`,
      '# Nginx',
      'docker compose kill nginx',
      'docker compose start nginx',
      '# Workers',
      'docker compose kill worker1 worker2',
      'docker compose start worker1 worker2',
      '# RabbitMQ: um nó (o cluster continua)',
      'docker compose kill rabbitmq1',
      'docker compose start rabbitmq1',
      '# RabbitMQ: o cluster todo (eventos ficam no outbox)',
      'docker compose kill rabbitmq1 rabbitmq2 rabbitmq3',
      'docker compose start rabbitmq1 rabbitmq2 rabbitmq3',
      '# Carga',
      'docker compose exec -T api1 node scripts/stress-bids.js https://nginx 8 300 20',
      'docker compose exec -T api1 node scripts/bench-hot-auction.js https://nginx 20 900 40 50',
    ].join('\n');
  }

  function render(health, cluster, nginxUp) {
    renderNginx(nginxUp);
    renderApis(health);
    renderPg(cluster);
    renderRabbit(cluster);
    renderRabbitNodes(cluster);
    renderCommands(cluster);
  }

  // mudanças de estado para o feed
  function diff(health, cluster) {
    for (const n of APIS) {
      const up = !!health[n];
      if (prev.api[n] !== undefined && prev.api[n] !== up) event(`${n}: ${up ? 'UP' : 'DOWN'}`);
      prev.api[n] = up;
    }
    const leader = APIS.find(n => health[n]?.job_leader) || null;
    if (leader && prev.leader && leader !== prev.leader) event(`novo líder: ${leader}`);
    if (leader) prev.leader = leader;
    if (!cluster) return;
    for (const x of cluster.nodes) {
      const role = x.up ? x.role : 'DOWN';
      if (prev.pg[x.node] !== undefined && prev.pg[x.node] !== role) {
        event(`${x.node}: ${prev.pg[x.node]} -> ${role}${role === 'principal' ? ` (timeline ${x.timeline})` : ''}`);
      }
      prev.pg[x.node] = role;
    }
    for (const n of cluster.rabbitmq?.up ? cluster.rabbitmq.nodes || [] : []) {
      if (prev.rnodes[n.name] !== undefined && prev.rnodes[n.name] !== n.running) event(`${n.name}: ${n.running ? 'UP' : 'DOWN'}`);
      prev.rnodes[n.name] = n.running;
    }

    const rabbitUp = !!cluster.rabbitmq?.up;
    if (prev.rabbit !== null && prev.rabbit !== rabbitUp) event(`rabbitmq: ${rabbitUp ? 'UP' : 'DOWN'}`);
    prev.rabbit = rabbitUp;
    if (rabbitUp) {
      const conns = new Set(cluster.rabbitmq.connections || []);
      if (prev.conns) {
        for (const w of WORKERS) {
          if (prev.conns.has(w) !== conns.has(w)) event(`${w}: ${conns.has(w) ? 'ligado ao RabbitMQ' : 'desligado do RabbitMQ'}`);
        }
      }
      prev.conns = conns;
    }
    const pending = cluster.outbox?.pending ?? 0;
    if (!prev.outboxHigh && pending > OUTBOX_ALERT) event(`outbox: ${pending} eventos à espera de publicação`);
    if (prev.outboxHigh && pending === 0) event('outbox: tudo publicado');
    prev.outboxHigh = pending > OUTBOX_ALERT || (prev.outboxHigh && pending > 0);
  }

  // pedidos
  // o /api/cluster é só para administradores: vai com o token da sessão do site
  async function getJson(url, auth = false) {
    const token = auth ? localStorage.getItem('token') : null;
    const r = await fetch(url, { cache: 'no-store', headers: token ? { Authorization: `Bearer ${token}` } : {} });
    let j = null;
    try { j = await r.json(); } catch { j = null; }
    return { status: r.status, inst: r.headers.get('x-instance'), j };
  }

  async function poll() {
    const res = await Promise.all([
      ...APIS.map(n => getJson(`/_inst/${n}/health`).catch(() => null)),
      getJson('/api/cluster', true).catch(() => null),
    ]);
    const health = {};
    APIS.forEach((n, i) => {
      const r = res[i];
      if (r && r.j && r.j.instance === n) { misses[n] = 0; lastHealth[n] = r.j; }
      else misses[n] = (misses[n] || 0) + 1;
      if (misses[n] < 2 && lastHealth[n]) health[n] = lastHealth[n];
    });
    const cl = res[APIS.length];
    const cluster = cl && cl.status === 200 && cl.j && cl.j.nodes ? cl.j : null;
    if (cl && cl.inst) { dist.push(cl.inst); if (dist.length > 60) dist.shift(); }
    diff(health, cluster);
    render(health, cluster, !!cl);
    const semAcesso = cl && (cl.status === 401 || cl.status === 403);
    if (cl && cl.status === 200) admin = true;
    else if (semAcesso) admin = false;
    if (cl && cl.status !== 0) renderAviso(cl.status);
    $('#meta').textContent = `Atualizado às ${new Date().toLocaleTimeString('pt-PT')}` +
      (semAcesso ? ' · sem sessão de administrador: ver o aviso abaixo' : '') +
      (cluster ? ` · /api/cluster respondido por ${cl.inst || '?'}` : '');
    await pollAuditoria();
    if (admin === false) renderFeed();
  }

  $('#btn-traffic').addEventListener('click', async () => {
    const r = await Promise.all(Array.from({ length: 30 }, () =>
      fetch('/api/stats/home', { cache: 'no-store', credentials: 'omit' }).then(x => x.headers.get('x-instance')).catch(() => null)));
    r.forEach(i => { if (i) dist.push(i); });
    while (dist.length > 60) dist.shift();
    event(`30 pedidos: ${APIS.map(a => `${a}=${r.filter(x => x === a).length}`).join(' ')}`);
  });

  // tempo real
  if (typeof io === 'function') {
    const s = io({ transports: ['websocket'] });
    s.on('connect', () => s.emit('dashboard:join'));
    s.on('hello', h => {
      $('#ws').innerHTML = `<tr><td>Estado</td><td>${st(true, 'ligado')}</td></tr><tr><td>Instância</td><td>${esc(h.instance)}</td></tr>`;
      event(`websocket ligado a ${h.instance}`);
      setBrowserSrv(h.instance);
    });
    s.on('disconnect', () => {
      $('#ws').innerHTML = `<tr><td>Estado</td><td>${st(false, 'desligado')}</td></tr>`;
      event('websocket desligado');
      setBrowserSrv(null);
    });
    s.on('bid:new', e => { if (!admin) event(`lance: leilão #${e.product_id}, ${e.amount} €, ${e.bidder_name}, via ${e.instance}`); });
    s.on('auction:closed', e => event(`fecho: leilão #${e.product_id} (${e.status}), via ${e.instance}`));
  }

  poll();
  setInterval(poll, POLL_MS);
  checkNginx();
  setInterval(checkNginx, POLL_MS);
})();
