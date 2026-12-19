// Aba Agentes: a equipe unidps desenhada como o organograma do dono (18/12/2026),
// no estilo dele: bonequinhos com faixa de tartaruga ninja, cada um fazendo o
// trabalho da sua área, e os dois ajudantes (revisor e testador) se mexendo atrás.
// Quem está rodando agora (pela ferramenta Agent) acende e ganha balão de fala.

import type { Equipe } from '../types'

export const AW = 760
export const AH = 690

const PELE = '#f6cfb0'
const CONTORNO = '#5b3b2b'
const TINTA = '#1d1d1f'

type Area = 'lider' | 'frontend' | 'backend' | 'banco' | 'devops'

export const AREAS: { id: Area; titulo: string; nome: string; cor: string; agente: string }[] = [
  { id: 'lider', titulo: 'Líder', nome: '', cor: '#d9a323', agente: 'unidps' },
  { id: 'frontend', titulo: 'Front End', nome: 'Michelangelo', cor: '#f28c28', agente: 'unidps-frontend' },
  { id: 'backend', titulo: 'Back End', nome: 'Leonardo', cor: '#2f6fd6', agente: 'unidps-backend' },
  { id: 'banco', titulo: 'Banco de Dados', nome: 'Donatello', cor: '#7b4fc9', agente: 'unidps-banco' },
  { id: 'devops', titulo: 'DevOps', nome: 'Rafael', cor: '#d63a3a', agente: 'unidps-devops' },
]

/** Os agentes da equipe que este painel conhece (o curador não aparece no desenho). */
export function ehDaEquipe(tipo: string): boolean {
  return tipo === 'unidps' || tipo.startsWith('unidps-')
}

type Boneco = {
  s?: number
  faixa?: string
  coroa?: boolean
  capacete?: boolean
  sentado?: boolean
  espelho?: boolean
  /** Ângulos do braço direito, em graus (negativo = pra cima), e o tempo da volta. */
  braco?: string
  bracoDur?: number
  /** O que vai na mão (desenhado na ponta do braço, coordenadas do braço). */
  ferramenta?: string
  /** Deslocamento de corpo inteiro (caminhar): valores do translate e duração. */
  anda?: string
  andaDur?: number
  ativo?: boolean
  atraso?: number
}

