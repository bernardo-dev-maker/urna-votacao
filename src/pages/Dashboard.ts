// ============================================================
// PÁGINA: Placar (Urna)
// ------------------------------------------------------------
// Estados:
//   1. Loading
//   2. Aguardando
//   3. Ao Vivo
//   4. Celebração (persiste por 30 min OU até evento novo ativar)
//   5. Sessão expirada
// ============================================================

import { api } from '../lib/api';
import { session } from '../lib/session';
import { navigate } from '../lib/router';
import type { Evento, GladiadorComVotos, FinishedEvent } from '../lib/type';

// ------------------------------------------------------------
// CONFIGURAÇÕES
// ------------------------------------------------------------

const INTERVALO_POLLING_MS = 8000;
const MAX_FALHAS_ANTES_AVISO = 3;
const MAX_IDADE_EVENTO_LOCAL_MS = 12 * 60 * 60 * 1000; // 12h
const DURACAO_CELEBRACAO_MS = 24 * 60 * 60 * 1000;           // 30 min

// ------------------------------------------------------------
// ESTADO EM MEMÓRIA (fonte primária)
// ------------------------------------------------------------

let intervalPolling: number | null = null;
let falhasConsecutivas = 0;
let ultimaAtualizacao: Date | null = null;

// Celebração ativa em memória (sobrevive enquanto a aba está aberta)
let celebracaoAtiva: { eventId: string; ts: number } | null = null;

const KEY_LAST_EVENT = 'urna:last_event';
const KEY_CELEBRATION = 'urna:celebration';

// ------------------------------------------------------------
// PÁGINA PRINCIPAL
// ------------------------------------------------------------

export async function PlacarPage(): Promise<void> {
    const app = document.querySelector<HTMLDivElement>('#app');
    if (!app) throw new Error('Elemento #app não foi encontrado');
    app.innerHTML = '';

    if (!session.isLoggedIn()) {
        navigate('/');
        return;
    }

    const user = session.getUser();
    if (!user || user.role !== 'Admin') {
        session.clear();
        navigate('/');
        return;
    }

    falhasConsecutivas = 0;
    ultimaAtualizacao = null;

    // Restaura celebração ativa do localStorage (caso tenha recarregado a aba)
    celebracaoAtiva = obterCelebracaoStorage();
    console.log('[urna] Celebração restaurada:', celebracaoAtiva);

    renderLoading(app);
    await atualizar(app);
    iniciarPolling(app);

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('beforeunload', pararPolling);
}

function handleVisibility(): void {
    if (document.hidden) return;
    const app = document.querySelector<HTMLDivElement>('#app');
    if (!app) return;
    atualizar(app);
}

// ------------------------------------------------------------
// POLLING
// ------------------------------------------------------------

function iniciarPolling(app: HTMLDivElement): void {
    pararPolling();
    intervalPolling = window.setInterval(() => {
        atualizar(app);
    }, INTERVALO_POLLING_MS);
}

function pararPolling(): void {
    if (intervalPolling) {
        clearInterval(intervalPolling);
        intervalPolling = null;
    }
}

