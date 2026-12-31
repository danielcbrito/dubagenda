# Proteções de segurança selecionadas

## Resultado e limites

As correções do banco e dos serviços listados abaixo foram aplicadas. A página do aplicativo não foi publicada. A revisão não é uma garantia de segurança completa; permanecem avisos selecionados que exigem mudanças de funcionamento ou confirmação de integrações.

A ferramenta de gestão devolveu contagens de achados individuais, mas não a contagem agrupada da aba Segurança. Não converter esses números em contagens de problemas da interface.

## Cliente e aplicativo

- Criar plano em dinheiro passa por `create_cash_subscription`, com identidade do cliente, plano e profissional da mesma barbearia. Quem já assina pode renovar plano desativado. Não é permitido repetir a criação de um plano em dinheiro com corte já utilizado e pagamento ainda não confirmado.
- O primeiro corte permitido antes da confirmação do pagamento na barbearia foi preservado. O aviso que classifica essa opção como serviço grátis permanece aberto para decisão do proprietário; não foi ignorado.
- Registrar indicação ocorre depois do login e somente para a própria conta.
- Apenas quem possui a assinatura pode consultar seu PIX.
- O preço do checkout de agendamento vem do serviço cadastrado na barbearia do profissional, não do valor enviado no pedido.
- O retorno do cartão e do portal usa o endereço oficial do aplicativo.
- Reservas precisam do cliente autenticado; validação em nome de outra pessoa exige profissional autorizado.

## Serviços e pagamentos

- Woovi: a notificação é um sinal para consultar a cobrança real com a credencial do recebedor. Só aceita valor e identificador exatos com estado bancário confirmado.
- Reembolso: agendamento precisa pertencer ao cliente autenticado. Estorno administrativo exige administração autorizada.
- Repasses e sincronização do Google Calendar: somente chamadas internas autenticadas.
- Cancelamento de cobranças: procura primeiro a reserva ou assinatura do cliente; o identificador bancário é obtido do registro, não aceito livremente do pedido.
- Ativação por cartão: confere o proprietário da sessão e do agendamento a reagendar. Um registro interno único impede reutilizar o mesmo checkout para ativar outra vez um plano.
- Carteira: a busca da cobrança usada no reembolso é filtrada pelo cliente; não usa uma cobrança de outra pessoa como fonte dos dados bancários.
- Verificações de conta existente por WhatsApp exigem identidade autenticada correspondente. Recuperação de senha confere o telefone atualmente cadastrado e a validade da verificação.
- Código de cadastro usa aleatoriedade criptográfica sem viés. Cadastro público por código de telefone foi mantido.

## Banco de dados

- Clientes não executam diretamente o cancelamento privilegiado; a chamada pública segue pela função de cancelamento autenticada do aplicativo.
- Painéis e dados de clientes para disparo verificam a barbearia do solicitante; uma permissão administrativa local não libera outras barbearias.
- Consulta de fidelidade verifica vínculo do cliente com a barbearia.
- Liberação de dívida verifica o barbeiro de cada item. Preserva dívidas de outros profissionais e retorna apenas os itens liberados com autorização.
- Uso de cupom e créditos tem trava contra chamadas simultâneas e repetidas no mesmo agendamento.
- Datas de conversa e mensagem são definidas pelo servidor.
- Vencedor de ciclo de indicação não é editável diretamente por administração local.
- Senhas internas de uso único estão em tabela exclusiva do servidor. Sua emissão não é acessível ao navegador; o consumo exige finalidade correta e prazo curto.
- Lembretes, limpeza e disparos mantêm os intervalos anteriores. As chamadas foram atualizadas para usar as senhas internas, sem adicionar rotinas.

## Conteúdo público intencional

Fotos de produtos e profissionais, logos, portfólios, avaliações, horários e publicações públicas do Instagram continuam visíveis. Avisos de leitura pública desses recursos foram classificados como não aplicáveis após conferir as colunas e o limite de cada regra ao seu grupo de arquivos. A consulta de elegibilidade do PIX continua retornando somente aprovação e provedor, sem credenciais, saldos ou dados bancários.

## Verificações realizadas

- Compilação Deno dos serviços alterados: aprovada em ambiente isolado.
- Testes de autenticação interna Deno: 3 aprovados.
- Testes das novas regras de segurança e código de cadastro: 7 aprovados.
- Testes anteriores de regras do aplicativo: 86 aprovados.
- Chamadas aos serviços publicados: 17 pedidos sem sessão válida recusados com resposta 401, incluindo a última versão de verificação de cartão.
- Chamadas privadas do banco: 7 operações recusaram acesso anônimo.
- Verificações somente de leitura das permissões e da unicidade do registro de pagamento ficam em `tests/security-database-access.sql`.
- Nenhum pagamento bancário, mensagem para cliente real, alteração de saldo ou alteração de horário foi realizado para testar.

## Pendências que não foram ocultadas

- Ferramentas do suporte público ainda permitem consultas e alterações amplas. É necessário aprovar a substituição por operações limitadas e leitura somente dos próprios dados; não fazer uma mudança silenciosa que retire o atendimento público.
- Integrações Efí e fluxos legados de PIX compartilhados com o aplicativo do barbeiro exigem confirmar credenciais e o fluxo correto antes da mudança.
- É necessário decidir a política para consulta pública de cadastro, uso público do serviço de geocodificação e detalhes de ocupação dos horários.
- Criação de permissões de dono de barbearia e prova de posse de e-mail exigem rever os fluxos de cadastro, não apenas mudar uma política isolada.
- Proteção contra senhas vazadas deve ser ligada manualmente no Supabase externo.
- A prévia foi restaurada ao completar a configuração e preservar as 44 páginas da atualização anterior. Compilação e verificação de tipos passaram; a página inicial e a navegação para login foram verificadas no computador e no celular. As telas autenticadas e pagamentos reais não foram exercitados.

O scanner geral pode levantar outros avisos. Esta solicitação trata somente os avisos selecionados, não uma auditoria de invasão ou uma certificação de segurança.
## Limites da atualização do aplicativo

Os 41 serviços continuam no Supabase externo, respeitando a arquitetura de regras de negócio em Deno e seus endereços compartilhados. Instalação pela tela inicial é preservada; a transição remove o worker que atendia a versão antiga, sem acrescentar suporte offline. O site público não foi publicado nesta tarefa.
