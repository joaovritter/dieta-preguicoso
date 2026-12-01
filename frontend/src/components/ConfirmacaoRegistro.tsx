import { useMemo, useState } from 'react';
import Box from '@mui/material/Box';
import Dialog from '@mui/material/Dialog';
import Drawer from '@mui/material/Drawer';
import Typography from '@mui/material/Typography';
import BlocoRefeicao from './confirmacao/BlocoRefeicao';
import {
  LIMITE_ALIMENTOS,
  adicionarAlimento,
  podeAdicionar,
  blocosDe,
  editarAlimento,
  paraConfirmacao,
  removerAlimento,
  trocarRefeicao,
} from './confirmacao/grupos';
import type { BlocoEdicao } from './confirmacao/grupos';
import DetalheAlimento from './detalhe/DetalheAlimento';
import Erro from './Erro';
import BotaoCta from './ui/BotaoCta';
import Interruptor from './ui/Interruptor';
import RotuloSecao from './ui/RotuloSecao';
import { milhar, somarAlimentos } from '../lib/format';
import { mensagemDoErro } from '../lib/api';
import { useRefeicoes } from '../lib/RefeicoesContext';
import { corDaRefeicao } from '../lib/visual';
import type { Alimento, EntradaConfirmacao, Interpretacao, TipoEntrada } from '../lib/types';

interface Props {
  interpretacao: Interpretacao;
  aoConfirmar: (entrada: EntradaConfirmacao, salvar: boolean) => Promise<void>;
  aoDescartar: () => void;
  /** Veio das refeições salvas: não houve leitura da IA e não faz sentido salvar de novo. */
  daSalva?: boolean;
}

const ALIMENTO_VAZIO: Alimento = {
  nome: '',
  quantidade_estimada: '',
  calorias: 0,
  carboidrato_g: 0,
  proteina_g: 0,
  gordura_g: 0,
};

const ORIGEM: Record<TipoEntrada, string> = { foto: 'foto', audio: 'áudio', texto: 'texto' };