function boneco(x: number, y: number, b: Boneco): string {
  const s = b.s ?? 1
  const at = (b.atraso ?? 0).toFixed(2)
  const pisca = `<animate attributeName="ry" values="2.6;2.6;0.3;2.6" keyTimes="0;0.9;0.95;1" dur="${(3.4 + (b.atraso ?? 0)).toFixed(1)}s" repeatCount="indefinite"/>`
  const olhos = b.faixa
    ? `<rect x="-16.5" y="-53" width="33" height="8" rx="3.5" fill="${b.faixa}" stroke="${CONTORNO}" stroke-width="1"/>
       <g transform="translate(14 -49)"><path d="M0 0 q 8 2 14 9 M0 0 q 9 -1 15 4" stroke="${b.faixa}" stroke-width="3.2" fill="none" stroke-linecap="round"><animateTransform attributeName="transform" type="rotate" values="-8;10;-8" dur="1.4s" begin="${at}s" repeatCount="indefinite"/></path></g>
       <ellipse cx="-6" cy="-49" rx="3.4" ry="2.6" fill="#fff">${pisca}</ellipse><ellipse cx="6" cy="-49" rx="3.4" ry="2.6" fill="#fff">${pisca}</ellipse>
       <circle cx="-5.4" cy="-49" r="1.4" fill="${TINTA}"/><circle cx="6.6" cy="-49" r="1.4" fill="${TINTA}"/>`
    : `<ellipse cx="-5.5" cy="-49" rx="1.8" ry="2.4" fill="${TINTA}">${pisca.replace(/2\.6/g, '2.4')}</ellipse><ellipse cx="5.5" cy="-49" rx="1.8" ry="2.4" fill="${TINTA}">${pisca.replace(/2\.6/g, '2.4')}</ellipse>`
  const coroa = b.coroa
    ? `<g transform="translate(0 -61)"><path d="M-14 0 L-14 -14 L-7 -6 L0 -18 L7 -6 L14 -14 L14 0 Z" fill="#f4c430" stroke="#9a6b00" stroke-width="1.4" stroke-linejoin="round"/>
       <circle cx="0" cy="-5" r="2.6" fill="#d63a3a"/><circle cx="-8" cy="-4" r="1.8" fill="#2f6fd6"/><circle cx="8" cy="-4" r="1.8" fill="#2fa46b"/>
       <path d="M-20 -18 l2 -5 l2 5 l5 2 l-5 2 l-2 5 l-2 -5 l-5 -2 z" fill="#ffe27a"><animate attributeName="opacity" values="0;1;0" dur="1.8s" repeatCount="indefinite"/></path>
       <path d="M20 -10 l1.5 -4 l1.5 4 l4 1.5 l-4 1.5 l-1.5 4 l-1.5 -4 l-4 -1.5 z" fill="#ffe27a"><animate attributeName="opacity" values="0;1;0" dur="1.8s" begin="0.9s" repeatCount="indefinite"/></path></g>`
    : ''
  const capacete = b.capacete
    ? `<path d="M-17 -56 Q-16 -74 0 -74 Q16 -74 17 -56 Z" fill="#f2c230" stroke="${CONTORNO}" stroke-width="1.3"/><rect x="-20" y="-57.5" width="40" height="4" rx="2" fill="#e0aa10" stroke="${CONTORNO}" stroke-width="1"/>`
    : ''
  const pernas = b.sentado
    ? `<rect x="-9" y="-12" width="18" height="6" rx="3" fill="${PELE}" stroke="${CONTORNO}" stroke-width="1.3"/><rect x="5" y="-12" width="6" height="12" rx="3" fill="${PELE}" stroke="${CONTORNO}" stroke-width="1.3"/>`
    : `<rect x="-8" y="-12" width="6" height="12" rx="3" fill="${PELE}" stroke="${CONTORNO}" stroke-width="1.3"/><rect x="2" y="-12" width="6" height="12" rx="3" fill="${PELE}" stroke="${CONTORNO}" stroke-width="1.3"/>`
  const braco = `<g transform="translate(9 -31)"><g>${b.braco ? `<animateTransform attributeName="transform" type="rotate" values="${b.braco}" dur="${(b.bracoDur ?? 1.2).toFixed(2)}s" begin="${at}s" repeatCount="indefinite"/>` : ''}
    <line x1="0" y1="0" x2="13" y2="-6" stroke="${CONTORNO}" stroke-width="7" stroke-linecap="round"/><line x1="0" y1="0" x2="13" y2="-6" stroke="${PELE}" stroke-width="4.6" stroke-linecap="round"/>${b.ferramenta ?? ''}</g></g>`
  const balao = b.ativo
    ? `<g transform="translate(${b.espelho ? -20 : 20} -78)"><rect x="-13" y="-10" width="26" height="15" rx="7" fill="#fff" stroke="${TINTA}" stroke-width="1.5"/><path d="M-4 5 l-3 6 l8 -6" fill="#fff" stroke="${TINTA}" stroke-width="1.5" stroke-linejoin="round"/>
       ${[0, 1, 2].map(i => `<circle cx="${-6 + i * 6}" cy="-2.5" r="1.8" fill="${TINTA}"><animate attributeName="opacity" values="0.2;1;0.2" dur="1s" begin="${(i * 0.25).toFixed(2)}s" repeatCount="indefinite"/></circle>`).join('')}</g>`
    : ''
  const corpo = `
    ${pernas}
    <ellipse cx="0" cy="-23" rx="11.5" ry="13.5" fill="${PELE}" stroke="${CONTORNO}" stroke-width="1.5"/>
    <ellipse cx="-11" cy="-24" rx="3.2" ry="7" fill="${PELE}" stroke="${CONTORNO}" stroke-width="1.2" transform="rotate(14 -11 -24)"/>
    <circle cx="0" cy="-47" r="16" fill="${PELE}" stroke="${CONTORNO}" stroke-width="1.5"/>
    ${olhos}
    <circle cx="-10" cy="-41.5" r="2.6" fill="#f29a9a" opacity="0.55"/><circle cx="10" cy="-41.5" r="2.6" fill="#f29a9a" opacity="0.55"/>
    <path d="M-5 -40 Q0 -35.5 5 -40" stroke="${CONTORNO}" stroke-width="1.5" fill="none" stroke-linecap="round"/>
    ${capacete}${coroa}${braco}`
  const balanco = `<animateTransform attributeName="transform" type="translate" values="0 0;0 ${b.ativo ? -3 : -1.2};0 0" dur="${b.ativo ? 0.6 : 2.2}s" begin="${at}s" repeatCount="indefinite"/>`
  const anda = b.anda ? `<animateTransform attributeName="transform" type="translate" values="${b.anda}" dur="${(b.andaDur ?? 4).toFixed(1)}s" begin="${at}s" repeatCount="indefinite"/>` : ''
  return `<g transform="translate(${x} ${y}) scale(${b.espelho ? -s : s} ${s})"><g>${anda}<ellipse cx="0" cy="1" rx="14" ry="3" fill="${TINTA}" opacity="0.12"/><g>${balanco}${corpo}</g>${b.espelho ? `<g transform="scale(-1 1)">${balao}</g>` : balao}</g></g>`
}

