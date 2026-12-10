// Sessão: token, utilizador e avatar
window.NB = window.NB || {};

NB.getCurrentUser = function () {
    try {
        const user = JSON.parse(localStorage.getItem('user') || 'null');
        if (!user) return null;
        const token = localStorage.getItem('token');
        if (token) user.token = token;
        return user;
    } catch (e) {
        return null;
    }
};

// logout também no servidor (o token deixa de ser aceite)
NB.logout = function () {
    const token = localStorage.getItem('token');
    if (token && NB.BASE_URL) {
        try {
            fetch(`${NB.BASE_URL}/api/auth/logout.php`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${token}` },
                keepalive: true,
            }).catch(() => {});
        } catch (_) { /* fetch indisponível: segue para o logout local */ }
    }
    localStorage.removeItem('user');
    localStorage.removeItem('token');
    window.location.href = NB._path('index.html');
};

NB.requireAuth = function (redirectUrl) {
    const user = NB.getCurrentUser();
    if (!user) {
        if (redirectUrl) window.location.href = redirectUrl;
        return null;
    }
    return user;
};

NB.defaultAvatarUrl = function () {
    const match = location.pathname.match(/\/html\/(.*)$/);
    const depth = match ? match[1].split('/').length - 1 : 0;
    return '../'.repeat(depth + 1) + 'img/avatar-placeholder.png';
};

// URL do avatar a partir do caminho na BD (ou o placeholder)
NB.avatarSrc = function (path) {
    if (!path) return NB.defaultAvatarUrl();
    const s = String(path).trim();
    if (!s) return NB.defaultAvatarUrl();
    if (/^https?:\/\//i.test(s)) return s;
    if (s.startsWith('../') || s.startsWith('/')) return s;
    return `${NB.BASE_URL}/${s.replace(/^\/+/, '')}`;
};

// avatar do utilizador guardado no localStorage
NB.avatarUrl = function (user) {
    if (user?.avatar) return user.avatar;
    if (user?.photo)  return NB.avatarSrc(user.photo);
    return NB.defaultAvatarUrl();
};

// se a imagem falhar mostra o placeholder
NB.avatarFallbackAttr = function () {
    const ph = NB.defaultAvatarUrl().replace(/'/g, "\\'");
    return `onerror="this.onerror=null;this.src='${ph}'"`;
};
