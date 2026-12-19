// Aba Agentes: a equipe unidps no organograma do dono (18-19/12/2026).
// As cenas são as ilustrações que o dono gerou (robôs com máscara de tartaruga
// ninja), embutidas em arte.ts. Por cima vai o "ao vivo": quem está rodando agora
// (agent.spawn → agent.report) acende o quadro, ganha balão de fala e brilho no chão.

import type { Equipe } from '../types'
import { ARTE } from './arte'

export const AW = 760
export const AH = 1450

const TINTA = '#1e2633'

type Area = 'lider' | 'frontend' | 'backend' | 'banco' | 'devops' | 'qa' | 'seguranca'

export const AREAS: { id: Area; titulo: string; nome: string; cor: string; agente: string }[] = [
  { id: 'lider', titulo: 'Líder', nome: '', cor: '#d9a323', agente: 'unidps' },
  { id: 'frontend', titulo: 'Front End', nome: 'Michelangelo', cor: '#f28c28', agente: 'unidps-frontend' },
  { id: 'backend', titulo: 'Back End', nome: 'Leonardo', cor: '#2f6fd6', agente: 'unidps-backend' },
  { id: 'banco', titulo: 'Banco de Dados', nome: 'Donatello', cor: '#7b4fc9', agente: 'unidps-banco' },
  { id: 'devops', titulo: 'DevOps', nome: 'Rafael', cor: '#d63a3a', agente: 'unidps-devops' },
  { id: 'qa', titulo: 'QA', nome: 'Qualidade', cor: '#3f9b3a', agente: 'unidps-qa' },
  { id: 'seguranca', titulo: 'Segurança', nome: 'Sentinela', cor: '#2b2f36', agente: 'unidps-seguranca' },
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

type Ponto = [number, number]
/** Onde está cada robô na ilustração original (1024 px): topo da cabeça (balão) e pés (brilho e rótulo). */
type Robo = { agente: string; cabeca: Ponto; pes: Ponto; papel?: 'revisor' | 'testador' }

const ROBOS: Record<Area, Robo[]> = {
  lider: [{ agente: 'unidps', cabeca: [585, 190], pes: [450, 720] }],
  frontend: [
    { agente: 'unidps-frontend', cabeca: [640, 300], pes: [540, 780] },
    { agente: 'unidps-frontend-revisor', cabeca: [335, 615], pes: [330, 826], papel: 'revisor' },
    { agente: 'unidps-frontend-testador', cabeca: [810, 590], pes: [815, 800], papel: 'testador' },
  ],
  backend: [
    { agente: 'unidps-backend', cabeca: [315, 335], pes: [330, 770] },
    { agente: 'unidps-backend-revisor', cabeca: [610, 555], pes: [620, 880], papel: 'revisor' },
    { agente: 'unidps-backend-testador', cabeca: [845, 530], pes: [840, 830], papel: 'testador' },
  ],
  banco: [
    { agente: 'unidps-banco', cabeca: [520, 255], pes: [440, 765] },
    { agente: 'unidps-banco-revisor', cabeca: [175, 505], pes: [195, 788], papel: 'revisor' },
    { agente: 'unidps-banco-testador', cabeca: [855, 525], pes: [850, 800], papel: 'testador' },
  ],
  devops: [
    { agente: 'unidps-devops', cabeca: [600, 285], pes: [530, 850] },
    { agente: 'unidps-devops-revisor', cabeca: [220, 570], pes: [230, 828], papel: 'revisor' },
    { agente: 'unidps-devops-testador', cabeca: [850, 585], pes: [862, 804], papel: 'testador' },
  ],
  qa: [
    { agente: 'unidps-qa', cabeca: [610, 262], pes: [450, 805] },
    { agente: 'unidps-qa-revisor', cabeca: [150, 495], pes: [150, 742], papel: 'revisor' },
    { agente: 'unidps-qa-testador', cabeca: [870, 500], pes: [875, 738], papel: 'testador' },
  ],
  seguranca: [
    { agente: 'unidps-seguranca', cabeca: [610, 240], pes: [520, 822] },
    { agente: 'unidps-seguranca-revisor', cabeca: [250, 565], pes: [250, 770], papel: 'revisor' },
    { agente: 'unidps-seguranca-testador', cabeca: [810, 530], pes: [815, 778], papel: 'testador' },
  ],
}

// Posição de cada quadro no desenho e a largura da ilustração dentro dele.
const QUADROS: Record<Area, { x: number; y: number; w: number; h: number; imgW: number }> = {
  lider: { x: 230, y: 38, w: 300, h: 280, imgW: 196 },
  frontend: { x: 21, y: 370, w: 350, h: 336, imgW: 330 },
  backend: { x: 389, y: 370, w: 350, h: 336, imgW: 330 },
  banco: { x: 21, y: 754, w: 350, h: 316, imgW: 330 },
  devops: { x: 389, y: 754, w: 350, h: 316, imgW: 330 },
  qa: { x: 21, y: 1118, w: 350, h: 316, imgW: 330 },
  seguranca: { x: 389, y: 1118, w: 350, h: 316, imgW: 330 },
}

function balao(x: number, y: number, cor: string): string {
  return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><g><animateTransform attributeName="transform" type="translate" values="0 0;0 -3;0 0" dur="1.2s" repeatCount="indefinite"/>
    <rect x="-17" y="-24" width="34" height="19" rx="9.5" fill="#fff" stroke="${TINTA}" stroke-width="1.8"/><path d="M-5 -5.5 l-3 7 l9 -7" fill="#fff" stroke="${TINTA}" stroke-width="1.8" stroke-linejoin="round"/>
    ${[0, 1, 2].map(i => `<circle cx="${-8 + i * 8}" cy="-14.5" r="2.4" fill="${cor}"><animate attributeName="opacity" values="0.2;1;0.2" dur="1s" begin="${(i * 0.25).toFixed(2)}s" repeatCount="indefinite"/></circle>`).join('')}</g></g>`
}

function quadro(id: Area, equipe: Equipe): string {
  const a = AREAS.find(x => x.id === id)!
  const q = QUADROS[id]
  const arte = ARTE[id]
  const imgH = (q.imgW * arte.h) / arte.w
  const ix = (q.w - q.imgW) / 2
  const iy = q.h - imgH - 6
  // Da imagem original (1024 px) pro quadro.
  const f = arte.k * (q.imgW / arte.w)
  const pt = ([px, py]: Ponto): Ponto => [ix + (px - arte.ox) * f, iy + (py - arte.oy) * f]

  const roda = (n: string) => (equipe.porAgente[n]?.rodando ?? 0) > 0
  const membros = Object.entries(equipe.porAgente).filter(([n]) => (id === 'lider' ? n === a.agente : n === a.agente || n.startsWith(`${a.agente}-`)))
  const ativo = membros.some(([, v]) => v.rodando > 0)
  const vezes = membros.reduce((s, [, v]) => s + v.vezes, 0)

  // Trabalhando: halo borrado que pulsa + uma luz que corre pela borda.
  const per = 2 * (q.w + q.h)
  const brilhoQuadro = ativo
    ? `<rect x="-4" y="-4" width="${q.w + 8}" height="${q.h + 8}" rx="15" fill="none" stroke="${a.cor}" stroke-width="16" filter="url(#luz)"><animate attributeName="opacity" values="0.35;1;0.35" dur="1.2s" repeatCount="indefinite"/></rect>`
    : ''
  const luzCorrendo = ativo
    ? `<rect x="0" y="0" width="${q.w}" height="${q.h}" rx="12" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-dasharray="90 ${per - 90}" opacity="0.9"><animate attributeName="stroke-dashoffset" values="0;-${per}" dur="2.4s" repeatCount="indefinite"/></rect><rect x="0" y="0" width="${q.w}" height="${q.h}" rx="12" fill="none" stroke="${a.cor}" stroke-width="5"><animate attributeName="stroke-width" values="4;7;4" dur="1.2s" repeatCount="indefinite"/></rect>`
    : ''
  const vivo = ROBOS[id].map(r => {
    const [hx, hy] = pt(r.cabeca)
    const [fx, fy] = pt(r.pes)
    const on = roda(r.agente)
    const chao = on
      ? `<ellipse cx="${fx.toFixed(1)}" cy="${fy.toFixed(1)}" rx="${r.papel ? 22 : 34}" ry="${r.papel ? 6 : 9}" fill="${a.cor}" opacity="0.35"><animate attributeName="opacity" values="0.15;0.5;0.15" dur="1.2s" repeatCount="indefinite"/></ellipse>`
      : ''
    const rotulo = r.papel
      ? `<g transform="translate(${fx.toFixed(1)} ${(fy + 13).toFixed(1)})"><rect x="-23" y="-8" width="46" height="15" rx="7.5" fill="${on ? a.cor : '#ffffff'}" stroke="${on ? a.cor : '#c9cfd6'}" stroke-width="1" opacity="${on ? 1 : 0.9}"/><text y="3.4" text-anchor="middle" font-size="9.5" font-weight="${on ? 700 : 500}" font-family="Segoe UI, sans-serif" fill="${on ? '#fff' : '#5b6573'}">${r.papel}</text></g>`
      : ''
    return { atras: chao, frente: `${rotulo}${on ? balao(hx, hy, a.cor) : ''}` }
  })
  // Todos se mexem: balanço leve parado, mais rápido e maior trabalhando. Cada quadro
  // começa numa fase diferente pra não andarem juntos.
  const fase = (AREAS.findIndex(x => x.id === id) * 0.37).toFixed(2)
  const cx = (ix + q.imgW / 2).toFixed(1)
  const cy = (iy + imgH).toFixed(1)
  const sobe = ativo ? -7 : -3.5
  const gira = ativo ? 2.5 : 1.2
  const dur = ativo ? 0.9 : 3.2
  const respira = `<animateTransform attributeName="transform" type="translate" values="0 0;0 ${sobe};0 0" dur="${dur}s" begin="-${fase}s" repeatCount="indefinite"/><animateTransform attributeName="transform" type="rotate" values="-${gira} ${cx} ${cy};${gira} ${cx} ${cy};-${gira} ${cx} ${cy}" dur="${(dur * 2).toFixed(1)}s" begin="-${fase}s" repeatCount="indefinite" additive="sum"/>`

  const lw = a.nome ? 154 : 112
  const titulo = a.nome
    ? `<text x="${q.w / 2}" y="-7" text-anchor="middle" font-size="12.5" font-family="Segoe UI, sans-serif" fill="${TINTA}">${a.titulo}</text><text x="${q.w / 2}" y="9" text-anchor="middle" font-size="13" font-family="Segoe UI, sans-serif" font-weight="700" fill="${a.cor}">${a.nome}</text>`
    : `<text x="${q.w / 2}" y="6" text-anchor="middle" font-size="19" font-family="Segoe UI, sans-serif" font-weight="700" fill="${TINTA}">${a.titulo}</text>`
  const estado = ativo
    ? `<text x="${q.w - 12}" y="34" text-anchor="end" font-size="10.5" font-weight="700" font-family="Segoe UI, sans-serif" fill="${a.cor}">● trabalhando<animate attributeName="opacity" values="1;0.4;1" dur="1s" repeatCount="indefinite"/></text>`
    : `<text x="${q.w - 12}" y="34" text-anchor="end" font-size="10" font-family="Segoe UI, sans-serif" fill="#8a929c">○ esperando${vezes ? ` · ${vezes}×` : ''}</text>`

  return `<g transform="translate(${q.x} ${q.y})">${brilhoQuadro}
  <rect x="0" y="0" width="${q.w}" height="${q.h}" rx="12" fill="${arte.fundo}" stroke="${ativo ? a.cor : TINTA}" stroke-width="3.5"/>${luzCorrendo}
  ${vivo.map(v => v.atras).join('')}
  <g>${respira}<image href="${arte.data}" x="${ix}" y="${iy.toFixed(1)}" width="${q.imgW}" height="${imgH.toFixed(1)}" preserveAspectRatio="xMidYMid meet"/></g>
  ${vivo.map(v => v.frente).join('')}
  <rect x="${(q.w - lw) / 2}" y="-24" width="${lw}" height="${a.nome ? 40 : 38}" rx="3" fill="#fff" stroke="${TINTA}" stroke-width="3.2"/>${titulo}
  ${estado}</g>`
}

/**
 * Faixas do desenho: o painel recusa um Svg com mais de 131072 caracteres e cada
 * ilustração embutida tem uns 40-60 mil. Então a aba sai em 4 Svgs empilhados, um
 * por andar do organograma, cada um com o recorte (viewBox) do seu andar.
 */
const FAIXAS: { y0: number; y1: number; areas: Area[] }[] = [
  { y0: 0, y1: 342, areas: ['lider'] },
  { y0: 342, y1: 720, areas: ['frontend', 'backend'] },
  { y0: 720, y1: 1085, areas: ['banco', 'devops'] },
  { y0: 1085, y1: AH, areas: ['qa', 'seguranca'] },
]

/** Limite do painel para o texto de um Svg. */
export const LIMITE_SVG = 131072

export function agentesSvg(equipe: Equipe): { partes: { source: string; height: number }[]; height: number; alt: string } {
  const c = (id: Area) => QUADROS[id].x + QUADROS[id].w / 2
  const fimLider = QUADROS.lider.y + QUADROS.lider.h
  const fimLinha1 = QUADROS.frontend.y + QUADROS.frontend.h
  const fimLinha2 = QUADROS.banco.y + QUADROS.banco.h
  const barra = fimLider + 22
  const linhas = `<path d="M${c('lider')} ${fimLider} V${barra} M${c('frontend')} ${barra} H${c('backend')} M${c('frontend')} ${barra} V${QUADROS.frontend.y} M${c('backend')} ${barra} V${QUADROS.backend.y} M${c('banco')} ${fimLinha1} V${QUADROS.banco.y} M${c('devops')} ${fimLinha1} V${QUADROS.devops.y} M${c('qa')} ${fimLinha2} V${QUADROS.qa.y} M${c('seguranca')} ${fimLinha2} V${QUADROS.seguranca.y}" stroke="${TINTA}" stroke-width="4" fill="none"/>`
  const partes = FAIXAS.map(f => {
    const h = f.y1 - f.y0
    const source = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 ${f.y0} ${AW} ${h}">
  <defs><filter id="luz" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="7"/></filter><pattern id="grade" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 0H0V24" fill="none" stroke="#c9d2dc" stroke-width="0.8"/></pattern></defs>
  <rect y="${f.y0}" width="${AW}" height="${h}" fill="#dfe5ec"/><rect y="${f.y0}" width="${AW}" height="${h}" fill="url(#grade)"/>
  ${linhas}
  ${f.areas.map(id => quadro(id, equipe)).join('\n  ')}
</svg>`
    return { source, height: h }
  })
  const rodando = Object.entries(equipe.porAgente).filter(([, v]) => v.rodando > 0).map(([n]) => n)
  return {
    partes,
    height: AH,
    alt: `Equipe unidps: líder, Michelangelo (front-end), Leonardo (back-end), Donatello (banco de dados), Rafael (DevOps), QA e Segurança, cada um com revisor e testador. ${rodando.length ? `Trabalhando agora: ${rodando.join(', ')}.` : 'Ninguém trabalhando agora.'}`,
  }
}