function rotulo(x: number, y: number, t: string, ativo: boolean, cor: string): string {
  return `<text x="${x}" y="${y}" text-anchor="middle" font-size="9.5" font-family="Segoe UI, sans-serif" font-weight="${ativo ? 700 : 400}" fill="${ativo ? cor : '#7a7a7a'}">${t}</text>`
}

// ── As cenas (coordenadas locais do quadro: 350 × 190, chão em y=176) ─────

function cenaFront(cor: string, at: (n: string) => boolean): string {
  const pinceladas = [
    ['M100 112 C112 90 128 98 150 80', '#e84a4a'],
    ['M100 104 C116 84 132 92 152 74', '#f2b134'],
    ['M100 96 C118 78 134 86 154 68', '#4bb36b'],
    ['M102 88 C120 72 136 80 156 62', '#3c7fe0'],
  ]
    .map(([d, c], i) => `<path d="${d}" stroke="${c}" stroke-width="6" fill="none" stroke-linecap="round" stroke-dasharray="90" stroke-dashoffset="90"><animate attributeName="stroke-dashoffset" values="90;0;0;90" keyTimes="0;0.35;0.9;1" dur="6s" begin="${(i * 0.7).toFixed(1)}s" repeatCount="indefinite"/></path>`)
    .join('')
  const pincel = `<line x1="13" y1="-6" x2="27" y2="-12" stroke="#8a5a2b" stroke-width="3" stroke-linecap="round"/><circle cx="28.5" cy="-12.6" r="3" fill="#e84a4a"><animate attributeName="fill" values="#e84a4a;#f2b134;#4bb36b;#3c7fe0;#e84a4a" dur="6s" repeatCount="indefinite"/></circle>`
  const paleta = `<ellipse cx="17" cy="-8" rx="9" ry="6" fill="#d9a066" stroke="${CONTORNO}" stroke-width="1"/><circle cx="14" cy="-10" r="1.8" fill="#e84a4a"/><circle cx="19" cy="-10" r="1.8" fill="#3c7fe0"/><circle cx="20" cy="-6" r="1.8" fill="#4bb36b"/>`
  const colher = `<line x1="13" y1="-6" x2="16" y2="12" stroke="#8a5a2b" stroke-width="2.6" stroke-linecap="round"/>`
  return `
  <line x1="127" y1="122" x2="106" y2="176" stroke="#8a5a2b" stroke-width="4" stroke-linecap="round"/><line x1="127" y1="122" x2="150" y2="176" stroke="#8a5a2b" stroke-width="4" stroke-linecap="round"/><line x1="127" y1="60" x2="127" y2="176" stroke="#8a5a2b" stroke-width="4" stroke-linecap="round"/>
  <rect x="92" y="56" width="72" height="62" rx="3" fill="#fff" stroke="${CONTORNO}" stroke-width="2"/>${pinceladas}
  <rect x="88" y="117" width="80" height="5" rx="2" fill="#8a5a2b"/>
  ${boneco(64, 176, { faixa: cor, braco: '-38;-8;-24;-38', bracoDur: 1.6, ferramenta: pincel, ativo: at('unidps-frontend') })}
  <g><rect x="232" y="156" width="20" height="20" rx="3" fill="#cfd8dc" stroke="${CONTORNO}" stroke-width="1.4"/><ellipse cx="242" cy="157" rx="10" ry="3" fill="#3c7fe0"/></g>
  ${boneco(222, 176, { s: 0.82, braco: '10;40;10', bracoDur: 1.1, ferramenta: colher, ativo: at('unidps-frontend-revisor'), atraso: 0.3 })}
  ${boneco(296, 176, { s: 0.82, braco: '-20;-5;-20', bracoDur: 2.2, ferramenta: paleta, ativo: at('unidps-frontend-testador'), atraso: 0.8 })}
  <rect x="276" y="164" width="14" height="12" rx="2" fill="#cfd8dc" stroke="${CONTORNO}" stroke-width="1.2"/><ellipse cx="283" cy="165" rx="7" ry="2.4" fill="#e84a4a"/>
  ${rotulo(222, 189, 'revisor', at('unidps-frontend-revisor'), cor)}${rotulo(296, 189, 'testador', at('unidps-frontend-testador'), cor)}`
}

