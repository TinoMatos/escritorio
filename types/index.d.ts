export type Desk = 'leitura' | 'terminal' | 'edicao' | 'web' | 'equipe' | 'skill' | 'mcp'

export type Spot = Desk | 'cafe'

export type Item = {
  id: string
  at: number
  tool: string
  desk: Desk
  alvo: string
  status: 'rodando' | 'ok' | 'erro'
  isAgent: boolean
}

export type Office = {
  isWorking: boolean
  /** `desde`: quando essa ferramenta entrou, para a transição de cinema tocar uma vez. */
  current: { desk: Desk; tool: string; alvo: string; desde?: number } | null
  /** De onde o robô saiu e quando, para a caminhada tocar uma vez só. */
  walkFrom: Spot
  walkAt: number
  model: string
  tokensIn: number
  tokensOut: number
  respostas: number
  counts: Record<Desk, number>
  files: string[]
  timeline: Item[]
  agents: string[]
  /** Modelos que responderam, o mais recente primeiro. */
  models: { name: string; at: number; count: number }[]
}

/** 'escritorio' e 'omniroute' são abas antigas: quem as tinha guardadas cai na topologia. */
export type View = 'topologia' | 'skills' | 'agentes' | 'escritorio' | 'omniroute'

/** A equipe unidps (aba Agentes): quantas vezes cada agente foi chamado e quantos estão rodando agora. */
export type Equipe = {
  porAgente: Record<string, { vezes: number; rodando: number; at: number; tarefa: string }>
}

/** Uma skill que rodou nesta sessão. */
export type SkillUso = {
  nome: string
  /** De onde ela vem, na palavra do engine: userSettings, projectSettings, plugin, built-in… */
  origem: string
  /** O plugin que a traz, quando vem de um. */
  plugin: string
  /** Quando rodou pela última vez. */
  at: number
  vezes: number
}

export type Skills = {
  /** A skill chamada no turno em andamento ('' = nenhuma). */
  ativa: string
  desde: number
  /** A mais recente primeiro. */
  usos: SkillUso[]
}

declare module 'claude-code' {
  interface PluginState {
    escritorio: { office: Shaped<Office>; view: View; skills: Shaped<Skills>; aberto: string; equipe: Shaped<Equipe> }
  }
}
