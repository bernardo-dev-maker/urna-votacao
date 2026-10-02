import './style.css';
import { register, startRouter } from './lib/router';
import { LoginPage } from './pages/Login';
import { PlacarPage } from './pages/Dashboard';

// ============================================
// Registro das rotas
// ============================================

register('/', LoginPage);
register('/placar', PlacarPage);

// ============================================
// Liga o router
// ============================================

startRouter();