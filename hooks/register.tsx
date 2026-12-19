import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, RenderChildren } from 'claude-code'

import type { Desk, Equipe, Item, Office, SkillUso, Skills, Spot, View } from '../types'
import { AREAS, agentesSvg, ehDaEquipe } from './agentes'

const PANE = 'escritorio'
// Largura pedida pro painel ao abrir (em colunas). O engine limita a 45% da janela,
// entao um valor alto = abrir sempre no maximo, como no print de referência (24/11).
const LARGURA_PAINEL = 200
const TITLE = 'Claude'

const EMPTY: Office = {
  isWorking: false,
  current: null,
  walkFrom: 'cafe',
  walkAt: 0,
  model: '',
  tokensIn: 0,
  tokensOut: 0,
  respostas: 0,
  counts: { leitura: 0, terminal: 0, edicao: 0, web: 0, equipe: 0, skill: 0, mcp: 0 },
  files: [],
  timeline: [],
  agents: [],
  models: [],
}

// A etiqueta descarta o que a versão anterior guardou (o formato mudou:
// a mesa "Outros" virou "Skill" e "MCP" em 30/11).
const office = atom({ plugin: 'escritorio', key: 'office' } as const, EMPTY, {
  shape: 'office-4',
})
const view = atom({ plugin: 'escritorio', key: 'view' } as const, 'topologia' as View)
// Cartão do Arsenal aberto pelo botão embaixo do desenho: 'skill:<origem>', 'mcp:<servidor>' ou ''.
const aberto = atom({ plugin: 'escritorio', key: 'aberto' } as const, '')
// Skills chamadas nesta sessão (pelo /nome, pela ferramenta Skill ou pré-carregadas).
const skills = atom(
  { plugin: 'escritorio', key: 'skills' } as const,
  { ativa: '', desde: 0, usos: [] } as Skills,
  { shape: 'skills-1' },
)
// Aba Agentes: quem da equipe unidps foi chamado e quem está rodando agora.
const equipe = atom(
  { plugin: 'escritorio', key: 'equipe' } as const,
  { porAgente: {} } as Equipe,
  { shape: 'equipe-1' },
)

// Aba Agentes: soma (d=1) ou tira (d=-1) um agente da equipe que está rodando.
async function mexeEquipe($: EngineInterface, tipo: string, d: number, tarefa: string): Promise<void> {
  const at = await $.clock.now()
  await update($, equipe, q => {
    const um = q.porAgente[tipo] ?? { vezes: 0, rodando: 0, at, tarefa }
    return {
      porAgente: {
        ...q.porAgente,
        [tipo]: { vezes: um.vezes + (d > 0 ? 1 : 0), rodando: Math.max(0, um.rodando + d), at, tarefa: tarefa || um.tarefa },
      },
    }
  })
}

const DESKS: { id: Desk; icon: string; name: string }[] = [
  { id: 'leitura', icon: '📖', name: 'Leitura' },
  { id: 'terminal', icon: '⌨️', name: 'Terminal' },
  { id: 'edicao', icon: '✏️', name: 'Edição' },
  { id: 'web', icon: '🌐', name: 'Web' },
  { id: 'equipe', icon: '🤝', name: 'Agentes' },
  { id: 'skill', icon: '✦', name: 'Skill' },
  { id: 'mcp', icon: '🔌', name: 'MCP' },
]

// Paleta do painel.
const TEAL = '#5fb3a1'
const ORANGE = '#e8a87c'
const RED = '#e07a7a'

// ── Lógica ───────────────────────────────────────────────────────────────

// Ferramenta que não cai em nenhuma mesa (AskUserQuestion, Artifact, ScheduleWakeup…)
// não aparece no cérebro: a mesa "Outros" foi tirada a pedido do dono (30/11).
function deskOf(tool: string): Desk | null {
  if (/^(Read|Glob|Grep|LS|NotebookRead)$/.test(tool)) return 'leitura'
  if (/^(Bash|PowerShell|Monitor|TaskStop|BashOutput|KillBash)$/.test(tool)) return 'terminal'
  if (/^(Edit|Write|MultiEdit|NotebookEdit)$/.test(tool)) return 'edicao'
  if (/^(WebFetch|WebSearch)$/.test(tool)) return 'web'
  if (/^(Agent|Task|SendMessage|ListAgents)$/.test(tool)) return 'equipe'
  if (tool === 'Skill') return 'skill'
  if (/^mcp__/.test(tool) || /^(ToolSearch|ListMcpResourcesTool|ReadMcpResourceTool|ReadMcpResourceDirTool)$/.test(tool)) return 'mcp'
  return null
}

// mcp__github__get_me → "github · get_me"
function mcpLabel(tool: string): string {
  const [, servidor, ...resto] = tool.split('__')
  return servidor ? `${servidor} · ${resto.join('__')}` : tool
}

function short(text: string, max: number): string {
  const one = text.replace(/\s+/g, ' ').trim()
  return one.length > max ? one.slice(0, Math.max(1, max - 1)) + '…' : one
}

function fileName(path: string): string {
  return path.split(/[\\/]/).filter(Boolean).slice(-2).join('/')
}

function targetOf(args: Record<string, unknown>): { alvo: string; file: string } {
  const text = (k: string) => (typeof args[k] === 'string' ? (args[k] as string) : '')
  const file = text('file_path') || text('notebook_path')
  if (file) return { alvo: fileName(file), file: fileName(file) }
  const alvo =
    text('description') || text('command') || text('pattern') || text('url') ||
    text('query') || text('path') || text('prompt') || text('skill')
  return { alvo: short(alvo, 60), file: '' }
}

function ago(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  return m < 60 ? `${m}min` : `${Math.floor(m / 60)}h`
}

function compact(n: number): string {
  return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n)
}

// ── Cena SVG ─────────────────────────────────────────────────────────────

const W = 760
const H = 470

const SPOTS: Record<Spot, { x: number; y: number }> = {
  leitura: { x: 210, y: 268 },
  terminal: { x: 390, y: 268 },
  edicao: { x: 570, y: 268 },
  web: { x: 210, y: 398 },
  equipe: { x: 390, y: 398 },
  skill: { x: 570, y: 398 },
  mcp: { x: 570, y: 398 },
  cafe: { x: 72, y: 410 },
}

function deskCenter(d: Desk): { x: number; y: number } {
  const s = SPOTS[d]
  return { x: s.x - 46, y: s.y - 20 }
}

