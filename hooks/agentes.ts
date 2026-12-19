// Aba Agentes: a equipe unidps desenhada no mesmo traço das abas Claude e Skills
// (19/12/2026). Fundo escuro, linhas finas: o líder é o nó do meio, os seis
// especialistas ficam em volta dele, ligados por linhas como o cérebro aos nós, e
// cada especialista tem dois nós pequenos (revisor e testador). Quem está rodando
// (agent.spawn → agent.report) acende: nó com brilho, anel correndo e uma luz que
// desce pela linha desde o líder. Parado, o traço fica apagado.
//
// Tudo é SVG vetorial, sem imagem embutida: o desenho inteiro tem poucos KB, bem
// abaixo do limite de 131072 caracteres que o painel aceita por Svg.

import type { Equipe } from '../types'

export const AW = 760
export const AH = 676

const FUNDO_A = '#151a19'
const FUNDO_B = '#0d1110'
const NO = '#0f1312'
const TEXTO = '#cfd8d4'
const DIM = '#6f7a76'
const FONTE = 'Segoe UI, sans-serif'

type Area = 'lider' | 'frontend' | 'backend' | 'banco' | 'devops' | 'qa' | 'seguranca'

/** As áreas da equipe, com uma cor discreta cada uma (a paleta do resto do painel). */
// O apelido é o que o dono deu a cada um (as Tartarugas Ninja, mais Qualidade e Sentinela).
export const AREAS: { id: Area; titulo: string; apelido: string; cor: string; agente: string }[] = [
  { id: 'lider', titulo: 'Líder', apelido: '', cor: '#e6c07b', agente: 'unidps' },
  { id: 'frontend', titulo: 'Front-end', apelido: 'Michelangelo', cor: '#e8a87c', agente: 'unidps-frontend' },
  { id: 'backend', titulo: 'Back-end', apelido: 'Leonardo', cor: '#7fb3d9', agente: 'unidps-backend' },
  { id: 'banco', titulo: 'Banco de dados', apelido: 'Donatello', cor: '#b49ad8', agente: 'unidps-banco' },
  { id: 'devops', titulo: 'DevOps', apelido: 'Rafael', cor: '#e07a7a', agente: 'unidps-devops' },
  { id: 'qa', titulo: 'QA', apelido: 'Qualidade', cor: '#7fd1b9', agente: 'unidps-qa' },
  { id: 'seguranca', titulo: 'Segurança', apelido: 'Sentinela', cor: '#9fb0ba', agente: 'unidps-seguranca' },
]

/**
 * O nome do agente sem o prefixo do plugin: os agentes que vêm dentro do plugin
 * chegam como `escritorio:unidps-backend`; os de ~/.claude/agents, sem prefixo.
 */
export function nomeDoAgente(tipo: string): string {
  return tipo.startsWith('escritorio:') ? tipo.slice('escritorio:'.length) : tipo
}

/** Os agentes da equipe que este painel conhece (o curador não aparece no desenho). */
export function ehDaEquipe(tipo: string): boolean {
  const nome = nomeDoAgente(tipo)
  return nome === 'unidps' || nome.startsWith('unidps-')
}

/** A área de um agente (pelo nome, com ou sem prefixo) e o papel dele nela. */
export function areaDoAgente(nome: string): { titulo: string; apelido: string; papel: string } | null {
  const n = nomeDoAgente(nome)
  if (n === 'unidps') return { titulo: 'Líder', apelido: '', papel: '' }
  const a = AREAS.find(x => x.id !== 'lider' && (n === x.agente || n.startsWith(`${x.agente}-`)))
  if (!a) return null
  return { titulo: a.titulo, apelido: a.apelido, papel: n === a.agente ? '' : n.slice(a.agente.length + 1) }
}

// ── Ícones em traço fino, centrados em 0,0, uns 28 px de lado ──────────────

function hub(): string {
  let s = '<circle r="5"/>'
  for (const g of [0, 60, 120, 180, 240, 300]) {
    const c = Math.cos((g * Math.PI) / 180)
    const n = Math.sin((g * Math.PI) / 180)
    s += `<path d="M${(5 * c).toFixed(1)} ${(5 * n).toFixed(1)} L${(12 * c).toFixed(1)} ${(12 * n).toFixed(1)}"/><circle cx="${(15 * c).toFixed(1)}" cy="${(15 * n).toFixed(1)}" r="3"/>`
  }
  return s
}