async function atualizar(app: HTMLDivElement): Promise<void> {
    try {
        const evento = await api.getEventoAtivo();
        const gladiadores = await api.getPlacar(evento.id);

        // SUCESSO: evento ativo
        falhasConsecutivas = 0;
        ultimaAtualizacao = new Date();
        guardarUltimoEvento(evento.id);

        // Se tínhamos celebração ativa, agora apareceu evento novo → limpa
        if (celebracaoAtiva) {
     
            celebracaoAtiva = null;
            limparCelebracaoStorage();
        }

        renderPlacarAtivo(app, evento, gladiadores);
        removerAvisoReconectando();
    } catch (err: any) {
        // 401 — sessão expirada
        if (err?.status === 401) {
            console.log('[urna] 401 — sessão expirada');
            pararPolling();
            renderAvisoSessao(app);
            return;
        }

        // 404 — sem evento ativo
        if (err?.status === 404) {
            // Já temos celebração ativa? Re-renderiza (sobrevive a reload)
            if (celebracaoAtiva) {
                console.log('[urna] Celebração ativa, re-renderizando');
                try {
                    const encerrados = await api.getEventosEncerrados();
                    const evento = encerrados.find((e) => e.id === celebracaoAtiva!.eventId);

                    if (evento) {
                        const gladiadores = await api.getPlacar(evento.id);
                        renderVencedor(app, evento, gladiadores);
                    } else {
                        // Evento sumiu da lista → limpa e volta pra "aguardando"
                        celebracaoAtiva = null;
                        limparCelebracaoStorage();
                        limparUltimoEvento();
                        renderAguardando(app);
                    }
                } catch {
                    // Se falhar a busca, mantém "Aguardando" como fallback
                    renderAguardando(app);
                }
                removerAvisoReconectando();
                return;
            }

            // Tenta criar celebração com o último evento conhecido
            const ultimoEventoId = obterUltimoEventoValido();
            console.log('[urna] 404 detectado. Último evento:', ultimoEventoId);

            if (ultimoEventoId) {
                await renderCelebracao(app, ultimoEventoId);
                return;
            }

            console.log('[urna] Sem último evento → Aguardando');
            renderAguardando(app);
            removerAvisoReconectando();
            return;
        }

        // Falha de rede / servidor
        falhasConsecutivas++;
        if (falhasConsecutivas >= MAX_FALHAS_ANTES_AVISO) {
            mostrarAvisoReconectando();
        }
    }
}

// ------------------------------------------------------------
// PERSISTÊNCIA: último evento
// ------------------------------------------------------------

function guardarUltimoEvento(eventoId: string): void {
    localStorage.setItem(
        KEY_LAST_EVENT,
        JSON.stringify({ id: eventoId, ts: Date.now() }),
    );
}

function obterUltimoEventoValido(): string | null {
    const raw = localStorage.getItem(KEY_LAST_EVENT);
    if (!raw) return null;
    try {
        const dados = JSON.parse(raw);
        if (!dados.id || !dados.ts) return null;
        const idade = Date.now() - dados.ts;
        if (idade > MAX_IDADE_EVENTO_LOCAL_MS) {
            localStorage.removeItem(KEY_LAST_EVENT);
            return null;
        }
        return dados.id;
    } catch {
        localStorage.removeItem(KEY_LAST_EVENT);
        return null;
    }
}

function limparUltimoEvento(): void {
    localStorage.removeItem(KEY_LAST_EVENT);
}

// ------------------------------------------------------------
// PERSISTÊNCIA: celebração (backup pro localStorage)
// ------------------------------------------------------------

function guardarCelebracaoStorage(eventId: string): void {
    localStorage.setItem(
        KEY_CELEBRATION,
        JSON.stringify({ eventId, ts: Date.now() }),
    );
}

function obterCelebracaoStorage(): { eventId: string; ts: number } | null {
    const raw = localStorage.getItem(KEY_CELEBRATION);
    if (!raw) return null;
    try {
        const dados = JSON.parse(raw);
        if (!dados.eventId || !dados.ts) return null;
        const idade = Date.now() - dados.ts;
        if (idade > DURACAO_CELEBRACAO_MS) {
            localStorage.removeItem(KEY_CELEBRATION);
            return null;
        }
        return dados;
    } catch {
        localStorage.removeItem(KEY_CELEBRATION);
        return null;
    }
}

function limparCelebracaoStorage(): void {
    localStorage.removeItem(KEY_CELEBRATION);
}

// ------------------------------------------------------------
// AVISOS FLUTUANTES
// ------------------------------------------------------------

function mostrarAvisoReconectando(): void {
    if (document.querySelector('#aviso-reconectando')) return;
    const aviso = document.createElement('div');
    aviso.id = 'aviso-reconectando';
    aviso.className =
        'fixed top-0 left-0 right-0 z-40 bg-erro-500/90 text-white text-center py-2 text-sm font-bold tracking-widest';
    aviso.textContent = '🔴 RECONECTANDO...';
    document.body.appendChild(aviso);
}