function esc(t: string): string {
  return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

// Pequeno gerador determinístico: a cena não "pula" a cada redesenho.
function rand(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

function defs(): string {
  return `
<defs>
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#0b1020"/><stop offset="1" stop-color="#1a1636"/>
  </linearGradient>
  <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#151a19"/><stop offset="1" stop-color="#101413"/>
  </linearGradient>
  <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#121816"/><stop offset="1" stop-color="#0a0d0c"/>
  </linearGradient>
  <linearGradient id="desk" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#3a3430"/><stop offset="1" stop-color="#241f1c"/>
  </linearGradient>
  <linearGradient id="body" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#f6b98d"/><stop offset="1" stop-color="#d9824f"/>
  </linearGradient>
  <linearGradient id="mate" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#8fe0cf"/><stop offset="1" stop-color="#3f8f7f"/>
  </linearGradient>
  <linearGradient id="cone" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#ffe2b8" stop-opacity="0.35"/><stop offset="1" stop-color="#ffe2b8" stop-opacity="0"/>
  </linearGradient>
  <radialGradient id="vignette" cx="0.5" cy="0.5" r="0.75">
    <stop offset="0.6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.55"/>
  </radialGradient>
  <filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
    <feGaussianBlur stdDeviation="6" result="b"/>
    <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
  </filter>
  <filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3"/></filter>
  <pattern id="tiles" width="40" height="20" patternUnits="userSpaceOnUse">
    <path d="M0 0H40M0 0V20" stroke="${TEAL}" stroke-opacity="0.07" stroke-width="1"/>
  </pattern>
</defs>`
}

function room(seed: number): string {
  const r = rand(seed)
  // Cidade na janela, com janelinhas que acendem e apagam.
  let city = ''
  let x = 34
  while (x < 300) {
    const w = 18 + Math.floor(r() * 22)
    const h = 30 + Math.floor(r() * 60)
    city += `<rect x="${x}" y="${150 - h}" width="${w}" height="${h}" fill="#141a2e"/>`
    for (let wy = 150 - h + 6; wy < 146; wy += 9) {
      for (let wx = x + 4; wx < x + w - 4; wx += 7) {
        if (r() < 0.45) {
          const d = (2 + r() * 5).toFixed(1)
          const b = (r() * 4).toFixed(1)
          city += `<rect x="${wx}" y="${wy}" width="3" height="4" fill="#ffd38a" opacity="0.8"><animate attributeName="opacity" values="0.85;0.15;0.85" dur="${d}s" begin="${b}s" repeatCount="indefinite"/></rect>`
        }
      }
    }
    x += w + 3
  }
  let stars = ''
  for (let i = 0; i < 22; i++) {
    const sx = (34 + r() * 266).toFixed(0)
    const sy = (66 + r() * 40).toFixed(0)
    stars += `<circle cx="${sx}" cy="${sy}" r="${(0.6 + r()).toFixed(1)}" fill="#fff"><animate attributeName="opacity" values="1;0.2;1" dur="${(1.5 + r() * 3).toFixed(1)}s" repeatCount="indefinite"/></circle>`
  }
  return `
<rect width="${W}" height="${H}" fill="url(#floor)"/>
<rect width="${W}" height="186" fill="url(#wall)"/>
<rect y="186" width="${W}" height="${H - 186}" fill="url(#tiles)"/>
<rect y="184" width="${W}" height="3" fill="${TEAL}" opacity="0.25"/>
<!-- janela -->
<rect x="28" y="60" width="278" height="96" rx="6" fill="url(#sky)" stroke="#2a3330" stroke-width="4"/>
<circle cx="270" cy="82" r="11" fill="#f7f0d4" filter="url(#glow)" opacity="0.9"/>
${stars}${city}
<line x1="167" y1="60" x2="167" y2="156" stroke="#2a3330" stroke-width="3"/>
<!-- relógio -->
<g transform="translate(410 104)">
  <circle r="26" fill="#0f1312" stroke="${TEAL}" stroke-width="2" filter="url(#glow)"/>
  ${Array.from({ length: 12 }, (_, i) => `<line x1="0" y1="-21" x2="0" y2="-17" stroke="${TEAL}" stroke-opacity="0.7" transform="rotate(${i * 30})"/>`).join('')}
  <line y2="-12" stroke="#e8e2d8" stroke-width="3" stroke-linecap="round"><animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="120s" repeatCount="indefinite"/></line>
  <line y2="-19" stroke="${ORANGE}" stroke-width="2" stroke-linecap="round"><animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="10s" repeatCount="indefinite"/></line>
  <circle r="2.5" fill="${ORANGE}"/>
</g>
<!-- quadro na parede -->
<g transform="translate(470 74)">
  <rect width="112" height="62" rx="6" fill="#141917" stroke="${ORANGE}" stroke-opacity="0.6"/>
  <text x="56" y="28" text-anchor="middle" font-size="12" font-weight="700" fill="${ORANGE}" font-family="Segoe UI, sans-serif">CLAUDE</text>
  <text x="56" y="45" text-anchor="middle" font-size="9" fill="${TEAL}" font-family="Segoe UI, sans-serif">escritório</text>
</g>
<!-- planta -->
<g transform="translate(630 186)">
  <path d="M-14 0 L14 0 L10 -26 L-10 -26 Z" fill="#3a2f28"/>
  <g><animateTransform attributeName="transform" type="rotate" values="-4;4;-4" dur="5s" repeatCount="indefinite"/>
    <path d="M0 -26 C -18 -50 -30 -60 -26 -80 C -10 -66 -4 -48 0 -26" fill="#3f8f6f"/>
    <path d="M0 -26 C 16 -52 30 -58 30 -82 C 12 -70 4 -50 0 -26" fill="#5fb38f"/>
    <path d="M0 -26 C -4 -56 2 -76 8 -96 C 14 -72 8 -50 0 -26" fill="#4aa17f"/>
  </g>
</g>
<!-- luminárias pendentes com cone de luz -->
${[230, 410, 590]
  .map(
    lx => `<line x1="${lx}" y1="44" x2="${lx}" y2="160" stroke="#2a3330" stroke-width="1.5"/>
<path d="M${lx - 14} 170 L${lx + 14} 170 L${lx + 8} 160 L${lx - 8} 160 Z" fill="#2a3330"/>
<ellipse cx="${lx}" cy="171" rx="9" ry="2.5" fill="#ffe2b8" filter="url(#glow)"/>
<path d="M${lx - 12} 172 L${lx + 12} 172 L${lx + 90} 330 L${lx - 90} 330 Z" fill="url(#cone)" opacity="0.5"/>`,
  )
  .join('')}`
}

function dust(seed: number): string {
  const r = rand(seed + 99)
  let out = ''
  for (let i = 0; i < 26; i++) {
    const x = (20 + r() * 640).toFixed(0)
    const y = (200 + r() * 260).toFixed(0)
    const d = (6 + r() * 8).toFixed(1)
    const b = (r() * 8).toFixed(1)
    out += `<circle cx="${x}" cy="${y}" r="${(0.8 + r() * 1.4).toFixed(1)}" fill="${r() < 0.3 ? ORANGE : TEAL}" opacity="0"><animate attributeName="opacity" values="0;0.6;0" dur="${d}s" begin="${b}s" repeatCount="indefinite"/><animateTransform attributeName="transform" type="translate" values="0 0;${(r() * 20 - 10).toFixed(0)} -60" dur="${d}s" begin="${b}s" repeatCount="indefinite"/></circle>`
  }
  return out
}

// Linhas curvas de cada mesa até o rack, em forma de topologia.
function links(o: Office): string {
  const rackIn = { x: 674, y: 300 }
  return DESKS.map(d => {
    const c = deskCenter(d.id)
    const sx = c.x + 50
    const sy = c.y + 40
    const isHere = o.isWorking && o.current?.desk === d.id
    const used = (o.counts[d.id] ?? 0) > 0
    const path = `M${sx} ${sy} C ${sx + 60} ${sy}, ${rackIn.x - 70} ${rackIn.y}, ${rackIn.x} ${rackIn.y}`
    if (!isHere) {
      return `<path d="${path}" fill="none" stroke="${TEAL}" stroke-opacity="${used ? 0.28 : 0.1}" stroke-width="1.2"/>`
    }
    const dot = (b: number) =>
      `<circle r="3" fill="${ORANGE}" filter="url(#glow)"><animateMotion dur="1.2s" begin="${b}s" repeatCount="indefinite" path="${path}"/></circle>`
    return `<path d="${path}" fill="none" stroke="${ORANGE}" stroke-opacity="0.8" stroke-width="1.8" stroke-dasharray="5 5" filter="url(#glow)"><animate attributeName="stroke-dashoffset" from="0" to="-20" dur="0.6s" repeatCount="indefinite"/></path>${dot(0)}${dot(0.4)}${dot(0.8)}`
  }).join('')
}

function deskSvg(d: { id: Desk; icon: string; name: string }, o: Office, seed: number): string {
  const { x, y } = deskCenter(d.id)
  const isHere = o.isWorking && o.current?.desk === d.id
  const n = o.counts[d.id] ?? 0
  const last = [...o.timeline].reverse().find(it => it.desk === d.id)
  const hadError = last?.status === 'erro'
  const edge = isHere ? ORANGE : hadError ? RED : TEAL
  const r = rand(seed + x)

  // Linhas de código: rolam na tela da mesa ativa.
  let code = ''
  for (let i = 0; i < 10; i++) {
    const w = 8 + Math.floor(r() * 34)
    const c = r() < 0.3 ? ORANGE : r() < 0.5 ? '#9fd6ff' : TEAL
    code += `<rect x="${x - 28 + (i % 3) * 4}" y="${y - 50 + i * 6}" width="${w}" height="2.5" rx="1" fill="${c}" opacity="0.85"/>`
  }
  const screen = isHere
    ? `<g clip-path="url(#clip-${d.id})"><g>${code}${code.replace(/y="(\d+(\.\d+)?)"/g, (_, v) => `y="${Number(v) + 60}"`)}<animateTransform attributeName="transform" type="translate" from="0 0" to="0 -60" dur="2.4s" repeatCount="indefinite"/></g></g>`
    : `<rect x="${x - 26}" y="${y - 48}" width="52" height="32" fill="${TEAL}" opacity="0.04"/><circle cx="${x + 22}" cy="${y - 20}" r="1.5" fill="${TEAL}"><animate attributeName="opacity" values="1;0.1;1" dur="3s" repeatCount="indefinite"/></circle>`

  const badge = n > 0
    ? `<g transform="translate(${x - 48} ${y - 52})"><circle r="10" fill="${edge}" opacity="0.18"/><circle r="10" fill="none" stroke="${edge}" stroke-width="1.5"/><text y="4" text-anchor="middle" font-size="10" font-weight="700" fill="${edge}" font-family="Segoe UI, sans-serif">${n > 99 ? '99+' : n}</text></g>`
    : ''

  return `
<g>
  <clipPath id="clip-${d.id}"><rect x="${x - 30}" y="${y - 52}" width="60" height="38" rx="3"/></clipPath>
  <ellipse cx="${x}" cy="${y + 30}" rx="74" ry="10" fill="#000" opacity="0.45" filter="url(#soft)"/>
  ${isHere ? `<ellipse cx="${x}" cy="${y - 20}" rx="70" ry="44" fill="${ORANGE}" opacity="0.13" filter="url(#glow)"><animate attributeName="opacity" values="0.08;0.2;0.08" dur="1.6s" repeatCount="indefinite"/></ellipse>` : ''}
  <!-- monitor -->
  <rect x="${x - 4}" y="${y - 14}" width="8" height="12" fill="#2a2f2c"/>
  <rect x="${x - 34}" y="${y - 56}" width="68" height="46" rx="5" fill="#141a18" stroke="${edge}" stroke-width="${isHere ? 2 : 1.2}" ${isHere ? 'filter="url(#glow)"' : ''}/>
  <rect x="${x - 30}" y="${y - 52}" width="60" height="38" rx="3" fill="#0b0f0e"/>
  ${screen}
  <!-- mesa -->
  <rect x="${x - 66}" y="${y - 4}" width="132" height="14" rx="4" fill="url(#desk)"/>
  <rect x="${x - 60}" y="${y + 10}" width="5" height="18" fill="#1c1816"/>
  <rect x="${x + 55}" y="${y + 10}" width="5" height="18" fill="#1c1816"/>
  <rect x="${x - 22}" y="${y - 2}" width="30" height="5" rx="2" fill="#2f3a36"/>
  <circle cx="${x + 40}" cy="${y - 2}" r="5" fill="#e8e2d8"/><rect x="${x + 44}" y="${y - 4}" width="3" height="4" fill="#e8e2d8"/>
  <!-- placa -->
  <rect x="${x - 50}" y="${y + 30}" width="100" height="20" rx="10" fill="#0f1312" stroke="${edge}" stroke-opacity="${isHere ? 1 : 0.5}"/>
  <text x="${x}" y="${y + 44}" text-anchor="middle" font-size="11" font-weight="${isHere ? 700 : 500}" fill="${isHere ? ORANGE : '#cfd8d4'}" font-family="Segoe UI, sans-serif">${d.icon} ${d.name}</text>
  ${badge}
</g>`
}

function robot(color: 'orange' | 'teal', typing: boolean, walking: boolean, scale = 1): string {
  const fill = color === 'orange' ? 'url(#body)' : 'url(#mate)'
  const eye = color === 'orange' ? '#7ff0d6' : '#ffd8b8'
  const arm = (side: number, delay: number) =>
    `<rect x="${side < 0 ? -17 : 12}" y="-29" width="5" height="12" rx="2.5" fill="${fill}">${
      typing ? `<animate attributeName="y" values="-29;-25;-29" dur="0.28s" begin="${delay}s" repeatCount="indefinite"/>` : ''
    }</rect>`
  const leg = (side: number, delay: number) =>
    `<rect x="${side < 0 ? -8 : 3}" y="-10" width="5" height="10" rx="2" fill="#5a4a40">${
      walking ? `<animate attributeName="height" values="10;6;10" dur="0.3s" begin="${delay}s" repeatCount="indefinite"/>` : ''
    }</rect>`
  return `
<g transform="scale(${scale})">
  <ellipse cy="1" rx="16" ry="4" fill="#000" opacity="0.4"/>
  <g>${walking ? '<animateTransform attributeName="transform" type="translate" values="0 0;0 -3;0 0" dur="0.3s" repeatCount="indefinite"/>' : ''}
    ${leg(-1, 0)}${leg(1, 0.15)}
    <rect x="-12" y="-32" width="24" height="23" rx="8" fill="${fill}"/>
    <rect x="-5" y="-26" width="10" height="7" rx="2" fill="#1b1f1d" opacity="0.5"/>
    <circle cx="0" cy="-22.5" r="1.6" fill="${eye}"><animate attributeName="opacity" values="1;0.3;1" dur="1.2s" repeatCount="indefinite"/></circle>
    ${arm(-1, 0)}${arm(1, 0.14)}
    <rect x="-14" y="-56" width="28" height="24" rx="10" fill="${fill}"/>
    <rect x="-10" y="-50" width="20" height="10" rx="5" fill="#141917"/>
    <ellipse cx="-4.5" cy="-45" rx="2.2" ry="2.4" fill="${eye}" filter="url(#glow)"><animate attributeName="ry" values="2.4;2.4;0.3;2.4" keyTimes="0;0.92;0.96;1" dur="3.8s" repeatCount="indefinite"/></ellipse>
    <ellipse cx="4.5" cy="-45" rx="2.2" ry="2.4" fill="${eye}" filter="url(#glow)"><animate attributeName="ry" values="2.4;2.4;0.3;2.4" keyTimes="0;0.92;0.96;1" dur="3.8s" repeatCount="indefinite"/></ellipse>
    <line x1="0" y1="-56" x2="0" y2="-64" stroke="#5a4a40" stroke-width="2"/>
    <circle cx="0" cy="-66" r="3.2" fill="${color === 'orange' ? ORANGE : TEAL}" filter="url(#glow)"><animate attributeName="r" values="2.6;3.8;2.6" dur="1s" repeatCount="indefinite"/></circle>
  </g>
</g>`
}

function bubble(text: string, sub: string, tone: string): string {
  const t = esc(short(text, 26))
  const s = esc(short(sub, 34))
  const w = Math.max(90, Math.min(230, Math.max(t.length * 7.2, s.length * 5.6) + 22))
  return `
<g transform="translate(0 -84)" opacity="0">
  <animate attributeName="opacity" from="0" to="1" dur="0.4s" begin="0.2s" fill="freeze"/>
  <rect x="${-w / 2}" y="-38" width="${w}" height="${s ? 36 : 24}" rx="10" fill="#0f1312" stroke="${tone}" stroke-width="1.5" filter="url(#glow)"/>
  <path d="M-6 ${s ? -2 : -14} L0 ${s ? 6 : -6} L6 ${s ? -2 : -14} Z" fill="#0f1312" stroke="${tone}" stroke-width="1.5"/>
  <text y="-21" text-anchor="middle" font-size="11.5" font-weight="700" fill="${tone}" font-family="Segoe UI, sans-serif">${t}</text>
  ${s ? `<text y="-8" text-anchor="middle" font-size="9.5" fill="#b9c4c0" font-family="Consolas, monospace">${s}</text>` : ''}
</g>`
}

function coffee(isIdle: boolean): string {
  const steam = (dx: number, d: number) =>
    `<path d="M${dx} -46 c -4 -6 4 -10 0 -16 c -4 -6 4 -10 0 -16" stroke="#e8e2d8" stroke-width="2" fill="none" stroke-linecap="round" opacity="0"><animate attributeName="opacity" values="0;0.7;0" dur="2.2s" begin="${d}s" repeatCount="indefinite"/><animateTransform attributeName="transform" type="translate" values="0 6;0 -8" dur="2.2s" begin="${d}s" repeatCount="indefinite"/></path>`
  const { x, y } = SPOTS.cafe
  return `
<g transform="translate(${x - 38} ${y})">
  <ellipse cx="0" cy="2" rx="26" ry="6" fill="#000" opacity="0.45" filter="url(#soft)"/>
  <rect x="-20" y="-70" width="40" height="70" rx="6" fill="#2b2a2e" stroke="${TEAL}" stroke-opacity="0.4"/>
  <rect x="-14" y="-62" width="28" height="12" rx="3" fill="#0b0f0e"/>
  <circle cx="-6" cy="-56" r="2" fill="${isIdle ? ORANGE : TEAL}"><animate attributeName="opacity" values="1;0.3;1" dur="1.4s" repeatCount="indefinite"/></circle>
  <rect x="-8" y="-40" width="16" height="4" fill="#4a4a50"/>
  <rect x="-7" y="-30" width="14" height="14" rx="2" fill="#e8e2d8"/>
  ${steam(-3, 0)}${steam(3, 1.1)}
  <text x="0" y="16" text-anchor="middle" font-size="10" fill="#8a9590" font-family="Segoe UI, sans-serif">☕ café</text>
</g>`
}

function rack(o: Office, seed: number): string {
  const r = rand(seed + 7)
  let leds = ''
  for (let i = 0; i < 9; i++) {
    for (let j = 0; j < 3; j++) {
      const c = r() < 0.2 ? ORANGE : TEAL
      leds += `<circle cx="${14 + j * 8}" cy="${22 + i * 20}" r="2" fill="${c}"><animate attributeName="opacity" values="1;0.15;1" dur="${(0.4 + r() * 1.6).toFixed(2)}s" begin="${(r() * 2).toFixed(2)}s" repeatCount="indefinite"/></circle>`
    }
  }
  let slots = ''
  for (let i = 0; i < 9; i++) slots += `<rect x="6" y="${14 + i * 20}" width="56" height="15" rx="2" fill="#151b19" stroke="#22302b"/><rect x="40" y="${19 + i * 20}" width="16" height="3" rx="1" fill="#22302b"/>`
  const model = esc(short(o.model || 'aguardando…', 20))
  return `
<g transform="translate(674 200)">
  <ellipse cx="34" cy="198" rx="44" ry="8" fill="#000" opacity="0.5" filter="url(#soft)"/>
  <rect width="68" height="194" rx="7" fill="#101614" stroke="${TEAL}" stroke-width="1.5" filter="url(#glow)"/>
  ${slots}${leds}
  <g transform="translate(34 -26)">
    <rect x="-46" y="-14" width="92" height="26" rx="8" fill="#1d1712" stroke="${ORANGE}" stroke-width="1.5" filter="url(#glow)"/>
    <text y="4" text-anchor="middle" font-size="11" font-weight="700" fill="${ORANGE}" font-family="Segoe UI, sans-serif">Modelos</text>
  </g>
  <g transform="translate(34 216)">
    <rect x="-56" y="-11" width="112" height="20" rx="10" fill="#0f1312" stroke="${TEAL}" stroke-opacity="0.7"/>
    <circle cx="-46" cy="-1" r="3" fill="${o.model ? TEAL : '#555'}"><animate attributeName="opacity" values="1;0.3;1" dur="1.2s" repeatCount="indefinite"/></circle>
    <text x="4" y="3" text-anchor="middle" font-size="9.5" fill="#cfd8d4" font-family="Consolas, monospace">${model}</text>
  </g>
</g>`
}

function packets(from: { x: number; y: number }): string {
  const to = { x: 674, y: 260 }
  const mx = (from.x + to.x) / 2
  const d = `M${from.x} ${from.y - 70} C ${mx} ${from.y - 170}, ${mx + 40} ${to.y - 120}, ${to.x} ${to.y}`
  const dot = (begin: number, c: string, back = false) =>
    `<circle r="3.5" fill="${c}" filter="url(#glow)"><animateMotion dur="1.6s" begin="${begin}s" repeatCount="indefinite" path="${d}" ${back ? 'keyPoints="1;0" keyTimes="0;1" calcMode="linear"' : ''}/></circle>`
  return `
<path d="${d}" fill="none" stroke="${ORANGE}" stroke-opacity="0.35" stroke-width="1.5" stroke-dasharray="4 6">
  <animate attributeName="stroke-dashoffset" from="0" to="-20" dur="0.8s" repeatCount="indefinite"/>
</path>
${dot(0, ORANGE)}${dot(0.55, ORANGE)}${dot(1.1, ORANGE)}${dot(0.3, TEAL, true)}${dot(1.0, TEAL, true)}`
}

// Linhas de código subindo da tela enquanto o Claude programa (Edit/Write).
const CODE_LINES = [
  'const fila = await buscar()',
  'if (!ok) return erro',
  'def renovar(login):',
  '  total += valor',
  'for item in lista:',
  'export function salvar() {',
  '  return { ok: true }',
  '}',
  'git commit -m "fix"',
  '<div class="card">',
  'SELECT * FROM conversas',
  'await update($, office)',
]

function codeRise(x: number, y: number, seed: number, file: string, big: boolean): string {
  const r = rand(seed)
  const n = big ? 9 : 6
  const rise = big ? 120 : 80
  const fs = big ? 10 : 8.5
  let out = ''
  for (let i = 0; i < n; i++) {
    const txt = CODE_LINES[Math.floor(r() * CODE_LINES.length)] ?? ''
    const c = r() < 0.33 ? ORANGE : r() < 0.5 ? '#9fd6ff' : TEAL
    const dx = Math.round((r() - 0.5) * (big ? 60 : 40))
    const dur = (2.6 + r() * 1.2).toFixed(2)
    const begin = ((i * 3.2) / n).toFixed(2)
    out += `<text x="${x + dx}" y="${y}" text-anchor="middle" font-size="${fs}" fill="${c}" font-family="Consolas, monospace" opacity="0">${esc(txt)}<animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.15;0.7;1" dur="${dur}s" begin="${begin}s" repeatCount="indefinite"/><animateTransform attributeName="transform" type="translate" values="0 0;0 -${rise}" dur="${dur}s" begin="${begin}s" repeatCount="indefinite"/></text>`
  }
  const label = file ? `programando · ${short(file, 26)}` : 'programando'
  const w = label.length * 5.8 + 20
  const tag = `<g transform="translate(${x} ${y + (big ? 16 : 12)})"><rect x="${-w / 2}" y="-8" width="${w}" height="16" rx="8" fill="#141a18" stroke="${ORANGE}" stroke-opacity="0.8"/><text y="3.5" text-anchor="middle" font-size="9" font-weight="700" fill="${ORANGE}" font-family="Consolas, monospace">${esc(label)}<animate attributeName="opacity" values="1;0.45;1" dur="1s" repeatCount="indefinite"/></text></g>`
  return `<g pointer-events="none" filter="url(#glow)">${out}</g>${tag}`
}

function isCoding(o: Office): boolean {
  return o.isWorking && o.current?.desk === 'edicao'
}

function hud(o: Office): string {
  const status = o.isWorking ? 'TRABALHANDO' : 'PAUSA PRO CAFÉ'
  const tone = o.isWorking ? ORANGE : TEAL
  const stats = `${o.respostas} respostas  ·  ${compact(o.tokensIn)} in  ·  ${compact(o.tokensOut)} out`
  return `
<rect width="${W}" height="44" fill="#0c100f" opacity="0.92"/>
<rect y="43" width="${W}" height="1.5" fill="${tone}" opacity="0.6"/>
<g transform="translate(18 22)">
  <circle r="6" fill="${tone}" filter="url(#glow)"><animate attributeName="r" values="5;7;5" dur="${o.isWorking ? 0.8 : 2.4}s" repeatCount="indefinite"/></circle>
  <text x="16" y="4.5" font-size="13" font-weight="800" letter-spacing="1.5" fill="${tone}" font-family="Segoe UI, sans-serif">${status}</text>
</g>
<text x="${W / 2 + 40}" y="27" text-anchor="middle" font-size="12" fill="#9aa6a1" font-family="Segoe UI, sans-serif">${esc(stats)}</text>
<text x="${W - 16}" y="27" text-anchor="end" font-size="12" font-weight="700" fill="#e8e2d8" font-family="Segoe UI, sans-serif">Claude</text>`
}


// ── Topologia ─────────────────────────────────────────────────

const GREEN = '#7fd1b9'
const AMBER = '#e6c07b'
const PINK = '#e8939a'
const RECENT_MS = 3 * 60 * 1000

type NodeState = 'ativo' | 'recente' | 'erro' | 'usado' | 'parado'

function stateColor(s: NodeState): string {
  return s === 'ativo' ? GREEN : s === 'recente' ? AMBER : s === 'erro' ? PINK : s === 'usado' ? TEAL : '#4a5551'
}

function domainOf(alvo: string): string {
  const m = /^https?:\/\/([^/]+)/.exec(alvo)
  return m?.[1] ? m[1].replace(/^www\./, '') : alvo
}

// Ícones de traço, 18×18, centrados na origem.
function icon(id: string, c: string): string {
  const s = `fill="none" stroke="${c}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"`
  switch (id) {
    case 'leitura':
      return `<path ${s} d="M-8 -5 Q -4 -7 0 -5 Q 4 -7 8 -5 L8 6 Q 4 4 0 6 Q -4 4 -8 6 Z M0 -5 V6"/>`
    case 'terminal':
      return `<rect ${s} x="-8" y="-6.5" width="16" height="13" rx="2.5"/><path ${s} d="M-4.5 -2 L-1.5 0.5 L-4.5 3 M0.5 3.5 H4.5"/>`
    case 'edicao':
      return `<path ${s} d="M-6 6 L-6.5 2.5 L3 -7 L6.5 -3.5 L-3 6 Z M1 -5 L4.5 -1.5"/>`
    case 'web':
      return `<circle ${s} r="7.5"/><path ${s} d="M-7.5 0 H7.5 M0 -7.5 Q -4.5 0 0 7.5 Q 4.5 0 0 -7.5"/>`
    case 'equipe':
      return `<circle ${s} cx="-3.5" cy="-3" r="2.6"/><circle ${s} cx="4" cy="-2" r="2.2"/><path ${s} d="M-8.5 6 Q -3.5 -1 1.5 6 M1.5 4 Q 4 0 8.5 5.5"/>`
    case 'skill':
      return `<path ${s} d="M0 -8 L2 -2 L8 0 L2 2 L0 8 L-2 2 L-8 0 L-2 -2 Z"/><circle cx="0" cy="0" r="1.4" fill="${c}"/>`
    case 'mcp':
      return `<path ${s} d="M-3.5 -8 V-4 M3.5 -8 V-4 M-6.5 -4 H6.5 V0 Q 6.5 5 0 5 Q -6.5 5 -6.5 0 Z M0 5 V8.5"/>`
    case 'modelos':
      return `<rect ${s} x="-5.5" y="-5.5" width="11" height="11" rx="2"/><path ${s} d="M-2.5 -8 V-5.5 M2.5 -8 V-5.5 M-2.5 5.5 V8 M2.5 5.5 V8 M-8 -2.5 H-5.5 M-8 2.5 H-5.5 M5.5 -2.5 H8 M5.5 2.5 H8"/><circle cx="0" cy="0" r="1.6" fill="${c}"/>`
    default:
      return `<rect ${s} x="-7" y="-7" width="6" height="6" rx="1.5"/><rect ${s} x="1" y="-7" width="6" height="6" rx="1.5"/><rect ${s} x="-7" y="1" width="6" height="6" rx="1.5"/><rect ${s} x="1" y="1" width="6" height="6" rx="3"/>`
  }
}

// Cérebro de circuitos: dois hemisférios de trilhas com pontos de solda.
// Desenhado o lado esquerdo e espelhado; os sinais correm pelas trilhas.
// Usado na aba Claude (pequeno, laranja) e no Arsenal da aba Skills (grande, duas cores).
const CEREBRO_CONTORNO =
  'M-2.5 -44 L-10 -46 L-17 -44 L-23 -45 L-30 -40 L-36 -36 L-38 -29 L-43 -23 L-43 -14 L-46 -7 ' +
  'L-45 2 L-47 9 L-44 16 L-45 23 L-40 30 L-37 37 L-30 41 L-23 45 L-15 44 L-8 47 L-2.5 45'
const CEREBRO_TRILHAS = [
  'M-2.5 -36 L-10 -36 L-15 -31 L-28 -31',
  'M-2.5 -25 L-8 -25 L-13 -20 L-35 -20',
  'M-20 -41 L-20 -28',
  'M-38 -26 L-31 -26 L-27 -12',
  'M-2.5 -12 L-17 -12 L-22 -6 L-39 -6',
  'M-2.5 1 L-11 1 L-16 6 L-38 6',
  'M-42 13 L-31 13 L-26 18 L-26 24',
  'M-2.5 15 L-9 15 L-14 20 L-18 20',
  'M-2.5 29 L-12 29 L-18 35 L-31 35',
  'M-38 30 L-30 26 L-22 26',
  'M-2.5 40 L-10 40 L-13 43',
]
const CEREBRO_VIAS: [number, number][] = [
  [-28, -31], [-35, -20], [-20, -28], [-27, -12], [-39, -6], [-38, 6], [-26, 24], [-18, 20],
  [-31, 35], [-22, 26], [-13, 43], [-20, -41], [-42, 13], [-38, -26], [-38, 30],
]

function brain(isWorking: boolean): string {
  const outline = CEREBRO_CONTORNO
  const traces = CEREBRO_TRILHAS
  const vias = CEREBRO_VIAS
  const tone = ORANGE
  const signal = (d: string, i: number) =>
    isWorking
      ? `<path d="${d}" fill="none" stroke="#fff3e6" stroke-width="1.6" stroke-linecap="round" stroke-dasharray="3 60" filter="url(#glowSoft)"><animate attributeName="stroke-dashoffset" from="${i % 2 ? 0 : 63}" to="${i % 2 ? 63 : 0}" dur="${(0.9 + (i % 4) * 0.25).toFixed(2)}s" begin="${(i * 0.13).toFixed(2)}s" repeatCount="indefinite"/></path>`
      : i % 3 === 0
        ? // Ocioso: sinais lentos e fracos, um cérebro sonhando.
          `<path d="${d}" fill="none" stroke="#ffd9b8" stroke-opacity="0.55" stroke-width="1.3" stroke-linecap="round" stroke-dasharray="2 70" filter="url(#glowSoft)"><animate attributeName="stroke-dashoffset" from="${i % 2 ? 0 : 72}" to="${i % 2 ? 72 : 0}" dur="${(3.2 + (i % 4) * 0.7).toFixed(1)}s" begin="${(i * 0.45).toFixed(2)}s" repeatCount="indefinite"/></path>`
        : ''
  const half = `
    <path d="${outline}" fill="none" stroke="${tone}" stroke-width="5" stroke-opacity="0.18" filter="url(#blur6)"/>
    <path d="${outline}" fill="none" stroke="${tone}" stroke-width="1.6" stroke-linejoin="round"/>
    ${traces.map(d => `<path d="${d}" fill="none" stroke="${tone}" stroke-width="1.1" stroke-opacity="0.85" stroke-linejoin="round"/>`).join('')}
    ${vias.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="1.7" fill="#140f0c" stroke="${tone}" stroke-width="1">${isWorking ? `<animate attributeName="fill" values="#140f0c;${tone};#140f0c" dur="${(1.2 + (i % 5) * 0.3).toFixed(1)}s" begin="${(i * 0.17).toFixed(2)}s" repeatCount="indefinite"/>` : ''}</circle>`).join('')}
    ${traces.map(signal).join('')}`
  return `<g transform="scale(${isWorking ? 1.02 : 1})">
  ${isWorking
    ? '<animateTransform attributeName="transform" type="scale" values="1;1.04;1" dur="1.6s" repeatCount="indefinite"/>'
    : '<animateTransform attributeName="transform" type="scale" values="1;1.035;1" dur="4.5s" repeatCount="indefinite" calcMode="spline" keyTimes="0;0.5;1" keySplines="0.45 0 0.55 1;0.45 0 0.55 1"/>'}
  <g>${half}</g>
  <g transform="scale(-1 1)">${half}</g>
  <line x1="-1.2" y1="-44" x2="-1.2" y2="45" stroke="${tone}" stroke-width="1"/>
  <line x1="1.2" y1="-44" x2="1.2" y2="45" stroke="${tone}" stroke-width="1"/>
  ${isWorking ? `<line x1="0" y1="-44" x2="0" y2="45" stroke="#fff3e6" stroke-width="1.4" stroke-dasharray="4 30" filter="url(#glowSoft)"><animate attributeName="stroke-dashoffset" from="34" to="0" dur="0.7s" repeatCount="indefinite"/></line>` : ''}
</g>`
}

// ── Movimento no estilo HyperFrames ──────────────────────────────────────
// O que muda chega (desfoque → nítido, desaceleração longa tipo expo.out) e para;
// não fica pulsando. Como o SVG é redesenhado a cada ferramenta, as entradas
// tocam de novo a cada mudança, que é justamente quando há algo novo.
const EXPO = 'calcMode="spline" keyTimes="0;1" keySplines="0.16 1 0.3 1"'
const ENTRADAS = 6

/** Filtros de entrada escalonados: in0..in5 desfocam 6px → 0 em 0,2s, 60ms um do outro. */
function filtrosEntrada(): string {
  return Array.from({ length: ENTRADAS }, (_, i) =>
    `<filter id="in${i}" x="-20%" y="-80%" width="140%" height="260%"><feGaussianBlur stdDeviation="0"><animate attributeName="stdDeviation" values="6;0" dur="0.22s" begin="${atrasoEntrada(i)}s" fill="freeze" ${EXPO}/></feGaussianBlur></filter>`,
  ).join('')
}

function atrasoEntrada(i: number): string {
  return (0.05 + Math.min(i, ENTRADAS - 1) * 0.06).toFixed(2)
}

/** Aparece junto com o filtro inN: opacidade 0 → 1 na mesma curva. */
function aparecer(i: number): string {
  return `<animate attributeName="opacity" values="0;1" dur="0.22s" begin="${atrasoEntrada(i)}s" fill="freeze" ${EXPO}/>`
}

// ── Desempenho ──────────────────────────────────────────────────────────
// O VS Code mostra o SVG como imagem e redesenha a imagem inteira a cada quadro de
// qualquer animação; cada filtro (desfoque, brilho) é recalculado em todo quadro,
// até os parados. Com dezenas deles a animação caía pra ~10 fps (01/12).
// Então o desenho sai sem nenhum filtro: o brilho fica por conta de traços largos
// e transparentes e de gradientes.
export function leve(svg: string): string {
  return svg
    .replace(/\s+filter="url\(#[\w-]+\)"/g, '')
    .replace(/<filter\b[\s\S]*?<\/filter>/g, '')
}

// ── Vida no ocioso, transição de cinema e vinheta de abertura ────────────
// O painel é redesenhado a cada mudança de estado e o desenho recomeça do zero.
// Por isso o que tem duração (transição, vinheta) começa com `begin` negativo:
// um redesenho no meio continua de onde estava, em vez de tocar de novo.
const VARREDURA = 8 // segundos por volta do radar
const TRANSICAO = 1.6
// A cortina abre em 0,74 × 4,2 s ≈ 3,1 s: dá tempo de ver o CLAUDE parado antes.
const VINHETA = 4.2
/**
 * Quando o painel foi desenhado pela primeira vez depois de abrir: a vinheta conta
 * daí, e não do session.start, porque o painel do VS Code demora uns segundos pra
 * aparecer e a vinheta já chegava acabada.
 */
let abertoEm = 0
let vinhetaPendente = false

function jaPassou(segundos: number): string {
  return `${(-Math.max(0, segundos)).toFixed(2)}s`
}

/** Momento, na volta do radar, em que ele passa pelo ângulo (graus, sentido horário). */
function passagem(angle: number): number {
  return ((((angle % 360) + 360) % 360) / 360) * VARREDURA
}

/**
 * Anéis fracos em volta do cérebro, na mesma elipse das mesas. O feixe verde que
 * girava por cima foi tirado a pedido do dono (01/12); as mesas seguem acendendo
 * uma após a outra no mesmo ritmo (VARREDURA).
 */
function radar(cx: number, cy: number, rx: number, ry: number): string {
  return `<g id="aneis" transform="translate(${cx} ${cy}) scale(1 ${(ry / rx).toFixed(3)})">
  ${[105, 165, 225].map(rr => `<circle r="${rr}" fill="none" stroke="${TEAL}" stroke-opacity="0.08" stroke-dasharray="2 6"/>`).join('')}
</g>`
}

/** Partículas orbitando o núcleo e "z" subindo: o Claude cochilando. */
function cochilo(): string {
  const orbitas = [0, 1, 2]
    .map(i => {
      const de = i * 120
      const ate = de + (i % 2 ? -360 : 360)
      return `<g><animateTransform attributeName="transform" type="rotate" from="${de}" to="${ate}" dur="${14 + i * 5}s" repeatCount="indefinite"/><circle cx="${94 + i * 7}" cy="0" r="${(2.6 - i * 0.6).toFixed(1)}" fill="${i === 1 ? TEAL : ORANGE}" filter="url(#glow)"/></g>`
    })
    .join('')
  const zs = [0, 1, 2]
    .map(i => {
      const b = (i * 1.2).toFixed(1)
      return `<text x="38" y="-44" font-size="${10 + i * 3}" font-weight="800" fill="${ORANGE}" opacity="0" font-family="Segoe UI, sans-serif">z<animate attributeName="opacity" values="0;0.85;0" dur="3.6s" begin="${b}s" repeatCount="indefinite"/><animateTransform attributeName="transform" type="translate" values="0 0;${12 + i * 5} -36" dur="3.6s" begin="${b}s" repeatCount="indefinite"/></text>`
    })
    .join('')
  return orbitas + zs
}

/**
 * Transição de cinema quando entra uma ferramenta nova: a câmera avança até a
 * mesa, a tela pisca na cor dela e uma onda sai do nó. (A faixa com o nome da
 * mesa em letras grandes no meio da tela foi tirada a pedido do dono, 01/12.)
 */
function transicao(
  t: number,
  foco: { x: number; y: number; cor: string },
): { abre: string; fecha: string; cima: string } {
  const b = jaPassou(t)
  const D = `dur="${TRANSICAO}s" begin="${b}" fill="freeze"`
  const quatro = 'calcMode="spline" keySplines="0.16 1 0.3 1;0 0 1 1;0.7 0 0.84 0"'
  const abre = `<g transform="translate(${foco.x.toFixed(1)} ${foco.y.toFixed(1)})"><g><animateTransform attributeName="transform" type="scale" values="1;1.09;1.09;1" keyTimes="0;0.3;0.7;1" ${D} ${quatro}/><g transform="translate(${(-foco.x).toFixed(1)} ${(-foco.y).toFixed(1)})">`
  const fecha = '</g></g></g>'
  const cima = `<rect x="8" y="70" width="${W - 16}" height="${H - 78}" fill="${foco.cor}" opacity="0"><animate attributeName="opacity" values="0;0.2;0" keyTimes="0;0.15;1" dur="0.6s" begin="${b}" fill="freeze"/></rect>
<circle cx="${foco.x.toFixed(1)}" cy="${foco.y.toFixed(1)}" r="24" fill="none" stroke="${foco.cor}" stroke-width="3" opacity="0" filter="url(#glowSoft)"><animate attributeName="r" values="24;210" dur="0.9s" begin="${b}" fill="freeze" ${EXPO}/><animate attributeName="opacity" values="0.95;0" dur="0.9s" begin="${b}" fill="freeze"/></circle>`
  return { abre, fecha, cima }
}

/** Vinheta de abertura: cérebro desenhado, CLAUDE letra por letra, cortina abre ao meio. */
function vinheta(t: number, cx: number): string {
  const b = jaPassou(t)
  const D = `dur="${VINHETA}s" begin="${b}" fill="freeze"`
  const meio = H / 2
  const cortina = (y0: number, y1: number) =>
    `<rect x="0" y="${y0}" width="${W}" height="${meio + 1}" fill="#080b0a"><animate attributeName="y" values="${y0};${y0};${y1}" keyTimes="0;0.74;1" ${D} calcMode="spline" keySplines="0 0 1 1;0.7 0 0.3 1"/></rect>`
  // Atraso de cada peça em segundos, contado da abertura.
  const em = (s: number) => `begin="${(s - t).toFixed(2)}s"`
  // Sem filtros (o editor redesenha a imagem inteira a cada quadro e desfoque trava):
  // o brilho é um traço largo e transparente embaixo do fino.
  const contorno = (espelho: boolean) =>
    [6, 1.8]
      .map(
        largura =>
          `<path d="${CEREBRO_CONTORNO}" ${espelho ? 'transform="scale(-1 1)"' : ''} fill="none" stroke="${ORANGE}" stroke-width="${largura}" stroke-opacity="${largura > 2 ? 0.18 : 1}" stroke-linejoin="round" stroke-linecap="round" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"><animate attributeName="stroke-dashoffset" values="1;0" dur="1.2s" ${em(0.2)} fill="freeze" ${EXPO}/></path>`,
      )
      .join('')
  const trilhas = CEREBRO_TRILHAS.map(
    (d, i) =>
      `<path d="${d}" fill="none" stroke="${ORANGE}" stroke-width="1.1" opacity="0"><animate attributeName="opacity" values="0;0.9" dur="0.3s" ${em(0.8 + i * 0.05)} fill="freeze"/></path><path d="${d}" transform="scale(-1 1)" fill="none" stroke="${ORANGE}" stroke-width="1.1" opacity="0"><animate attributeName="opacity" values="0;0.9" dur="0.3s" ${em(0.8 + i * 0.05)} fill="freeze"/></path>`,
  ).join('')
  const letras = 'CLAUDE'
    .split('')
    .map((c, i) => {
      const x = cx + (i - 2.5) * 40
      return `<text x="${x}" y="${meio + 92}" text-anchor="middle" font-size="46" font-weight="900" fill="#f3f6f4" opacity="0" font-family="Segoe UI, sans-serif">${c}<animate attributeName="opacity" values="0;1" dur="0.4s" ${em(1.2 + i * 0.1)} fill="freeze" ${EXPO}/><animateTransform attributeName="transform" type="translate" values="0 30;0 0" dur="0.6s" ${em(1.2 + i * 0.1)} fill="freeze" ${EXPO}/></text>`
    })
    .join('')
  return `<g>
${cortina(0, -meio - 2)}
${cortina(meio, H + 2)}
<g><animate attributeName="opacity" values="1;1;0;0" keyTimes="0;0.66;0.74;1" ${D}/>
  <circle cx="${cx}" cy="${meio - 34}" r="0" fill="none" stroke="${ORANGE}" stroke-opacity="0.35" stroke-width="1"><animate attributeName="r" values="0;78" dur="1s" ${em(0)} fill="freeze" ${EXPO}/></circle>
  <g transform="translate(${cx} ${meio - 34}) scale(1.15)">${contorno(false)}${contorno(true)}${trilhas}</g>
  ${letras}
  <text x="${cx}" y="${meio + 118}" text-anchor="middle" font-size="12" letter-spacing="6" fill="${ORANGE}" opacity="0" font-family="Segoe UI, sans-serif">ESCRITÓRIO · AO VIVO<animate attributeName="opacity" values="0;1" dur="0.5s" ${em(2.0)} fill="freeze"/></text>
  <rect x="${cx}" y="${meio + 128}" width="0" height="2" fill="${ORANGE}"><animate attributeName="width" values="0;180" dur="0.7s" ${em(2.05)} fill="freeze" ${EXPO}/><animate attributeName="x" values="${cx};${cx - 90}" dur="0.7s" ${em(2.05)} fill="freeze" ${EXPO}/></rect>
</g>
</g>`
}

