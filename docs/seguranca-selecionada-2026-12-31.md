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

## Segunda rodada (mesmo dia)

### Camada do usuário
- O suporte automático responde apenas a quem entrou na conta. Visitante recebe a mensagem com o botão do WhatsApp, sem uso do assistente e sem gravar conversa.
- A grade de horários é carregada somente com login.

### Camada dos serviços (Supabase Edge Functions)
- `ai-support-chat`: removidas as ferramentas `consultar_tabela`, `atualizar_dados`, `executar_sql` e `listar_estrutura_banco` (sem uso nos últimos 90 dias). As ferramentas restantes ignoram o cliente sugerido pelo assistente e usam sempre o cliente autenticado; agendamento precisa ser do próprio cliente; a conversa precisa pertencer ao cliente. O ponto de fidelidade só é corrigido quando o profissional já concluiu o atendimento.
- `efi-create-pix-charge` e `efi-webhook`: removidos deste projeto. Não estavam publicados (resposta 404) e não havia credenciais nem cobranças Efí. O painel do barbeiro mantém a sua própria versão.
- `woovi-create-charge`: substituído pela regra do painel — cobra apenas agendamento do próprio cliente, pelo preço salvo. Não foi publicado a partir deste projeto.
- `create-subscription-pix`: recusa profissional inativo ou de outra barbearia.
- `check-availability`: exige login; devolve horário e duração ocupados sem a situação do agendamento.
- `atomic-booking`: em conflito devolve somente o próximo horário livre.
- `geocode-address`: usa o serviço pago apenas quando rua e número pertencem a uma barbearia cadastrada.
- `whatsapp-verification`: cadastro recusa e-mail da lista de manutenção.

### Camada do banco
- Regras de leitura de `barber_home_snapshot`, `creditos`, `pontos` e de inclusão em `pagamentos_plano_barbearia` passaram a exigir vínculo com a própria barbearia.
- `admin_invalidar_indicacao` e `get_plan_usage_for_barber_view` conferem a barbearia do solicitante.

### Caminhos de erro
- Sem login: horários, reserva e cobrança de plano respondem 401; suporte responde com o encaminhamento ao WhatsApp.
- Profissional de outra barbearia na cobrança de plano: 403.
- Endereço não cadastrado: resposta pelos serviços gratuitos de localização.

### Verificações desta rodada
- 11 testes de regras de segurança e 86 testes do aplicativo aprovados; compilação aprovada.
- Chamadas sem login aos serviços publicados: suporte (encaminhamento, sem assistente), horários 401, cobrança de plano 401, reserva 401; localização de endereço comum respondeu pelo serviço gratuito.
- Não exercitado: conversa do suporte e grade de horários com cliente logado, cobrança real de plano, cadastro por WhatsApp.

## Pendências que não foram ocultadas

- Dono de barbearia recém-cadastrado ainda consegue ler a configuração geral de avisos e manutenção (`webhook_config`) e alterar o horário padrão antigo (`configuracoes_horario`). As duas tabelas são usadas pelo painel do barbeiro; limitar exige decisão do proprietário. A tabela de taxas continua legível para donos de barbearia por ser informação do próprio painel.
- Primeiro corte do plano antes de confirmar o dinheiro: regra do proprietário, mantida.
- Consulta de cadastro existente continua pública: é necessária antes de criar a conta.
- Proteção contra senhas vazadas deve ser ligada manualmente no Supabase externo.

O scanner geral pode levantar outros avisos. Esta solicitação trata somente os avisos selecionados, não uma auditoria de invasão ou uma certificação de segurança.
## Limites da atualização do aplicativo

Os 41 serviços continuam no Supabase externo, respeitando a arquitetura de regras de negócio em Deno e seus endereços compartilhados. Instalação pela tela inicial é preservada; a transição remove o worker que atendia a versão antiga, sem acrescentar suporte offline. O site público não foi publicado nesta tarefa.
