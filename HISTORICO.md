# Histórico de versões

Mais recente primeiro. PATCH a cada envio ao GitHub; MAJOR/MINOR só quando pedido.

## 0.1.12 — 2026-12-10

- Login: "Manter Conectado" (sessão de 30 dias, até Sair), o último usuário já preenchido e a senha lembrada cifrada pelo servidor (o campo mostra só pontinhos; senha trocada pede de novo). Campos que o navegador reconhece para salvar a senha.

## 0.1.11 — 2026-12-10

- Menu pelo perfil do BM-Master (perfis por grupo): o operador só vê as opções que o perfil libera (server/perfilOpcoes.ts).

## 0.1.10 — 2026-12-10

- Entrada automática pelo BM-Master (`/api/entrar`, sigla BAN): entra sem login, no modo claro/escuro do Master, e abre na tela pedida (`#tela=`); em erro volta ao Master com o aviso.
- Entrada por link: a tela pedida não se perde mais (caía no Painel).

## 0.1.9 — 2026-12-10

- Entrada pelo link do erp-financ (menu "Rotinas Bancárias"): o token do `#sso` é usado uma vez só. Antes, a
  entrada era refeita a cada troca de tela e cada opção do menu abria e voltava ao Painel (enquanto o token de
  5 minutos valesse).

## 0.1.8 — 2026-12-10

- Banco do ERP por login (server/banco.ts, igual nos módulos): o login acha o banco do usuário no bmsoft.login_banco, ele vai na sessão assinada e a requisição inteira consulta esse banco; sem exceção, o banco padrão.
- Chave de API acha o banco dela; certificados e tokens dos bancos guardados em cache por banco.
- Desenvolvimento: HMR do Vite na mesma porta do app.

## 0.1.7 — 2026-12-01

- Stack e layout no padrão dos apps BMsoft (modelo: erp-compras): uma rota por tela (`app/<tela>/page.tsx`
  com react-router), casca com menu lateral, cabeçalho e rodapé do sistema, listas no `ListaCrm` e formulários na
  `TelaCheia`. Retornos e Ocorrências viram telas próprias. A configuração das listas fica em `usuarios.config_listas`
  (chave `bancos_listas`). Login próprio (CNPJ + usuário + senha), token, `#sso` e chaves de API continuam iguais.
- Boletos: ação "Clonar" (abre o Novo boleto com os dados do boleto, menos vencimento e nº do documento) e
  "Imprimir".
- Contas de cobrança: campo "Protestar automático" (sim/não). Desligado, a remessa sai sem protesto mesmo com
  dias informados; ligado sem dias, o cadastro avisa.
- Banco do Brasil em homologação: aviso ao salvar a conta com convênio diferente do de testes (3128557), que o BB
  recusa com 403, e botão "Dados de homologação" que preenche o convênio de testes na conta e o pagador fictício
  da documentação no Novo boleto.

## 0.1.6 — 2026-12-01

- Login: quando o mesmo CNPJ está em mais de uma empresa (ex.: a demonstração com o CNPJ da BMsoft), entra na
  empresa onde o usuário está cadastrado, em vez de cair sempre na primeira e dizer "usuário não localizado".

## 0.1.5 — 2026-11-30

- Nome do app passa a ser "BM-Bancos" (título, login, menu lateral, PDF do boleto e mensagens). Identificadores
  internos (`bmbancos_schema.sql`, chaves de sessão e tema no navegador) continuam iguais.
- Banco do Brasil: a consulta do boleto híbrido busca o PIX em `GET /boletos/{id}/pix` e devolve o QR Code
  (`qrCode.emv`); se essa chamada falhar, o boleto continua registrado, só sem o QR.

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