function topology(o: Office, now: number): string {
  const cx = W / 2
  const cy = 272
  const rx = 190
  const ry = 138
  const bwHalf = 62

  type Node = { id: string; name: string; angle: number; chips: string[]; state: NodeState; count: number; sub: string }

  const angles: Record<string, number> = {
    terminal: -90, edicao: -45, modelos: 0, mcp: 45, equipe: 90, web: 135, skill: 180, leitura: 225,
  }
  const nodes: Node[] = []

  for (const d of DESKS) {
    const items = o.timeline.filter(it => it.desk === d.id)
    const last = items[items.length - 1]
    const isActive = o.isWorking && o.current?.desk === d.id
    const state: NodeState = isActive
      ? 'ativo'
      : last?.status === 'erro'
        ? 'erro'
        : last && now - last.at < RECENT_MS
          ? 'recente'
          : (o.counts[d.id] ?? 0) > 0
            ? 'usado'
            : 'parado'
    const seen: string[] = []
    for (const it of [...items].reverse()) {
      const label = d.id === 'web' ? domainOf(it.alvo) : d.id === 'mcp' ? (it.tool.startsWith('mcp__') ? mcpLabel(it.tool) : it.tool) : it.alvo
      const chip = short(label || it.tool, 40)
      if (chip && !seen.includes(chip)) seen.push(chip)
    }
    const n = o.counts[d.id] ?? 0
    const sub = isActive ? o.current?.tool ?? '' : last ? `${n} usos · há ${ago(now - last.at)}` : 'parado'
    nodes.push({ id: d.id, name: d.name, angle: angles[d.id] ?? 0, chips: seen, state, count: n, sub })
  }

  const lastModel = o.models[0]
  nodes.push({
    id: 'modelos',
    name: 'Modelos',
    angle: angles.modelos ?? 12,
    chips: o.models.map(m => m.name.split("/").pop() ?? m.name),
    state: o.isWorking && lastModel ? 'ativo' : lastModel && now - lastModel.at < RECENT_MS ? 'recente' : lastModel ? 'usado' : 'parado',
    count: o.respostas,
    sub: lastModel ? `${o.respostas} respostas` : "nenhum ainda",
  })

  const ativos = nodes.filter(n => n.state === 'ativo').length
  const erros = nodes.filter(n => n.state === 'erro').length

  const pos = (n: Node) => {
    const a = (n.angle * Math.PI) / 180
    return { x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a), ux: Math.cos(a), uy: Math.sin(a) }
  }

  let grads = ''
  let edges = ''
  let boxes = ''
  let chipsSvg = ''
  let foco: { x: number; y: number; cor: string } | null = null

  for (const n of nodes) {
    const p = pos(n)
    const color = stateColor(n.state)
    const isLive = n.state === 'ativo'
    const isIdle = n.state === 'parado'

    // Linha com degradê: laranja do Claude até a cor do nó.
    grads += `<linearGradient id="g-${n.id}" gradientUnits="userSpaceOnUse" x1="${cx}" y1="${cy}" x2="${p.x}" y2="${p.y}"><stop offset="0" stop-color="${ORANGE}"/><stop offset="1" stop-color="${color}"/></linearGradient>`
    const mx = (cx + p.x) / 2 - p.uy * 30
    const my = (cy + p.y) / 2 + p.ux * 30
    const path = `M${cx} ${cy} Q ${mx} ${my} ${p.x} ${p.y}`
    if (isLive) {
      // A linha é desenhada do cérebro até o nó (0,5s, expo.out); só depois os pacotes correm.
      const desenha = `pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"><animate attributeName="stroke-dashoffset" values="1;0" dur="0.5s" fill="freeze" ${EXPO}/></path>`
      const fluxo = `opacity="0"><set attributeName="opacity" to="1" begin="0.4s" fill="freeze"/>`
      edges += `<path d="${path}" fill="none" stroke="url(#g-${n.id})" stroke-width="6" stroke-opacity="0.25" filter="url(#blur6)" ${desenha}
<path d="${path}" fill="none" stroke="url(#g-${n.id})" stroke-width="2.2" ${desenha}
<path d="${path}" fill="none" stroke="#fff" stroke-opacity="0.7" stroke-width="1.2" stroke-dasharray="2 14" stroke-linecap="round" ${fluxo}<animate attributeName="stroke-dashoffset" from="0" to="-32" dur="0.5s" repeatCount="indefinite"/></path>
${[0, 0.3, 0.6].map(b => `<circle r="3.4" fill="${color}" filter="url(#glow)" ${fluxo}<animateMotion dur="0.9s" begin="${(b + 0.4).toFixed(1)}s" repeatCount="indefinite" path="${path}"/></circle>`).join('')}
<circle r="3" fill="${ORANGE}" filter="url(#glow)" ${fluxo}<animateMotion dur="1.2s" begin="0.85s" repeatCount="indefinite" path="${path}" keyPoints="1;0" keyTimes="0;1" calcMode="linear"/></circle>`
    } else if (!o.isWorking) {
      // Ocioso: quando o radar passa, a mesa acende e manda um pulso de volta pro cérebro.
      const t = passagem(n.angle).toFixed(2)
      edges += isIdle
        ? `<path d="${path}" fill="none" stroke="#3a4541" stroke-width="1.1" stroke-dasharray="2 5"/>`
        : `<path d="${path}" fill="none" stroke="url(#g-${n.id})" stroke-width="1.4" stroke-opacity="0.55"/>`
      edges += `<circle r="2.6" fill="${TEAL}" opacity="0" filter="url(#glow)"><animateMotion dur="${VARREDURA}s" begin="${t}s" repeatCount="indefinite" path="${path}" keyPoints="1;0;0" keyTimes="0;0.11;1" calcMode="linear"/><animate attributeName="opacity" values="0;1;1;0;0" keyTimes="0;0.01;0.09;0.11;1" dur="${VARREDURA}s" begin="${t}s" repeatCount="indefinite"/></circle>`
    } else if (!isIdle) {
      edges += `<path d="${path}" fill="none" stroke="url(#g-${n.id})" stroke-width="1.4" stroke-opacity="0.55"/>
<circle r="2" fill="${color}" opacity="0.8"><animateMotion dur="${(3.5 + n.angle / 120).toFixed(1)}s" repeatCount="indefinite" path="${path}"/></circle>`
    } else {
      edges += `<path d="${path}" fill="none" stroke="#3a4541" stroke-width="1.1" stroke-dasharray="2 5"/>`
    }

    // Pílulas em colunas ao lado do nó.
    const shown = n.chips.slice(0, 5)
    const extra = n.chips.length - shown.length
    const list = extra > 0 ? [...shown, `+${extra}`] : shown
    const isSide = Math.abs(p.ux) > 0.35
    const all = list.map((label, i) => ({ label, i }))
    const cols: { side: 1 | -1; items: { label: string; i: number }[] }[] = isSide
      ? [{ side: p.ux > 0 ? 1 : -1, items: all }]
      : [
          { side: -1, items: all.filter(c => c.i % 2 === 1) },
          { side: 1, items: all.filter(c => c.i % 2 === 0) },
        ]
    for (const col of cols) {
      const startX = p.x + col.side * (bwHalf + 16)
      const room = col.side > 0 ? W - 12 - startX : startX - 12
      col.items.forEach(({ label, i }, row) => {
        const y = Math.max(96, Math.min(H - 16, p.y + (row - (col.items.length - 1) / 2) * 20))
        const isMore = extra > 0 && i === list.length - 1
        const maxChars = Math.max(6, Math.floor((Math.min(room, 176) - 24) / 5.3))
        const txt = esc(isMore ? label : short(label, maxChars))
        const w = isMore ? 30 : Math.min(room, txt.length * 5.3 + 24)
        const left = col.side > 0 ? startX : startX - w
        const isNewest = i === 0 && (n.state === 'ativo' || n.state === 'recente' || n.state === 'erro')
        const joinX = col.side > 0 ? left : left + w
        const fromX = p.x + col.side * bwHalf
        chipsSvg += `<path d="M${fromX} ${p.y} C ${fromX + col.side * 10} ${p.y}, ${joinX - col.side * 10} ${y}, ${joinX} ${y}" fill="none" stroke="${isNewest ? color : '#7d8884'}" stroke-opacity="${isNewest ? 0.6 : 0.2}"/>
<g transform="translate(${left} ${y})" opacity="0" filter="url(#in${Math.min(i, ENTRADAS - 1)})">${aparecer(i)}
  <rect y="-8.5" width="${w}" height="17" rx="8.5" fill="url(#chip)" stroke="${isNewest ? color : '#2c3532'}" ${isNewest ? 'filter="url(#glowSoft)"' : ''}/>
  ${isMore ? '' : `<circle cx="9.5" cy="0" r="2.4" fill="${isNewest ? color : '#7d8884'}">${isNewest && isLive ? '<animate attributeName="opacity" values="1;0.3;1" dur="0.8s" repeatCount="indefinite"/>' : ''}</circle>`}
  <text x="${isMore ? w / 2 : 16}" y="3.2" text-anchor="${isMore ? 'middle' : 'start'}" font-size="8.6" fill="${isNewest ? '#e3ebe7' : '#a9b5b0'}" font-family="Cascadia Code, Consolas, monospace">${txt}</text>
</g>`
      })
    }

    // Nó.
    const bw = bwHalf * 2
    // Nó ativo pousa: escala 0,92 → 1,04 → 1 (mola amortecida) e o brilho acende e assenta.
    boxes += `<g transform="translate(${p.x} ${p.y})"><g>${isLive ? '<animateTransform attributeName="transform" type="scale" values="0.92;1.04;1" keyTimes="0;0.45;1" dur="0.5s" fill="freeze" calcMode="spline" keySplines="0.16 1 0.3 1;0.45 0 0.55 1"/>' : ''}
  ${isLive ? `<rect x="${-bwHalf - 4}" y="-24" width="${bw + 8}" height="48" rx="15" fill="${color}" fill-opacity="0.08" stroke="${color}" stroke-width="6" stroke-opacity="0.18" opacity="0.24"><animate attributeName="opacity" values="0;0.6;0.24" keyTimes="0;0.3;1" dur="0.8s" fill="freeze" calcMode="spline" keySplines="0.16 1 0.3 1;0.45 0 0.55 1"/></rect>` : ''}
  <rect x="${-bwHalf}" y="-20" width="${bw}" height="40" rx="12" fill="url(#node)" stroke="${color}" stroke-width="${isLive ? 1.8 : 1.2}" stroke-opacity="${isIdle ? 0.4 : 0.95}"/>
  <rect x="${-bwHalf + 1}" y="-19" width="${bw - 2}" height="14" rx="11" fill="#ffffff" opacity="0.03"/>
  <g transform="translate(${-bwHalf + 19} 0)">
    <circle r="12" fill="${color}" opacity="${isIdle ? 0.06 : 0.14}"/>
    ${icon(n.id, isIdle ? '#6b7672' : color)}
  </g>
  <text x="${-bwHalf + 37}" y="-2" font-size="11.5" font-weight="700" fill="${isIdle ? '#7d8884' : '#eef3f0'}" font-family="Segoe UI, sans-serif">${esc(n.name)}</text>
  <text x="${-bwHalf + 37}" y="11" font-size="8.5" fill="${isLive ? color : '#7d8884'}" font-family="Segoe UI, sans-serif">${esc(short(n.sub, 19))}</text>
  <circle cx="${bwHalf - 11}" cy="0" r="3.4" fill="${color}" ${isIdle ? 'opacity="0.5"' : ''}/>
  ${isLive ? `<circle cx="${bwHalf - 11}" cy="0" r="3.4" fill="none" stroke="${color}"><animate attributeName="r" values="3.4;10" dur="1.1s" repeatCount="indefinite"/><animate attributeName="opacity" values="0.9;0" dur="1.1s" repeatCount="indefinite"/></circle>` : ''}
</g></g>`
    if (!o.isWorking) {
      boxes += `<rect x="${p.x - bwHalf - 3}" y="${p.y - 23}" width="${bw + 6}" height="46" rx="14" fill="${TEAL}" fill-opacity="0.06" stroke="${TEAL}" stroke-width="1.6" opacity="0" filter="url(#glowSoft)"><animate attributeName="opacity" values="0;1;0;0" keyTimes="0;0.03;0.3;1" dur="${VARREDURA}s" begin="${passagem(n.angle).toFixed(2)}s" repeatCount="indefinite"/></rect>`
    }
    if (isLive && n.id === o.current?.desk) foco = { x: p.x, y: p.y, cor: color }
    if (isLive && n.id === 'edicao') {
      boxes += codeRise(p.x, p.y - 42, 11, fileName(o.current?.alvo ?? ''), false)
    }
  }

  // Núcleo central: um cérebro de circuitos, com anéis e ondas.
  const waves = o.isWorking
    ? [0, 0.6, 1.2].map(b => `<circle r="56" fill="none" stroke="${ORANGE}" stroke-width="1.5"><animate attributeName="r" values="56;130" dur="1.8s" begin="${b}s" repeatCount="indefinite"/><animate attributeName="opacity" values="0.5;0" dur="1.8s" begin="${b}s" repeatCount="indefinite"/></circle>`).join('')
    : ''
  const status = o.isWorking && o.current ? short(o.current.tool, 16) : 'ocioso'
  const center = `<g transform="translate(${cx} ${cy})">
  ${waves}
  <circle r="86" fill="url(#core-halo)"/>
  <circle r="72" fill="none" stroke="${ORANGE}" stroke-opacity="0.35" stroke-width="1" stroke-dasharray="1 7" stroke-linecap="round"><animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="${o.isWorking ? 8 : 30}s" repeatCount="indefinite"/></circle>
  <g><animateTransform attributeName="transform" type="rotate" from="360" to="0" dur="${o.isWorking ? 5 : 20}s" repeatCount="indefinite"/>
    <circle r="63" fill="none" stroke="${ORANGE}" stroke-opacity="0.5" stroke-width="1.5" stroke-dasharray="70 50 12 50"/>
    <circle cx="63" cy="0" r="3" fill="${ORANGE}" filter="url(#glow)"/>
  </g>
  <circle r="54" fill="url(#brain-bg)" stroke="${ORANGE}" stroke-opacity="0.85" stroke-width="1.6"/>
  ${brain(o.isWorking)}
  ${o.isWorking ? '' : cochilo()}
  <g transform="translate(0 76)">
    <rect x="-46" y="-11" width="92" height="22" rx="11" fill="#1d1712" stroke="${ORANGE}" stroke-opacity="0.8"/>
    <circle cx="-34" cy="0" r="3" fill="${o.isWorking ? GREEN : '#6b7672'}"/>
    <text x="5" y="3.8" text-anchor="middle" font-size="10" font-weight="700" fill="${ORANGE}" font-family="Segoe UI, sans-serif" opacity="0" filter="url(#in0)">${esc(status)}${aparecer(0)}</text>
  </g>
</g>`

  // Transição de cinema nos primeiros 1,6 s de uma ferramenta nova.
  const entrou = o.isWorking && o.current?.desde ? (now - o.current.desde) / 1000 : Infinity
  const cena = foco && entrou < TRANSICAO ? transicao(entrou, foco) : { abre: '', fecha: '', cima: '' }
  const abertura = abertoEm > 0 ? (now - abertoEm) / 1000 : Infinity

  // Atividade dos últimos 10 minutos (20 fatias de 30 s).
  const buckets = Array.from({ length: 20 }, () => 0)
  for (const it of o.timeline) {
    const k = Math.floor((now - it.at) / 30000)
    if (k >= 0 && k < 20) buckets[19 - k] = (buckets[19 - k] ?? 0) + 1
  }
  const peak = Math.max(1, ...buckets)
  const spark = buckets
    .map((v, i) => {
      const h = v === 0 ? 1.5 : 3 + (v / peak) * 22
      return `<rect x="${i * 7}" y="${-h}" width="5" height="${h}" rx="1.5" fill="${i === 19 && o.isWorking ? ORANGE : TEAL}" opacity="${v === 0 ? 0.25 : 0.9}"/>`
    })
    .join('')

  const pill = (x: number, label: string, value: string, c: string) => {
    const w = 18 + (label.length + value.length) * 6.2
    return `<g transform="translate(${x} 0)"><rect y="-11" width="${w}" height="22" rx="11" fill="#141a18" stroke="#26302c"/><text x="10" y="3.8" font-size="10" fill="#8a9590" font-family="Segoe UI, sans-serif">${label} <tspan fill="${c}" font-weight="700">${esc(value)}</tspan></text></g>`
  }
  const legend = (x: number, c: string, t: string) =>
    `<circle cx="${x}" cy="0" r="4" fill="${c}"/><text x="${x + 9}" y="4" font-size="10.5" fill="#9aa6a1" font-family="Segoe UI, sans-serif">${t}</text>`

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
<defs>
  <filter id="glow" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="3.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  <filter id="glowSoft" x="-30%" y="-80%" width="160%" height="260%"><feGaussianBlur stdDeviation="2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  <filter id="blur6" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6"/></filter>
  <filter id="blur40" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="40"/></filter>
  <pattern id="dots" width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="0.9" fill="#ffffff" opacity="0.06"/></pattern>
  <linearGradient id="node" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b2320"/><stop offset="1" stop-color="#0f1412"/></linearGradient>
  <linearGradient id="chip" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#171e1b"/><stop offset="1" stop-color="#0f1412"/></linearGradient>
  <radialGradient id="core" cx="0.4" cy="0.35" r="0.8"><stop offset="0" stop-color="#ffcfa8"/><stop offset="0.55" stop-color="${ORANGE}"/><stop offset="1" stop-color="#b9673a"/></radialGradient>
  <radialGradient id="core-shine" cx="0.35" cy="0.25" r="0.5"><stop offset="0" stop-color="#fff" stop-opacity="0.35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
  <radialGradient id="brain-bg" r="0.5"><stop offset="0" stop-color="#2a1a10"/><stop offset="0.75" stop-color="#140f0c"/><stop offset="1" stop-color="#0d0a08"/></radialGradient>
  <radialGradient id="core-halo" r="0.5"><stop offset="0.5" stop-color="${ORANGE}" stop-opacity="0.22"/><stop offset="1" stop-color="${ORANGE}" stop-opacity="0"/></radialGradient>
  <radialGradient id="vig" cx="0.5" cy="0.55" r="0.75"><stop offset="0.55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.6"/></radialGradient>
  <clipPath id="card"><rect x="8" y="70" width="${W - 16}" height="${H - 78}" rx="14"/></clipPath>
  ${filtrosEntrada()}
  ${grads}