const ICONES: Record<Area, string> = {
  lider: hub(),
  // monitor com cursor (a tela que o cliente vê e clica)
  frontend:
    '<rect x="-14" y="-12" width="28" height="18" rx="2"/><path d="M-4 12 H4 M0 6 V12"/><path d="M-10 -7 H0 M-10 -3 H-4"/><path d="M3 -6 L10 -2.5 L7 -1.3 L9.5 2.2 L7.7 3.4 L5.2 -0.1 L2.8 2.3 Z"/>',
  // terminal com >_ (o que roda por trás)
  backend:
    '<rect x="-14" y="-11" width="28" height="22" rx="3"/><path d="M-14 -5 H14"/><path d="M-8 -1 L-3 2.5 L-8 6"/><path d="M0 7 H7"/>',
  // cilindro
  banco:
    '<ellipse cx="0" cy="-9" rx="12" ry="4"/><path d="M-12 -9 V9 A12 4 0 0 0 12 9 V-9"/><path d="M-12 0 A12 4 0 0 0 12 0"/>',
  // contêiner em perspectiva (caixa 3D)
  devops:
    '<path d="M-12 -6.5 L0 -11.5 L12 -6.5 V6.5 L0 11.5 L-12 6.5 Z"/><path d="M-12 -6.5 L0 -1.5 L12 -6.5 M0 -1.5 V11.5 M-7 -4 V8 M6.5 -4 V8"/>',
  // lupa com check
  qa: '<circle cx="-3" cy="-3" r="9"/><path d="M3.5 3.5 L11 11"/><path d="M-7 -3 L-4 0 L1 -6"/>',
  // escudo
  seguranca: '<path d="M0 -13 L11 -9 V-1 C11 6 6 10 0 13 C-6 10 -11 6 -11 -1 V-9 Z"/><path d="M-4.5 0 L-1 3.5 L5 -3"/>',
}

// revisor: olho · testador: frasco
const ICONE_PAPEL: Record<'revisor' | 'testador', string> = {
  revisor: '<path d="M-7 0 Q0 -5.5 7 0 Q0 5.5 -7 0 Z"/><circle r="1.8"/>',
  testador: '<path d="M-2.5 -6.5 V-2 L-6 5.5 H6 L2.5 -2 V-6.5 M-3.5 -6.5 H3.5"/>',
}

// ── Posições: o líder no centro, os especialistas num anel em volta ───────

const CX = AW / 2
const CY = 338
const RAIO = 232
const R_LIDER = 46
const R_ESP = 31
const R_AJ = 13
const AFASTA = 74

const ANGULO: Record<Exclude<Area, 'lider'>, number> = {
  frontend: -150,
  backend: -90,
  banco: -30,
  devops: 150,
  qa: 90,
  seguranca: 30,
}

const f1 = (n: number) => n.toFixed(1)
type Pt = [number, number]

function ponto(angulo: number, raio: number): Pt {
  const r = (angulo * Math.PI) / 180
  return [CX + raio * Math.cos(r), CY + raio * Math.sin(r)]
}

/** Linha de a até b; acesa, ganha a cor, um tracejado andando e uma luz que corre. */
function linha(a: Pt, b: Pt, cor: string, acesa: boolean, dur: number): string {
  const d = `M${f1(a[0])} ${f1(a[1])} L${f1(b[0])} ${f1(b[1])}`
  // Parada: traço fraco na cor da área e uma luz lenta e discreta passando.
  if (!acesa) {
    const lento = (dur * 4).toFixed(1)
    return `<path d="${d}" stroke="${cor}" stroke-width="1" stroke-opacity="0.22" fill="none"/>
  <circle r="1.8" fill="${cor}" opacity="0"><animateMotion dur="${lento}s" repeatCount="indefinite" path="${d}"/><animate attributeName="opacity" values="0;0.6;0" dur="${lento}s" repeatCount="indefinite"/></circle>`
  }
  return `<path d="${d}" stroke="${cor}" stroke-width="1.3" stroke-opacity="0.5" fill="none"/>
  <path d="${d}" stroke="${cor}" stroke-width="1.6" fill="none" stroke-dasharray="5 9"><animate attributeName="stroke-dashoffset" values="14;0" dur="0.7s" repeatCount="indefinite"/></path>
  <circle r="3.2" fill="${cor}" filter="url(#brilho)"><animateMotion dur="${dur}s" repeatCount="indefinite" path="${d}"/></circle>`
}