function cenaBack(cor: string, at: (n: string) => boolean): string {
  const linhas = ['f(x) = Σ api', 'POST /renovar → 200', 'if pago { ✓ }', 'O(n log n)']
    .map((t, i) => `<text x="${170}" y="${74 + i * 15}" font-size="11" font-family="Consolas, monospace" fill="#eaf5ea" opacity="0">${t}<animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.12;0.85;1" dur="8s" begin="${(i * 1.4).toFixed(1)}s" repeatCount="indefinite"/></text>`)
    .join('')
  const giz = `<rect x="12" y="-9" width="7" height="3" rx="1" fill="#fff" transform="rotate(-25 15 -7)"/>`
  const lapis = `<line x1="13" y1="-6" x2="18" y2="4" stroke="#f2b134" stroke-width="2.4" stroke-linecap="round"/>`
  const carteira = (x: number) => `<rect x="${x - 4}" y="140" width="40" height="6" rx="2" fill="#a8743f" stroke="${CONTORNO}" stroke-width="1.2"/><line x1="${x + 2}" y1="146" x2="${x + 2}" y2="176" stroke="#a8743f" stroke-width="3"/><line x1="${x + 30}" y1="146" x2="${x + 30}" y2="176" stroke="#a8743f" stroke-width="3"/><rect x="${x + 6}" y="136" width="16" height="4" fill="#fff" stroke="#bbb" stroke-width="0.6"/>`
  const cadeira = (x: number) => `<rect x="${x - 26}" y="160" width="18" height="4" fill="#7b5a3a"/><line x1="${x - 24}" y1="164" x2="${x - 24}" y2="176" stroke="#7b5a3a" stroke-width="2.4"/><line x1="${x - 10}" y1="164" x2="${x - 10}" y2="176" stroke="#7b5a3a" stroke-width="2.4"/>`
  return `
  <rect x="160" y="52" width="140" height="80" rx="4" fill="#2f5e3c" stroke="#7a5230" stroke-width="5"/>${linhas}
  <rect x="176" y="132" width="110" height="5" rx="2" fill="#7a5230"/>
  ${cadeira(48)}${boneco(30, 166, { s: 0.78, sentado: true, braco: '25;45;25', bracoDur: 0.5, ferramenta: lapis, ativo: at('unidps-backend-revisor'), atraso: 0.2 })}${carteira(36)}
  ${cadeira(118)}${boneco(100, 166, { s: 0.78, sentado: true, braco: '30;48;30', bracoDur: 0.6, ferramenta: lapis, ativo: at('unidps-backend-testador'), atraso: 0.7 })}${carteira(106)}
  ${boneco(322, 176, { s: 1.04, faixa: cor, espelho: true, braco: '-55;-20;-40;-55', bracoDur: 1.4, ferramenta: giz, ativo: at('unidps-backend') })}
  ${rotulo(42, 189, 'revisor', at('unidps-backend-revisor'), cor)}${rotulo(112, 189, 'testador', at('unidps-backend-testador'), cor)}`
}

