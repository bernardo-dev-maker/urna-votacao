// ============================================================
// UTILITÁRIO: JWT
// ------------------------------------------------------------
// Decodifica o payload de um token JWT sem validar assinatura.
// A validação real é feita pelo BACKEND — aqui só lemos os
// dados pra usar no front (nome, role, nameid, exp).
// ============================================================

import type { TokenPayload } from './type';

/**
 * Decodifica o payload de um JWT.
 * Retorna null se o token for inválido.
 */
export function decodeToken(token: string): TokenPayload | null {
    try {
        // JWT tem 3 partes separadas por ponto: header.payload.signature
        const parts = token.split('.');
        if (parts.length !== 3) return null;

        // A parte do meio é o payload (em Base64URL)
        const payload = parts[1];

        // Base64URL → Base64 (com padding correto)
        const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
        const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');

        // Decodifica os bytes crus
        const raw = atob(padded);

        // Converte Latin-1 → UTF-8 (aqui está a mágica que conserta os acentos)
        const bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0));
        const decoded = new TextDecoder('utf-8').decode(bytes);

        // Texto → objeto
        return JSON.parse(decoded) as TokenPayload;
    } catch {
        return null;
    }
}

/**
 * Verifica se o token está expirado.
 * Retorna true se já passou do exp.
 */
export function isTokenExpired(token: string): boolean {
    const payload = decodeToken(token);
    if (!payload) return true;

    // exp é em segundos; Date.now() é em milissegundos
    const expiraEmMs = payload.exp * 1000;
    return Date.now() >= expiraEmMs;
}