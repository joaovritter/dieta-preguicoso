import { useEffect, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { motion, useReducedMotion } from 'motion/react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth/useAuth';
import { api, foiCancelada, mensagemDoErro } from '../lib/api';
import { milhar } from '../lib/format';
import { useConfirmacao } from '../components/useConfirmacao';
import Erro from '../components/Erro';
import BotaoCta from '../components/ui/BotaoCta';
import Interruptor from '../components/ui/Interruptor';
import RotuloSecao from '../components/ui/RotuloSecao';
import { TIPOS_ATIVIDADE, errosDoRascunho, errosVisiveis, nomeDoTipo, type CampoNumerico } from '../components/saldo/atividadeForm';
import {
  camposAlterados,
  formDe,
  textoDaOrigem,
  textoDoMetodo,
  voltarParaSaldo,
  type FormAtividade,
} from '../components/saldo/detalheAtividade';
import type { Atividade, AtividadeEntrada, EntradaAtividade, MetodoCalculo } from '../lib/types';

const ATRASO_PREVIA_MS = 400;

const campo = {
  '& .MuiOutlinedInput-root': { borderRadius: '10px', bgcolor: 'neutro.cartao' },
  '& input': { fontVariantNumeric: 'tabular-nums' },
};

const NUMERICOS: Array<{ campo: CampoNumerico; rotulo: string; modo: 'numeric' | 'decimal'; obrigatorio?: boolean }> = [
  { campo: 'duracao_min', rotulo: 'duração (min)', modo: 'numeric', obrigatorio: true },
  { campo: 'esforco', rotulo: 'esforço (0–10)', modo: 'numeric' },
  { campo: 'fc_media', rotulo: 'FC média (bpm)', modo: 'numeric' },
  { campo: 'distancia_km', rotulo: 'distância (km)', modo: 'decimal' },
];

/**
 * `key={id}` monta uma tela nova a cada atividade: o estado começa limpo e a resposta atrasada
 * de um salvar da atividade anterior cai num componente já desmontado, sem tocar na tela atual.
 */
export default function DetalheAtividadePage() {
  const { id = '' } = useParams();
  return <DetalheAtividade key={id} id={id} />;
}

function DetalheAtividade({ id }: { id: string }) {
  const navigate = useNavigate();
  const reduzir = useReducedMotion() ?? false;
  const { perfil } = useAuth();
  const timezone = perfil?.timezone ?? 'UTC';
  const { confirmar, elemento: confirmacao } = useConfirmacao();

  const [atividade, setAtividade] = useState<Atividade | null>(null);
  const [entrada, setEntrada] = useState<EntradaAtividade | null>(null);
  const [form, setForm] = useState<FormAtividade | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  // Resultado da prévia junto da chave dos campos que a geraram; `previa` null = falhou.
  const [resultado, setResultado] = useState<{ chave: string; previa: { kcal: number; metodo_calculo: MetodoCalculo } | null } | null>(null);
  const [tocados, setTocados] = useState<CampoNumerico[]>([]);
  const [tentou, setTentou] = useState(false);
  const [nomeTocado, setNomeTocado] = useState(false);

  // Um controller por instância; criado no efeito para sobreviver ao monta/limpa/monta do StrictMode.
  const controlador = useRef<AbortController | null>(null);
  useEffect(() => {
    controlador.current = new AbortController();
    return () => controlador.current?.abort();
  }, []);

  useEffect(() => {
    let ativo = true;
    api
      .atividade(id)
      .then((r) => {
        if (!ativo) return;
        setAtividade(r.atividade);
        setEntrada(r.entrada);
        setForm(formDe(r.atividade));
      })
      .catch((falha: unknown) => {
        if (ativo) setErro(mensagemDoErro(falha));
      });
    return () => {
      ativo = false;
    };
  }, [id]);

  const voltarPara = atividade === null ? '/saldo' : voltarParaSaldo(atividade.realizada_em, timezone);
  const { campos, invalido } = atividade && form ? camposAlterados(atividade, form) : { campos: {}, invalido: true };
  const nadaASalvar = !invalido && Object.keys(campos).length === 0;
  const erros = form ? errosVisiveis(form.texto, tocados, tentou) : {};

  // Mudanças válidas recalculam a kcal no servidor (400 ms parado); falha só mantém o valor salvo.
  // Nome e distância não mudam a kcal: não pedem prévia. A chave inclui o id (prévia de outra atividade não vale).
  const { nome: _nome, distancia_km: _dist, ...camposPrevia } = campos;
  const chaveCampos = JSON.stringify(camposPrevia);
  const chaveResultado = `${id}|${chaveCampos}`;
  // Só erro em campo que entra na kcal bloqueia a prévia; distância e nome só bloqueiam o salvar.
  const errosNumericos = form ? Object.keys(errosDoRascunho(form.texto)).some((c) => c !== 'distancia_km') : false;
  const querPrevia = atividade !== null && !errosNumericos && Object.keys(camposPrevia).length > 0;
  useEffect(() => {
    if (!querPrevia) return;
    let cancelado = false;
    const timer = window.setTimeout(() => {
      api
        .previaAtividade(id, JSON.parse(chaveCampos) as Partial<AtividadeEntrada>)
        .then((r) => {
          if (!cancelado) setResultado({ chave: chaveResultado, previa: r });
        })
        .catch(() => {
          if (!cancelado) setResultado({ chave: chaveResultado, previa: null });
        });
    }, ATRASO_PREVIA_MS);
    return () => {
      cancelado = true;
      window.clearTimeout(timer);
    };
  }, [id, querPrevia, chaveCampos, chaveResultado]);

  async function salvar() {
    if (atividade === null || ocupado || nadaASalvar) return;
    if (invalido) {
      setTentou(true);
      setNomeTocado(true);
      return;
    }
    setOcupado(true);
    setErro(null);
    try {
      const nova = await api.atualizarAtividade(atividade.id, campos, controlador.current?.signal);
      setAtividade(nova);
      setForm(formDe(nova));
      setResultado(null);
      setTocados([]);
      setTentou(false);
      setNomeTocado(false);
    } catch (falha: unknown) {
      if (foiCancelada(falha, controlador.current?.signal)) return;
      setErro(mensagemDoErro(falha));
    }
    setOcupado(false);
  }

  async function apagar() {
    if (atividade === null) return;
    const ok = await confirmar({
      titulo: 'apagar atividade',
      texto: 'a atividade sai do saldo do dia. se era a única de um print ou áudio, o arquivo também é apagado.',
      rotulo: 'apagar',
    });
    if (!ok) return;
    setOcupado(true);
    try {
      await api.apagarAtividade(atividade.id, controlador.current?.signal);
      navigate(voltarPara, { replace: true });
    } catch (falha: unknown) {
      if (foiCancelada(falha, controlador.current?.signal)) return;
      setErro(mensagemDoErro(falha));
      setOcupado(false);
    }
  }

  function tocar(c: CampoNumerico) {
    setTocados((t) => (t.includes(c) ? t : [...t, c]));
  }

  function trocarTipo(tipo: string) {
    if (form === null) return;
    // Troca o nome junto só se ele ainda era o do catálogo (não sobrescreve nome digitado).
    const nome = form.nome === nomeDoTipo(form.tipo) || form.nome === '' ? nomeDoTipo(tipo) : form.nome;
    setForm({ ...form, tipo, nome });
  }

  // A prévia só vale para os campos atuais; enquanto não chega, o número fica esmaecido.
  const atual = querPrevia && resultado?.chave === chaveResultado ? resultado : null;
  const bloqueada = errosNumericos;
  const pendente = (querPrevia && atual === null) || bloqueada;
  const falhou = atual !== null && atual.previa === null;
  const kcalMostrada = atual?.previa?.kcal ?? atividade?.kcal;

  const quando =
    atividade === null
      ? ''
      : new Date(atividade.realizada_em).toLocaleString('pt-BR', {
          timeZone: timezone,
          day: '2-digit',
          month: 'long',
          hour: '2-digit',
          minute: '2-digit',
        });

  return (
    <>
      {erro !== null && (
        <Box sx={{ maxWidth: 480, mx: 'auto', px: '22px', pt: '14px' }}>
          <Erro mensagem={erro} aoFechar={() => setErro(null)} />
        </Box>
      )}
      {atividade === null || form === null ? (
        <Box sx={{ maxWidth: 480, mx: 'auto', p: '14px 22px' }}>
          {erro === null ? (
            <Typography sx={{ py: 6, textAlign: 'center', color: 'text.secondary' }}>carregando...</Typography>
          ) : (
            <ButtonBase onClick={() => navigate(voltarPara)} sx={{ minHeight: 32, fontFamily: 'inherit', fontWeight: 600, fontSize: 13, color: 'text.secondary' }}>
              ← voltar
            </ButtonBase>
          )}
        </Box>
      ) : (
        <Box
          component={motion.div}
          initial={reduzir ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduzir ? 0 : 0.2 }}
          sx={{ maxWidth: 480, mx: 'auto', minHeight: '100dvh', p: '14px 22px 26px', display: 'flex', flexDirection: 'column', gap: '24px', bgcolor: 'background.default' }}
        >
          <ButtonBase onClick={() => navigate(voltarPara)} sx={{ alignSelf: 'flex-start', minHeight: 32, fontFamily: 'inherit', fontWeight: 600, fontSize: 13, color: 'text.secondary' }}>
            ← voltar
          </ButtonBase>

          <Box sx={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <Typography component="h1" sx={{ m: 0, fontWeight: 800, fontSize: 32, lineHeight: 1.05, letterSpacing: '-.025em' }}>
              {atividade.nome}
            </Typography>
            <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>
              {quando}
              {entrada !== null && ` · ${textoDaOrigem(entrada.tipo_entrada)}`}
            </Typography>
          </Box>

          <Box sx={{ display: 'flex', flexDirection: 'column', gap: '8px', pb: '14px', borderBottom: '1.6px solid', borderColor: 'text.primary' }}>
            <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: '8px' }}>
              <Typography
                component={motion.p}
                animate={{ opacity: pendente ? 0.4 : 1 }}
                transition={{ duration: reduzir ? 0 : 0.15 }}
                sx={{ m: 0, fontWeight: 800, fontSize: 52, lineHeight: 0.9, letterSpacing: '-.035em', fontVariantNumeric: 'tabular-nums' }}
              >
                {milhar(kcalMostrada ?? atividade.kcal)}
              </Typography>
              <Typography sx={{ fontWeight: 600, fontSize: 14, color: 'text.secondary', pb: '6px' }}>kcal</Typography>
            </Box>
            <Typography sx={{ fontSize: 12.5, color: 'text.secondary' }}>
              {pendente
                ? bloqueada
                  ? 'corrija os campos para recalcular'
                  : 'recalculando…'
                : falhou
                  ? 'não deu para recalcular — o valor final aparece ao salvar'
                  : `calculada ${textoDoMetodo(atual?.previa?.metodo_calculo ?? atividade.metodo_calculo)}`}
            </Typography>
          </Box>

          <Box sx={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <RotuloSecao>dados</RotuloSecao>
            <TextField
              select
              size="small"
              label="tipo"
              value={form.tipo}
              onChange={(e) => trocarTipo(e.target.value)}
              slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
              sx={campo}
            >
              {TIPOS_ATIVIDADE.map((t) => (
                <option key={t.slug} value={t.slug}>
                  {t.nome}
                </option>
              ))}
            </TextField>
            <TextField
              size="small"
              label="nome"
              value={form.nome}
              error={form.nome.trim() === '' && (nomeTocado || tentou)}
              helperText={form.nome.trim() === '' && (nomeTocado || tentou) ? 'informe o nome' : undefined}
              onChange={(e) => setForm({ ...form, nome: e.target.value })}
              onBlur={() => setNomeTocado(true)}
              slotProps={{ inputLabel: { shrink: true }, htmlInput: { maxLength: 120 } }}
              sx={campo}
            />
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '8px' }}>
              {NUMERICOS.map((n) => (
                <TextField
                  key={n.campo}
                  size="small"
                  label={n.rotulo}
                  required={n.obrigatorio}
                  error={erros[n.campo] !== undefined}
                  helperText={erros[n.campo]}
                  value={form.texto[n.campo]}
                  onChange={(e) => setForm({ ...form, texto: { ...form.texto, [n.campo]: e.target.value } })}
                  onBlur={() => tocar(n.campo)}
                  slotProps={{ inputLabel: { shrink: true }, htmlInput: { inputMode: n.modo } }}
                  sx={campo}
                />
              ))}
            </Box>
            {atividade.kcal_aparelho !== null && (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <TextField
                  size="small"
                  label="kcal do aparelho"
                  error={erros.kcal_aparelho !== undefined}
                  helperText={erros.kcal_aparelho}
                  value={form.texto.kcal_aparelho}
                  onChange={(e) => setForm({ ...form, texto: { ...form.texto, kcal_aparelho: e.target.value } })}
                  onBlur={() => tocar('kcal_aparelho')}
                  slotProps={{ inputLabel: { shrink: true }, htmlInput: { inputMode: 'decimal' } }}
                  sx={campo}
                />
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                  <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>só calorias ativas</Typography>
                  <Interruptor ligado={form.ativas === true} aoMudar={(v) => setForm({ ...form, ativas: v })} rotulo="calorias do aparelho são só as ativas" />
                </Box>
              </Box>
            )}
          </Box>

          {entrada !== null && (entrada.midia_url !== null || entrada.descricao_bruta !== '') && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <RotuloSecao>o que você mandou</RotuloSecao>
              {entrada.tipo_entrada === 'foto' && entrada.midia_url !== null ? (
                <Box
                  component="img"
                  src={entrada.midia_url}
                  alt="print enviado"
                  loading="lazy"
                  sx={{ width: '100%', height: 'auto', maxHeight: 520, objectFit: 'contain', bgcolor: 'neutro.cartao', borderRadius: '14px', display: 'block' }}
                />
              ) : (
                <Typography sx={{ fontSize: 13, lineHeight: 1.45, color: 'text.secondary' }}>“{entrada.descricao_bruta}”</Typography>
              )}
            </Box>
          )}

          <Box sx={{ display: 'flex', gap: '9px', mt: 'auto' }}>
            <BotaoCta variante="perigo" disabled={ocupado} onClick={() => void apagar()} sx={{ flex: '0 0 38%' }}>
              apagar
            </BotaoCta>
            <BotaoCta disabled={ocupado || nadaASalvar} onClick={() => void salvar()} sx={{ flex: 1 }}>
              {ocupado ? 'salvando...' : 'salvar'}
            </BotaoCta>
          </Box>
        </Box>
      )}
      {confirmacao}
    </>
  );
}