function cenaBanco(cor: string, at: (n: string) => boolean): string {
  const gaveta = (y: number, anima: boolean) =>
    `<g>${anima ? '<animateTransform attributeName="transform" type="translate" values="0 0;18 0;18 0;0 0" keyTimes="0;0.25;0.75;1" dur="4s" repeatCount="indefinite"/>' : ''}
     ${anima ? `<rect x="30" y="${y - 6}" width="44" height="8" fill="#f4e6b8" stroke="#b39a52" stroke-width="0.8"/><rect x="36" y="${y - 9}" width="30" height="6" fill="#fff" stroke="#bbb" stroke-width="0.6"/>` : ''}
     <rect x="24" y="${y}" width="56" height="26" rx="2" fill="#b7bec4" stroke="${CONTORNO}" stroke-width="1.4"/><rect x="44" y="${y + 10}" width="16" height="4" rx="2" fill="#6b7277"/></g>`
  const pilha = `<g transform="translate(10 -20)">${[0, 1, 2, 3].map(i => `<rect x="0" y="${-i * 4}" width="20" height="5" fill="${i % 2 ? '#fff' : '#f4e6b8'}" stroke="#a89880" stroke-width="0.7"/>`).join('')}</g>`
  const caixa = `<g transform="translate(8 -22)"><rect x="0" y="0" width="22" height="16" rx="1.5" fill="#d9a066" stroke="${CONTORNO}" stroke-width="1"/><rect x="3" y="-4" width="16" height="4" fill="#fff" stroke="#bbb" stroke-width="0.6"/></g>`
  return `
  <rect x="20" y="74" width="64" height="102" rx="3" fill="#9aa3aa" stroke="${CONTORNO}" stroke-width="1.6"/>
  ${gaveta(146, false)}${gaveta(114, true)}${gaveta(82, false)}
  ${boneco(120, 176, { faixa: cor, espelho: true, braco: '0;12;0', bracoDur: 4, ativo: at('unidps-banco') })}
  ${boneco(196, 176, { s: 0.8, braco: '-60;-55;-60', bracoDur: 0.8, ferramenta: pilha, anda: '0 0;46 0;46 0;0 0', andaDur: 5, ativo: at('unidps-banco-revisor'), atraso: 0.4 })}
  ${boneco(266, 176, { s: 0.8, braco: '-60;-55;-60', bracoDur: 0.8, ferramenta: caixa, anda: '0 0;-40 0;-40 0;0 0', andaDur: 5.6, ativo: at('unidps-banco-testador'), atraso: 1.1 })}
  ${rotulo(218, 189, 'revisor', at('unidps-banco-revisor'), cor)}${rotulo(286, 189, 'testador', at('unidps-banco-testador'), cor)}`
}

