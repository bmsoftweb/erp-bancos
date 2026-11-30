# Histórico de versões

Mais recente primeiro. PATCH a cada envio ao GitHub; MAJOR/MINOR só quando pedido.

## 0.1.4 — 2026-11-30

- Entrada por link de outro módulo: `#sso=<token de 5 min>` na URL vira uma sessão normal (`POST /api/sessao/renovar`,
  só para usuário, não para chave de API) e o hash sai da barra de endereço, como no erp-nfe. Usado pela opção
  "Rotinas Bancárias" do erp-financ; o token é assinado com o `SESSION_SECRET` daqui (no erp-financ, `BANCOS_SECRET`).

## 0.1.3 — 2026-11-21

- Cobrança Pix imediata para o PDV.

## 0.1.2 — 2026-11-19

- Dicas (tooltips) no padrão BMsoft.

## 0.1.1 — 2026-11-08

- Modelo de impressão por conta: folha A4 ou carnê (três por folha, com canhoto).

## 0.1.0 — 2026-11-08

- Concentrador de boletos, remessa/retorno CNAB 240, API dos bancos e conciliação OFX.
