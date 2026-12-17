// Login. Com 2FA ativa pede depois o código de 6 dígitos.
let desafio2FA = null;

document.getElementById('LoginPage').addEventListener('submit', async function (e) {
    e.preventDefault();

    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;

    try {
        const data = await NB.apiPost('/api/auth/login.php', { email, password });

        if (data.status === 'success') {
            iniciarSessao(data);
        } else if (data.status === '2fa_required') {
            desafio2FA = data.challenge;
            mostrarPasso2();
        } else {
            mostrarErro('login-erro', data.message || 'Credenciais inválidas');
        }
    } catch (err) {
        mostrarErro('login-erro', 'Erro de ligação ao servidor');
    }
});

document.getElementById('Login2FA').addEventListener('submit', async function (e) {
    e.preventDefault();

    const code = document.getElementById('codigo-2fa').value.replace(/\s/g, '');

    try {
        const data = await NB.apiPost('/api/auth/login_2fa.php', { challenge: desafio2FA, code });

        if (data.status === 'success') {
            iniciarSessao(data);
        } else if (/expirou/i.test(data.message || '')) {
            voltarAoPasso1(data.message);
        } else {
            mostrarErro('login-2fa-erro', data.message || 'Código inválido');
            document.getElementById('codigo-2fa').select();
        }
    } catch (err) {
        mostrarErro('login-2fa-erro', 'Erro de ligação ao servidor');
    }
});

document.getElementById('login-2fa-voltar').addEventListener('click', () => voltarAoPasso1(''));

function iniciarSessao(data) {
    localStorage.setItem('token', data.token);
    localStorage.setItem('user', JSON.stringify(data.user));
    // ?next=estado: volta à página /estado (só destinos conhecidos, nunca um URL qualquer)
    const destinos = { estado: '../pages/Estado.html' };
    const next = new URLSearchParams(location.search).get('next');
    window.location.href = destinos[next] || '../pages/index.html';
}

function mostrarPasso2() {
    document.getElementById('LoginPage').hidden = true;
    document.getElementById('Login2FA').hidden = false;
    mostrarErro('login-2fa-erro', '');
    document.getElementById('codigo-2fa').value = '';
    document.getElementById('codigo-2fa').focus();
}

function voltarAoPasso1(msg) {
    desafio2FA = null;
    document.getElementById('Login2FA').hidden = true;
    document.getElementById('LoginPage').hidden = false;
    document.getElementById('password').value = '';
    mostrarErro('login-erro', msg);
    document.getElementById('password').focus();
}

function mostrarErro(id, msg) {
    document.getElementById(id).textContent = msg;
}