function removerAvisoReconectando(): void {
    document.querySelector('#aviso-reconectando')?.remove();
}

// ------------------------------------------------------------
// FULLSCREEN
// ------------------------------------------------------------

function toggleFullscreen(): void {
    if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => { });
    } else {
        document.exitFullscreen().catch(() => { });
    }
}

function criarBotaoFullscreen(): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className =
        'fixed top-4 right-4 z-50 w-10 h-10 rounded-lg bg-arena-800/60 hover:bg-arena-700 text-arena-500 hover:text-arena-100 transition flex items-center justify-center text-lg';
    btn.title = 'Tela cheia (F11)';
    btn.textContent = '⛶';
    btn.addEventListener('click', toggleFullscreen);
    return btn;
}

// ------------------------------------------------------------
// INDICADOR DE ATUALIZAÇÃO
// ------------------------------------------------------------

function atualizarIndicadorAtualizacao(): void {
    const el = document.querySelector('#indicador-atualizacao');
    if (!el) return;
    if (!ultimaAtualizacao) {
        el.textContent = '';
        return;
    }
    const hora = ultimaAtualizacao.toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
    });
    el.textContent = `Atualizado às ${hora}`;
}

// ------------------------------------------------------------
// RENDER: LOADING
// ------------------------------------------------------------

function renderLoading(app: HTMLDivElement): void {
    app.innerHTML = `
    <main class="min-h-screen min-h-dvh flex flex-col items-center justify-center p-6">
      <div class="w-16 h-16 border-4 border-arena-700 border-t-sangue-500 rounded-full animate-spin"></div>
      <p class="text-arena-500 mt-6 text-xl">A carregar...</p>
    </main>
  `;
}

// ------------------------------------------------------------
// RENDER: SESSÃO EXPIRADA
// ------------------------------------------------------------

function renderAvisoSessao(app: HTMLDivElement): void {
    app.innerHTML = `
    <main class="min-h-screen min-h-dvh flex flex-col items-center justify-center p-6 text-center">
      <div class="text-8xl mb-6">⚠️</div>
      <h1 class="text-5xl font-black text-erro-500 mb-4">Sessão expirada</h1>
      <p class="text-2xl text-arena-500 max-w-2xl">
        A sessão do administrador expirou. Faça login novamente para retomar a exibição.
      </p>
      <button id="btn-relogin" class="mt-8 px-6 py-3 rounded-xl bg-sangue-500 hover:bg-sangue-600 text-white font-bold text-lg transition">
        Fazer login novamente
      </button>
    </main>
  `;
    document.querySelector('#btn-relogin')?.addEventListener('click', () => {
        session.clear();
        navigate('/');
    });
}

// ------------------------------------------------------------
// RENDER: AGUARDANDO
// ------------------------------------------------------------

function renderAguardando(app: HTMLDivElement): void {
    app.innerHTML = `
    <main class="min-h-screen min-h-dvh flex flex-col items-center justify-center p-6 text-center">
      <div class="text-9xl mb-8 opacity-50">🎤</div>
      <h1 class="text-6xl font-black text-arena-500 mb-4">Aguardando batalha</h1>
      <p class="text-2xl text-arena-500 max-w-2xl">
        Nenhuma batalha ativa no momento. Aguardando liberação do administrador.
      </p>
      <div class="mt-12 flex items-center gap-3">
        <span class="w-4 h-4 rounded-full bg-sucesso-500 animate-[pulseSoft_1.5s_ease-in-out_infinite]"></span>
        <span class="text-sm text-arena-500 uppercase tracking-widest">A aguardar</span>
      </div>
    </main>
  `;
    app.appendChild(criarBotaoFullscreen());
}

// ------------------------------------------------------------
// RENDER: PLACAR AO VIVO
// ------------------------------------------------------------