</defs>
<rect width="${W}" height="${H}" rx="16" fill="#121614"/>
<g clip-path="url(#card)">
  <rect x="8" y="70" width="${W - 16}" height="${H - 78}" fill="#0c100f"/>
  <radialGradient id="blob-t"><stop offset="0" stop-color="${TEAL}" stop-opacity="0.16"/><stop offset="1" stop-color="${TEAL}" stop-opacity="0"/></radialGradient>
  <radialGradient id="blob-o"><stop offset="0" stop-color="${ORANGE}" stop-opacity="0.12"/><stop offset="1" stop-color="${ORANGE}" stop-opacity="0"/></radialGradient>
  <radialGradient id="blob-v"><stop offset="0" stop-color="#7a8cff" stop-opacity="0.08"/><stop offset="1" stop-color="#7a8cff" stop-opacity="0"/></radialGradient>
  <ellipse cx="200" cy="200" rx="270" ry="180" fill="url(#blob-t)"><animateTransform attributeName="transform" type="translate" values="0 0;120 60;0 0" dur="26s" repeatCount="indefinite"/></ellipse>
  <ellipse cx="580" cy="380" rx="290" ry="180" fill="url(#blob-o)"><animateTransform attributeName="transform" type="translate" values="0 0;-140 -50;0 0" dur="32s" repeatCount="indefinite"/></ellipse>
  <ellipse cx="620" cy="140" rx="200" ry="140" fill="url(#blob-v)"><animateTransform attributeName="transform" type="translate" values="0 0;-60 80;0 0" dur="22s" repeatCount="indefinite"/></ellipse>
  <rect x="8" y="70" width="${W - 16}" height="${H - 78}" fill="url(#dots)"/>
  ${o.isWorking ? '' : radar(cx, cy, rx, ry)}
  ${cena.abre}
  ${edges}
  ${chipsSvg}
  ${boxes}
  ${center}
  ${cena.fecha}
  <rect x="8" y="70" width="${W - 16}" height="${H - 78}" fill="url(#vig)"/>
  ${cena.cima}
</g>
<rect x="8" y="70" width="${W - 16}" height="${H - 78}" rx="14" fill="none" stroke="#26302c"/>
<text x="20" y="30" font-size="17" font-weight="800" fill="#eef3f0" font-family="Segoe UI, sans-serif">Claude</text>
<g transform="translate(20 52)">${legend(0, GREEN, 'Ativo')}${legend(58, AMBER, 'Recente')}${legend(130, PINK, 'Erro')}
  <text x="186" y="4" font-size="10.5" fill="#6f7a76" font-family="Segoe UI, sans-serif">${ativos} ativo · ${erros} erro</text></g>
<g transform="translate(212 25)">${pill(0, 'respostas', String(o.respostas), ORANGE)}${pill(106, 'tokens', compact(o.tokensIn + o.tokensOut), TEAL)}</g>
<g transform="translate(${W - 160} 46)">
  <text x="0" y="-31" font-size="9" fill="#6f7a76" font-family="Segoe UI, sans-serif">atividade · 10 min</text>
  ${spark}
