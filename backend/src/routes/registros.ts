import { readFile, unlink } from 'node:fs/promises';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { ia } from '../ai/index.js';
import { alimentoEntradaSchema } from '../ai/parse.js';
import { gravarSePreguicoso } from '../domain/modoPreguicoso.js';
import { somarTotais } from '../domain/nutricao.js';
import { detectarRefeicao } from '../domain/refeicao.js';
import { horarioDaRefeicao, montarGrupos, type GrupoLido } from '../domain/gruposRefeicao.js';
import { criadoEmValido } from '../domain/retroativo.js';
import { intervaloDoDia, dataLocal } from '../domain/tempo.js';
import {
  TIPOS_ENTRADA,
  type Interpretacao,
  type Perfil,
  type Registro,
  type Refeicao,
} from '../domain/tipos.js';
import { AppError } from '../lib/erros.js';
import { uploadAudio, uploadImagem, urlDaMidia, caminhoDaMidia, midiaExiste } from '../lib/uploads.js';
import { transacao } from '../db/index.js';
import { perfilDe } from '../middleware/autenticar.js';
import { limiteTaxa, porUsuario } from '../middleware/limiteTaxa.js';
import {
  apagarRegistro,
  atualizarRegistro,
  buscarRegistrosPorMidia,
  criarRegistros,
  inserirRegistros,
  lerPorIds,
  listarNoIntervalo,
} from '../repos/registros.js';
import { midiaJaReferenciada, travarMidia } from '../repos/midias.js';
import { buscarRefeicao, listarRefeicoes } from '../repos/refeicoes.js';

export const rotasRegistros: Router = Router();

// Cada chamada de /texto, /foto e /audio consome créditos da OpenAI: limita
// por usuário para conter tanto custo quanto uso indevido do endpoint.
const limiteIA = limiteTaxa({
  janelaMs: 60 * 60 * 1000,
  maximo: 60,
  chave: porUsuario,
  mensagem: 'muitos registros em pouco tempo, aguarde um pouco',
});

/** Envolve o middleware do multer para que o erro caia no `next` em vez de estourar. */
function comUpload(middleware: RequestHandler): RequestHandler {
  return (req, res, next) => {
    middleware(req, res, (err: unknown) => {
      if (err) next(err);
      else next();
    });
  };
}

async function montarInterpretacao(
  perfil: Perfil,
  dados: {
    tipo_entrada: Interpretacao['tipo_entrada'];
    descricao_bruta: string;
    midia_url: string | null;
    grupos: GrupoLido[];
  },
  base: Date,
  refeicoes: Refeicao[],
): Promise<Interpretacao> {
  const montados = montarGrupos(dados.grupos, refeicoes, base, perfil.timezone);

  // Nada reconhecido: devolve um grupo vazio na refeição do horário, para a pessoa preencher à mão.
  const exibidos = montados.length > 0
    ? montados
    : [{ refeicao: detectarRefeicao(base, perfil.timezone, refeicoes), alimentos: [] }];

  const interpretacao: Interpretacao = {
    tipo_entrada: dados.tipo_entrada,
    descricao_bruta: dados.descricao_bruta,
    midia_url: dados.midia_url,
    grupos: exibidos.map((g) => ({
      refeicao_sugerida: g.refeicao,
      alimentos: g.alimentos,
      totais: somarTotais(g.alimentos),
    })),
  };

  // Sem alimento detectado não há o que gravar — o usuário precisa ver e corrigir.
  const agora = new Date();
  const registros = await gravarSePreguicoso(perfil, montados.length > 0, () =>
    criarRegistros(
      {
        userId: perfil.id,
        tipo_entrada: dados.tipo_entrada,
        descricao_bruta: dados.descricao_bruta,
        midia_url: dados.midia_url,
      },
      montados.map((g) => ({
        refeicao_id: g.refeicao.id,
        alimentos: g.alimentos,
        criado_em: horarioDaRefeicao(g.refeicao, base, agora, perfil.timezone, refeicoes),
      })),
    ),
  );
  if (registros) interpretacao.registros = registros;

  return interpretacao;
}

const nomesDe = (refeicoes: Refeicao[]): string[] => refeicoes.map((r) => r.nome);

const criadoEmSchema = z.object({ criado_em: z.iso.datetime().optional() });

/**
 * Registro retroativo (lançar num dia passado pelo calendário). Validado antes de
 * chamar a IA: data inválida não deve gastar crédito.
 */
function lerCriadoEm(corpo: unknown): Date {
  const { criado_em } = criadoEmSchema.parse(corpo ?? {});
  const agora = new Date();
  if (criado_em === undefined) return agora;
  if (!criadoEmValido(criado_em, agora)) {
    throw new AppError('VALIDACAO', 'não dá para registrar uma refeição no futuro');
  }
  return new Date(criado_em);
}

const textoSchema = z.object({
  texto: z.string().trim().min(2, 'descreva o que você comeu').max(2000),
});