function renderPlacarAtivo(
    app: HTMLDivElement,
    evento: Evento,
    gladiadores: GladiadorComVotos[],
): void {
    const totalVotos = gladiadores.reduce((s, g) => s + g.totalVotes, 0);
    const maiorVotos = gladiadores.length > 0
        ? Math.max(...gladiadores.map((g) => g.totalVotes))
        : 0;

    app.innerHTML = '';

    const main = document.createElement('main');
    main.className =
        'min-h-screen min-h-dvh flex flex-col p-8 bg-[radial-gradient(circle_at_50%_35%,rgba(225,29,72,0.15),transparent_70%)]';

    const header = document.createElement('header');
    header.className = 'text-center mb-8';
    header.innerHTML = `
    <div class="flex items-center justify-center gap-3 mb-3">
      <span class="w-3 h-3 rounded-full bg-sucesso-500 animate-[pulseSoft_1.5s_ease-in-out_infinite]"></span>
      <span class="text-lg font-bold text-sucesso-500 tracking-widest">AO VIVO</span>
    </div>
    <h1 class="text-7xl md:text-8xl font-black text-trofeu-500 mb-2">
      ${evento.name}
    </h1>
    ${evento.description ? `<p class="text-2xl text-arena-500">${evento.description}</p>` : ''}
  `;

    const section = document.createElement('section');
    section.className = 'flex-1 flex items-center justify-center';

    const grid = document.createElement('div');
    grid.className = 'grid gap-8 w-full max-w-6xl';
    grid.style.gridTemplateColumns =
        gladiadores.length === 1 ? '1fr' :
            gladiadores.length === 2 ? '1fr 1fr' :
                gladiadores.length <= 4 ? '1fr 1fr' :
                    'repeat(3, 1fr)';

    gladiadores
        .slice()
        .sort((a, b) => b.totalVotes - a.totalVotes)
        .forEach((g) => {
            const isLeader = g.totalVotes === maiorVotos && maiorVotos > 0;
            const pct = totalVotos > 0
                ? Math.round((g.totalVotes / totalVotos) * 100)
                : 0;
            grid.appendChild(criarCardGrande(g, isLeader, pct));
        });

    section.appendChild(grid);

    const footer = document.createElement('footer');
    footer.className = 'text-center mt-8 flex flex-col items-center gap-2';
    footer.innerHTML = `
    <p class="text-lg text-arena-500">
      <strong class="text-trofeu-500">${totalVotos.toLocaleString('pt-BR')}</strong>
      votos · ${gladiadores.length} ${gladiadores.length === 1 ? 'gladiador' : 'gladiadores'}
    </p>
    <p id="indicador-atualizacao" class="text-xs text-arena-700"></p>
  `;

    main.appendChild(header);
    main.appendChild(section);
    main.appendChild(footer);
    app.appendChild(main);
    app.appendChild(criarBotaoFullscreen());

    atualizarIndicadorAtualizacao();
}

function criarCardGrande(
    g: GladiadorComVotos,
    isLeader: boolean,
    pct: number,
): HTMLElement {
    const card = document.createElement('div');
    card.className = [
        'flex flex-col items-center p-8 rounded-3xl bg-arena-900 border-2 transition',
        isLeader ? 'border-trofeu-500 shadow-2xl shadow-trofeu-500/20' : 'border-arena-800',
    ].join(' ');

    const iniciais = g.stageName.charAt(0).toUpperCase();

    card.innerHTML = `
    <div class="w-32 h-32 rounded-full overflow-hidden flex items-center justify-center bg-arena-800 mb-6 ${isLeader ? 'ring-4 ring-trofeu-500' : 'ring-2 ring-arena-700'}">
      ${g.photoUrl
            ? `<img src="${g.photoUrl}" alt="${g.stageName}" class="w-full h-full object-cover" loading="lazy" />`
            : `<span class="text-6xl font-black text-arena-500">${iniciais}</span>`
        }
    </div>

    ${isLeader ? '<div class="text-3xl mb-2">🏆</div>' : ''}

    <h2 class="text-4xl md:text-5xl font-black text-center mb-2 ${isLeader ? 'text-trofeu-500' : 'text-arena-100'}">
      ${g.stageName}
    </h2>
    <p class="text-lg text-arena-500 mb-6">${g.name}</p>

    <div class="text-6xl md:text-7xl font-black ${isLeader ? 'text-trofeu-500' : 'text-arena-100'} mb-6">
      ${g.totalVotes.toLocaleString('pt-BR')}
    </div>

    <div class="w-full bg-arena-800 rounded-full h-3 overflow-hidden mb-3">
      <div class="h-full rounded-full transition-all duration-500 ${isLeader ? 'bg-trofeu-500' : 'bg-arena-500'}" style="width: ${pct}%"></div>
    </div>
    <p class="text-sm text-arena-500">${pct}% dos votos</p>
  `;

    return card;
}