</g>
${abertura < VINHETA ? vinheta(abertura, cx) : ''}
</svg>`
}

// ── Linha do tempo (cartões animados) ────────────────────────────────────
// Desenhada na largura real do painel (1 unidade = 1 px), pra o texto não encolher.
// Cartão novo entra deslizando e desfocado; o que roda tem spinner e brilho
// passando; o que terminou ganha um ✓ desenhado na hora (ou ✗ no erro).
export function linhaDoTempoSvg(
  itens: Item[],
  now: number,
  largura: number,
  max: number,
  trabalhando: boolean,
): { source: string; height: number; alt: string } {
  const w = Math.max(280, Math.round(largura))
  const lista = itens.slice(-max).reverse()
  const topo = 36
  const linha = 48
  const h = lista.length > 0 ? topo + lista.length * linha + 6 : 92
  const eixo = 22
  const cor = (s: Item['status']) => (s === 'rodando' ? GREEN : s === 'erro' ? PINK : TEAL)
  const nomeMesa = (d: Desk) => DESKS.find(x => x.id === d)?.name ?? d
  const cabeca = `<text x="12" y="22" font-size="11" font-weight="800" letter-spacing="2.5" fill="${TEAL}" font-family="Segoe UI, sans-serif">LINHA DO TEMPO</text>
<text x="${w - 12}" y="22" text-anchor="end" font-size="10.5" fill="#6f7a76" font-family="Segoe UI, sans-serif">${itens.length} ${itens.length === 1 ? 'ação' : 'ações'}</text>`

  if (lista.length === 0) {
    const pontos = [0, 1, 2]
      .map(i => `<circle cx="${eixo + 168 + i * 9}" cy="62" r="2.4" fill="${TEAL}"><animate attributeName="opacity" values="0.2;1;0.2" dur="1.2s" begin="${(i * 0.2).toFixed(1)}s" repeatCount="indefinite"/></circle>`)
      .join('')
    const source = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
<rect width="${w}" height="${h}" rx="12" fill="#121614"/>
${cabeca}
<line x1="${eixo}" y1="40" x2="${eixo}" y2="${h - 10}" stroke="#26302c" stroke-width="2" stroke-dasharray="3 5"><animate attributeName="stroke-dashoffset" from="0" to="-16" dur="1.6s" repeatCount="indefinite"/></line>
<circle cx="${eixo}" cy="62" r="6" fill="#0f1412" stroke="${TEAL}" stroke-width="1.4"><animate attributeName="r" values="5;7;5" dur="2.4s" repeatCount="indefinite"/></circle>
<text x="${eixo + 18}" y="66" font-size="12" fill="#8a9590" font-family="Segoe UI, sans-serif">esperando trabalho</text>
${pontos}
</svg>`
    return { source, height: h, alt: 'Linha do tempo: esperando trabalho' }
  }

  const fs = 6.4 // largura média de um caractere de 11px
  let defs = ''
  let corpo = ''
  lista.forEach((it, i) => {
    const y = topo + i * linha
    const c = cor(it.status)
    const idade = Math.max(0, (now - it.at) / 1000)
    const novo = idade < 1.2
    const rodando = it.status === 'rodando'
    const x0 = eixo + 18
    const cw = w - x0 - 8
    const cid = `tc${i}`
    defs += `<clipPath id="${cid}"><rect x="${x0}" y="${y}" width="${cw}" height="40" rx="10"/></clipPath>`
    if (novo) {
      defs += `<filter id="tin${i}" x="-10%" y="-50%" width="120%" height="200%"><feGaussianBlur stdDeviation="0"><animate attributeName="stdDeviation" values="8;0" dur="0.45s" begin="${jaPassou(idade)}" fill="freeze" ${EXPO}/></feGaussianBlur></filter>`
    }
    const entrada = novo
      ? `opacity="0" filter="url(#tin${i})"><animate attributeName="opacity" values="0;1" dur="0.45s" begin="${jaPassou(idade)}" fill="freeze" ${EXPO}/><animateTransform attributeName="transform" type="translate" values="-28 0;0 0" dur="0.55s" begin="${jaPassou(idade)}" fill="freeze" ${EXPO}/>`
      : `opacity="${Math.max(0.5, 1 - i * 0.06).toFixed(2)}">`
    const alvoMax = Math.max(6, Math.floor((cw - 90) / fs))
    const titulo = it.tool
    const marca = rodando
      ? `<circle r="6" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" stroke-dasharray="24 14"><animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="0.9s" repeatCount="indefinite"/></circle>`
      : it.status === 'erro'
        ? `<path d="M-4 -4 L4 4 M4 -4 L-4 4" stroke="${c}" stroke-width="2.2" stroke-linecap="round"/>`
        : `<path d="M-5 0 L-1.5 3.5 L5 -3.5" fill="none" stroke="${c}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"${idade < 3 ? ` pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"><animate attributeName="stroke-dashoffset" values="1;0" dur="0.4s" begin="0.05s" fill="freeze" ${EXPO}/></path>` : '/>'}`
    const brilho = rodando
      ? `<g clip-path="url(#${cid})"><rect x="${x0 - 80}" y="${y}" width="80" height="40" fill="url(#brilho)"><animateTransform attributeName="transform" type="translate" from="0 0" to="${cw + 160} 0" dur="1.6s" repeatCount="indefinite"/></rect></g>`
      : ''
    corpo += `<g ${entrada}
  <rect x="${x0}" y="${y}" width="${cw}" height="40" rx="10" fill="url(#cartao)" stroke="${rodando ? c : '#26302c'}" stroke-width="${rodando ? 1.5 : 1}" ${rodando ? 'filter="url(#brilhoSuave)"' : ''}/>
  ${rodando ? `<rect x="${x0}" y="${y}" width="${cw}" height="40" rx="10" fill="${c}" opacity="0.08"><animate attributeName="opacity" values="0.04;0.14;0.04" dur="1.2s" repeatCount="indefinite"/></rect>` : ''}
  ${brilho}
  <rect x="${x0}" y="${y + 8}" width="3" height="24" rx="1.5" fill="${c}"/>
  <text x="${x0 + 14}" y="${y + 17}" font-size="12.5" font-weight="700" fill="#eef3f0" font-family="Segoe UI, sans-serif">${esc(titulo)}<tspan font-weight="400" fill="#6f7a76" font-size="10.5">  ${esc(nomeMesa(it.desk))}${it.isAgent ? ' · agente' : ''}</tspan></text>
  <text x="${x0 + 14}" y="${y + 32}" font-size="10.5" fill="#8a9590" font-family="Cascadia Code, Consolas, monospace">${esc(short(it.alvo || '—', alvoMax))}</text>
  <text x="${w - 18}" y="${y + 16}" text-anchor="end" font-size="10" fill="#6f7a76" font-family="Segoe UI, sans-serif">${ago(now - it.at)}</text>
  <g transform="translate(${w - 26} ${y + 28})">${marca}</g>
</g>
<g transform="translate(${eixo} ${y + 20})">
  <circle r="11" fill="#0f1412" stroke="${c}" stroke-width="${rodando ? 1.8 : 1.2}"/>
  ${rodando ? `<circle r="11" fill="none" stroke="${c}"><animate attributeName="r" values="11;20" dur="1.1s" repeatCount="indefinite"/><animate attributeName="opacity" values="0.8;0" dur="1.1s" repeatCount="indefinite"/></circle>` : ''}
  <g transform="scale(0.68)">${icon(it.desk, c)}</g>
</g>`
  })

  const eixoSvg = `<line x1="${eixo}" y1="${topo}" x2="${eixo}" y2="${h - 8}" stroke="#26302c" stroke-width="2"/>${
    trabalhando
      ? `<line x1="${eixo}" y1="${topo}" x2="${eixo}" y2="${h - 8}" stroke="${GREEN}" stroke-opacity="0.7" stroke-width="2" stroke-dasharray="4 10"><animate attributeName="stroke-dashoffset" from="0" to="-28" dur="0.8s" repeatCount="indefinite"/></line>`
      : ''
  }`
  const source = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">
<defs>
  <linearGradient id="cartao" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#18201d"/><stop offset="1" stop-color="#0f1412"/></linearGradient>
  <linearGradient id="brilho" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="0.5" stop-color="#fff" stop-opacity="0.09"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
  <filter id="brilhoSuave" x="-10%" y="-40%" width="120%" height="180%"><feGaussianBlur stdDeviation="2.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  ${defs}
</defs>
<rect width="${w}" height="${h}" rx="12" fill="#121614"/>
${cabeca}
${eixoSvg}
${corpo}
</svg>`
  const alt = `Linha do tempo: ${lista.map(it => `${it.tool} ${it.status}`).join(', ')}`
  return { source, height: h, alt }
}

// ── Skills (qual skill está rodando agora, e as que já rodaram) ───────────

const ORIGEM_SKILL: Record<string, string> = {
  // Nomes escolhidos pra dizer de onde a skill vem (30/11):
  userSettings: 'suas pessoais', // ~/.claude/skills, valem em todo projeto
  projectSettings: 'este projeto', // .claude/skills do repositório aberto
  policySettings: 'empresa', // impostas pela organização
  plugin: 'plugin',
  'built-in': 'claude-maquina', // vêm com o próprio Claude Code
  mcp: 'MCP',
  syncedSkills: 'conta claude.ai', // vêm da sua conta, seguem você em todo lugar
}

export function origemSkill(u: SkillUso): string {
  const origem = ORIGEM_SKILL[u.origem] ?? u.origem
  return u.plugin ? `${origem} · ${u.plugin}` : origem
}

// ── Arsenal (tudo que a sessão tem à disposição: skills por origem e MCPs) ─

export type GrupoSkill = { origem: string; nomes: string[] }
export type ServidorMcp = { nome: string; ferramentas: string[] }

// Todas as skills na mesma cor (verde-água), como os MCPs são todos rosa.
const CORES_ORIGEM = [TEAL]

// Centro e raio do disco do cérebro no Arsenal; o desenho usa o mesmo cérebro de circuitos da aba Claude.
const CX = W / 2
const CY = 222
const RAIO = 128
const ESCALA = 2.15

/**
 * O cérebro do Claude: skills no hemisfério esquerdo (um cartão por origem, o
 * plugin claude-mem inteiro num só), MCPs no direito (um cartão por servidor).
 * Fica pequeno de propósito: o editor deixa de desenhar as figuras do painel
 * quando o SVG cresce demais.
 */
export function arsenalSvg(
  grupos: GrupoSkill[],
  servidores: ServidorMcp[],
  usadas: Set<string>,
  ativa: string,
  /** Segundos desde que a aba abriu: as entradas tocam uma vez só, não a cada redesenho. */
  t = 99,
  /** Tokens que a lista de skills ocupa no contexto. */
  tokens = 0,
): { source: string; height: number } {
  const SK = TEAL
  // Movimento no estilo HyperFrames: cada peça chega deslizando na curva expo.out e para.
  const quando = (atraso: number) => `${(atraso - t).toFixed(2)}s`
  // Entrada que já terminou sai parada: o editor não congela no fim uma animação que começou antes do desenho.
  const acabou = (atraso: number) => t > atraso + 1
  const abre = (atraso: number, dx: number, dy = 0) => (acabou(atraso) ? '<g>' : `<g opacity="0">${entra(atraso, dx, dy)}`)
  const entra = (atraso: number, dx: number, dy = 0) =>
    `<animate attributeName="opacity" values="0;1" dur="0.45s" begin="${quando(atraso)}" fill="freeze" ${EXPO}/><animateTransform attributeName="transform" type="translate" values="${dx} ${dy};0 0" dur="0.7s" begin="${quando(atraso)}" fill="freeze" ${EXPO}/>`
  const MC = PINK
  const totalSkills = grupos.reduce((s, g) => s + g.nomes.length, 0)
  const totalFerramentas = servidores.reduce((s, m) => s + m.ferramentas.length, 0)
  const top = 116
  const base = 330
  const ys = (n: number) =>
    Array.from({ length: n }, (_, i) => (n === 1 ? (top + base) / 2 : top + (i * (base - top)) / (n - 1)))
  const passo = (n: number) => (n > 1 ? (base - top) / (n - 1) : 80)
  // Onde a linha encosta no anel em volta do cérebro, pela altura.
  const borda = (y: number) => CX - Math.sqrt(Math.max(0, (RAIO + 10) ** 2 - (y - CY) ** 2))
  // A linha mira um pouco para o meio do cérebro, não reto.
  const alvoY = (y: number) => y + (CY - y) * 0.18
  const r1 = (n: number) => Math.round(n * 10) / 10

  // Uma linha do cartão até o cérebro, com um sinal correndo por ela.
  const ligacao = (x0: number, y: number, x1: number, cor: string, i: number, roda: boolean, atraso = 0) => {
    const ty = r1(alvoY(y))
    const d = `M${x0} ${r1(y)} C ${r1((x0 + x1) / 2)} ${r1(y)} ${r1((x0 + x1) / 2)} ${ty} ${r1(x1)} ${ty}`
    // A linha é desenhada do cartão até o cérebro logo depois que o cartão chega.
    return `<path d="${d}" fill="none" stroke="${cor}" stroke-opacity="0.12" stroke-width="6" stroke-linecap="round"/>
<path d="${d}" pathLength="1" stroke-dasharray="1" stroke-dashoffset="0" fill="none" stroke="${cor}" stroke-opacity="${roda ? 0.9 : 0.5}" stroke-width="${roda ? 2.2 : 1.5}">${acabou(atraso + 0.25) ? '' : `<animate attributeName="stroke-dashoffset" values="1;0" dur="0.6s" begin="${quando(atraso + 0.25)}" fill="freeze" ${EXPO}/>`}</path>
<circle cx="${r1(x1)}" cy="${ty}" r="3.4" fill="${cor}" filter="url(#cb-gl)"/>
<circle r="${roda ? 3 : 2}" fill="${roda ? '#fff3e6' : cor}"><animateMotion dur="${roda ? 0.9 : (2.6 + (i % 4) * 0.5).toFixed(1)}s" begin="${(i * 0.37).toFixed(2)}s" repeatCount="indefinite" path="${d}"/></circle>`
  }

  // Cartão: fundo tingido, faixa de cor, nome, número e uma barra proporcional.
  const cartao = (x: number, y0: number, h: number, cor: string, nome: string, numero: string, fracao: number, roda: boolean, extra: string) => {
    const w = 164
    // Em cartão baixo (menos de 26 de altura) o nome e a barra sobem pra caber.
    const linhaNome = Math.min(15, h - 7)
    const linhaBarra = Math.min(21, h - 4.5)
    return `<rect x="${x}" y="${r1(y0)}" width="${w}" height="${r1(h)}" rx="9" fill="${cor}" fill-opacity="${roda ? 0.2 : 0.08}" stroke="${roda ? ORANGE : cor}" stroke-opacity="${roda ? 1 : 0.3}"/>
<rect x="${x + 4}" y="${r1(y0 + 6)}" width="3" height="${r1(h - 12)}" rx="1.5" fill="${roda ? ORANGE : cor}"/>
<text x="${x + 14}" y="${r1(y0 + linhaNome)}" font-size="11.5" font-weight="700" fill="#eef3f0">${nome}</text>
<text x="${x + w - 10}" y="${r1(y0 + linhaNome)}" text-anchor="end" font-size="11" font-weight="800" fill="${roda ? ORANGE : cor}">${numero}</text>
<rect x="${x + 14}" y="${r1(y0 + linhaBarra)}" width="140" height="3" rx="1.5" fill="#fff" fill-opacity="0.07"/>
<rect x="${x + 14}" y="${r1(y0 + linhaBarra)}" width="${r1(Math.max(4, 140 * fracao))}" height="3" rx="1.5" fill="${roda ? ORANGE : cor}"/>
${extra}`
  }

  const ladoSkills = grupos.slice(0, 7)
  const maxSk = Math.max(1, ...ladoSkills.map(g => g.nomes.length))
  const cabeLinha = passo(ladoSkills.length) >= 50
  let esquerda = ''
  const posicoes = ys(ladoSkills.length)
  ladoSkills.forEach((g, i) => {
    const y = posicoes[i] ?? CY
    const roda = g.nomes.includes(ativa)
    const usadasAqui = g.nomes.filter(n => usadas.has(n)).length
    const cor = CORES_ORIGEM[i % CORES_ORIGEM.length] ?? TEAL
    const detalhe = roda ? 'rodando agora' : usadasAqui ? `${usadasAqui} usada${usadasAqui === 1 ? '' : 's'} nesta sessão` : ''
    const linha = cabeLinha ? detalhe : ''
    const h = linha ? 44 : 32
    const y0 = y - h / 2
    const extra = linha
      ? `<text x="34" y="${r1(y0 + 37)}" font-size="9" fill="${roda ? ORANGE : '#9aa5a1'}">${esc(linha)}</text>`
      : ''
    const atraso = 0.35 + i * 0.08
    esquerda += ligacao(184, y, borda(y) - 2, roda ? ORANGE : cor, i, roda, atraso)
    esquerda += `${abre(atraso, -28)}${cartao(20, y0, h, cor, esc(short(g.origem.replace(/^plugin /, ''), 16)), String(g.nomes.length), g.nomes.length / maxSk, roda, extra)}</g>`
  })

  // Lado dos MCPs: a coluna vai quase do título até o rodapé (os títulos ficam mais ao centro).
  const ladoMcp = servidores.slice(0, 10)
  const maxMc = Math.max(1, ...ladoMcp.map(m => m.ferramentas.length))
  const espaco = 280
  const hMc = Math.min(30, espaco / Math.max(1, ladoMcp.length) - 4)
  const passoMc = ladoMcp.length > 1 ? (espaco - hMc) / (ladoMcp.length - 1) : 0
  let direita = ''
  ladoMcp.forEach((m, i) => {
    const y = ladoMcp.length > 1 ? CY - espaco / 2 + hMc / 2 + i * passoMc : CY
    const atraso = 0.35 + i * 0.06
    direita += ligacao(576, y, W - borda(y) + 2, MC, i + 3, false, atraso)
    direita += `${abre(atraso, 28)}${cartao(576, y - hMc / 2, hMc, MC, esc(short(m.nome.replace(/^(claude_ai_|plugin_)/i, ''), 17)), String(m.ferramentas.length), m.ferramentas.length / maxMc, false, '')}</g>`
  })

  // Um hemisfério de circuito: contorno com brilho, trilhas, pontos de solda e sinais correndo.
  const hemisferio = (cor: string, espelho: boolean, desloca: number) => {
    const sinais = CEREBRO_TRILHAS.filter((_, i) => i % 2 === 0)
      .map((d, i) => `<path d="${d}"><animate attributeName="stroke-dashoffset" from="${i % 2 ? 0 : 63}" to="${i % 2 ? 63 : 0}" dur="${(1.6 + ((i + desloca) % 3) * 0.4).toFixed(1)}s" repeatCount="indefinite"/></path>`)
      .join('')
    // Um terço dos pontos de solda pisca; o resto fica parado.
    const pisca = (i: number) => i % 3 === desloca % 3
    const viasParadas = CEREBRO_VIAS.filter((_, i) => !pisca(i))
      .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="0.9"/>`)
      .join('')
    const viasPiscando = CEREBRO_VIAS.filter((_, i) => pisca(i))
      .map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="0.9"><animate attributeName="fill-opacity" values="0.2;1;0.2" dur="${(1.4 + (i % 4) * 0.4).toFixed(1)}s" repeatCount="indefinite"/></circle>`)
      .join('')
    return `<g transform="translate(${CX} ${CY}) scale(${espelho ? -ESCALA : ESCALA} ${ESCALA})">
