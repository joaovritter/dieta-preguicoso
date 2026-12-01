import { useCallback, useEffect, useState } from 'react';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api, mensagemDoErro } from '../lib/api';
import { dataValida, hojeISO } from '../lib/format';
import type { SaldoDia } from '../lib/types';
import { useAuth } from '../auth/useAuth';
import { useCaptura } from '../captura/CapturaContext';
import Erro from '../components/Erro';
import NavegacaoDia from '../components/inicio/NavegacaoDia';
import BotaoCta from '../components/ui/BotaoCta';
import Tela from '../components/ui/Tela';
import BarrasSaldo from '../components/saldo/BarrasSaldo';
import ListaAtividades from '../components/saldo/ListaAtividades';
import RegistrarAtividade from '../components/saldo/RegistrarAtividade';
import ResumoSaldo from '../components/saldo/ResumoSaldo';

export default function Saldo() {
  const { perfil } = useAuth();
  const { versao } = useCaptura();
  const navegar = useNavigate();
  const [params, setParams] = useSearchParams();
  const hoje = hojeISO();
  const data = dataValida(params.get('data'), hoje);
  const [saldo, setSaldo] = useState<SaldoDia | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    try {
      setSaldo(await api.saldoDia(data));
      setErro(null);
    } catch (falha: unknown) {
      setErro(mensagemDoErro(falha));
    } finally {
      setCarregando(false);
    }
  }, [data]);

  useEffect(() => {
    void carregar();
  }, [carregar, versao]);

  return (
    <Tela gap={16}>
      <NavegacaoDia
        data={data}
        hoje={hoje}
        aoTrocarDia={(nova) => setParams(nova === hoje ? {} : { data: nova }, { replace: true })}
      />

      {erro !== null && <Erro mensagem={erro} aoFechar={() => setErro(null)} />}

      {saldo === null || perfil === null ? (
        <Typography sx={{ py: 4, textAlign: 'center', color: 'text.secondary' }}>
          {carregando ? 'carregando o dia...' : 'sem dados'}
        </Typography>
      ) : (
        <>
          <ResumoSaldo comeu={saldo.comeu} gastou={saldo.gasto_total} saldo={saldo.saldo} objetivo={perfil.objetivo} />
          {saldo.perfil_completo ? (
            <BarrasSaldo saldo={saldo} />
          ) : (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: '10px', alignItems: 'flex-start' }}>
              <Typography sx={{ fontSize: 13.5, color: 'text.secondary' }}>
                complete seu perfil para calcular o gasto
              </Typography>
              <BotaoCta variante="contorno" altura={44} onClick={() => navegar('/perfil/dados')}>
                completar perfil
              </BotaoCta>
            </Box>
          )}
          <RegistrarAtividade data={data} desabilitado={!saldo.perfil_completo} aoGravar={carregar} />
          <ListaAtividades atividades={saldo.atividades} />
        </>
      )}
    </Tela>
  );
}