/** Um nó: círculo com o ícone; aceso, ganha halo pulsando e um anel de luz correndo. */
function no(x: number, y: number, r: number, cor: string, icone: string, aceso: boolean, escala = 1, vez = 0): string {
  const per = 2 * Math.PI * (r + 5)
  // Parado (ocioso), como o Claude da aba Claude: anel pontilhado girando devagar,
  // uma partícula orbitando e um brilho leve que passa de agente em agente.
  const sentido = Math.round(vez) % 2 ? -360 : 360
  const vida = aceso
    ? ''
    : `<circle r="${r + 6}" fill="none" stroke="${cor}" stroke-opacity="0.35" stroke-width="1" stroke-dasharray="1 6" stroke-linecap="round"><animateTransform attributeName="transform" type="rotate" from="0" to="${sentido}" dur="${(18 + r / 4).toFixed(0)}s" repeatCount="indefinite"/></circle>
    <g><animateTransform attributeName="transform" type="rotate" from="${f1(vez * 50)}" to="${f1(vez * 50 - sentido)}" dur="${(9 + r / 5).toFixed(0)}s" repeatCount="indefinite"/><circle cx="${r + 6}" cy="0" r="${r > 20 ? 2 : 1.3}" fill="${cor}" filter="url(#brilho)"/></g>
    <circle r="${r + 4}" fill="${cor}" opacity="0" filter="url(#luz)"><animate attributeName="opacity" values="0;0.18;0;0" keyTimes="0;0.08;0.25;1" dur="7s" begin="${f1(vez)}s" repeatCount="indefinite"/></circle>`
  const halo = aceso
    ? `<circle r="${r + 7}" fill="${cor}" opacity="0.18" filter="url(#luz)"><animate attributeName="opacity" values="0.08;0.32;0.08" dur="1.2s" repeatCount="indefinite"/></circle>
    <circle r="${r + 5}" fill="none" stroke="${cor}" stroke-width="2" stroke-linecap="round" stroke-dasharray="${f1(per * 0.22)} ${f1(per * 0.78)}"><animate attributeName="stroke-dashoffset" values="0;-${f1(per)}" dur="1.8s" repeatCount="indefinite"/></circle>`
    : ''
  return `<g transform="translate(${f1(x)} ${f1(y)})">${halo}${vida}
    <circle r="${r}" fill="${NO}" stroke="${cor}" stroke-width="${aceso ? 1.8 : 1.2}" stroke-opacity="${aceso ? 1 : 0.75}"${aceso ? ' filter="url(#brilho)"' : ''}/>
    <g transform="scale(${escala})" fill="none" stroke="${cor}" stroke-width="${f1(1.5 / escala)}" stroke-linecap="round" stroke-linejoin="round" opacity="${aceso ? 1 : 0.8}">${icone}</g>
  </g>`
}

const PISCA = '<animate attributeName="opacity" values="1;0.4;1" dur="1s" repeatCount="indefinite"/>'

function texto(x: number, y: number, s: string, tam: number, cor: string, peso = 400, extra = '', opacidade = 1): string {
  return `<text x="${f1(x)}" y="${f1(y)}" text-anchor="middle" font-size="${tam}" font-weight="${peso}" fill="${cor}"${opacidade < 1 ? ` opacity="${opacidade}"` : ''} font-family="${FONTE}">${s}${extra}</text>`
}

function estado(x: number, y: number, ativo: boolean, cor: string, vezes: number): string {
  return ativo ? texto(x, y, '● trabalhando', 9.5, cor, 700, PISCA) : texto(x, y, `○ ocioso${vezes ? ` · ${vezes}×` : ''}`, 9.5, TEXTO, 400, '', 0.65)
}

/** Limite do painel para o texto de um Svg. */
export const LIMITE_SVG = 131072

