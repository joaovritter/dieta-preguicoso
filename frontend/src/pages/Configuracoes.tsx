import { useState } from 'react';
import Box from '@mui/material/Box';
import ButtonBase from '@mui/material/ButtonBase';
import Typography from '@mui/material/Typography';
import { useColorScheme } from '@mui/material/styles';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/useAuth';
import { api, mensagemDoErro } from '../lib/api';
import { milhar } from '../lib/format';
import { useRefeicoes } from '../lib/RefeicoesContext';
import { litros } from '../lib/visual';
import Erro from '../components/Erro';
import DialogoDesativarConta from '../components/perfil/DialogoDesativarConta';
import SecaoConta from '../components/perfil/SecaoConta';
import Interruptor from '../components/ui/Interruptor';
import LinhaLista from '../components/ui/LinhaLista';
import RotuloSecao from '../components/ui/RotuloSecao';
import Segmentado from '../components/ui/Segmentado';
import Tela from '../components/ui/Tela';
import type { ReactNode } from 'react';

type Modo = 'system' | 'light' | 'dark';

function Secao({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <Box component="section" sx={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
      <RotuloSecao sx={{ mb: '8px' }}>{rotulo}</RotuloSecao>
      {children}
    </Box>
  );
}

const valorForte = { fontWeight: 700, fontSize: 14, fontVariantNumeric: 'tabular-nums' } as const;
const valorFraco = { fontWeight: 500, fontSize: 12.5, color: 'text.secondary' } as const;

export default function ConfiguracoesPage() {
  const { perfil, definirPerfil } = useAuth();
  const { refeicoes } = useRefeicoes();
  const { mode, setMode } = useColorScheme();
  const navigate = useNavigate();
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [salvandoModo, setSalvandoModo] = useState(false);
  const [salvandoComentarios, setSalvandoComentarios] = useState(false);
  const [desativandoConta, setDesativandoConta] = useState(false);

  if (perfil === null) return null;
  const nomeTag = `${perfil.nome}#${perfil.tag}`;

  async function trocarModoPreguicoso(ligado: boolean) {
    if (perfil === null) return;
    setSalvandoModo(true);
    setErro(null);
    try {
      definirPerfil(await api.salvarPerfil({ modo_preguicoso: ligado }));
    } catch (falha: unknown) {
      setErro(mensagemDoErro(falha));
    } finally {
      setSalvandoModo(false);
    }
  }

  async function trocarEsconderComentarios(ligado: boolean) {
    if (perfil === null) return;
    setSalvandoComentarios(true);
    setErro(null);
    try {
      definirPerfil(await api.salvarPerfil({ esconder_comentarios_perfil: ligado }));
    } catch (falha: unknown) {
      setErro(mensagemDoErro(falha));
    } finally {
      setSalvandoComentarios(false);
    }
  }

  async function copiarIdentidade() {
    try {
      await navigator.clipboard.writeText(nomeTag);
      setAviso('copiado');
    } catch {
      setAviso(`não consegui copiar — você é ${nomeTag}`);
    }
  }

  return (
    <Tela gap={26}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: '14px', pt: '4px' }}>
        <ButtonBase onClick={() => navigate('/perfil')} sx={{ minHeight: 32, fontFamily: 'inherit', fontWeight: 600, fontSize: 13, color: 'text.secondary' }}>
          ← voltar
        </ButtonBase>
        <Typography component="h1" sx={{ m: 0, flex: 1, fontWeight: 800, fontSize: 22, letterSpacing: '-.02em' }}>
          configurações
        </Typography>
      </Box>

      {erro !== null && <Erro mensagem={erro} aoFechar={() => setErro(null)} />}

      <Secao rotulo="perfil">
        <LinhaLista rotulo="editar dados" chevron onClick={() => navigate('/perfil/dados')} />
        <LinhaLista
          rotulo="peso"
          chevron
          onClick={() => navigate('/perfil/peso')}
          valor={<Box component="span" sx={valorForte}>{perfil.peso_kg === null ? '—' : `${perfil.peso_kg} kg`}</Box>}
        />
        <LinhaLista rotulo={<Box component="span" sx={{ fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{nomeTag}</Box>}>
          <ButtonBase onClick={() => void copiarIdentidade()} sx={{ minHeight: 32, px: '4px', fontFamily: 'inherit', fontWeight: 600, fontSize: 12.5, color: 'primary.main' }}>
            copiar
          </ButtonBase>
        </LinhaLista>
        <Typography role="status" sx={{ fontSize: 12, color: 'text.secondary', minHeight: 16 }}>
          {aviso ?? 'é assim que teus amigos te encontram'}
        </Typography>
        <LinhaLista rotulo="esconder comentários no meu perfil" ultima>
          <Interruptor
            rotulo="esconder comentários no meu perfil"
            ligado={perfil.esconder_comentarios_perfil}
            disabled={salvandoComentarios}
            aoMudar={(v) => void trocarEsconderComentarios(v)}
          />
        </LinhaLista>
      </Secao>

      <Secao rotulo="metas">
        <LinhaLista rotulo="meta diária" chevron onClick={() => navigate('/perfil/metas')} valor={<Box component="span" sx={valorForte}>{milhar(perfil.meta_calorias)} kcal</Box>} />
        <LinhaLista
          rotulo="macros"
          chevron
          onClick={() => navigate('/perfil/metas')}
          valor={
            <Box component="span" sx={valorFraco}>
              C {Math.round(perfil.meta_carboidrato_g)} · P {Math.round(perfil.meta_proteina_g)} · G {Math.round(perfil.meta_gordura_g)}
            </Box>
          }
        />
        <LinhaLista rotulo="água" chevron onClick={() => navigate('/perfil/metas')} valor={<Box component="span" sx={valorFraco}>{litros(perfil.meta_agua_ml)} L</Box>} />
      </Secao>

      <Secao rotulo="registro">
        <LinhaLista rotulo="modo preguiçoso">
          <Typography component="span" sx={{ fontSize: 11.5, color: 'text.secondary', mr: '4px' }}>sem confirmação (comida e atividades)</Typography>
          <Interruptor
            rotulo="modo preguiçoso"
            ligado={perfil.modo_preguicoso}
            disabled={salvandoModo}
            aoMudar={(v) => void trocarModoPreguicoso(v)}
          />
        </LinhaLista>
        <LinhaLista
          rotulo="refeições"
          chevron
          onClick={() => navigate('/perfil/refeicoes')}
          valor={<Box component="span" sx={valorFraco}>{refeicoes.length}</Box>}
        />
      </Secao>

      <Secao rotulo="notificações">
        <LinhaLista rotulo="preferências" valor={<Box component="span" sx={valorFraco}>em breve</Box>} ultima />
      </Secao>

      <Secao rotulo="aparência">
        <Box sx={{ pt: '10px', borderTop: '1px solid', borderColor: 'neutro.linha' }}>
          <Segmentado<Modo>
            rotulo="tema"
            valor={mode ?? 'system'}
            aoMudar={setMode}
            opcoes={[
              { valor: 'system', rotulo: 'sistema' },
              { valor: 'light', rotulo: 'claro' },
              { valor: 'dark', rotulo: 'escuro' },
            ]}
          />
        </Box>
      </Secao>

      <SecaoConta
        antesDeSair={<LinhaLista rotulo="trocar senha" chevron onClick={() => navigate('/perfil/senha')} />}
        depoisDeSair={
          <LinhaLista rotulo="desativar conta" cor="perigo" ultima onClick={() => setDesativandoConta(true)} />
        }
      />
      <DialogoDesativarConta aberto={desativandoConta} aoFechar={() => setDesativandoConta(false)} />
    </Tela>
  );
}