export default function ConfirmacaoRegistro({ interpretacao, aoConfirmar, aoDescartar, daSalva = false }: Props) {
  const { refeicoes } = useRefeicoes();
  const [blocos, setBlocos] = useState<BlocoEdicao[]>(() => blocosDe(interpretacao));
  const [editando, setEditando] = useState<{ chave: string; indice: number | 'novo' } | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [guardar, setGuardar] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const rotuloSalvar = blocos.length > 1 ? 'salvar estas refeições' : 'salvar esta refeição';
  const totais = useMemo(() => somarAlimentos(blocos.flatMap((b) => b.alimentos)), [blocos]);
  const blocoEditado = editando === null ? undefined : blocos.find((b) => b.chave === editando.chave);
  const refeicaoEditada = refeicoes.find((r) => r.id === blocoEditado?.refeicao_id);
  const cor = corDaRefeicao(blocoEditado?.refeicao_id ?? '', refeicoes);

  async function confirmar() {
    setSalvando(true);
    setErro(null);
    try {
      await aoConfirmar(
        {
          tipo_entrada: interpretacao.tipo_entrada,
          descricao_bruta: interpretacao.descricao_bruta,
          midia_url: interpretacao.midia_url,
          grupos: paraConfirmacao(blocos),
        },
        guardar,
      );
    } catch (falha: unknown) {
      setErro(mensagemDoErro(falha));
      setSalvando(false);
    }
  }

  function salvarDetalhe(alimento: Alimento) {
    if (editando === null) return;
    const { chave, indice } = editando;
    setBlocos((atual) => (indice === 'novo' ? adicionarAlimento(atual, chave, alimento) : editarAlimento(atual, chave, indice, alimento)));
    setEditando(null);
  }

  function removerDetalhe() {
    if (editando !== null && typeof editando.indice === 'number') {
      const { chave, indice } = editando;
      setBlocos((atual) => {
        const restantes = removerAlimento(atual, chave, indice);
        // Sem nenhum bloco não haveria onde adicionar: mantém um vazio na refeição que saiu.
        const removido = atual.find((b) => b.chave === chave);
        return restantes.length > 0 || removido === undefined ? restantes : [{ ...removido, alimentos: [] }];
      });
    }
    setEditando(null);
  }

  const emEdicao =
    editando === null || blocoEditado === undefined
      ? undefined
      : editando.indice === 'novo'
        ? ALIMENTO_VAZIO
        : blocoEditado.alimentos[editando.indice];

  return (
    <>
      <Drawer
        anchor="bottom"
        open
        onClose={aoDescartar}
        slotProps={{
          paper: {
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
              gap: '18px',
              ...t.applyStyles('dark', { borderRadius: '20px 20px 0 0', borderTop: '1px solid', borderColor: 'neutro.borda' }),
            }),
          },
        }}
      >
        {erro !== null && <Erro mensagem={erro} aoFechar={() => setErro(null)} />}

        <Box sx={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
          <RotuloSecao>{daSalva ? 'das suas salvas' : `li da sua ${ORIGEM[interpretacao.tipo_entrada]}`}</RotuloSecao>
          <Typography component="h2" sx={{ m: 0, fontWeight: 700, fontSize: 26, lineHeight: 1.1, letterSpacing: '-.025em' }}>
            confere aí?
          </Typography>
          {!daSalva && interpretacao.descricao_bruta !== '' && (
            <Typography sx={{ fontSize: 13, lineHeight: 1.45, color: 'text.secondary' }}>
              “{interpretacao.descricao_bruta}”
            </Typography>
          )}
        </Box>

        {blocos.map((bloco, indice) => (
          <BlocoRefeicao
            key={bloco.chave}
            bloco={bloco}
            refeicoes={refeicoes}
            mostrarTotal={blocos.length > 1}
            indice={indice}
            totalBlocos={blocos.length}
            aoTrocarRefeicao={(id) => setBlocos((atual) => trocarRefeicao(atual, bloco.chave, id))}
            aoEditar={(indice) => setEditando({ chave: bloco.chave, indice })}
            aoAdicionar={() => setEditando({ chave: bloco.chave, indice: 'novo' })}
            podeAdicionar={podeAdicionar(blocos)}
          />
        ))}

        {!podeAdicionar(blocos) && (
          <Typography sx={{ fontSize: 11.5, color: 'text.secondary', textAlign: 'center' }}>
            limite de {LIMITE_ALIMENTOS} alimentos
          </Typography>
        )}

        <Box sx={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', pt: '14px', borderTop: '1.6px solid', borderColor: 'text.primary' }}>
          <Box sx={{ display: 'flex', alignItems: 'flex-end', gap: '6px' }}>
            <Typography sx={{ fontWeight: 800, fontSize: 40, lineHeight: 0.9, letterSpacing: '-.035em', fontVariantNumeric: 'tabular-nums' }}>
              {milhar(totais.calorias)}
            </Typography>
            <Typography sx={{ fontWeight: 600, fontSize: 13, color: 'text.secondary', pb: '4px' }}>kcal</Typography>
          </Box>
          <Typography sx={{ fontWeight: 500, fontSize: 11.5, lineHeight: 1.5, color: 'text.secondary', textAlign: 'right' }}>
            C {Math.round(totais.carboidrato_g)} · P {Math.round(totais.proteina_g)} · G {Math.round(totais.gordura_g)}
          </Typography>
        </Box>

        {!daSalva && (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <Typography sx={{ flex: 1, fontWeight: 500, fontSize: 14 }}>{rotuloSalvar}</Typography>
            <Interruptor rotulo={rotuloSalvar} ligado={guardar} aoMudar={setGuardar} disabled={salvando} />
          </Box>
        )}

        <Box sx={{ display: 'flex', gap: '9px' }}>
          <BotaoCta variante="perigo" disabled={salvando} onClick={aoDescartar} sx={{ flex: '0 0 38%' }}>
            descartar
          </BotaoCta>
          <BotaoCta disabled={!blocos.some((b) => b.alimentos.length > 0) || salvando} onClick={() => void confirmar()} sx={{ flex: 1 }}>
            {salvando ? 'salvando...' : 'confirmar'}
          </BotaoCta>
        </Box>
      </Drawer>

      <Dialog fullScreen open={emEdicao !== undefined} onClose={() => setEditando(null)} slotProps={{ paper: { sx: { bgcolor: 'background.default', backgroundImage: 'none' } } }}>
        {emEdicao !== undefined && (
          <DetalheAlimento
            key={`${editando?.chave}-${editando?.indice}`}
            alimento={emEdicao}
            refeicaoNome={refeicaoEditada?.nome.toLowerCase() ?? ''}
            cor={cor}
            salvando={false}
            comecarEditando={editando?.indice === 'novo'}
            aoVoltar={() => setEditando(null)}
            aoSalvar={salvarDetalhe}
            aoRemover={removerDetalhe}
          />
        )}
      </Dialog>
    </>
  );
}