function cenaDevops(cor: string, at: (n: string) => boolean): string {
  const cont = (x: number, y: number, w: number, c: string) =>
    `<rect x="${x}" y="${y}" width="${w}" height="30" rx="1.5" fill="${c}" stroke="${CONTORNO}" stroke-width="1.3"/>${Array.from({ length: Math.floor(w / 7) - 1 }, (_, i) => `<line x1="${x + 6 + i * 7}" y1="${y + 4}" x2="${x + 6 + i * 7}" y2="${y + 26}" stroke="#000" stroke-opacity="0.15" stroke-width="1.6"/>`).join('')}`
  const caneta = `<line x1="13" y1="-6" x2="19" y2="3" stroke="#333" stroke-width="2.2" stroke-linecap="round"/>`
  const caixa = `<rect x="6" y="-24" width="18" height="15" rx="1.5" fill="#d9a066" stroke="${CONTORNO}" stroke-width="1"/><line x1="15" y1="-24" x2="15" y2="-9" stroke="#a8743f" stroke-width="1.4"/>`
  return `
  ${cont(256, 146, 44, '#2f6fd6')}${cont(302, 146, 44, '#2fa46b')}${cont(262, 114, 46, '#e0742f')}${cont(310, 114, 34, '#d63a3a')}${cont(272, 82, 50, '#3a9fb3')}
  <g><animateTransform attributeName="transform" type="translate" values="0 0;12 0;12 0;0 0" keyTimes="0;0.4;0.7;1" dur="5s" repeatCount="indefinite"/>${cont(198, 152, 34, '#8a63c9').replace(/height="30"/, 'height="24"')}
  ${boneco(186, 176, { s: 0.8, capacete: true, braco: '-5;0;-5', bracoDur: 1, ativo: at('unidps-devops-testador'), atraso: 0.6 })}</g>
  ${boneco(116, 176, { s: 0.8, capacete: true, braco: '-60;-55;-60', bracoDur: 0.8, ferramenta: caixa, anda: '0 0;22 0;22 0;0 0', andaDur: 4.4, ativo: at('unidps-devops-revisor'), atraso: 0.2 })}
  <rect x="70" y="128" width="22" height="30" rx="2" fill="#fff" stroke="${CONTORNO}" stroke-width="1.5" transform="rotate(-8 81 143)"/><rect x="76" y="125" width="10" height="5" rx="1" fill="#888" transform="rotate(-8 81 143)"/>
  ${[0, 1, 2].map(i => `<path d="M${73} ${137 + i * 7} l3 3 l5 -6" stroke="#2fa46b" stroke-width="1.6" fill="none" transform="rotate(-8 81 143)"><animate attributeName="opacity" values="0;1;1;0" keyTimes="0;0.2;0.9;1" dur="4.5s" begin="${(i * 1.1).toFixed(1)}s" repeatCount="indefinite"/></path>`).join('')}
  ${boneco(52, 176, { faixa: cor, braco: '-10;8;-4;-10', bracoDur: 0.9, ferramenta: caneta, ativo: at('unidps-devops') })}
  ${rotulo(126, 189, 'revisor', at('unidps-devops-revisor'), cor)}${rotulo(194, 189, 'testador', at('unidps-devops-testador'), cor)}`
}

function cenaLider(cor: string, at: (n: string) => boolean): string {
  return `
  <rect x="96" y="40" width="68" height="104" rx="10" fill="#e1b23a" stroke="#9a6b00" stroke-width="2"/>
  <rect x="104" y="50" width="52" height="86" rx="7" fill="#c0393b"/>
  ${[0, 1, 2].map(i => `<circle cx="${130}" cy="${66 + i * 22}" r="2" fill="#8e2628"/>`).join('')}
  <circle cx="130" cy="38" r="7" fill="#f4c430" stroke="#9a6b00" stroke-width="1.6"/>
  <rect x="88" y="132" width="84" height="16" rx="5" fill="#c0393b" stroke="#9a6b00" stroke-width="2"/>
  <rect x="84" y="112" width="12" height="36" rx="5" fill="#e1b23a" stroke="#9a6b00" stroke-width="1.6"/><rect x="164" y="112" width="12" height="36" rx="5" fill="#e1b23a" stroke="#9a6b00" stroke-width="1.6"/>
  <path d="M96 148 l-4 14 M164 148 l4 14" stroke="#9a6b00" stroke-width="4" stroke-linecap="round"/>
  ${boneco(130, 146, { s: 1.08, coroa: true, sentado: true, braco: '-50;-15;-50', bracoDur: 1.3, ativo: at('unidps') })}`
}

// ── Quadros ──────────────────────────────────────────────────────────────

