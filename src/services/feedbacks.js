export const sentiments = {
  POSITIVO: { label: 'Positivo', tone: 'green', icon: 'smile' },
  NEUTRO: { label: 'Neutro', tone: 'blue', icon: 'neutral' },
  NEGATIVO: { label: 'Negativo', tone: 'coral', icon: 'frown' },
}

export const statuses = {
  PENDENTE: { label: 'Pendente', tone: 'amber' },
  EM_ANALISE: { label: 'Em análise', tone: 'blue' },
  CONCLUIDO: { label: 'Concluído', tone: 'green' },
}

const storageKey = 'vozdocliente.feedbacks.v1'
const scenarios = [
  ['Mariana Costa', 'Atendimento excelente e super rápido. Voltarei com certeza!', 'POSITIVO', 'Compartilhar o elogio com a equipe e registrar as práticas que contribuíram para o atendimento.', 'CONCLUIDO'],
  ['Rafael Lima', 'Esperei mais de 30 minutos para ser atendido no horário de almoço.', 'NEGATIVO', 'Revisar a escala para os horários de pico e acompanhar o tempo de espera durante uma semana.', 'PENDENTE'],
  ['Beatriz Silva', 'Seria interessante oferecer mais opções no cardápio.', 'NEUTRO', 'Levantar as opções mais solicitadas e avaliar um teste com itens sazonais.', 'EM_ANALISE'],
  ['Lucas Ferreira', 'O ambiente estava muito agradável e a equipe foi atenciosa.', 'POSITIVO', 'Compartilhar os pontos elogiados na próxima reunião de equipe.', 'CONCLUIDO'],
  ['Ana Paula Reis', 'Meu pedido veio diferente do que solicitei.', 'NEGATIVO', 'Adicionar uma etapa de conferência antes da entrega ao cliente.', 'PENDENTE'],
  ['Pedro Almeida', 'Gostei da organização e dos avisos sobre o tempo de espera.', 'POSITIVO', 'Manter os avisos atualizados durante todo o expediente.', 'CONCLUIDO'],
  ['Camila Rocha', 'Poderiam informar os ingredientes dos pratos no cardápio.', 'NEUTRO', 'Preparar descrições dos ingredientes para os itens mais pedidos.', 'EM_ANALISE'],
  ['João Ribeiro', 'A equipe me ajudou a escolher e fui muito bem recebido.', 'POSITIVO', 'Reconhecer o atendimento e compartilhar o exemplo com a equipe.', 'CONCLUIDO'],
  ['Julia Martins', 'Foi fácil encontrar o estabelecimento e fazer meu pedido.', 'POSITIVO', 'Revisar os canais de divulgação para manter as informações atualizadas.', 'CONCLUIDO'],
  ['Mateus Santos', 'O produto chegou frio, mesmo com a loja vazia.', 'NEGATIVO', 'Conferir o intervalo entre o preparo e a entrega.', 'EM_ANALISE'],
  ['Letícia Souza', 'Gostei do cuidado com a embalagem. Chegou tudo bem.', 'POSITIVO', 'Manter o padrão de embalagem nos pedidos para viagem.', 'CONCLUIDO'],
  ['Gabriel Melo', 'Sugiro disponibilizar o cardápio perto da entrada.', 'NEUTRO', 'Avaliar um suporte para o cardápio junto à entrada.', 'PENDENTE'],
  [null, 'Encontrei o que precisava e o atendimento foi gentil.', 'POSITIVO', 'Registrar o retorno para a equipe de atendimento.', 'CONCLUIDO'],
  ['Sofia Lopes', 'Preço justo e atendimento bem organizado.', 'POSITIVO', 'Manter a sinalização de preços visível e atualizada.', 'CONCLUIDO'],
  ['Diego Alves', 'O valor anunciado era diferente do valor cobrado.', 'NEGATIVO', 'Verificar a atualização de preços nos canais de venda.', 'PENDENTE'],
  ['Helena Lima', 'Uma seção com os itens mais vendidos facilitaria a escolha.', 'NEUTRO', 'Avaliar o destaque dos itens mais vendidos no cardápio.', 'PENDENTE'],
  ['Bruno Costa', 'O atendimento da manhã foi rápido e prestativo.', 'POSITIVO', 'Compartilhar o elogio com a equipe da manhã.', 'CONCLUIDO'],
  ['Lívia Ramos', 'A fila estava confusa e faltavam indicações para retirada.', 'NEGATIVO', 'Sinalizar o fluxo da fila e o ponto de retirada.', 'EM_ANALISE'],
  ['Caio Mendes', 'Achei tudo bem limpo e fui atendido no horário.', 'POSITIVO', 'Manter a rotina de limpeza e a organização dos horários.', 'CONCLUIDO'],
  ['Alice Pinto', 'Sugiro divulgar o horário de funcionamento aos feriados.', 'NEUTRO', 'Atualizar os canais com antecedência em datas especiais.', 'PENDENTE'],
  ['Thiago Dias', 'O pagamento foi rápido e recebi o comprovante na hora.', 'POSITIVO', 'Manter a emissão do comprovante acessível à equipe.', 'CONCLUIDO'],
  ['Renata Campos', 'Tive dificuldade para falar com alguém sobre meu pedido.', 'NEGATIVO', 'Definir um canal e um responsável pelas consultas de pedidos.', 'EM_ANALISE'],
  ['Clara Gomes', 'A equipe resolveu minha dúvida com muita paciência.', 'POSITIVO', 'Usar o atendimento como exemplo na orientação da equipe.', 'CONCLUIDO'],
  ['André Freitas', 'A iluminação e a música estavam agradáveis.', 'POSITIVO', 'Registrar a configuração do ambiente em horários de maior movimento.', 'CONCLUIDO'],
]

function sampleFeedbacks() {
  const now = Date.now()
  return scenarios.map(([cliente_nome, texto_original, sentimento_ia, plano_acao_ia, status_acao], index) => ({
    id: `exemplo-${index + 1}`,
    cliente_nome,
    texto_original,
    sentimento_ia,
    plano_acao_ia,
    status_acao,
    criado_em: new Date(now - (index + 1) * 9 * 3_600_000).toISOString(),
  }))
}

function write(records) {
  localStorage.setItem(storageKey, JSON.stringify(records))
}

const examples = sampleFeedbacks()

export function listFeedbacks() {
  const saved = localStorage.getItem(storageKey)
  return saved === null ? examples : JSON.parse(saved)
}

export function submitFeedback({ nome, texto }) {
  const message = texto.trim()
  const name = nome.trim()
  if (message.length < 10 || message.length > 2000 || name.length > 80) {
    throw new Error('Confira os limites de caracteres dos campos.')
  }
  const record = {
    id: crypto.randomUUID(),
    cliente_nome: name || null,
    texto_original: message,
    sentimento_ia: null,
    plano_acao_ia: null,
    status_acao: 'PENDENTE',
    criado_em: new Date().toISOString(),
  }
  write([record, ...listFeedbacks()])
  return record.id
}

export function updateFeedbackStatus(id, status) {
  if (!Object.hasOwn(statuses, status)) throw new Error('Selecione um status válido.')
  const records = listFeedbacks()
  if (!records.some(record => record.id === id)) throw new Error('Este feedback já foi excluído.')
  const updated = records.map(record => record.id === id ? { ...record, status_acao: status } : record)
  write(updated)
  return updated
}

export function deleteFeedback(id) {
  const updated = listFeedbacks().filter(record => record.id !== id)
  write(updated)
  return updated
}
