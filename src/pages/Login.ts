// ============================================================
// PÁGINA: Login (Urna)
// ------------------------------------------------------------
// Só admin pode logar. Outros roles são bloqueados.
// Após o login, vai pra tela de placar (/placar).
// ============================================================

import { Input } from '../components/Input';
import { Button } from '../components/Button';
import { navigate } from '../lib/router';
import { api, ApiError } from '../lib/api';
import { session } from '../lib/session';

export function LoginPage(): void {
    const app = document.querySelector<HTMLDivElement>('#app');
    if (!app) throw new Error('Elemento #app não foi encontrado');
    app.innerHTML = '';

    const main = document.createElement('main');
    main.className =
        'min-h-screen min-h-dvh flex flex-col items-center justify-center p-6';

    // -- Cabeçalho --
    const header = document.createElement('header');
    header.className = 'text-center mb-10';
    header.innerHTML = `
    <div class="text-7xl mb-6">🎤</div>
    <h1 class="text-4xl font-black text-trofeu-500 mb-2">Urna · Liga de Rompimento</h1>
    <p class="text-arena-500 text-base">Entre com a sua conta de administrador</p>
  `;

    // -- Formulário --
    const form = document.createElement('form');
    form.className = 'flex flex-col gap-4 w-full max-w-md';
    form.noValidate = true;

    form.addEventListener('submit', (e) => e.preventDefault());

    const emailInput = Input({
        label: 'Email',
        type: 'email',
        placeholder: 'seu@email.com',
        required: true,
    });

    const passwordInput = Input({
        label: 'Password',
        type: 'password',
        placeholder: '••••••••',
        required: true,
    });

    const btnSubmit = Button({
        label: 'Entrar',
        variant: 'primary',
        onClick: async () => {
            emailInput.clearError();
            passwordInput.clearError();

            const email = emailInput.getValue().trim();
            const password = passwordInput.getValue();

            if (!email) {
                emailInput.setError('Informe o seu email');
                return;
            }
            if (!password) {
                passwordInput.setError('Informe a password');
                return;
            }

            try {
                const resposta = await api.login(email, password);
                session.setAuth(resposta);

                // Só admin pode entrar na urna
                const user = session.getUser();
                if (!user || user.role !== 'Admin') {
                    session.clear();
                    passwordInput.setError('Esta tela é apenas para administradores.');
                    return;
                }

                navigate('/placar');
            } catch (err) {
                // Mostra a mensagem exata que o backend enviou
                // (cobre 401 senha errada, 403 bloqueado, 429 rate limit, etc.)
                const msg = err instanceof ApiError
                    ? err.message
                    : 'Erro ao entrar. Tente novamente.';


                passwordInput.setError(msg);
            }
        },
    });

    // -- Monta árvore --
    form.appendChild(emailInput.element);
    form.appendChild(passwordInput.element);
    form.appendChild(btnSubmit);

    main.appendChild(header);
    main.appendChild(form);
    app.appendChild(main);
}