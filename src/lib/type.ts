// ============================================================
// TIPOS DA URNA
// ------------------------------------------------------------
// Só os tipos que a tela da urna usa. Os endpoints são os
// mesmos do eleitor/admin — o backend é compartilhado.
// ============================================================

// ------------------------------------------------------------
// 1. LOGIN
// ------------------------------------------------------------
// Origem: POST /api/Auth/login

export type UserRole = 'Eleitor' | 'Admin' | 'Caixa' | 'Urna';

export interface LoginResponse {
    name: string;
    role: UserRole;
    token: string;
}

// ------------------------------------------------------------
// 2. PAYLOAD DO TOKEN JWT
// ------------------------------------------------------------

export interface TokenPayload {
    nameid: string;
    email: string;
    unique_name: string;
    role: UserRole;
    nbf: number;
    exp: number;
    iat: number;
}

// ------------------------------------------------------------
// 3. EVENTO
// ------------------------------------------------------------
// Origem: GET /api/Events/active

export type EventoStatus = 'DRAFT' | 'ACTIVE' | 'FINISHED';

export interface Evento {
    id: string;
    name: string;
    description: string | null;
    status: EventoStatus;
    createdByUserId: string;
    createdAt: string;
    finishedAt: string | null;
}

// ------------------------------------------------------------
// 4. GLADIADOR COM VOTOS (placar)
// ------------------------------------------------------------
// Origem: GET /api/Votes/PlacarParcial?eventId={uuid}

export interface GladiadorComVotos {
    id: number;
    eventId: string;
    name: string;
    stageName: string;
    photoUrl: string | null;
    totalVotes: number;
}

// ------------------------------------------------------------
// 5. EVENTO ENCERRADO (para tela de celebração)
// ------------------------------------------------------------
// Origem: GET /api/Events/finished

export interface FinishedEvent {
    id: string;
    name: string;
    description: string | null;
    status: string;
    createdAt: string;
    finishedAt: string | null;
    winnerGladiatorId: number | null;
    winnerName: string | null;
    winnerStageName: string | null;
    winnerPhotoUrl: string | null;
    totalVotes: number;
    totalGladiators: number;
}