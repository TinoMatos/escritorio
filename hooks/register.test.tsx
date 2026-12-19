import { expect, test } from 'claude-code/testing'
import { classificar } from './register'
import { LIMITE_SVG, agentesSvg, ehDaEquipe, nomeDoAgente } from './agentes'

const PANE = {
  plugin: 'escritorio',
  component: 'Pane',
  requestId: 'escritorio',
  props: {
    title: 'Claude',
    isFocused: false,
    bodyColumns: 60,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 30 },
    view: {},
  },
} as const

type On = Parameters<Extract<Parameters<typeof test>[1], (...args: never[]) => unknown>>[1]

// Existe no motor dos testes, só não está nos tipos (o módulo do painel não tem DOM nem Node).
declare const setTimeout: (fn: () => void, ms: number) => unknown

// O que a engine responde em todos os testes: relógio fixo, comando, painel e um $.store em memória.
function base(on: On, relogio: () => number = () => 1_000_000): Map<string, unknown> {
  const memoria = new Map<string, unknown>()
  on('clock.now', () => ({ value: relogio() }))
  on('command.register', () => ({ value: { command: 'x' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('store.get', (_, e) => ({ value: memoria.get(e.key) }))
  on('store.set', (_, e) => {
    memoria.set(e.key, e.value)
    return { value: undefined }
  })
  return memoria
}

// Deixa as promessas que os ganchos dispararam sem esperar terminarem.
async function folga() {
  await new Promise<void>(r => setTimeout(r, 20))
}

const EDIT = { tool: 'Edit', file_path: 'C:/projetos/app/src/main.ts', old_string: 'a', new_string: 'b' } as const

test('o painel desenha as mesas, o arquivo e a linha do tempo em toda superfície', async ($, on) => {
  base(on)
  on('tool.call', () => ({ result: {} }))

  await $.session.start({ cwd: '/', surface: 'vscode', isInteractive: true })
  await $.tool.call({ tool: 'Read', file_path: 'C:/projetos/app/src/main.ts' })

  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })

    if (surface === 'terminal') {
      // O terminal não desenha SVG: as mesas viram caixas de texto.
      expect((await ui.find({ type: 'Text', text: /Leitura/ }))?.text).toContain('Leitura')
    } else {
      expect(await ui.find({ type: 'Svg' })).toBeTruthy()
    }
    expect((await ui.find({ type: 'Text', text: /src\/main\.ts/ }))?.text).toContain('src/main.ts')
    if (surface === 'terminal') {
      expect((await ui.find({ type: 'Text', text: /✓/ }))?.text).toContain('Read')
    } else {
      // Fora do terminal a linha do tempo é um desenho com um cartão por ação.
      const linha = await fonteDe(ui, 'linha')
      expect(linha).toContain('LINHA DO TEMPO')
      expect(linha).toContain('>Read<')
      expect(linha).toContain('src/main.ts')
    }
    await ui.unmount()
  }
})

type Montado = { findAll: (q: { type?: string }) => Promise<{ props: Record<string, unknown> }[]> }
/** O desenho principal (topologia) ou, com 'linha', o da linha do tempo, achado pelo alt. */
async function fonteDe(ui: Montado, qual?: 'linha'): Promise<string> {
  const todos = await ui.findAll({ type: 'Svg' })
  const el = todos.find(s => String(s.props.alt ?? '').startsWith('Linha do tempo') === (qual === 'linha'))
  return String(el?.props.source ?? '')
}

test('sem trabalho ainda, o painel diz que está esperando', async ($, on) => {
  base(on)
  const ui = await $.ui.mount({ ...PANE, surface: 'vscode' })

  expect(await fonteDe(ui, 'linha')).toContain('esperando trabalho')
  await ui.unmount()
})

test('vida: ocioso tem radar e cochilo; ferramenta nova tem transição de cinema; abrir toca a vinheta', async ($, on) => {
  let agora = 1_000_000
  base(on, () => agora)
  on('tool.call', async () => {
    await new Promise<void>(r => setTimeout(r, 200))
    return { result: {} }
  })

  await $.session.start({ cwd: '/', surface: 'vscode', isInteractive: true })
  // Logo ao abrir: vinheta (CLAUDE letra por letra) e, parado, o radar.
  let ui = await $.ui.mount({ ...PANE, surface: 'vscode' })
  let cena = await fonteDe(ui)
  expect(cena).toContain('ESCRITÓRIO · AO VIVO')
  expect(cena).toContain('id="aneis"')
  expect(cena).not.toContain('id="varre"')
  expect(cena).toContain('>z<')
  await ui.unmount()

  // Passada a vinheta, ela some; o radar continua.
  agora += 5000
  ui = await $.ui.mount({ ...PANE, surface: 'vscode' })
  cena = await fonteDe(ui)
  expect(cena).not.toContain('ESCRITÓRIO · AO VIVO')
  expect(cena).toContain('id="aneis"')
  await ui.unmount()

  // Ferramenta nova: zoom na mesa e onda saindo dela, sem radar e sem a faixa
  // com o nome no meio da tela (tirada a pedido do dono).
  await $.turn.start({ turnId: 't1', text: 'oi' } as never)
  const editando = $.tool.call(EDIT)
  await folga()
  ui = await $.ui.mount({ ...PANE, surface: 'vscode' })
  cena = await fonteDe(ui)
  expect(cena).toContain('values="24;210"')
  expect(cena).not.toContain('AGORA NA MESA')
  expect(cena).not.toContain('>EDIÇÃO<')
  expect(cena).not.toContain('id="aneis"')
  // E na linha do tempo o cartão roda com spinner.
  expect(await fonteDe(ui, 'linha')).toContain('stroke-dasharray="24 14"')
  await ui.unmount()

  // Depois de 1,6 s a transição já passou.
  agora += 2000
  ui = await $.ui.mount({ ...PANE, surface: 'vscode' })
  expect(await fonteDe(ui)).not.toContain('values="24;210"')
  await ui.unmount()
  await editando
})

test('enquanto edita um arquivo, linhas de código sobem da mesa de edição e param quando ele vai pra outra mesa', async ($, on) => {
  base(on)
  let liberar = () => {}
  on('tool.call', (_, e) =>
    e.tool === 'Edit' ? new Promise(resolve => { liberar = () => resolve({ result: {} }) }) : { result: {} })

  await $.session.start({ cwd: '/', surface: 'vscode', isInteractive: true })
  await $.turn.start({ turnId: 't1', text: '' })
  const edicao = $.tool.call(EDIT)
  await folga()

  const ui = await $.ui.mount({ ...PANE, surface: 'vscode' })
  const svg = (await ui.find({ type: 'Svg' })) as { props?: { source?: string } } | undefined
  expect(svg?.props?.source ?? '').toContain('programando')
  await ui.unmount()

  liberar()
  await edicao
  await $.tool.call({ tool: 'Read', file_path: 'C:/projetos/app/src/outro.ts' })
  const depois = await $.ui.mount({ ...PANE, surface: 'vscode' })
  const svg2 = (await depois.find({ type: 'Svg' })) as { props?: { source?: string } } | undefined
  expect(svg2?.props?.source ?? '').not.toContain('programando')
  await depois.unmount()
})

test('sem voz: a resposta não abre processo nem fala', async ($, on) => {
  const memoria = base(on)
  let processos = 0
  let falas = 0
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('audio.speak', () => {
    falas++
    return { value: { via: 'system' as const } }
  })
  on('session.info', () => ({ value: { platform: 'windows' } as any }))
  on('process.spawn', async function* () {
    processos++
    return { value: { code: 0, signal: null } } as any
  })

  await $.session.start({ cwd: '/', surface: 'vscode', isInteractive: true })
  // Quem tinha a voz ligada numa versão antiga continua sem fala.
  memoria.set('voz', true)
  await $.turn.complete({ turnId: 't1', answer: 'Pronto, terminei.', durationMs: 1, isAborted: false, reason: 'answer' })
  await folga()
  expect(processos).toBe(0)
  expect(falas).toBe(0)
})

test('aba Skills: o cérebro mostra a skill rodando e a lista diz de onde cada uma vem', async ($, on) => {
  base(on)
  on('skill.prompt', (_, e) => ({ text: e.text }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  await $.session.start({ cwd: '/', surface: 'vscode', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'vscode' })
  await ui.press({ key: 'v-skills' })

  const fonte = async () => ((await ui.find({ type: 'Svg' })) as { props?: { source?: string } } | undefined)?.props?.source ?? ''
  expect(await fonte()).toContain('SKILLS')
  expect(await fonte()).toContain('MCPs')

  await $.turn.start({ turnId: 't1', text: '' } as never)
  await $.skill.prompt({ skill: 'frontend-design', text: 'x', frontmatter: {}, source: 'projectSettings' })
  await $.skill.prompt({ skill: 'commit', text: 'x', frontmatter: {}, source: 'plugin', pluginName: 'git-tools' })
  await folga()
  const durante = await fonte()
  expect(durante).toContain('rodando agora: commit')
  expect((await ui.find({ type: 'Text', text: /▶/ }))?.text).toContain('commit')
  expect((await ui.find({ type: 'Text', text: /commit/ }))?.text).toContain('plugin')
  expect((await ui.find({ type: 'Text', text: /frontend-design/ }))?.text).toContain('este projeto')

  await $.turn.complete({ turnId: 't1', answer: 'ok', durationMs: 1, isAborted: false, reason: 'answer' })
  await folga()
  const depois = await fonte()
  expect(depois).not.toContain('rodando agora')
  expect((await ui.find({ type: 'Text', text: /▶/ }))).toBeUndefined()
  await ui.unmount()
})

test('movimento: a linha até a mesa ativa é desenhada, as pílulas entram desfocando e a mesa pousa', async ($, on) => {
  base(on)
  on('tool.call', async () => {
    await new Promise<void>(r => setTimeout(r, 200))
    return { result: {} }
  })

  await $.session.start({ cwd: '/', surface: 'vscode', isInteractive: true })
  await $.turn.start({ turnId: 't1', text: 'oi' } as never)
  await $.tool.call({ tool: 'Read', file_path: 'C:/projetos/app/src/a.ts' })
  const editando = $.tool.call(EDIT)
  await folga()

  const ui = await $.ui.mount({ ...PANE, surface: 'vscode' })
  const svg = (await ui.find({ type: 'Svg' })) as unknown as { props?: { source?: string }; source?: string }
  const source = String(svg?.props?.source ?? svg?.source ?? '')
  ;(globalThis as { console?: { log: (t: string) => void } }).console?.log(`<<SVG>>${source}<</SVG>>`)

  // Entrada na curva expo.out, e sem nenhum filtro: no VS Code cada filtro é
  // recalculado em todo quadro e a animação travava.
  expect(source).toContain('keySplines="0.16 1 0.3 1"')
  expect(source).not.toContain('<filter')
  expect(source).not.toContain('filter="url(')
  // A linha até a mesa ativa é desenhada (pathLength + dashoffset 1 → 0).
  expect(source).toContain('pathLength="1"')
  // A mesa ativa pousa (escala 0,92 → 1,04 → 1) em vez de ficar pulsando.
  expect(source).toContain('values="0.92;1.04;1"')
  expect(source).not.toContain('values="0.12;0.38;0.12"')
  await editando
})

test('roteador: classifica pedidos reais', async () => {
  expect(classificar('responda só: ok')).toBe('rapido')
  expect(classificar('qual modelo você está usando?')).toBe('rapido')
  expect(classificar('o narrador ta erro')).toBe('medio')
  expect(classificar('a parte que aparece o nome no meio da tela pode tirar fico estranho')).toBe('medio')
  expect(classificar('faça uma auditoria de segurança do h2o-gestao')).toBe('pesado')
  expect(classificar('a animação ta travando que nem 10 fps')).toBe('pesado')
  // Continuação fica no nível anterior.
  expect(classificar('sim')).toBe(null)
  expect(classificar('pode')).toBe(null)
})

test('roteador: troca o modelo do turno principal e, com conversa grande, só baixa o raciocínio', async ($, on) => {
  let tokens = 1000
  const memoria = base(on)
  const pedidos: { model: string; effort?: unknown; agentId?: string }[] = []
  const linhas: string[] = []
  on('ui.status', (_, e) => {
    linhas.push(String((e as any).text ?? (e as any).value ?? e))
    return { value: undefined }
  })
  on('session.usage', () => ({ value: { startedAt: 0, rateLimits: [], context: { tokens, window: 200000 } } as any }))
  on('prompt.submit', (_, e) => ({ text: e.text }) as any)
  on('turn.step', async function* (_, e) {
    pedidos.push({ model: e.model, effort: e.effort, agentId: e.agentId })
    return { turnId: e.turnId, index: e.index, answer: '', toolUses: [] } as any
  })
  const passo = async (agentId?: string) => {
    const s = $.turn.step({ turnId: 't', index: 0, model: 'claude-opus-5-5', effort: 'high', messageCount: 1, ...(agentId ? { agentId } : {}) })
    for await (const _ of s) { /* consome */ }
  }

  await $.session.start({ cwd: '/', surface: 'vscode', isInteractive: true })

  await $.prompt.submit({ text: 'qual a versão do node?' } as any)
  await passo()
  expect(pedidos.at(-1)?.model).toBe('haiku')
  // Subagente não é tocado.
  await passo('sub1')
  expect(pedidos.at(-1)?.model).toBe('claude-opus-5-5')

  await $.prompt.submit({ text: 'implementa a função de login no arquivo auth.ts' } as any)
  await passo()
  expect(pedidos.at(-1)).toEqual({ model: 'sonnet', effort: 'medium', agentId: undefined })

  await $.prompt.submit({ text: 'faz uma auditoria de segurança completa' } as any)
  await passo()
  expect(pedidos.at(-1)).toEqual({ model: 'claude-opus-5-5', effort: 'high', agentId: undefined })
  // "sim" continua pesado.
  await $.prompt.submit({ text: 'sim' } as any)
  await passo()
  expect(pedidos.at(-1)?.model).toBe('claude-opus-5-5')

  // Conversa grande: não desce de modelo (perderia o cache), só o raciocínio.
  tokens = 80_000
  await $.prompt.submit({ text: 'implementa a função de logout' } as any)
  await passo()
  expect(pedidos.at(-1)).toEqual({ model: 'claude-opus-5-5', effort: 'medium', agentId: undefined })
  // A linha de status explica a escolha em português.
  expect(linhas.join(' | ')).toContain('tarefa média · raciocínio médio · conversa longa, mantive o modelo')

  // Desligado: tudo no modelo da sessão.
  memoria.set('roteador', false)
  tokens = 1000
  await $.prompt.submit({ text: 'qual a versão do node?' } as any)
  await passo()
  expect(pedidos.at(-1)).toEqual({ model: 'claude-opus-5-5', effort: 'high', agentId: undefined })
})

test('aba Agentes: desenha a equipe unidps e acende só quem está trabalhando', async ($, on) => {
  base(on)
  await $.session.start({ cwd: '/', surface: 'vscode', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'vscode' })
  await ui.press({ key: 'v-agentes' })
  const svg = ((await ui.find({ type: 'Svg' })) as { props?: { source?: string; alt?: string } } | undefined)?.props
  expect(svg?.alt ?? '').toContain('Ninguém trabalhando agora')
  // O painel recusa Svg acima de 131072 caracteres: cada faixa tem que caber.
  const todas = agentesSvg({ porAgente: {} })
  for (const p of todas.partes) expect(p.source.length).toBeLessThan(LIMITE_SVG)
  const tudo = todas.partes.map(p => p.source).join('')
  for (const nome of ['Líder', 'Front-end', 'Back-end', 'Banco de dados', 'DevOps', 'QA', 'Segurança']) expect(tudo).toContain(nome)
  for (const apelido of ['Michelangelo', 'Leonardo', 'Donatello', 'Rafael', 'Qualidade', 'Sentinela']) expect(tudo).toContain(apelido)
  expect(tudo).toContain('EQUIPE DE AGENTES')
  // Só vetor: nenhuma imagem embutida.
  expect(tudo).not.toContain('<image')
  expect(tudo).not.toContain('base64')
  expect((await ui.find({ type: 'Text', text: /ninguém chamado ainda/ }))).toBeDefined()
  await ui.unmount()

  // Quem está rodando acende (e ganha o "● trabalhando"); os outros ficam esperando.

  const um = agentesSvg({ porAgente: { 'unidps-banco-revisor': { vezes: 1, rodando: 1, at: 0, tarefa: 'revisar' } } })
  expect(um.alt).toContain('Trabalhando agora: unidps-banco-revisor')
  expect(um.partes.map(p => p.source).join('').match(/● trabalhando/g)?.length).toBe(1)
  expect(ehDaEquipe('unidps-devops-testador')).toBe(true)
  expect(ehDaEquipe('Explore')).toBe(false)
})

test('aba Agentes: os agentes que vêm no plugin (escritorio:unidps-*) acendem o mesmo quadro', async ($, on) => {
  base(on)
  on('agent.spawn', () => ({ model: 'claude-opus-5-5' }) as any)
  await $.session.start({ cwd: '/', surface: 'vscode', isInteractive: true })
  expect(nomeDoAgente('escritorio:unidps-backend')).toBe('unidps-backend')
  expect(nomeDoAgente('unidps')).toBe('unidps')
  expect(ehDaEquipe('escritorio:unidps')).toBe(true)
  expect(ehDaEquipe('escritorio:outro')).toBe(false)

  await $.agent.spawn({
    tool_use_id: 'a1',
    prompt: 'faz',
    description: 'revisar a rota',
    subagentType: 'escritorio:unidps-backend',
    provider: 'plugin',
    parentModel: 'claude-opus-5-5',
    background: true,
    fork: false,
  } as any)
  const ui = await $.ui.mount({ ...PANE, surface: 'vscode' })
  await ui.press({ key: 'v-agentes' })
  const svg = ((await ui.find({ type: 'Svg' })) as { props?: { alt?: string } } | undefined)?.props
  expect(svg?.alt ?? '').toContain('Trabalhando agora: unidps-backend')
  await ui.unmount()
})
