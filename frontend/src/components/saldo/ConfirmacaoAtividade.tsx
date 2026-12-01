import { useEffect, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Drawer from '@mui/material/Drawer';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { X } from 'lucide-react';
import Erro from '../Erro';
import BotaoCta from '../ui/BotaoCta';
import RotuloSecao from '../ui/RotuloSecao';
import { api, mensagemDoErro } from '../../lib/api';
import { milhar } from '../../lib/format';
import type { AtividadeEntrada, AtividadeLida, InterpretacaoAtividade, MetodoCalculo } from '../../lib/types';
import Interruptor from '../ui/Interruptor';
import { textoDoMetodo } from './detalheAtividade';
import {
  TIPOS_ATIVIDADE,
  errosVisiveis,
  linhaVazia,
  aplicarRascunho,
  montarConfirmacao,
  montarPrevia,
  nomeDoTipo,
  paraEntrada,
  rascunhoDe,
  type Rascunho,
  type CampoNumerico,
} from './atividadeForm';

interface Props {
  interpretacao: InterpretacaoAtividade;
  aoConfirmar: (atividades: AtividadeEntrada[]) => Promise<void>;
  aoDescartar: () => void;
}

const ATRASO_PREVIA_MS = 400;

interface Linha extends AtividadeLida {
  chave: number;
  kcal: number | null;
  metodo: MetodoCalculo | null;
  /** Estado da linha (sem o nome) para o qual `kcal` foi calculada; se a linha mudou, a kcal não vale. */
  calculadaPara: string | null;
  /** A IA leu kcal do aparelho: o campo fica visível mesmo se a pessoa apagar o número. */
  comAparelho: boolean;
  texto: Rascunho;
  /** Campos que já perderam o foco: só neles o erro aparece. */
  tocados: CampoNumerico[];
}

/** Chave da linha para a kcal: o nome não entra no cálculo. NaN (texto ilegível) vira texto para não sumir no JSON. */
const chaveDa = (lida: AtividadeLida) => JSON.stringify({ ...lida, nome: '' }, (_k, v: unknown) => (typeof v === 'number' && Number.isNaN(v) ? 'NaN' : v));

const ORIGEM = { foto: 'print', audio: 'áudio', texto: 'texto' } as const;

const campo = {
  '& .MuiOutlinedInput-root': { borderRadius: '10px', bgcolor: 'neutro.cartao' },
  '& input': { fontVariantNumeric: 'tabular-nums' },
};

export default function ConfirmacaoAtividade({ interpretacao, aoConfirmar, aoDescartar }: Props) {
  const reduzir = useReducedMotion() ?? false;
  const proxima = useRef(0);
  const [linhas, setLinhas] = useState<Linha[]>(() =>
    interpretacao.atividades.map(({ kcal, metodo_calculo: metodo, ...lida }) => ({
      ...lida,
      chave: proxima.current++,
      kcal,
      metodo,
      calculadaPara: chaveDa(aplicarRascunho(lida, rascunhoDe(lida))),
      comAparelho: lida.kcal_aparelho !== null,
      texto: rascunhoDe(lida),
      tocados: [],
    })),
  );
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [tentou, setTentou] = useState(false);

  // Cada edição recalcula a prévia depois de 400 ms parado; só linhas com duração entram.
  const lidas = linhas.map(({ chave: _c, kcal: _k, metodo: _m, comAparelho: _a, calculadaPara: _p, tocados: _t, texto, ...lida }) => aplicarRascunho(lida, texto));
  const chaves = lidas.map(chaveDa);
  const primeira = useRef(true);
  useEffect(() => {
    if (primeira.current) {
      primeira.current = false;
      return;
    }
    const { indices, atividades } = montarPrevia(lidas);
    if (atividades.length === 0) return;
    let cancelado = false;
    const id = window.setTimeout(() => {
      api
        .previaAtividades(atividades)
        .then(({ atividades: kcals }) => {
          if (cancelado) return;
          setLinhas((atual) =>
            atual.map((l, i) => {
              const pos = indices.indexOf(i);
              if (pos === -1) return l;
              const kcal = kcals[pos]?.kcal ?? null;
              const metodo = kcals[pos]?.metodo_calculo ?? null;
              const calculadaPara = chaves[i];
              return kcal === l.kcal && metodo === l.metodo && calculadaPara === l.calculadaPara ? l : { ...l, kcal, metodo, calculadaPara };
            }),
          );
        })
        .catch((falha: unknown) => {
          if (!cancelado) setErro(mensagemDoErro(falha));
        });
    }, ATRASO_PREVIA_MS);
    return () => {
      cancelado = true;
      window.clearTimeout(id);
    };
    // Só reage a campos editáveis; `kcal` volta da própria prévia e não pode disparar outra.
  }, [JSON.stringify(lidas, (_k, v: unknown) => (typeof v === 'number' && Number.isNaN(v) ? 'NaN' : v))]);

  function editar(chave: number, campos: Partial<AtividadeLida>) {
    setLinhas((atual) => atual.map((l) => (l.chave === chave ? { ...l, ...campos } : l)));
  }

  function tocar(chave: number, campo: CampoNumerico) {
    setLinhas((atual) => atual.map((l) => (l.chave === chave && !l.tocados.includes(campo) ? { ...l, tocados: [...l.tocados, campo] } : l)));
  }

  function editarNumero(chave: number, campo: CampoNumerico, valor: string) {
    setLinhas((atual) => atual.map((l) => (l.chave === chave ? { ...l, texto: { ...l.texto, [campo]: valor } } : l)));
  }

  function trocarTipo(l: Linha, tipo: string) {
    // Troca o nome junto só se ele ainda era o do catálogo (não sobrescreve nome digitado).
    const nome = l.nome === nomeDoTipo(l.tipo) || l.nome === '' ? nomeDoTipo(tipo) : l.nome;
    editar(l.chave, { tipo, nome });
  }

  // Linha inválida ou editada depois do último cálculo (prévia pendente ou falha) mostra "—" e fica fora do total, haja erro visível ou não.
  const visiveis = linhas.map((l) => errosVisiveis(l.texto, l.tocados, tentou));
  const kcalDe = (i: number) => (paraEntrada(lidas[i]) === null || linhas[i].calculadaPara !== chaves[i] ? null : linhas[i].kcal);
  const total = linhas.reduce((soma, _l, i) => soma + (kcalDe(i) ?? 0), 0);

  async function confirmar() {
    const atividades = montarConfirmacao(lidas);
    if (atividades === null) {
      setTentou(true);
      return;
    }
    setSalvando(true);
    setErro(null);
    try {
      await aoConfirmar(atividades);
    } catch (falha: unknown) {
      setErro(mensagemDoErro(falha));
      setSalvando(false);
    }
  }

  return (
    <Drawer
      anchor="bottom"
      open
      onClose={aoDescartar}
      slotProps={{
        paper: {
          role: 'dialog',
          'aria-label': 'confirmar atividades',
          sx: (t) => ({
            maxWidth: 480,
            mx: 'auto',
            maxHeight: '92dvh',
            borderRadius: '26px 26px 0 0',
            bgcolor: 'background.default',
            backgroundImage: 'none',
            p: '22px',
            pb: 'calc(22px + env(safe-area-inset-bottom))',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
            ...t.applyStyles('dark', { borderRadius: '20px 20px 0 0', borderTop: '1px solid', borderColor: 'neutro.borda' }),
          }),
        },
      }}
    >
      {erro !== null && <Erro mensagem={erro} aoFechar={() => setErro(null)} />}

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
        <RotuloSecao>{`li do seu ${ORIGEM[interpretacao.tipo_entrada]}`}</RotuloSecao>
        <Typography component="h2" sx={{ m: 0, fontWeight: 700, fontSize: 26, lineHeight: 1.1, letterSpacing: '-.025em' }}>
          confere aí?
        </Typography>
        {interpretacao.descricao_bruta !== '' && (
          <Typography sx={{ fontSize: 13, lineHeight: 1.45, color: 'text.secondary' }}>“{interpretacao.descricao_bruta}”</Typography>
        )}
      </Box>

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: '12px', overflowY: 'auto', minHeight: 0 }}>
        <AnimatePresence initial={false}>
          {linhas.map((l, i) => {
            const erros = visiveis[i];
            const comErro = Object.keys(erros).length > 0;
            return (
              <Box
                key={l.chave}
                component={motion.div}
                layout={!reduzir}
                initial={reduzir ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduzir ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
                transition={{ duration: reduzir ? 0 : 0.2 }}
                sx={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                  p: '12px',
                  border: '1.4px solid',
                  borderColor: comErro ? 'error.main' : 'neutro.borda',
                  borderRadius: '14px',
                }}
              >
                <Box sx={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <TextField
                    select
                    size="small"
                    label="tipo"
                    value={l.tipo}
                    onChange={(e) => trocarTipo(l, e.target.value)}
                    slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
                    sx={{ ...campo, flex: 1 }}
                  >
                    {TIPOS_ATIVIDADE.map((t) => (
                      <option key={t.slug} value={t.slug}>
                        {t.nome}
                      </option>
                    ))}
                  </TextField>
                  <ButtonBase
                    aria-label="remover atividade"
                    onClick={() => setLinhas((atual) => atual.filter((x) => x.chave !== l.chave))}
                    sx={{ width: 36, height: 36, borderRadius: '10px', color: 'text.secondary', '&:hover': { color: 'error.main' } }}
                  >
                    <X size={18} aria-hidden="true" />
                  </ButtonBase>
                </Box>
                <TextField
                  size="small"
                  label="nome"
                  value={l.nome}
                  onChange={(e) => editar(l.chave, { nome: e.target.value })}
                  slotProps={{ inputLabel: { shrink: true }, htmlInput: { maxLength: 120 } }}
                  sx={campo}
                />
                <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '8px' }}>
                  <TextField
                    size="small"
                    label="duração (min)"
                    required
                    error={erros.duracao_min !== undefined}
                    helperText={erros.duracao_min}
                    value={l.texto.duracao_min}
                    onChange={(e) => editarNumero(l.chave, 'duracao_min', e.target.value)}
                    onBlur={() => tocar(l.chave, 'duracao_min')}
                    slotProps={{ inputLabel: { shrink: true }, htmlInput: { inputMode: 'numeric' } }}
                    sx={campo}
                  />
                  <TextField
                    size="small"
                    label="esforço (0–10)"
                    error={erros.esforco !== undefined}
                    helperText={erros.esforco}
                    value={l.texto.esforco}
                    onChange={(e) => editarNumero(l.chave, 'esforco', e.target.value)}
                    onBlur={() => tocar(l.chave, 'esforco')}
                    slotProps={{ inputLabel: { shrink: true }, htmlInput: { inputMode: 'numeric' } }}
                    sx={campo}
                  />
                  <TextField
                    size="small"
                    label="FC média (bpm)"
                    error={erros.fc_media !== undefined}
                    helperText={erros.fc_media}
                    value={l.texto.fc_media}
                    onChange={(e) => editarNumero(l.chave, 'fc_media', e.target.value)}
                    onBlur={() => tocar(l.chave, 'fc_media')}
                    slotProps={{ inputLabel: { shrink: true }, htmlInput: { inputMode: 'numeric' } }}
                    sx={campo}
                  />
                  <TextField
                    size="small"
                    label="distância (km)"
                    error={erros.distancia_km !== undefined}
                    helperText={erros.distancia_km}
                    value={l.texto.distancia_km}
                    onChange={(e) => editarNumero(l.chave, 'distancia_km', e.target.value)}
                    onBlur={() => tocar(l.chave, 'distancia_km')}
                    slotProps={{ inputLabel: { shrink: true }, htmlInput: { inputMode: 'decimal' } }}
                    sx={campo}
                  />
                </Box>
                {l.comAparelho && (
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <TextField
                      size="small"
                      label="kcal do aparelho"
                      error={erros.kcal_aparelho !== undefined}
                      helperText={erros.kcal_aparelho}
                      value={l.texto.kcal_aparelho}
                      onChange={(e) => editarNumero(l.chave, 'kcal_aparelho', e.target.value)}
                      onBlur={() => tocar(l.chave, 'kcal_aparelho')}
                      slotProps={{ inputLabel: { shrink: true }, htmlInput: { inputMode: 'decimal' } }}
                      sx={{ ...campo, flex: 1 }}
                    />
                    <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>ativas</Typography>
                    <Interruptor
                      ligado={l.kcal_aparelho_ativas === true}
                      aoMudar={(v) => editar(l.chave, { kcal_aparelho_ativas: v })}
                      rotulo="calorias do aparelho são só as ativas"
                    />
                  </Box>
                )}
                <Box sx={{ display: 'flex', alignItems: 'baseline', justifyContent: 'flex-end', gap: '5px' }}>
                  <Typography sx={{ fontWeight: 700, fontSize: 18, fontVariantNumeric: 'tabular-nums' }}>
                    {kcalDe(i) === null ? '—' : milhar(kcalDe(i) as number)}
                  </Typography>
                  <Typography sx={{ fontWeight: 500, fontSize: 11, color: 'text.secondary' }}>kcal</Typography>
                </Box>
                {l.metodo !== null && kcalDe(i) !== null && (
                  <Typography sx={{ fontSize: 12, color: 'text.secondary', textAlign: 'right' }}>
                    calculada {textoDoMetodo(l.metodo)}
                  </Typography>
                )}
              </Box>
            );
          })}
        </AnimatePresence>

        <ButtonBase
          onClick={() => setLinhas((atual) => [...atual, { ...linhaVazia(), chave: proxima.current++, kcal: null, metodo: null, calculadaPara: null, comAparelho: false, texto: rascunhoDe(linhaVazia()), tocados: [] }])}
          sx={{
            minHeight: 44,
            border: '1.4px dashed',
            borderColor: 'neutro.borda',
            borderRadius: '11px',
            fontFamily: 'inherit',
            fontWeight: 500,
            fontSize: 12.5,
            color: 'text.secondary',
            '&:hover': { borderColor: 'text.primary', color: 'text.primary' },
          }}
        >
          + adicionar atividade
        </ButtonBase>
      </Box>

      <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: '6px', pt: '12px', borderTop: '1.6px solid', borderColor: 'text.primary' }}>
        <Typography sx={{ fontWeight: 800, fontSize: 34, lineHeight: 0.9, letterSpacing: '-.035em', fontVariantNumeric: 'tabular-nums' }}>
          {milhar(total)}
        </Typography>
        <Typography sx={{ fontWeight: 600, fontSize: 13, color: 'text.secondary', pb: '3px' }}>kcal gastas</Typography>
      </Box>

      <Box sx={{ display: 'flex', gap: '9px' }}>
        <BotaoCta variante="perigo" disabled={salvando} onClick={aoDescartar} sx={{ flex: '0 0 38%' }}>
          descartar
        </BotaoCta>
        {/* Não desabilita por erro: o toque em 'confirmar' inválido revela os erros (montarConfirmacao bloqueia o envio). */}
        <BotaoCta disabled={salvando || linhas.length === 0} onClick={() => void confirmar()} sx={{ flex: 1 }}>
          {salvando ? 'salvando...' : 'confirmar'}
        </BotaoCta>
      </Box>
    </Drawer>
  );
}