rotasRegistros.post('/texto', limiteIA, async (req, res, next) => {
  try {
    const perfil = perfilDe(req);
    const { texto } = textoSchema.parse(req.body);
    const criadoEm = lerCriadoEm(req.body);
    const refeicoes = await listarRefeicoes(perfil.id);
    const grupos = await ia.interpretarTexto(texto, nomesDe(refeicoes));
    res.json(
      await montarInterpretacao(
        perfil,
        { tipo_entrada: 'texto', descricao_bruta: texto, midia_url: null, grupos },
        criadoEm,
        refeicoes,
      ),
    );
  } catch (e) {
    next(e);
  }
});

rotasRegistros.post('/foto', limiteIA, comUpload(uploadImagem), async (req, res, next) => {
  const arquivo = req.file;
  try {
    const perfil = perfilDe(req);
    if (!arquivo) throw new AppError('ARQUIVO_INVALIDO', 'a foto não chegou no envio. tente de novo');
    // No multipart os campos de texto chegam em req.body depois do multer.
    const criadoEm = lerCriadoEm(req.body);

    const base64 = (await readFile(arquivo.path)).toString('base64');
    const refeicoes = await listarRefeicoes(perfil.id);
    const { grupos, descricao } = await ia.interpretarImagem(base64, arquivo.mimetype, nomesDe(refeicoes));

    res.json(
      await montarInterpretacao(
        perfil,
        {
          tipo_entrada: 'foto',
          descricao_bruta: descricao,
          midia_url: urlDaMidia(arquivo.filename),
          grupos,
        },
        criadoEm,
        refeicoes,
      ),
    );
  } catch (e) {
    // Falhou antes de virar registro: não deixa o arquivo órfão no disco.
    if (arquivo) await unlink(arquivo.path).catch(() => undefined);
    next(e);
  }
});

rotasRegistros.post('/audio', limiteIA, comUpload(uploadAudio), async (req, res, next) => {
  const arquivo = req.file;
  try {
    const perfil = perfilDe(req);
    if (!arquivo) throw new AppError('ARQUIVO_INVALIDO', 'o áudio não chegou no envio. tente de novo');
    const criadoEm = lerCriadoEm(req.body);

    const refeicoes = await listarRefeicoes(perfil.id);
    const { transcricao, grupos } = await ia.interpretarAudio(arquivo.path, arquivo.mimetype, nomesDe(refeicoes));
    if (transcricao.trim() === '') {
      throw new AppError('IA_RESPOSTA_INVALIDA', 'não consegui entender o áudio. grave de novo, mais perto da boca');
    }

    res.json(
      await montarInterpretacao(
        perfil,
        {
          tipo_entrada: 'audio',
          descricao_bruta: transcricao,
          midia_url: urlDaMidia(arquivo.filename),
          grupos,
        },
        criadoEm,
        refeicoes,
      ),
    );
  } catch (e) {
    if (arquivo) await unlink(arquivo.path).catch(() => undefined);
    next(e);
  }
});

const confirmarSchema = z.object({
  tipo_entrada: z.enum(TIPOS_ENTRADA),
  descricao_bruta: z.string().max(4000).default(''),
  // Garante só o formato `/uploads/<nome>`; que o arquivo não seja de outra linha é checado na rota.
  midia_url: z
    .string()
    .max(500)
    .refine((u) => caminhoDaMidia(u) !== null, 'midia_url inválida')
    .nullish(),
  grupos: z
    .array(
      z.object({
        refeicao_id: z.uuid(),
        alimentos: z.array(alimentoEntradaSchema).min(1, 'informe pelo menos um alimento').max(40),
      }),
    )
    .min(1)
    .max(10)
    .refine((gs) => new Set(gs.map((g) => g.refeicao_id)).size === gs.length, 'cada refeição só pode aparecer uma vez')
    .refine((gs) => gs.reduce((n, g) => n + g.alimentos.length, 0) <= 40, 'no máximo 40 alimentos no total'),
  criado_em: z.iso.datetime().optional(),
});