<path d="${CEREBRO_CONTORNO}" fill="none" stroke="${cor}" stroke-width="2.4" stroke-opacity="0.3" filter="url(#cb-gl)"/>
<path d="${CEREBRO_CONTORNO}" fill="none" stroke="${cor}" stroke-width="0.9" stroke-linejoin="round"/>
<g fill="none" stroke="${cor}" stroke-width="0.55" stroke-opacity="0.85" stroke-linejoin="round">${CEREBRO_TRILHAS.map(d => `<path d="${d}"/>`).join('')}</g>
<g fill="#0d1311" stroke="${cor}" stroke-width="0.5">${viasParadas}</g>
<g fill="${cor}">${viasPiscando}</g>
<g fill="none" stroke="#fff" stroke-width="0.7" stroke-linecap="round" stroke-dasharray="3 60">${sinais}</g>
<line x1="-1" y1="-44" x2="-1" y2="45" stroke="${cor}" stroke-width="0.5"/>
</g>`
  }
  // Disco escuro com anel em duas cores e arcos girando, como na aba Claude.
  const disco = `<circle cx="${CX}" cy="${CY}" r="${RAIO}" fill="#100d0b" fill-opacity="0.75" stroke="url(#cb-anel)" stroke-width="2"/>
<circle cx="${CX}" cy="${CY}" r="${RAIO}" fill="none" stroke="url(#cb-anel)" stroke-width="8" stroke-opacity="0.25" filter="url(#cb-gl)"/>
<g><animateTransform attributeName="transform" type="rotate" from="0 ${CX} ${CY}" to="360 ${CX} ${CY}" dur="40s" repeatCount="indefinite"/>
<circle cx="${CX}" cy="${CY}" r="${RAIO + 10}" fill="none" stroke="#e8e0d8" stroke-opacity="0.25" stroke-width="1.2" stroke-dasharray="70 40 20 90"/>
<circle cx="${CX + RAIO + 10}" cy="${CY}" r="3" fill="${ORANGE}" filter="url(#cb-gl2)"/></g>`

  const pulso = ativa
    ? `<circle cx="${CX}" cy="${CY}" r="40" fill="none" stroke="${ORANGE}" stroke-width="2"><animate attributeName="r" values="${RAIO};${RAIO + 40}" dur="1.6s" repeatCount="indefinite"/><animate attributeName="opacity" values="0.7;0" dur="1.6s" repeatCount="indefinite"/></circle>`
    : ''
  const titulo = (x: number, cor: string, texto: string, sub: string) =>
    `${abre(0.1, 0, -10)}<text x="${x}" y="54" text-anchor="middle" font-size="16" font-weight="800" letter-spacing="3" fill="${cor}" filter="url(#cb-gl2)">${texto}</text>
<text x="${x}" y="72" text-anchor="middle" font-size="10" fill="#8a9692">${sub}</text></g>`
  const height = 392

  return {
    height,
    source: `<svg xmlns="http://www.w3.org/2000/svg" font-family="Segoe UI, sans-serif" viewBox="0 0 ${W} ${height}" width="${W}" height="${height}">
<defs>
  <radialGradient id="cb-bg" cx="0.5" cy="0.5" r="0.75"><stop offset="0" stop-color="#15302a"/><stop offset="0.6" stop-color="#0d1513"/><stop offset="1" stop-color="#080b0a"/></radialGradient>
  <linearGradient id="cb-anel" x1="0" x2="1"><stop offset="0.3" stop-color="${SK}"/><stop offset="0.5" stop-color="${ORANGE}"/><stop offset="0.7" stop-color="${MC}"/></linearGradient>
  <pattern id="cb-pt" width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="0.9" fill="#fff" fill-opacity="0.06"/></pattern>
  <filter id="cb-gl" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4"/></filter>
  <filter id="cb-gl2" x="-20%" y="-50%" width="140%" height="200%"><feGaussianBlur stdDeviation="2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
</defs>
<rect width="${W}" height="${height}" rx="14" fill="url(#cb-bg)" stroke="#26302c"/>
<rect width="${W}" height="${height}" rx="14" fill="url(#cb-pt)"/>
${titulo(290, SK, 'SKILLS', `${totalSkills} no total${tokens ? ` · ~${milhar(tokens)} tokens` : ''}`)}
${titulo(470, MC, 'MCPs', `${servidores.length} servidores · ${totalFerramentas} ferramentas`)}
${pulso}
<g transform="translate(${CX} ${CY})">${acabou(0) ? '<g>' : `<g opacity="0"><animate attributeName="opacity" values="0;1" dur="0.5s" begin="${quando(0)}" fill="freeze" ${EXPO}/><animateTransform attributeName="transform" type="scale" values="0.82;1" dur="0.9s" begin="${quando(0)}" fill="freeze" ${EXPO}/>`}<g transform="translate(${-CX} ${-CY})">
${disco}
${hemisferio(SK, false, 0)}${hemisferio(MC, true, 1)}
</g></g></g>
${esquerda}
${direita}
${ativa ? `<rect x="${W / 2 - 130}" y="${height - 34}" width="260" height="22" rx="11" fill="${ORANGE}" fill-opacity="0.12" stroke="${ORANGE}" stroke-opacity="0.6"/><text x="${W / 2}" y="${height - 19}" text-anchor="middle" font-size="11" font-weight="700" fill="${ORANGE}">rodando agora: ${esc(short(ativa, 32))}</text>` : `${abre(0.9, 0, 8)}<rect x="${W / 2 - 110}" y="${height - 34}" width="220" height="22" rx="11" fill="${SK}" fill-opacity="0.06" stroke="${SK}" stroke-opacity="0.25"/><text x="${W / 2}" y="${height - 19}" text-anchor="middle" font-size="10.5" fill="#9aa5a1">${usadas.size ? `${usadas.size} usada${usadas.size === 1 ? '' : 's'} nesta sessão` : 'nenhuma skill rodando'}</text></g>`}
${totalSkills === 0 ? `<text x="150" y="222" text-anchor="end" font-size="11" fill="#7d8884">nenhuma skill listada</text>` : ''}
${servidores.length === 0 ? `<text x="610" y="222" font-size="11" fill="#7d8884">nenhum MCP conectado</text>` : ''}
</svg>`,
  }
}

/** 4231 → "4,2k"; 830 → "830". */
export function milhar(n: number): string {
  return n >= 1000 ? `${(n / 1000).toFixed(1).replace('.', ',')}k` : String(Math.round(n))
}

export type ItemDetalhe = { nome: string; tokens: number; usada: boolean; ativa: boolean; sobDemanda?: boolean }

/**
 * O que tem dentro do cartão aberto: uma grade de chips (skills do grupo ou
 * ferramentas do MCP), cada um com o quanto pesa no contexto. As usadas nesta
 * sessão ganham um ponto laranja; a que roda agora fica acesa. Os chips entram
 * em cascata, na mesma curva do cérebro, só quando o cartão é aberto.
 */
export function detalheSvg(
  titulo: string,
  sub: string,
  cor: string,
  itens: ItemDetalhe[],
  t = 99,
): { source: string; height: number; alt: string } {
  const COLS = 3
  const GAP = 8
  const X0 = 16
  const cw = (W - X0 * 2 - GAP * (COLS - 1)) / COLS
  const ch = 30
  const topo = 58
  const linhas = Math.max(1, Math.ceil(itens.length / COLS))
  const height = topo + linhas * (ch + GAP) + 10
  const quando = (atraso: number) => `${(atraso - t).toFixed(2)}s`
  const abre = (atraso: number, dx: number, dy: number) =>
    t > atraso + 1
      ? '<g>'
      : `<g opacity="0"><animate attributeName="opacity" values="0;1" dur="0.4s" begin="${quando(atraso)}" fill="freeze" ${EXPO}/><animateTransform attributeName="transform" type="translate" values="${dx} ${dy};0 0" dur="0.6s" begin="${quando(atraso)}" fill="freeze" ${EXPO}/>`
  const r1 = (n: number) => Math.round(n * 10) / 10
  const maxTok = Math.max(1, ...itens.map(i => i.tokens))
  const chips = itens
    .map((it, i) => {
      const x = r1(X0 + (i % COLS) * (cw + GAP))
      const y = topo + Math.floor(i / COLS) * (ch + GAP)
      const acesa = it.ativa
      const tom = acesa ? ORANGE : cor
      const atraso = 0.05 + Math.min(i, 24) * 0.025
      const barra = r1(Math.max(3, (cw - 24) * (it.tokens / maxTok)))
      return `${abre(atraso, 0, 10)}
<rect x="${x}" y="${y}" width="${r1(cw)}" height="${ch}" rx="8" fill="${tom}" fill-opacity="${acesa ? 0.2 : it.usada ? 0.12 : 0.05}" stroke="${tom}" stroke-opacity="${acesa ? 0.9 : it.usada ? 0.5 : 0.18}"/>
${it.usada || acesa ? `<circle cx="${r1(x + 11)}" cy="${y + 13}" r="3" fill="${ORANGE}"/>` : ''}
<text x="${r1(x + (it.usada || acesa ? 20 : 11))}" y="${y + 17}" font-size="11" font-weight="${acesa || it.usada ? 700 : 600}" fill="${it.sobDemanda ? '#9aa5a1' : '#e6ece9'}">${esc(short(it.nome, it.tokens ? 26 : 32))}</text>
${it.tokens ? `<text x="${r1(x + cw - 9)}" y="${y + 17}" text-anchor="end" font-size="9.5" fill="${tom}" fill-opacity="0.85">${milhar(it.tokens)}</text>` : ''}
<rect x="${r1(x + 11)}" y="${y + 23}" width="${barra}" height="2" rx="1" fill="${tom}" fill-opacity="0.55"/></g>`
    })
    .join('\n')
  const source = `<svg xmlns="http://www.w3.org/2000/svg" font-family="Segoe UI, sans-serif" viewBox="0 0 ${W} ${height}" width="${W}" height="${height}">
<defs><linearGradient id="dt-bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#121a18"/><stop offset="1" stop-color="#0b0f0e"/></linearGradient>
<pattern id="dt-pt" width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="0.9" fill="#fff" fill-opacity="0.05"/></pattern></defs>
<rect width="${W}" height="${height}" rx="12" fill="url(#dt-bg)" stroke="#26302c"/>
<rect width="${W}" height="${height}" rx="12" fill="url(#dt-pt)"/>
<rect x="16" y="18" width="4" height="22" rx="2" fill="${cor}">${t > 1 ? '' : `<animate attributeName="height" values="0;22" dur="0.5s" begin="${quando(0)}" fill="freeze" ${EXPO}/>`}</rect>
${abre(0, -14, 0)}
<text x="30" y="34" font-size="15" font-weight="800" letter-spacing="1.5" fill="${cor}">${esc(titulo)}</text>
<text x="${W - 18}" y="34" text-anchor="end" font-size="10" fill="#8a9692">${esc(sub)}</text></g>
${chips}
</svg>`
  return { source, height, alt: `${titulo}: ${itens.map(i => i.nome).join(', ')}` }
}

export type CartaoIndice = { chave: string; nome: string; numero: number; cor: string }

/**
 * O índice embaixo do cérebro: os grupos de skills e os servidores MCP numa
 * grade arrumada, cada cartão na cor do seu no cérebro, com o número e uma barra.
 * O aberto fica aceso. (O editor desenha o SVG como imagem, então quem abre é o
 * seletor logo abaixo.)
 */
export function indiceSvg(
  secoes: { titulo: string; resumo: string; cor: string; cartoes: CartaoIndice[] }[],
  atual: string,
  t = 99,
): { source: string; height: number; alt: string } {
  const COLS = 3
  const GAP = 8
  const X0 = 16
  const cw = (W - X0 * 2 - GAP * (COLS - 1)) / COLS
  const ch = 32
  const r1 = (n: number) => Math.round(n * 10) / 10
  const quando = (atraso: number) => `${(atraso - t).toFixed(2)}s`
  const abre = (atraso: number, dx: number, dy: number) =>
    t > atraso + 1
      ? '<g>'
      : `<g opacity="0"><animate attributeName="opacity" values="0;1" dur="0.4s" begin="${quando(atraso)}" fill="freeze" ${EXPO}/><animateTransform attributeName="transform" type="translate" values="${dx} ${dy};0 0" dur="0.6s" begin="${quando(atraso)}" fill="freeze" ${EXPO}/>`
  let y = 14
  let n = 0
  let corpo = ''
  for (const sec of secoes) {
    if (sec.cartoes.length === 0) continue
    corpo += `${abre(0.05 + n * 0.02, -12, 0)}<rect x="${X0}" y="${y + 4}" width="4" height="18" rx="2" fill="${sec.cor}"/>
<text x="${X0 + 14}" y="${y + 18}" font-size="13" font-weight="800" letter-spacing="1.5" fill="${sec.cor}">${esc(sec.titulo)}</text>
<text x="${W - 18}" y="${y + 18}" text-anchor="end" font-size="10" fill="#8a9692">${esc(sec.resumo)}</text></g>
`
    y += 34
    const maxN = Math.max(1, ...sec.cartoes.map(c => c.numero))
    sec.cartoes.forEach((c, i) => {
      const x = r1(X0 + (i % COLS) * (cw + GAP))
      const yy = y + Math.floor(i / COLS) * (ch + GAP)
      const sel = c.chave === atual
      const atraso = 0.08 + Math.min(n++, 24) * 0.025
      corpo += `${abre(atraso, 0, 10)}
<rect x="${x}" y="${yy}" width="${r1(cw)}" height="${ch}" rx="8" fill="${c.cor}" fill-opacity="${sel ? 0.22 : 0.06}" stroke="${c.cor}" stroke-opacity="${sel ? 0.95 : 0.22}" stroke-width="${sel ? 1.6 : 1}"/>
<rect x="${r1(x + 5)}" y="${yy + 7}" width="3" height="${ch - 14}" rx="1.5" fill="${c.cor}"/>
<text x="${r1(x + 15)}" y="${yy + 17}" font-size="11.5" font-weight="${sel ? 800 : 700}" fill="${sel ? '#ffffff' : '#e6ece9'}">${esc(short(c.nome, 24))}</text>
<text x="${r1(x + cw - 10)}" y="${yy + 17}" text-anchor="end" font-size="11" font-weight="800" fill="${c.cor}">${c.numero}</text>
<rect x="${r1(x + 15)}" y="${yy + 23}" width="${r1(cw - 25)}" height="2.5" rx="1.2" fill="#fff" fill-opacity="0.06"/>
<rect x="${r1(x + 15)}" y="${yy + 23}" width="${r1(Math.max(3, (cw - 25) * (c.numero / maxN)))}" height="2.5" rx="1.2" fill="${c.cor}" fill-opacity="0.8"/></g>
`
    })
    y += Math.ceil(sec.cartoes.length / COLS) * (ch + GAP) + 12
  }
  const height = y + 2
  const source = `<svg xmlns="http://www.w3.org/2000/svg" font-family="Segoe UI, sans-serif" viewBox="0 0 ${W} ${height}" width="${W}" height="${height}">