export function agentesSvg(equipe: Equipe): { partes: { source: string; height: number }[]; height: number; alt: string } {
  const pa = equipe.porAgente
  const roda = (n: string) => (pa[n]?.rodando ?? 0) > 0
  const vezes = (n: string) => pa[n]?.vezes ?? 0

  const linhas: string[] = []
  const nos: string[] = []

  for (const a of AREAS) {
    if (a.id === 'lider') continue
    const ang = ANGULO[a.id]
    const [x, y] = ponto(ang, RAIO)
    const membros = [a.agente, `${a.agente}-revisor`, `${a.agente}-testador`]
    const ativo = membros.some(roda)
    const total = membros.reduce((s, m) => s + vezes(m), 0)

    // Linha do líder até o especialista: acende quando alguém da área está rodando.
    // No nó de cima a linha chega por baixo, onde fica o nome: para antes do texto.
    const folga = Math.sin((ang * Math.PI) / 180) < -0.9 ? 54 : 4
    linhas.push(linha(ponto(ang, R_LIDER + 4), ponto(ang, RAIO - R_ESP - folga), a.cor, ativo, 1.6))

    // Revisor e testador: nós pequenos mais pra fora, um de cada lado.
    for (const [papel, desvio] of [
      ['revisor', -15],
      ['testador', 15],
    ] as const) {
      const [hx, hy] = ponto(ang + desvio, RAIO + AFASTA)
      const on = roda(`${a.agente}-${papel}`)
      const dx = hx - x
      const dy = hy - y
      const dist = Math.hypot(dx, dy)
      const de: Pt = [x + (dx * (R_ESP + 2)) / dist, y + (dy * (R_ESP + 2)) / dist]
      const ate: Pt = [hx - (dx * (R_AJ + 2)) / dist, hy - (dy * (R_AJ + 2)) / dist]
      linhas.push(linha(de, ate, a.cor, on, 1))
      nos.push(no(hx, hy, R_AJ, a.cor, ICONE_PAPEL[papel], on, 1, AREAS.indexOf(a) + (papel === 'revisor' ? 0.3 : 0.6)))
      // Ajudante acima do especialista: o nome vai em cima, longe da linha que chega por baixo.
      const ly = hy < y ? hy - R_AJ - 6 : hy + R_AJ + 12
      nos.push(texto(hx, ly, papel, 8.5, on ? a.cor : DIM, on ? 700 : 400))
    }

    nos.push(no(x, y, R_ESP, a.cor, ICONES[a.id], ativo, 1, AREAS.indexOf(a)))
    nos.push(texto(x, y + R_ESP + 16, a.titulo, 12, ativo ? a.cor : TEXTO, 700))
    nos.push(texto(x, y + R_ESP + 28, a.apelido, 9.5, a.cor, 400, '', ativo ? 1 : 0.75))
    nos.push(estado(x, y + R_ESP + 41, ativo, a.cor, total))
  }

  const lider = AREAS[0]!
  const liderAtivo = roda(lider.agente)
  const centro = `<circle cx="${CX}" cy="${CY}" r="${R_LIDER + 14}" fill="none" stroke="${lider.cor}" stroke-opacity="0.14" stroke-dasharray="2 5"/>
  ${no(CX, CY, R_LIDER, lider.cor, ICONES.lider, liderAtivo, 1.35)}
  ${texto(CX, CY + R_LIDER + 20, 'Líder', 14, liderAtivo ? lider.cor : TEXTO, 700)}
  ${estado(CX, CY + R_LIDER + 34, liderAtivo, lider.cor, vezes(lider.agente))}`

  const rodando = Object.entries(pa)
    .filter(([, v]) => v.rodando > 0)
    .map(([n]) => n)

  const source = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${AW} ${AH}">
  <defs>
    <linearGradient id="fundo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${FUNDO_A}"/><stop offset="1" stop-color="${FUNDO_B}"/></linearGradient>
    <pattern id="pontos" width="22" height="22" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="0.8" fill="#1e2724"/></pattern>
    <filter id="brilho" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="2.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    <filter id="luz" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="6"/></filter>
  </defs>
  <rect width="${AW}" height="${AH}" fill="url(#fundo)"/><rect width="${AW}" height="${AH}" fill="url(#pontos)"/>
  <text x="18" y="26" font-size="10" letter-spacing="4" fill="#5fb3a1" font-family="${FONTE}">EQUIPE DE AGENTES</text>
  <text x="${AW - 18}" y="26" text-anchor="end" font-size="10" fill="${rodando.length ? '#7fd1b9' : DIM}" font-family="${FONTE}">${rodando.length ? `${rodando.length} trabalhando` : 'ninguém trabalhando'}</text>
  ${linhas.join('\n  ')}
  ${centro}
  ${nos.join('\n  ')}
</svg>`

  return {
    partes: [{ source, height: AH }],
    height: AH,
    alt: `Equipe de agentes: o líder no centro, ligado a front-end (Michelangelo), back-end (Leonardo), banco de dados (Donatello), DevOps (Rafael), QA (Qualidade) e segurança (Sentinela), cada um com revisor e testador. ${rodando.length ? `Trabalhando agora: ${rodando.join(', ')}.` : 'Ninguém trabalhando agora.'}`,
  }
}
