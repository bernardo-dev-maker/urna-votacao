// ============================================================
// CAMADA DE API — Urna
// ------------------------------------------------------------
// Só os endpoints que a urna usa:
//   - Login (admin)
//   - Evento ativo
//   - Placar parcial
//   - Eventos encerrados (para tela de celebração)
// ============================================================

import type {
    LoginResponse,
    Evento,
    GladiadorComVotos,
    FinishedEvent,
} from './type';
import { session } from './session';

const API_URL = 'https://votacao-api-production.up.railway.app';

// ------------------------------------------------------------
// TIPO DE ERRO DA API
// ------------------------------------------------------------

export class ApiError extends Error {
    status: number;

    constructor(message: string, status: number) {
        super(message);
        this.status = status;
        this.name = 'ApiError';
    }
}

// ------------------------------------------------------------
// HELPER: faz a chamada HTTP e trata a resposta
// ------------------------------------------------------------

async function request<T>(
    path: string,
    options: RequestInit = {},
): Promise<T> {
    const token = session.getToken();
    const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...((options.headers as Record<string, string>) ?? {}),
    };
    if (token) {
        headers['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(`${API_URL}${path}`, {
        ...options,
        headers,
    });

    if (!response.ok) {
        let message = `Erro ${response.status}`;
        try {
            const erro = await response.json();
            if (erro?.message) message = erro.message;
            else if (erro?.title) message = erro.title;
        } catch {
            // mantém mensagem padrão
        }
        throw new ApiError(message, response.status);
    }

    if (response.status === 204) return undefined as T;

    return (await response.json()) as T;
}

// ------------------------------------------------------------
// API
// ------------------------------------------------------------

export const api = {
    /**
     * Autentica um usuário (só admin usa).
     * POST /api/Auth/login
     */
    async login(email: string, password: string): Promise<LoginResponse> {
        return request<LoginResponse>('/api/Auth/login', {
            method: 'POST',
            body: JSON.stringify({ email, password }),
        });
    },

    /**
     * Retorna o evento atualmente ativo.
     * GET /api/Events/active
     * Retorna 404 se não tiver evento ativo.
     */
    async getEventoAtivo(): Promise<Evento> {
        return request<Evento>('/api/Events/active');
    },

    /**
     * Retorna o placar parcial (gladiadores + votos).
     * GET /api/Votes/PlacarParcial?eventId={uuid}
     */
    async getPlacar(eventoId: string): Promise<GladiadorComVotos[]> {
        return request<GladiadorComVotos[]>(
            `/api/Votes/PlacarParcial?eventId=${eventoId}`,
        );
    },

    /**
     * Lista eventos encerrados (para a tela de celebração).
     * GET /api/Events/finished
     */
    async getEventosEncerrados(): Promise<FinishedEvent[]> {
        return request<FinishedEvent[]>('/api/Events/finished');
    },
};