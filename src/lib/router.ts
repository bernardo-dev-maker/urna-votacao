// ============================================
// Router simples baseado em hash (#/rota)
// ============================================

type RouteHandler = () => void;

const routes: Record<string, RouteHandler> = {};

export function register(path: string, handler: RouteHandler): void {
    routes[path] = handler;
}

export function navigate(path: string): void {
    window.location.hash = path;
}

function renderCurrentRoute(): void {
    const hash = window.location.hash.replace(/^#/, '') || '/';
    const handler = routes[hash];

    if (handler) {
        handler();
    } else {
        navigate('/');
    }
}

export function startRouter(): void {
    window.addEventListener('hashchange', renderCurrentRoute);
    renderCurrentRoute();
}