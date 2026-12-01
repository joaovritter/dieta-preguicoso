import { readFile, unlink } from 'node:fs/promises';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { ia } from '../ai/index.js';
import { atividadeEntradaSchema, type AtividadeLida } from '../ai/parseAtividade.js';
import { atividadesCompletas, mesclarAtividade, previaDe } from '../domain/atividadesEntrada.js';
import { calcularKcal, perfilUsadoDe, type DadosAtividade, type PerfilUsado } from '../domain/gasto.js';
import { gravarSePreguicoso } from '../domain/modoPreguicoso.js';
import { criadoEmValido } from '../domain/retroativo.js';
import { TIPOS_ENTRADA, type Perfil, type TipoEntrada } from '../domain/tipos.js';
import { AppError } from '../lib/erros.js';
import { uploadAudio, uploadImagem, urlDaMidia, caminhoDaMidia, midiaExiste } from '../lib/uploads.js';
import { transacao } from '../db/index.js';
import { perfilDe } from '../middleware/autenticar.js';
import { limiteTaxa, porUsuario } from '../middleware/limiteTaxa.js';
import {
  apagarAtividade,
  atualizarAtividade,
  buscarAtividade,
  buscarEntradaPorMidia,
  criarEntradaComAtividades,
  inserirEntradaComAtividades,
  type NovaAtividade,
} from '../repos/atividades.js';
import { apagarMidiaSeOrfa, midiaJaReferenciada, travarMidia } from '../repos/midias.js';

export const rotasAtividades: Router = Router();

