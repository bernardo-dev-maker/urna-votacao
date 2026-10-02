# Urna Eletrônica — RRPL

Tela de exibição ao vivo do placar das batalhas da **Reis do Rompimento Primeira Liga (RRPL)**. Roda em projetor ou TV durante os eventos presenciais.

## 🎯 Sobre

A urna exibe o **placar em tempo real** do evento ativo. O público vê quem está ganhando e quantos votos cada gladiador recebeu. Quando o evento é encerrado pelo administrador, a tela muda automaticamente para a **celebração do vencedor**.

## 🎬 Estados da tela

1. **Loading** — carregando inicial
2. **Aguardando Batalha** — sem evento ativo
3. **Ao Vivo** — placar atualizando em tempo real
4. **Celebração** — mostra o vencedor (persiste até 24h ou até novo evento)
5. **Sessão Expirada** — token do admin expirou

## 🛠️ Tecnologias

- TypeScript
- Vite
- Tailwind CSS v3

## 🚀 Como rodar

```bash
npm install
npm run dev

Roda em http://localhost:5175.

⚙️ Funcionalidades
Login restrito ao Admin

Detecção automática do evento ativo

Placar ao vivo (polling a cada 8s)

Detecção automática de encerramento

Tela de celebração do vencedor (com destaque dourado)

Botão de tela cheia (fullscreen)

Indicador "última atualização"

Reconexão automática em caso de falha de rede

Aviso de sessão expirada

📐 Design para projetor
A tela foi projetada com foco em visibilidade à distância:

Fontes gigantes (títulos 7xl-9xl)

Contraste máximo (fundo escuro + texto claro)

Cores saturadas e chapadas

Sem detalhes finos

🔒 Segurança
Só role = 'Admin' pode logar

Guarda de rota em /placar

Detecção de 401 → tela de sessão expirada

📌 Projetos relacionados
eleitor-votacao — frontend do eleitor

caixa-votacao — frontend do caixa

votacao-api — backend .NET
