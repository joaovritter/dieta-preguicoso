import { useCallback, useRef, useState } from 'react';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Snackbar from '@mui/material/Snackbar';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Camera, Mic, Type } from 'lucide-react';
import { mensagemDoErro } from '../../lib/api';
import EntradaTexto from '../EntradaTexto';
import GravadorAudio from '../GravadorAudio';
import { OverlayCarregando } from '../Overlay';
import BotaoCta from '../ui/BotaoCta';
import ConfirmacaoAtividade from './ConfirmacaoAtividade';
import { useRegistroAtividade } from './useRegistroAtividade';

interface Props {
  /** Dia sendo visto (YYYY-MM-DD). */
  data: string;
  desabilitado: boolean;
  /** Recarrega o dia depois de gravar. */
  aoGravar: () => Promise<void>;
}

type Modal = 'texto' | 'audio' | null;

const opcao = {
  flex: 1,
  minHeight: 64,
  borderRadius: '13px',
  border: '1.4px solid',
  borderColor: 'neutro.borda',
  fontFamily: 'inherit',
  fontSize: 12,
  fontWeight: 600,
  color: 'text.primary',
  display: 'flex',
  flexDirection: 'column',
  gap: '4px',
  '&:hover': { borderColor: 'text.primary' },
} as const;

export default function RegistrarAtividade({ data, desabilitado, aoGravar }: Props) {
  const reduzir = useReducedMotion() ?? false;
  const [menu, setMenu] = useState(false);
  const [modal, setModal] = useState<Modal>(null);
  const [erro, setErro] = useState<string | null>(null);
  const seletor = useRef<HTMLInputElement>(null);

  const aoFalhar = useCallback((falha: unknown) => setErro(mensagemDoErro(falha)), []);
  const registro = useRegistroAtividade(data, aoGravar, aoFalhar);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      <BotaoCta
        variante="primario"
        disabled={desabilitado || registro.textoCarregando !== null}
        aria-haspopup="menu"
        aria-expanded={menu}
        onClick={() => setMenu((aberto) => !aberto)}
      >
        registrar atividade
      </BotaoCta>

      <AnimatePresence initial={false}>
        {menu && (
          <Box
            component={motion.div}
            role="menu"
            aria-label="registrar atividade por"
            initial={reduzir ? { opacity: 0 } : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduzir ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={{ duration: reduzir ? 0.1 : 0.18 }}
            sx={{ display: 'flex', gap: '8px' }}
          >
            <ButtonBase
              role="menuitem"
              sx={opcao}
              onClick={() => {
                setMenu(false);
                setModal('texto');
              }}
            >
              <Type size={20} aria-hidden="true" />
              texto
            </ButtonBase>
            <ButtonBase
              role="menuitem"
              sx={opcao}
              onClick={() => {
                setMenu(false);
                setModal('audio');
              }}
            >
              <Mic size={20} aria-hidden="true" />
              áudio
            </ButtonBase>
            <ButtonBase
              role="menuitem"
              sx={opcao}
              onClick={() => {
                setMenu(false);
                seletor.current?.click();
              }}
            >
              <Camera size={20} aria-hidden="true" />
              print
            </ButtonBase>
          </Box>
        )}
      </AnimatePresence>

      {/* Sem `capture`: o celular oferece câmera ou galeria; no desktop abre o seletor de arquivo. */}
      <input
        ref={seletor}
        type="file"
        accept="image/*"
        hidden
        onChange={(evento) => {
          const arquivo = evento.target.files?.[0];
          evento.target.value = ''; // permite escolher o mesmo print de novo
          if (arquivo !== undefined) void registro.enviarPrint(arquivo);
        }}
      />

      {modal === 'texto' && (
        <EntradaTexto
          titulo="o que você fez?"
          placeholder="treinei 1h de musculação pesado e corri 30 min, FC média 150"
          aoFechar={() => setModal(null)}
          aoEnviar={(texto) => {
            setModal(null);
            void registro.enviarTexto(texto);
          }}
        />
      )}

      {modal === 'audio' && (
        <GravadorAudio
          dicaGravando="gravando... fale o que você fez: atividade, tempo, esforço"
          dicaParado="toque em gravar e descreva a atividade"
          aoFechar={() => setModal(null)}
          aoEnviar={(audio) => {
            setModal(null);
            void registro.enviarAudio(audio);
          }}
        />
      )}

      {registro.pendente !== null && (
        <ConfirmacaoAtividade
          interpretacao={registro.pendente}
          aoConfirmar={registro.confirmar}
          aoDescartar={registro.descartar}
        />
      )}

      {registro.textoCarregando !== null && <OverlayCarregando texto={registro.textoCarregando} />}

      <Snackbar
        open={erro !== null}
        autoHideDuration={6000}
        onClose={() => setErro(null)}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
      >
        <Alert severity="error" variant="filled" onClose={() => setErro(null)}>
          {erro}
        </Alert>
      </Snackbar>
    </Box>
  );
}