// Mesma configuração do limite de /registros, mas com contador próprio.
const limiteIA = limiteTaxa({
  janelaMs: 60 * 60 * 1000,
  maximo: 60,
  chave: porUsuario,
  mensagem: 'muitas atividades em pouco tempo, aguarde um pouco',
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

type EntradaAtividadeCliente = z.infer<typeof atividadeEntradaSchema>;

/** Corpo do perfil para o cálculo; sem os dados o gasto não existe e a IA nem deve ser chamada. */
function corpoDe(perfil: Perfil): PerfilUsado {
  const corpo = perfilUsadoDe(perfil, perfil.peso_kg);
  if (!corpo) {
    throw new AppError(
      'PERFIL_INCOMPLETO',
      'complete peso, altura, idade e sexo no perfil para calcular o gasto',
    );
  }
  return corpo;
}

const realizadaEmSchema = z.object({ realizada_em: z.iso.datetime().optional() });

/** Validada antes de chamar a IA: data inválida não deve gastar crédito. */
function lerRealizadaEm(corpo: unknown): Date {
  const { realizada_em } = realizadaEmSchema.parse(corpo ?? {});
  const agora = new Date();
  if (realizada_em === undefined) return agora;
  if (!criadoEmValido(realizada_em, agora)) {
    throw new AppError('VALIDACAO', 'não dá para registrar uma atividade no futuro');
  }
  return new Date(realizada_em);
}

function paraNova(a: EntradaAtividadeCliente, corpo: PerfilUsado): NovaAtividade {
  return { ...a, ...calcularKcal(a, corpo), perfil_usado: corpo };
}

function comDuracao(lidas: AtividadeLida[]): EntradaAtividadeCliente[] {
  return lidas.flatMap((a) =>
    a.duracao_min === null ? [] : [{ ...a, duracao_min: a.duracao_min }],
  );
}

async function montarInterpretacao(
  perfil: Perfil,
  corpo: PerfilUsado,
  dados: {
    tipo_entrada: TipoEntrada;
    descricao_bruta: string;
    midia_url: string | null;
    atividades: AtividadeLida[];
  },
  realizadaEm: Date,
) {
  const previas = previaDe(dados.atividades, corpo);
  const resposta = {
    tipo_entrada: dados.tipo_entrada,
    descricao_bruta: dados.descricao_bruta,
    midia_url: dados.midia_url,
    atividades: dados.atividades.map((a, i) => ({ ...a, ...previas[i]! })),
  };

  const gravado = await gravarSePreguicoso(perfil, atividadesCompletas(dados.atividades), () =>
    criarEntradaComAtividades(
      perfil.id,
      {
        tipo_entrada: dados.tipo_entrada,
        descricao_bruta: dados.descricao_bruta,
        midia_url: dados.midia_url,
      },
      comDuracao(dados.atividades).map((a) => paraNova(a, corpo)),
      realizadaEm,
    ),
  );
  return gravado ? { ...resposta, gravado } : resposta;
}

const textoSchema = z.object({
  texto: z.string().trim().min(2, 'descreva a atividade').max(2000),
});

rotasAtividades.post('/texto', limiteIA, async (req, res, next) => {
  try {
    const perfil = perfilDe(req);
    const { texto } = textoSchema.parse(req.body);
    const realizadaEm = lerRealizadaEm(req.body);
    const corpo = corpoDe(perfil);
    const atividades = await ia.interpretarAtividadeTexto(texto);
    res.json(
      await montarInterpretacao(
        perfil,
        corpo,
        { tipo_entrada: 'texto', descricao_bruta: texto, midia_url: null, atividades },
        realizadaEm,
      ),
    );
  } catch (e) {
    next(e);
  }
});

rotasAtividades.post('/foto', limiteIA, comUpload(uploadImagem), async (req, res, next) => {
  const arquivo = req.file;
  try {
    const perfil = perfilDe(req);
    if (!arquivo) throw new AppError('ARQUIVO_INVALIDO', 'a foto não chegou no envio. tente de novo');
    // No multipart os campos de texto chegam em req.body depois do multer.
    const realizadaEm = lerRealizadaEm(req.body);
    const corpo = corpoDe(perfil);

    const base64 = (await readFile(arquivo.path)).toString('base64');
    const { atividades, descricao } = await ia.interpretarAtividadeImagem(base64, arquivo.mimetype);
    res.json(
      await montarInterpretacao(
        perfil,
        corpo,
        {
          tipo_entrada: 'foto',
          descricao_bruta: descricao,
          midia_url: urlDaMidia(arquivo.filename),
          atividades,
        },
        realizadaEm,
      ),
    );
  } catch (e) {
    // Falhou antes de virar entrada: não deixa o arquivo órfão no disco.
    if (arquivo) await unlink(arquivo.path).catch(() => undefined);
    next(e);
  }
});

rotasAtividades.post('/audio', limiteIA, comUpload(uploadAudio), async (req, res, next) => {
  const arquivo = req.file;
  try {
    const perfil = perfilDe(req);
    if (!arquivo) throw new AppError('ARQUIVO_INVALIDO', 'o áudio não chegou no envio. tente de novo');
    const realizadaEm = lerRealizadaEm(req.body);
    const corpo = corpoDe(perfil);

    const { transcricao, atividades } = await ia.interpretarAtividadeAudio(
      arquivo.path,
      arquivo.mimetype,
    );
    if (transcricao.trim() === '') {
      throw new AppError('IA_RESPOSTA_INVALIDA', 'não consegui entender o áudio. grave de novo, mais perto da boca');
    }
    res.json(
      await montarInterpretacao(
        perfil,
        corpo,
        {
          tipo_entrada: 'audio',
          descricao_bruta: transcricao,
          midia_url: urlDaMidia(arquivo.filename),
          atividades,
        },
        realizadaEm,
      ),
    );
  } catch (e) {
    if (arquivo) await unlink(arquivo.path).catch(() => undefined);
    next(e);
  }
});

const listaSchema = z.array(atividadeEntradaSchema).min(1, 'informe pelo menos uma atividade').max(20);

rotasAtividades.post('/previa', async (req, res, next) => {
  try {
    const corpo = corpoDe(perfilDe(req));
    const { atividades } = z.object({ atividades: listaSchema }).parse(req.body);
    res.json({ atividades: atividades.map((a) => calcularKcal(a, corpo)) });
  } catch (e) {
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
  realizada_em: z.iso.datetime().optional(),
  atividades: listaSchema,
});

rotasAtividades.post('/confirmar', async (req, res, next) => {
  try {
    const perfil = perfilDe(req);
    const dados = confirmarSchema.parse(req.body);
    const realizadaEm = lerRealizadaEm(dados);
    const corpo = corpoDe(perfil);

    // Tudo numa transação, sob a trava da URL: dois confirmar simultâneos com a mesma
    // mídia se serializam e o segundo enxerga o que o primeiro gravou.
    const r = await transacao(async (c) => {
      // O upload desta mesma interpretação ainda não está em nenhuma linha; uma URL já
      // referenciada seria de outra pessoa (feed) e o DELETE apagaria o arquivo dela.
      // Retry de um confirmar cuja resposta se perdeu: a mídia já é de uma entrada dele, devolve essa.
      if (dados.midia_url) {
        await travarMidia(c, dados.midia_url);
        const existente = await buscarEntradaPorMidia(perfil.id, dados.midia_url, c);
        if (existente) return { status: 200, corpo: existente };
        if ((await midiaJaReferenciada(dados.midia_url, c)) || !(await midiaExiste(dados.midia_url))) {
          throw new AppError('VALIDACAO', 'midia_url inválida');
        }
      }

      const gravado = await inserirEntradaComAtividades(
        c,
        perfil.id,
        {
          tipo_entrada: dados.tipo_entrada,
          descricao_bruta: dados.descricao_bruta,
          midia_url: dados.midia_url ?? null,
        },
        dados.atividades.map((a) => paraNova(a, corpo)),
        realizadaEm,
      );
      return { status: 201, corpo: gravado };
    });
    res.status(r.status).json(r.corpo);
  } catch (e) {
    next(e);
  }
});

const idSchema = z.uuid('id inválido');

rotasAtividades.get('/:id', async (req, res, next) => {
  try {
    const id = idSchema.parse(req.params.id);
    const achada = await buscarAtividade(perfilDe(req).id, id);
    if (!achada) throw new AppError('NAO_ENCONTRADO', 'atividade não encontrada');
    res.json({ atividade: achada.atividade, entrada: achada.entrada });
  } catch (e) {
    next(e);
  }
});

const patchSchema = atividadeEntradaSchema
  .partial()
  .refine((o) => Object.values(o).some((v) => v !== undefined), 'nada para atualizar');

// Prévia da edição: mesma mescla do PATCH, sem gravar. POST não colide com GET/PATCH/DELETE de `/:id`.
rotasAtividades.post('/:id/previa', async (req, res, next) => {
  try {
    const id = idSchema.parse(req.params.id);
    const campos = patchSchema.parse(req.body);
    const achada = await buscarAtividade(perfilDe(req).id, id);
    if (!achada) throw new AppError('NAO_ENCONTRADO', 'atividade não encontrada');
    res.json(calcularKcal(mesclarAtividade(achada.atividade as DadosAtividade, campos), achada.perfil_usado));
  } catch (e) {
    next(e);
  }
});

rotasAtividades.patch('/:id', async (req, res, next) => {
  try {
    const perfil = perfilDe(req);
    const id = idSchema.parse(req.params.id);
    const campos = patchSchema.parse(req.body);

    const achada = await buscarAtividade(perfil.id, id);
    if (!achada) throw new AppError('NAO_ENCONTRADO', 'atividade não encontrada');

    // Recalcula com o corpo guardado na atividade, não com o perfil de hoje.
    const mesclada = mesclarAtividade(achada.atividade as DadosAtividade, campos);
    const atualizada = await atualizarAtividade(perfil.id, id, {
      ...campos,
      ...calcularKcal(mesclada, achada.perfil_usado),
    });
    if (!atualizada) throw new AppError('NAO_ENCONTRADO', 'atividade não encontrada');
    res.json(atualizada);
  } catch (e) {
    next(e);
  }
});

rotasAtividades.delete('/:id', async (req, res, next) => {
  try {
    const id = idSchema.parse(req.params.id);
    const { apagou, midiaOrfa } = await apagarAtividade(perfilDe(req).id, id);
    if (!apagou) throw new AppError('NAO_ENCONTRADO', 'atividade não encontrada');

    if (midiaOrfa) await apagarMidiaSeOrfa(midiaOrfa).catch(() => undefined);
    res.status(204).end();
  } catch (e) {
    next(e);
  }
});