// ------------------------------------------------------------
// RENDER: CELEBRAÇÃO
// ------------------------------------------------------------

async function renderCelebracao(app: HTMLDivElement, eventoId: string): Promise<void> {
    try {
        console.log('[urna] Buscando evento encerrado:', eventoId);
        const encerrados = await api.getEventosEncerrados();
        const evento = encerrados.find((e) => e.id === eventoId);

        if (!evento) {
   
            celebracaoAtiva = null;
            limparCelebracaoStorage();
            limparUltimoEvento();
            renderAguardando(app);
            return;
        }

        console.log('[urna] Evento encerrado encontrado:', evento.name);
        const gladiadores = await api.getPlacar(evento.id);

        // Ativa a celebração em memória E no storage
        celebracaoAtiva = { eventId: eventoId, ts: Date.now() };
        guardarCelebracaoStorage(eventoId);
        limparUltimoEvento();

        renderVencedor(app, evento, gladiadores);
    } catch (err) {
 
        renderAguardando(app);
    }
}

function renderVencedor(
    app: HTMLDivElement,
    evento: FinishedEvent,
    gladiadores: GladiadorComVotos[],
): void {
    const totalVotos = gladiadores.reduce((s, g) => s + g.totalVotes, 0);
    const vencedor = gladiadores.find((g) => g.id === evento.winnerGladiatorId);

    app.innerHTML = '';

    const main = document.createElement('main');
    main.className =
        'min-h-screen min-h-dvh flex flex-col items-center justify-center p-8 bg-[radial-gradient(circle_at_50%_50%,rgba(245,158,11,0.25),transparent_70%)] text-center';

    if (!vencedor) {
        main.innerHTML = `
      <div class="text-9xl mb-8">🏆</div>
      <h1 class="text-6xl font-black text-trofeu-500 mb-4">Batalha encerrada</h1>
      <p class="text-2xl text-arena-500">${evento.name}</p>
    `;
        app.appendChild(main);
        app.appendChild(criarBotaoFullscreen());
        return;
    }

    const iniciais = vencedor.stageName.charAt(0).toUpperCase();
    const pct = totalVotos > 0
        ? Math.round((vencedor.totalVotes / totalVotos) * 100)
        : 0;

    main.innerHTML = `
    <div class="text-8xl md:text-9xl mb-6 animate-[pulseSoft_2s_ease-in-out_infinite]">🏆</div>

    <p class="text-xl text-trofeu-500 uppercase tracking-widest mb-4 font-bold">
      Vencedor · ${evento.name}
    </p>

    <div class="w-44 h-44 rounded-full overflow-hidden flex items-center justify-center bg-arena-800 ring-8 ring-trofeu-500 mb-8">
      ${vencedor.photoUrl
            ? `<img src="${vencedor.photoUrl}" alt="${vencedor.stageName}" class="w-full h-full object-cover" />`
            : `<span class="text-8xl font-black text-arena-500">${iniciais}</span>`
        }
    </div>

    <h1 class="text-7xl md:text-8xl font-black text-trofeu-500 mb-2">
      ${vencedor.stageName}
    </h1>
    <p class="text-2xl text-arena-500 mb-8">${vencedor.name}</p>

    <p class="text-5xl font-black text-arena-100 mb-2">
      ${vencedor.totalVotes.toLocaleString('pt-BR')} votos
    </p>
    <p class="text-xl text-arena-500">
      ${pct}% dos ${totalVotos.toLocaleString('pt-BR')} votos totais
    </p>
  `;

    app.appendChild(main);
    app.appendChild(criarBotaoFullscreen());
}