function quadro(x: number, y: number, w: number, h: number, a: (typeof AREAS)[number], cena: string, equipe: Equipe): string {
  const membros = Object.entries(equipe.porAgente).filter(([n]) => n === a.agente || n.startsWith(`${a.agente}-`))
  const rodando = membros.filter(([, v]) => v.rodando > 0).length
  const vezes = membros.reduce((s, [, v]) => s + v.vezes, 0)
  const ativo = a.id === 'lider' ? (equipe.porAgente.unidps?.rodando ?? 0) > 0 : rodando > 0
  const brilho = ativo
    ? `<rect x="-4" y="-4" width="${w + 8}" height="${h + 8}" rx="14" fill="none" stroke="${a.cor}" stroke-width="10" opacity="0.25"><animate attributeName="opacity" values="0.1;0.4;0.1" dur="1.4s" repeatCount="indefinite"/></rect>`
    : ''
  const lw = a.nome ? 150 : 110
  const nomeTxt = a.nome
    ? `<text x="${w / 2}" y="-7" text-anchor="middle" font-size="12.5" font-family="Segoe UI, sans-serif" fill="${TINTA}">${a.titulo}</text><text x="${w / 2}" y="9" text-anchor="middle" font-size="12.5" font-family="Segoe UI, sans-serif" font-weight="700" fill="${a.cor}">${a.nome}</text>`
    : `<text x="${w / 2}" y="6" text-anchor="middle" font-size="19" font-family="Segoe UI, sans-serif" font-weight="700" fill="${TINTA}">${a.titulo}</text>`
  const estado = ativo
    ? `<text x="${w - 12}" y="34" text-anchor="end" font-size="10.5" font-weight="700" font-family="Segoe UI, sans-serif" fill="${a.cor}">● trabalhando<animate attributeName="opacity" values="1;0.4;1" dur="1s" repeatCount="indefinite"/></text>`
    : `<text x="${w - 12}" y="34" text-anchor="end" font-size="10" font-family="Segoe UI, sans-serif" fill="#9a9a9a">○ esperando${vezes ? ` · ${vezes}×` : ''}</text>`
  return `<g transform="translate(${x} ${y})">${brilho}
  <rect x="0" y="0" width="${w}" height="${h}" rx="10" fill="#fffdf8" stroke="${ativo ? a.cor : TINTA}" stroke-width="3.5"/>
  <g transform="translate(${(w - 350) / 2} -8)">${cena}</g>
  <rect x="${(w - lw) / 2}" y="-24" width="${lw}" height="${a.nome ? 40 : 38}" rx="3" fill="#fff" stroke="${TINTA}" stroke-width="3.2"/>${nomeTxt}
  ${a.id === 'lider' ? '' : estado}</g>`
}

export function agentesSvg(equipe: Equipe): { source: string; height: number; alt: string } {
  const at = (n: string) => (equipe.porAgente[n]?.rodando ?? 0) > 0
  const area = (id: Area) => AREAS.find(a => a.id === id)!
  const linhas = `
  <path d="M380 196 V214 M196 214 H564 M196 214 V246 M564 214 V246 M196 436 V490 M564 436 V490" stroke="${TINTA}" stroke-width="4" fill="none"/>`
  const source = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${AW} ${AH}">
  <rect width="${AW}" height="${AH}" fill="#f4efe6"/>
  ${linhas}
  ${quadro(250, 38, 260, 158, area('lider'), cenaLider(area('lider').cor, at), equipe)}
  ${quadro(21, 246, 350, 190, area('frontend'), cenaFront(area('frontend').cor, at), equipe)}
  ${quadro(389, 246, 350, 190, area('backend'), cenaBack(area('backend').cor, at), equipe)}
  ${quadro(21, 490, 350, 190, area('banco'), cenaBanco(area('banco').cor, at), equipe)}
  ${quadro(389, 490, 350, 190, area('devops'), cenaDevops(area('devops').cor, at), equipe)}
</svg>`
  const rodando = Object.entries(equipe.porAgente).filter(([, v]) => v.rodando > 0).map(([n]) => n)
  return {
    source,
    height: AH,
    alt: `Equipe unidps: líder, Michelangelo (front-end), Leonardo (back-end), Donatello (banco de dados) e Rafael (DevOps), cada um com revisor e testador. ${rodando.length ? `Trabalhando agora: ${rodando.join(', ')}.` : 'Ninguém trabalhando agora.'}`,
  }
}