<defs><linearGradient id="ix-bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#121a18"/><stop offset="1" stop-color="#0b0f0e"/></linearGradient>
<pattern id="ix-pt" width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="0.9" fill="#fff" fill-opacity="0.05"/></pattern></defs>
<rect width="${W}" height="${height}" rx="12" fill="url(#ix-bg)" stroke="#26302c"/>
<rect width="${W}" height="${height}" rx="12" fill="url(#ix-pt)"/>
${corpo}</svg>`
  const alt = secoes.map(sec => `${sec.titulo}: ${sec.cartoes.map(c => `${c.nome} ${c.numero}`).join(', ')}`).join('; ')
  return { source, height, alt }
}

/** Quando cada coisa da aba Skills apareceu: a aba e o cartão aberto embaixo dela. */
let skillsAbertaEm = 0
let detalheAberto = ''
let detalheAbertoEm = 0

// ── Voz ──────────────────────────────────────────────────────────────────

// Guardado em $.store: vale em todas as sessões até ser desligado.
const VOZ = 'voz'

// Tira o que não se lê em voz alta: blocos de código, tabelas, links, caminhos e marcações.
export function paraFala(texto: string): string {
  return texto
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^\s*\|.*\|\s*$/gm, ' ')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[A-Za-z]:[\\/][^\s,;)]+/g, ' ')
    .replace(/^\s*>\s?/gm, '')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_~#]+/g, '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/^\s*[-•]\s+/gm, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{2,}/g, '\n')
    .trim()
    .slice(0, 1500)
}

let calar: AbortController | null = null

function pararDeFalar() {
  calar?.abort('nova mensagem')
  calar = null
}

// No Windows o $.audio.speak não tem sintetizador: fala com a voz Francisca (edge-tts, pt-BR,
// online). Gera e toca frase por frase, pra começar a falar em ~1,5s mesmo em resposta longa
// (antes gerava o áudio inteiro primeiro e levava ~5s). Toca pelo winmm do próprio Windows,
// sem abrir PowerShell. O texto vai pelo stdin.
const FALA_PYTHON = [
  'import asyncio, ctypes, os, queue, re, sys, tempfile, threading',
  'import edge_tts',
  "texto = sys.stdin.buffer.read().decode('utf-8').strip()",
  "frases = [f for f in re.split(r'(?<=[.!?…:;])\s+', texto) if f.strip()]",
  '# A primeira frase vai sozinha, pra começar logo; as outras em blocos de ~250 letras.',
  'blocos = frases[:1]',
  'for f in frases[1:]:',
  '    if len(blocos) > 1 and len(blocos[-1]) + len(f) < 250: blocos[-1] += " " + f',
  '    else: blocos.append(f)',
  'mci = ctypes.windll.winmm.mciSendStringW',
  'fila = queue.Queue()',
  'def tocar():',
  '    while (arq := fila.get()) is not None:',
  "        mci(f'open \"{arq}\" type mpegvideo alias voz', None, 0, None)",
  "        mci('play voz wait', None, 0, None)",
  "        mci('close voz', None, 0, None)",
  '        os.remove(arq)',
  'async def gerar():',
  '    for i, bloco in enumerate(blocos):',
  "        arq = os.path.join(tempfile.gettempdir(), f'escritorio-voz-{os.getpid()}-{i}.mp3')",
  "        await edge_tts.Communicate(bloco, 'pt-BR-FranciscaNeural').save(arq)",
  '        fila.put(arq)',
  'tocador = threading.Thread(target=tocar)',
  'tocador.start()',
  'try: asyncio.run(gerar())',
  'finally:',
  '    fila.put(None)',
  '    tocador.join()',
].join('\n')

// Sem internet (ou sem edge-tts), cai no leitor do Windows, que é offline.
const FALA_OFFLINE = [
  '[Console]::InputEncoding = [Text.Encoding]::UTF8',
  '$texto = [Console]::In.ReadToEnd()',
  'Add-Type -AssemblyName System.Speech',
  '$s = New-Object System.Speech.Synthesis.SpeechSynthesizer',
  "$v = $s.GetInstalledVoices() | Where-Object { $_.VoiceInfo.Culture.Name -like 'pt*' } | Select-Object -First 1",
  'if ($v) { $s.SelectVoice($v.VoiceInfo.Name) }',
  '$s.Speak($texto)',
].join('\n')

/** Roda um processo com o texto no stdin; resolve com o código de saída (0 se foi interrompido). */
async function rodarFala($: any, argv: string[], texto: string, signal: AbortSignal): Promise<{ code: number; erro: string }> {
  const fala = $.process.spawn({ argv, input: texto })
  const parar = () => { void fala.return?.(undefined) }
  signal.addEventListener('abort', parar, { once: true })
  let erro = ''
  try {
    for (;;) {
      const r = await fala.next()
      if (r.done) return { code: signal.aborted ? 0 : r.value?.code ?? 0, erro }
      if (r.value?.stream === 'stderr') erro += r.value.text
    }
  } finally {
    signal.removeEventListener('abort', parar)
  }
}

// O `python` do PATH muda: no VS Code ele vira o venv do projeto aberto (ex.: F:\fs-app\.venv),
// que não tem o edge-tts, e a voz sumia. Tenta cada interpretador até um que tenha o edge-tts;
// o `py -3` ignora o venv e acha o Python instalado. O -P não deixa um .py solto na pasta
// atual (ex.: um ssl.py) tomar o lugar de um módulo de verdade.
// O Python 3.14 (instalador novo) põe o `py` como alias de app em WindowsApps: no terminal
// funciona, mas chamado direto por outro programa pode falhar. Pelo cmd o alias resolve.
// Pelo cmd o código vai numa linha só, em base64, pra o cmd não quebrar as linhas e aspas.
function pythonsDeFala(): string[][] {
  const bytes = new TextEncoder().encode(FALA_PYTHON)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  const umaLinha = `import base64;exec(base64.b64decode('${btoa(bin)}').decode('utf-8'))`
  return [
    ['python', '-P', '-c', FALA_PYTHON],
    ['py', '-3', '-P', '-c', FALA_PYTHON],
    ['cmd.exe', '/d', '/c', 'py', '-3', '-P', '-c', umaLinha],
  ]
}

/** Erros que querem dizer "esse Python não serve, tenta o próximo". */
function pythonNaoServe(erro: string): boolean {
  return /No module named '?edge_tts|ModuleNotFoundError|not recognized|não é reconhecido|No such file|ENOENT|cannot find/i.test(erro)
}

async function falarOnline($: any, texto: string, signal: AbortSignal): Promise<{ code: number; erro: string; via?: string }> {
  const erros: string[] = []
  let ultimo = { code: 1, erro: 'nenhum Python encontrado' }
  for (const argv of pythonsDeFala()) {
    const nome = argv[0] === 'cmd.exe' ? 'cmd py' : argv.slice(0, argv[0] === 'py' ? 2 : 1).join(' ')
    try {
      ultimo = await rodarFala($, argv, texto, signal)
    } catch (error) {
      ultimo = { code: 1, erro: String((error as Error)?.message ?? error) }
    }
    if (ultimo.code === 0 || signal.aborted) return { ...ultimo, via: nome }
    // Última linha do erro de cada tentativa, pra o aviso dizer o que houve com cada uma.
    erros.push(`${nome}: ${ultimo.erro.trim().split(/\r?\n/).pop() || `saiu com ${ultimo.code}`}`)
    if (ultimo.erro && !pythonNaoServe(ultimo.erro) && !/ENOENT|spawn|EACCES|UNKNOWN/i.test(ultimo.erro)) break
  }
  return { code: ultimo.code || 1, erro: erros.join(' | ') }
}

/** Fala o texto; resolve com o caminho que funcionou (pra linha de diagnóstico). */
async function falar($: any, texto: string, signal: AbortSignal): Promise<string> {
  const { platform } = await $.session.info()
  if (platform !== 'windows' && platform !== 'wsl') {
    await $.audio.speak(texto, { signal })
    return 'leitor do sistema'
  }
  const online = await falarOnline($, texto, signal)
  if (online.code === 0 || signal.aborted) return `${online.via ?? 'python'} (Francisca)`
  const offline = await rodarFala($, ['powershell.exe', '-NoProfile', '-NonInteractive', '-Command', FALA_OFFLINE], texto, signal)
  if (offline.code !== 0) {
    const leitor = offline.erro.trim().split(/\r?\n/).filter(Boolean).slice(-1)[0] || `saiu com ${offline.code}`
    throw new Error(`${online.erro} | leitor do Windows: ${leitor}`)
  }
  return `leitor do Windows (a Francisca falhou: ${online.erro})`
}

/** Linha discreta no chat (não vai pro modelo) dizendo o que a voz fez. */
function vozLog($: any, texto: string): void {
  try {
    $.ui.log(`🔊 voz: ${texto}`)
  } catch {
    // sem onde escrever: segue
  }
}

// ── Ganchos ──────────────────────────────────────────────────────────────

let modeloPedido = ''

/** "🤖 modelo: X" — e, se o roteador trocou, "pedido A → respondeu B". */
function mostrarModelo($: { ui: { status: (t: string | undefined) => void } }, respondeu: string) {
  const pedido = nomeModelo(modeloPedido) || '—'
  const usado = nomeModelo(respondeu) || pedido
  // Ex.: "Opus 5.5 · tarefa média · raciocínio médio · conversa longa, mantive o modelo"
  const nivel = rota
    ? ` · tarefa ${ROTULO[rota.nivel]}${rota.modelo === 'haiku' ? '' : ` · raciocínio ${ROTULO_ESFORCO[ESFORCO[rota.nivel]]}`}${rota.so ? ' · conversa longa, mantive o modelo' : ''}`
    : ''
  $.ui.status(`🤖 ${usado}${nivel}${respondeu && usado !== pedido && !rota ? `  (pedido: ${pedido})` : ''}`)
}

const ROTULO_ESFORCO = { low: 'baixo', medium: 'médio', high: 'alto' } as const

/** claude-opus-5-5 → Opus 5.5; aliases (haiku, sonnet) com a primeira maiúscula. */
function nomeModelo(id: string): string {
  const m = /(opus|sonnet|haiku|fable)[-_ ]?(\d+)(?:[-.](\d+))?/i.exec(id)
  if (m?.[1]) {
    const nome = m[1][0]!.toUpperCase() + m[1].slice(1).toLowerCase()
    return m[2] ? `${nome} ${m[2]}${m[3] ? `.${m[3]}` : ''}` : nome
  }
  return id ? id[0]!.toUpperCase() + id.slice(1) : ''
}

// ── Roteador de modelo ───────────────────────────────────────────────────
// Pedido do dono (01/12): escolher sozinho o modelo pela tarefa, pra gastar menos.
// A cada mensagem: rápido → Haiku com pouco raciocínio, médio → Sonnet, pesado →
// o modelo da sessão (Opus) com raciocínio alto. A escolha vale o turno inteiro
// (trocar no meio perde o cache) e não mexe nos subagentes.
// O cache é por modelo: trocar relê a conversa inteira sem cache. Com a conversa
// grande, descer pra um modelo mais barato sairia mais caro que ficar; aí só o
// raciocínio baixa. Subir pro modelo da sessão sempre pode.
export type Nivel = 'rapido' | 'medio' | 'pesado'
const ROTEADOR = 'roteador'
/** Acima disso (tokens na conversa) não desce de modelo, só de raciocínio. */
const LIMITE_TROCA = 30_000
/** Como "tarefa ___" na linha de status. */
const ROTULO: Record<Nivel, string> = { rapido: 'rápida', medio: 'média', pesado: 'pesada' }
const MODELO_DO_NIVEL: Record<Nivel, string | null> = { rapido: 'haiku', medio: 'sonnet', pesado: null }
const ESFORCO: Record<Nivel, 'low' | 'medium' | 'high'> = { rapido: 'low', medio: 'medium', pesado: 'high' }

const PESADO =
  /\b(auditori|seguran[cç]a|vulnerab|arquitetur|planej|plano\b|estrat[eé]gi|investig|depur|debug|n[aã]o funciona|parou de funcionar|por ?que (n[aã]o|est[aá]|t[aá]|deu|da)|erro estranho|refator|migr[ae]|reescrev|projeto (todo|inteiro)|todos os arquivos|revis[aã]o|revisa|otimiz|performance|desempenho|lento|trava|travando|cria(r)? (um|uma) (app|sistema|site|plugin|mod|skill|api)|do zero|completo|compar[ae])/i
const RAPIDO =
  /^(oi|ol[aá]|ok|valeu|responda|diga|obrigad|funcionando|testando|qual|quais|quanto|quando|onde|o que [eé]|que horas|me (diz|fala|mostra)|mostra|lista|abre|explica (o|a|esse|essa|isso)|traduz|renomei|roda|executa|commit|status|git )/i
const CONTINUA = /^(sim|s|n[aã]o|pode|pode sim|continua|continue|segue|manda|manda ver|faz|faça|isso|beleza|blz|ok,? (pode|faz)|vai|bora|certo|perfeito|[0-9]+)[\s.!,]*$/i

/** Classifica um pedido; `null` = continuação, fica o nível anterior. */
export function classificar(texto: string): Nivel | null {
  const t = texto.trim()
  if (CONTINUA.test(t)) return null
  if (PESADO.test(t) || t.length > 600) return 'pesado'
  if (t.length <= 90 && RAPIDO.test(t)) return 'rapido'
  return 'medio'
}

/** A escolha da mensagem em andamento: nível, modelo a pedir (null = o da sessão) e se só o raciocínio mudou. */
let rota: { nivel: Nivel; modelo: string | null; so: boolean } | null = null
let nivelAnterior: Nivel = 'medio'

async function escolherRota($: any, texto: string): Promise<void> {
  if ((await $.store.get(ROTEADOR)) === false) {
    rota = null
    return
  }
  const nivel = classificar(texto) ?? nivelAnterior
  nivelAnterior = nivel
  const quer = MODELO_DO_NIVEL[nivel]
  let tokens = 0
  try {
    tokens = (await $.session.usage())?.context?.tokens ?? 0
  } catch {
    tokens = 0
  }
  // Descer de modelo com a conversa grande perde o cache e sai caro: fica no modelo, baixa só o raciocínio.
  const so = quer !== null && tokens > LIMITE_TROCA
  rota = { nivel, modelo: so ? null : quer, so }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'escritorio',
      description: 'Abre o painel do escritório: o Claude trabalhando ao vivo',
    })
    await $.command.register({
      name: 'voz',
      description: 'Liga ou desliga o Claude lendo as respostas em voz alta',
    })
    await $.command.register({
      name: ROTEADOR,
      description: 'Liga ou desliga a escolha automática de modelo (Haiku/Sonnet/Opus) pela tarefa',
    })
    // No terminal o painel (mesas Leitura/Terminal/Edição) não abre sozinho,
    // a pedido do dono (28/11). No app/VS Code continua abrindo; no terminal
    // só com /escritorio.
    // Linha de status embaixo do prompt dizendo o modelo, que é o que
    // interessava do quadro.
    modeloPedido = await $.session.model().catch(() => '')
    mostrarModelo($, '')

    // No VS Code a lista de superfícies pode vir vazia (ou falhar) logo no
    // início da sessão; nesse caso abre. Só não abre quando é certo que é
    // só o terminal.
    const superficies: readonly string[] = await $.session.surfaces().catch(() => [])
    const soTerminal = superficies.length > 0 && superficies.every(s => s === 'terminal')
    if (!soTerminal) {
      vinhetaPendente = true
      void $.ui.open({ id: PANE, title: TITLE, columns: LARGURA_PAINEL })
    }

    return next(e)
  })

  on('command.run', { command: 'escritorio' }, async $ => {
    // /escritorio de novo toca a vinheta de abertura outra vez.
    vinhetaPendente = true
    await update($, office, o => ({ ...o }))
    await $.ui.open({ id: PANE, title: TITLE, columns: LARGURA_PAINEL })

    return { text: 'Painel do escritório aberto.' }
  })

  on('command.run', { command: 'voz' }, async $ => {
    const liga = !(await $.store.get(VOZ))
    await $.store.set(VOZ, liga)
    if (!liga) pararDeFalar()

    return { text: liga ? 'Voz ligada: vou ler as respostas em voz alta.' : 'Voz desligada.' }
  })

  on('command.run', { command: ROTEADOR }, async $ => {
    // Ligado por padrão: só `false` guardado desliga.
    const liga = (await $.store.get(ROTEADOR)) === false
    await $.store.set(ROTEADOR, liga)
    if (!liga) rota = null
    mostrarModelo($, '')

    return {
      text: liga
        ? 'Roteador ligado: escolho Haiku, Sonnet ou o seu modelo conforme a tarefa.'
        : 'Roteador desligado: tudo no modelo da sessão.',
    }
  })

  // Escolhe o modelo quando a mensagem chega. Comandos (/rapido, /medio, /x) têm o
  // modelo deles; mensagens internas (avisos de tarefa) seguem a escolha anterior.
  on('prompt.submit', async ($, e, next) => {
    // A voz só para quando o usuário manda uma mensagem nova. Antes parava em todo
    // turn.start, e turnos automáticos logo depois da resposta (outros plugins,
    // avisos de tarefa) matavam a fala antes de sair som (01/12).
    if (!e.isMeta && calar) pararDeFalar()
    if (!e.command && !e.isMeta) {
      await escolherRota($, e.text).catch(() => {
        rota = null
      })
      mostrarModelo($, '')
    } else if (e.command) {
      rota = null
    }

    return next(e)
  })

  on('turn.start', async ($, e, next) => {
    if (!e.agentId) {
      await update($, office, o => ({ ...o, isWorking: true }))
    }

    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const vozLigada = !e.agentId && (await $.store.get(VOZ))
    if (vozLigada && e.reason === 'answer') {
      const fala = paraFala(e.answer)
      if (fala) {
        pararDeFalar()
        const c = new AbortController()
        calar = c
        // Só o erro aparece no chat; fala que deu certo não deixa linha.
        falar($, fala, c.signal)
          .catch(async error => {
            const msg = String((error as Error)?.message ?? error)
            vozLog($, `erro: ${msg}`)
            if (!c.signal.aborted) await $.ui.toast(`Não consegui falar: ${msg}`)
          })
          .finally(() => {
            if (calar === c) calar = null
          })
      }
    }
    if (!e.agentId) {
      const now = await $.clock.now()
      await update($, office, o => ({
        ...o,
        isWorking: false,
        walkFrom: (o.current?.desk ?? 'cafe') as Spot,
        walkAt: now,
        current: null,
        agents: [],
      }))
      // A skill vale pelo turno em que foi chamada: acabou o turno, nenhuma roda.
      await update($, skills, d => (d.ativa ? { ...d, ativa: '' } : d))
    }

    return next(e)
  })

  on('skill.prompt', async ($, e, next) => {
    const at = await $.clock.now()
    await update($, skills, d => {
      const antes = d.usos.find(u => u.nome === e.skill)
      const uso: SkillUso = {
        nome: e.skill,
        origem: String(e.source),
        plugin: e.pluginName ?? '',
        at,
        vezes: (antes?.vezes ?? 0) + 1,
      }
      return { ativa: e.skill, desde: at, usos: [uso, ...d.usos.filter(u => u.nome !== e.skill)].slice(0, 12) }
    })

    return next(e)
  })

  on('turn.step', async function* ($, e, next) {
    // Roteador: só no turno principal; subagentes ficam com o modelo que pediram.
    let pedido = e
    if (rota && !e.agentId) {
      const modelo = rota.modelo ?? e.model
      // Haiku não tem nível de raciocínio: lá o esforço não vai.
      const temEsforco = e.effort !== undefined && !/haiku/i.test(modelo)
      pedido = { ...e, model: modelo, ...(temEsforco ? { effort: ESFORCO[rota.nivel] } : {}) }
    }
    const res = yield* next(pedido)
    const usage = res.usage
    if (usage) {
      const name = usage.model || e.model
      modeloPedido = e.model || modeloPedido
      mostrarModelo($, name)
      const at = await $.clock.now()
      await update($, office, o => ({
        ...o,
        model: name,
        models: [
          { name, at, count: (o.models.find(m => m.name === name)?.count ?? 0) + 1 },
          ...o.models.filter(m => m.name !== name),
        ].slice(0, 12),
        tokensIn: o.tokensIn + usage.input_tokens + usage.cache_read_input_tokens,
        tokensOut: o.tokensOut + usage.output_tokens,
        respostas: o.respostas + 1,
      }))
    }

    return res
  })

  // Aba Agentes: marca quem da equipe unidps está rodando. O agente roda em segundo
  // plano, então conta do início (agent.spawn) ao relatório final (agent.report),
  // não da chamada da ferramenta, que volta assim que ele começa.
  on('agent.spawn', async ($, e, next) => {
    const res = await next(e)
    if (ehDaEquipe(e.subagentType) && !res.deny) await mexeEquipe($, e.subagentType, 1, e.description)
    return res
  })
  on('agent.report', async ($, e, next) => {
    if (ehDaEquipe(e.subagentType)) await mexeEquipe($, e.subagentType, -1, '')
    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    const desk = deskOf(e.tool)
    if (!desk) return next(e)
    const { alvo, file } = targetOf(e as unknown as Record<string, unknown>)
    const agent = e.agentId ?? ''
    const now = await $.clock.now()
    const item: Item = { id: e.tool_use_id, at: now, tool: e.tool, desk, alvo, status: 'rodando', isAgent: agent !== '' }

    await update($, office, o => {
      const was: Spot = o.isWorking && o.current ? o.current.desk : 'cafe'
      const moves = !agent && was !== desk
      return {
        ...o,
        isWorking: true,
        // A transição de cinema toca quando muda a ferramenta (Read seguido de Read não repete).
        current: agent
          ? o.current
          : {
              desk,
              tool: e.tool,
              alvo,
              desde: o.isWorking && o.current?.tool === e.tool ? (o.current.desde ?? now) : now,
            },
        walkFrom: moves ? was : o.walkFrom,
        walkAt: moves ? now : o.walkAt,
        counts: { ...o.counts, [desk]: (o.counts[desk] ?? 0) + 1 },
        files: file ? [file, ...o.files.filter(f => f !== file)].slice(0, 8) : o.files,
        timeline: [...o.timeline, item].slice(-60),
        agents: agent && !o.agents.includes(agent) ? [...o.agents, agent] : o.agents,
      }
    })

    let status: Item['status'] = 'ok'
    try {
      const ran = await next(e)
      if ('deny' in ran && ran.deny) status = 'erro'
      else if ('isError' in ran && ran.isError) status = 'erro'

      return ran
    } catch (err) {
      status = 'erro'
      throw err
    } finally {
      await update($, office, o => ({
        ...o,
        timeline: o.timeline.map(one => (one.id === item.id ? { ...one, status } : one)),
      }))
    }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const o = await read($, office)
    const now = await $.clock.now()
    const cols = Math.max(30, e.props.bodyColumns ?? 60)
    const roomRows = Math.max(3, (e.viewport?.rows ?? 30) - 26)

    const { Box: LBox, Text: LText } = $.ui.resolve(e)
    const list = (
      <LBox flexDirection="column" gap={1}>
        {o.files.length > 0 && (
          <LBox flexDirection="column">
            <LText bold color={TEAL}>Arquivos mexidos</LText>
            {o.files.map(f => (
              <LText key={f} dimColor>· {short(f, cols - 4)}</LText>
            ))}
          </LBox>
        )}
        <LBox flexDirection="column">
          <LText bold color={TEAL}>Linha do tempo</LText>
          {o.timeline.length === 0 && <LText dimColor>esperando trabalho…</LText>}
          {o.timeline.slice(-roomRows).reverse().map(it => {
            const mark = it.status === 'rodando' ? '⏳' : it.status === 'erro' ? '✗' : '✓'
            const color = it.status === 'erro' ? RED : it.status === 'rodando' ? ORANGE : undefined
            return (
              <LText key={it.id} maxLines={1}>
                <LText color={color}>{mark}</LText>
                <LText dimColor> {ago(now - it.at).padStart(5)} </LText>
                {it.isAgent ? '👷 ' : ''}
                <LText bold>{it.tool}</LText>
                <LText dimColor> {short(it.alvo, Math.max(8, cols - it.tool.length - 16))}</LText>
              </LText>
            )
          })}
        </LBox>
      </LBox>
    )

    if (e.surface === 'terminal') {
      const { Box, Text } = $.ui.resolve(e)
      const perRow = cols >= 72 ? 3 : 2
      const deskWidth = Math.floor((cols - (perRow - 1)) / perRow)
      return (
        <Box flexDirection="column" gap={1}>
          <Text color={o.isWorking ? ORANGE : TEAL} bold>
            {o.isWorking ? '● trabalhando' : '○ pausa pro café'}  <Text dimColor>modelo: {o.model || '—'}</Text>
          </Text>
          <Box flexDirection="row" flexWrap="wrap" columnGap={1}>
            {DESKS.map(d => {
              const isHere = o.isWorking && o.current?.desk === d.id
              return (
                <Box key={d.id} width={deskWidth} borderStyle="round" borderColor={isHere ? ORANGE : TEAL} paddingX={1}>
                  <Text bold={isHere} color={isHere ? ORANGE : undefined}>
                    {isHere ? '🤖 ' : ''}{d.icon} {d.name} <Text dimColor>×{o.counts[d.id] ?? 0}</Text>
                  </Text>
                </Box>
              )
            })}
          </Box>
          {list}
        </Box>
      )
    }

    const { Box, Svg, Button, Text, Select } = $.ui.resolve(e)
    // A tela "Escritório" (a sala com o robô) foi tirada a pedido do dono (28/11),
    // e a aba OmniRoute virou a aba Skills (30/11): quem tinha uma delas aberta cai na Topologia.
    const guardado = await read($, view)
    const mode: View = guardado === 'skills' ? 'skills' : guardado === 'agentes' ? 'agentes' : 'topologia'
    const eq = await read($, equipe)
    const cenaEquipe = mode === 'agentes' ? agentesSvg(eq) : null
    const sd = await read($, skills)
    // Aba Skills: o cérebro com tudo que a sessão tem à disposição — skills por origem
    // à esquerda, MCPs conectados à direita. Vem da mesma conta que o /context faz.
    let arsenal: { source: string; height: number; alt: string } | null = null
    // Embaixo do desenho: um botão por cartão; o aberto mostra o que tem dentro.
    // (O editor desenha o SVG como imagem, então o clique não pode ser no cartão em si.)
    // Ocupa a largura toda do painel (antes parava em 760px e sobrava espaço à direita).
    const width = Math.max(320, Math.round(cols * 7))
    let explorador: RenderChildren = null
    if (mode !== 'skills') skillsAbertaEm = 0
    if (mode === 'skills') {
      if (!skillsAbertaEm) skillsAbertaEm = now
      const tAba = (now - skillsAbertaEm) / 1000
      const usage = await $.session.usage({ breakdown: 'summary' }).catch(() => null)
      const bd = usage?.context.breakdown
      const lista = bd?.skills?.skillFrontmatter ?? []
      const porOrigem = new Map<string, string[]>()
      const tokensSkill = new Map<string, number>()
      for (const s of lista) {
        tokensSkill.set(s.name, s.tokens)
        const origem = s.pluginName ? `plugin ${s.pluginName}` : ORIGEM_SKILL[String(s.source)] ?? String(s.source)
        porOrigem.set(origem, [...(porOrigem.get(origem) ?? []), s.name])
      }
      // mcp__context7__query-docs → query-docs
      const porServidor = new Map<string, string[]>()
      const infoFerramenta = new Map<string, { tokens: number; sobDemanda: boolean }>()
      for (const t of bd?.mcpTools ?? []) {
        const ferramenta = t.name.split('__').slice(2).join('__') || t.name
        infoFerramenta.set(`${t.serverName}|${ferramenta}`, { tokens: t.tokens, sobDemanda: !t.isLoaded })
        porServidor.set(t.serverName, [...(porServidor.get(t.serverName) ?? []), ferramenta])
      }
      const grupos = [...porOrigem]
        .map(([origem, nomes]) => ({ origem, nomes }))
        .sort((x, y) => y.nomes.length - x.nomes.length)
      const servidores = [...porServidor]
        .map(([nome, ferramentas]) => ({ nome, ferramentas }))
        .sort((x, y) => y.ferramentas.length - x.ferramentas.length)
      const usadas = new Set(sd.usos.map(u => u.nome))
      const tokensTotal = bd?.skills?.tokens ?? lista.reduce((s, x) => s + (x.tokens || 0), 0)
      const svg = arsenalSvg(grupos, servidores, usadas, sd.ativa, tAba, tokensTotal)
      arsenal = {
        ...svg,
        alt: `Arsenal: ${lista.length} skills (${grupos.map(g => `${g.origem} ${g.nomes.length}`).join(', ')}); ${servidores.length} MCPs (${servidores.map(m => `${m.nome} ${m.ferramentas.length}`).join(', ') || 'nenhum'})`,
      }

      const atual = await read($, aberto)
      const nomeCurto = (nome: string) => nome.replace(/^plugin /, '').replace(/^(claude_ai_|plugin_)/i, '')
      const grupoAberto = grupos.find(g => `skill:${g.origem}` === atual)
      const servidorAberto = servidores.find(m => `mcp:${m.nome}` === atual)
      if (atual !== detalheAberto) {
        detalheAberto = atual
        detalheAbertoEm = now
      }
      const tDet = (now - detalheAbertoEm) / 1000
      const soma = (ns: number[]) => ns.reduce((a, b) => a + b, 0)
      // A mais pesada primeiro: é o que mais ocupa o contexto.
      const ordena = (xs: ItemDetalhe[]) => xs.sort((a, b) => Number(b.ativa) - Number(a.ativa) || Number(b.usada) - Number(a.usada) || b.tokens - a.tokens)
      let detalhe: { source: string; height: number; alt: string } | null = null
      if (grupoAberto) {
        const itens = ordena(grupoAberto.nomes.map(n => ({ nome: n, tokens: tokensSkill.get(n) ?? 0, usada: usadas.has(n), ativa: n === sd.ativa })))
        const usadasAqui = itens.filter(i => i.usada).length
        detalhe = detalheSvg(
          `${nomeCurto(grupoAberto.origem).toUpperCase()}`,
          `${itens.length} skills · ~${milhar(soma(itens.map(i => i.tokens)))} tokens${usadasAqui ? ` · ${usadasAqui} usada${usadasAqui === 1 ? '' : 's'}` : ''}`,
          CORES_ORIGEM[grupos.indexOf(grupoAberto) % CORES_ORIGEM.length] ?? TEAL,
          itens,
          tDet,
        )
      } else if (servidorAberto) {
        const itens = ordena(servidorAberto.ferramentas.map(f => {
          const info = infoFerramenta.get(`${servidorAberto.nome}|${f}`)
          return { nome: f, tokens: info?.tokens ?? 0, usada: false, ativa: false, sobDemanda: info?.sobDemanda }
        }))
        const sob = itens.filter(i => i.sobDemanda).length
        detalhe = detalheSvg(
          `${nomeCurto(servidorAberto.nome).toUpperCase()}`,
          `${itens.length} ferramentas · ~${milhar(soma(itens.map(i => i.tokens)))} tokens${sob ? ` · ${sob} sob demanda` : ''}`,
          PINK,
          itens,
          tDet,
        )
      }
      const totalFerr = servidores.reduce((s, m) => s + m.ferramentas.length, 0)
      const cartoesSk = grupos.map((g, i) => ({ chave: `skill:${g.origem}`, nome: nomeCurto(g.origem), numero: g.nomes.length, cor: CORES_ORIGEM[i % CORES_ORIGEM.length] ?? TEAL }))
      const cartoesMc = servidores.map(m => ({ chave: `mcp:${m.nome}`, nome: nomeCurto(m.nome).replace(/_mcp-search$/, '-search'), numero: m.ferramentas.length, cor: PINK }))
      const indice = indiceSvg(
        [
          { titulo: 'SKILLS', resumo: `${grupos.length} grupos · ${lista.length} skills`, cor: TEAL, cartoes: cartoesSk },
          { titulo: 'MCPs', resumo: `${servidores.length} servidores · ${totalFerr} ferramentas`, cor: PINK, cartoes: cartoesMc },
        ],
        atual,
        tAba,
      )
      // Um seletor só, no lugar da fileira de botões: o VS Code desenha cada botão
      // como o dele (azul) e não dava pra deixar no estilo do painel.
      const opcoes = [
        { value: '-', label: 'nada aberto' },
        ...cartoesSk.map(c => ({ value: c.chave, label: `Skills · ${c.nome} (${c.numero})` })),
        ...cartoesMc.map(c => ({ value: c.chave, label: `MCP · ${c.nome} (${c.numero})` })),
      ]
      explorador = (
        <Box flexDirection="column" gap={1}>
          <Svg key="indice" source={leve(indice.source)} alt={indice.alt} width={width} height={Math.round((width * indice.height) / W)} isInteractive />
          <Select
            key="abrir"
            label="Abrir"
            options={opcoes}
            value={opcoes.some(o => o.value === atual) ? atual : '-'}
            onSelect={v => update($, aberto, () => (v === '-' ? '' : v))}
          />
          {detalhe ? (
            <Svg key={`det:${atual}`} source={leve(detalhe.source)} alt={detalhe.alt} width={width} height={Math.round((width * detalhe.height) / W)} isInteractive />
          ) : (
            <Text dimColor>escolha um grupo ou servidor em Abrir pra ver o que tem dentro</Text>
          )}
        </Box>
      )
    }
    const listaSkills = (
      <Box flexDirection="column">
        <Text bold color={TEAL}>Skills nesta sessão</Text>
        {sd.usos.length === 0 && <Text dimColor>nenhuma ainda: chame uma com /nome ou deixe o Claude usar a ferramenta Skill</Text>}
        {sd.usos.map(u => {
          const rodando = u.nome === sd.ativa
          return (
            <Text key={u.nome} maxLines={1}>
              <Text color={rodando ? GREEN : undefined}>{rodando ? '▶' : '·'}</Text>
              <Text dimColor> {ago(Math.max(0, now - u.at)).padStart(5)} </Text>
              <Text bold color={rodando ? GREEN : undefined}>{short(u.nome, 32)}</Text>
              <Text dimColor>  {u.vezes}× · {short(origemSkill(u), Math.max(12, cols - 48))}</Text>
            </Text>
          )
        })}
      </Box>
    )
    const listaEquipe = (
      <Box flexDirection="column">
        <Text bold color={TEAL}>Equipe unidps nesta sessão</Text>
        {Object.keys(eq.porAgente).length === 0 && <Text dimColor>ninguém chamado ainda: quando o Claude delegar pra equipe, quem estiver trabalhando acende no desenho</Text>}
        {Object.entries(eq.porAgente)
          .sort((x, y) => y[1].at - x[1].at)
          .map(([nome, v]) => {
            const area = AREAS.find(a => nome === a.agente || nome.startsWith(`${a.agente}-`) && a.id !== 'lider')
            const apelido = area?.nome ? `${area.nome}${nome === area.agente ? '' : ` · ${nome.split('-').pop()}`}` : 'Líder'
            return (
              <Text key={nome} maxLines={1}>
                <Text color={v.rodando > 0 ? GREEN : undefined}>{v.rodando > 0 ? '▶' : '·'}</Text>
                <Text dimColor> {ago(Math.max(0, now - v.at)).padStart(5)} </Text>
                <Text bold color={v.rodando > 0 ? GREEN : undefined}>{apelido}</Text>
                <Text dimColor>  {v.vezes}× · {short(v.tarefa, Math.max(12, cols - 40))}</Text>
              </Text>
            )
          })}
      </Box>
    )
    const alt = cenaEquipe
      ? cenaEquipe.alt
      : arsenal
      ? arsenal.alt
      : o.isWorking && o.current
        ? `Claude em ${o.current.desk} usando ${o.current.tool}`
        : 'Claude ocioso'
    if (vinhetaPendente && !arsenal && !cenaEquipe) {
      vinhetaPendente = false
      abertoEm = now
    }
    // Sem filtros nas duas abas: no editor cada filtro é recalculado em todo quadro.
    const source = cenaEquipe ? '' : leve(arsenal ? arsenal.source : topology(o, now))
    const altura = arsenal ? arsenal.height : H
    const vozLigada = Boolean(await $.store.get(VOZ))
    const tempo = linhaDoTempoSvg(o.timeline, now, width, 8, o.isWorking)
    const painelClaude = (
      <Box flexDirection="column" gap={1}>
        <Svg key="linha" source={leve(tempo.source)} alt={tempo.alt} width={width} height={Math.round((width * tempo.height) / Math.max(280, Math.round(width)))} isInteractive />
        {o.files.length > 0 && (
          <Box flexDirection="column">
            <Text bold color={TEAL}>Arquivos mexidos</Text>
            {o.files.map(f => (
              <Text key={f} dimColor>· {short(f, cols - 4)}</Text>
            ))}
          </Box>
        )}
      </Box>
    )
    return (
      <Box flexDirection="column" gap={1}>
        <Box flexDirection="row" justifyContent="space-between">
          <Box flexDirection="row" gap={1}>
            <Button
              key="v-topo"
              label="Claude"
              variant={mode === 'topologia' ? 'primary' : 'secondary'}
              onPress={() => update($, view, () => 'topologia' as View)}
            />
            <Button
              key="v-skills"
              label={sd.ativa ? `Skills · ${short(sd.ativa, 18)}` : 'Skills'}
              variant={mode === 'skills' ? 'primary' : 'secondary'}
              onPress={() => update($, view, () => 'skills' as View)}
            />
            <Button
              key="v-agentes"
              label={Object.values(eq.porAgente).some(v => v.rodando > 0) ? 'Agentes ●' : 'Agentes'}
              variant={mode === 'agentes' ? 'primary' : 'secondary'}
              onPress={() => update($, view, () => 'agentes' as View)}
            />
          </Box>
          <Button
            key="voz"
            label={vozLigada ? '🔊 Voz ligada' : '🔇 Voz desligada'}
            variant={vozLigada ? 'primary' : 'secondary'}
            onPress={async () => {
              await $.store.set(VOZ, !vozLigada)
              if (vozLigada) pararDeFalar()
            }}
          />
        </Box>
        {cenaEquipe ? (
          <Box key="equipe" flexDirection="column">
            {cenaEquipe.partes.map((p, i) => (
              <Svg key={`equipe-${i}`} source={p.source} alt={i === 0 ? alt : ''} width={width} height={Math.round((width * p.height) / W)} isInteractive />
            ))}
          </Box>
        ) : (
          <Svg source={source} alt={alt} width={width} height={Math.round((width * altura) / W)} isInteractive />
        )}
        {explorador}
        {mode === 'agentes' ? listaEquipe : mode === 'skills' ? listaSkills : painelClaude}
      </Box>
    )
  })
}