rotasRegistros.post('/confirmar', async (req, res, next) => {
  try {
    const perfil = perfilDe(req);
    const dados = confirmarSchema.parse(req.body);
    const agora = new Date();
    const base = lerCriadoEm(req.body);

    // Fora da transação: não depende da trava, e `listarRefeicoes` usa o pool — dentro dela
    // cada confirmar seguraria uma conexão pedindo outra e o pool (max 10) travaria a API.
    const refeicoes = await listarRefeicoes(perfil.id);
    // A validação de dono da refeição (404) fica dentro da transação, DEPOIS do retry
    // idempotente: se a refeição foi apagada entre o 1º envio e o retry, o retry ainda devolve 200.
    const montarItens = () =>
      dados.grupos.map((g) => {
        const refeicao = refeicoes.find((x) => x.id === g.refeicao_id);
        if (!refeicao) throw new AppError('NAO_ENCONTRADO', 'refeição não encontrada');
        return {
          refeicao_id: refeicao.id,
          alimentos: g.alimentos,
          criado_em: horarioDaRefeicao(refeicao, base, agora, perfil.timezone, refeicoes),
        };
      });

    // Tudo numa transação, sob a trava da URL: dois confirmar simultâneos com a mesma
    // mídia se serializam e o segundo enxerga o que o primeiro gravou.
    const r = await transacao<{ status: 200; registros: Registro[] } | { status: 201; ids: string[] }>(async (c) => {
      // O upload desta mesma interpretação ainda não está em nenhuma linha; uma URL já
      // referenciada seria de outra pessoa (feed) e o DELETE apagaria o arquivo dela.
      // Retry de um confirmar cuja resposta se perdeu: a mídia já é de registros dele, devolve esses.
      if (dados.midia_url) {
        await travarMidia(c, dados.midia_url);
        const existentes = await buscarRegistrosPorMidia(perfil.id, dados.midia_url, c);
        if (existentes.length > 0) return { status: 200, registros: existentes };
        if ((await midiaJaReferenciada(dados.midia_url, c)) || !(await midiaExiste(dados.midia_url))) {
          throw new AppError('VALIDACAO', 'midia_url inválida');
        }
      }

      const itens = montarItens();
      let ids: string[];
      try {
        ids = await inserirRegistros(
          c,
          {
            userId: perfil.id,
            tipo_entrada: dados.tipo_entrada,
            descricao_bruta: dados.descricao_bruta,
            midia_url: dados.midia_url ?? null,
          },
          itens,
        );
      } catch (e) {
        // Refeição apagada entre `listarRefeicoes` e o INSERT: mesmo 404 da validação de dono.
        const pgErro = e as { code?: string; constraint?: string };
        if (pgErro.code === '23503' && pgErro.constraint === 'registros_refeicao_fk') {
          throw new AppError('NAO_ENCONTRADO', 'refeição não encontrada');
        }
        throw e;
      }
      return { status: 201, ids };
    });

    // A leitura com o nome da refeição vem depois do COMMIT.
    const registros = r.status === 201 ? await lerPorIds(r.ids) : r.registros;
    res.status(r.status).json({ registros });
  } catch (e) {
    next(e);
  }
});

const patchSchema = z
  .object({
    refeicao_id: z.uuid(),
    alimentos: z.array(alimentoEntradaSchema).min(1).max(40),
  })
  .partial()
  .refine((o) => o.refeicao_id !== undefined || o.alimentos !== undefined, 'nada para atualizar');

rotasRegistros.patch('/:id', async (req, res, next) => {
  try {
    const perfil = perfilDe(req);
    const id = z.uuid('id inválido').parse(req.params.id);
    const campos = patchSchema.parse(req.body);

    if (campos.refeicao_id !== undefined && !(await buscarRefeicao(perfil.id, campos.refeicao_id))) {
      throw new AppError('NAO_ENCONTRADO', 'refeição não encontrada');
    }

    const registro = await atualizarRegistro(perfil.id, id, campos);
    if (!registro) throw new AppError('NAO_ENCONTRADO', 'registro não encontrado');
    res.json(registro);
  } catch (e) {
    next(e);
  }
});

rotasRegistros.delete('/:id', async (req, res, next) => {
  try {
    const perfil = perfilDe(req);
    const id = z.uuid('id inválido').parse(req.params.id);

    // O arquivo de mídia órfão é apagado dentro de `apagarRegistro`, sob a trava da URL.
    if (!(await apagarRegistro(perfil.id, id))) throw new AppError('NAO_ENCONTRADO', 'registro não encontrado');
    res.status(204).end();
  } catch (e) {
    next(e);
  }
});

const diaSchema = z.object({
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'data deve estar no formato YYYY-MM-DD').optional(),
});

rotasRegistros.get('/dia', async (req, res, next) => {
  try {
    const perfil = perfilDe(req);
    const { data } = diaSchema.parse(req.query);
    const dia = data ?? dataLocal(new Date(), perfil.timezone);
    const { inicio, fim } = intervaloDoDia(dia, perfil.timezone);

    const registros = await listarNoIntervalo(perfil.id, inicio, fim);

    const grupos = (await listarRefeicoes(perfil.id)).map((refeicao) => {
      const doGrupo = registros.filter((r) => r.refeicao_id === refeicao.id);
      return {
        refeicao_id: refeicao.id,
        refeicao_nome: refeicao.nome,
        calorias: Math.round(doGrupo.reduce((s, r) => s + r.calorias_total, 0) * 10) / 10,
        registros: doGrupo,
      };
    });

    // Refeição sem registro não aparece, exceto quando o dia inteiro está vazio.
    const refeicoes =
      registros.length === 0 ? grupos : grupos.filter((g) => g.registros.length > 0);

    res.json({ data: dia, refeicoes });
  } catch (e) {
    next(e);
  }
});
