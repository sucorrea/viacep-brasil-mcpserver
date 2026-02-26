#!/usr/bin/env node

/**
 * ViaCEP Brasil MCP Server
 *
 * MCP Server para consulta de CEP e endereços do Brasil utilizando a API ViaCEP.
 * Documentação da API: https://viacep.com.br/
 */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

// Resolve o diretório atual para leitura do README em ESM
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Lê o README.md em tempo de inicialização
const README_CONTENT = readFileSync(
  join(__dirname, "..", "README.md"),
  "utf-8",
);

// ─── Tipos de Resposta da API ViaCEP ──────────────────────────────────────────

interface ViaCepEndereco {
  cep: string;
  logradouro: string;
  complemento: string;
  unidade: string;
  bairro: string;
  localidade: string;
  uf: string;
  estado: string;
  regiao: string;
  ibge: string;
  gia: string;
  ddd: string;
  siafi: string;
  erro?: boolean | string; // A API retorna "true" (string) ou true (boolean)
}

// ─── Funções auxiliares de chamada à API ViaCEP ───────────────────────────────

const BASE_URL = "https://viacep.com.br/ws";

/**
 * Busca informações de endereço a partir de um CEP.
 * @param cep CEP no formato de 8 dígitos (com ou sem hífen)
 */
async function buscarEnderecoPorCep(cep: string): Promise<ViaCepEndereco> {
  // Remove caracteres não numéricos
  const cepLimpo = cep.replace(/\D/g, "");

  if (cepLimpo.length !== 8) {
    throw new Error(
      `CEP inválido: "${cep}". O CEP deve conter exatamente 8 dígitos numéricos.`,
    );
  }

  const url = `${BASE_URL}/${cepLimpo}/json/`;
  const response = await fetch(url);

  if (!response.ok) {
    if (response.status === 400) {
      throw new Error(
        `CEP inválido: "${cep}". Verifique o formato (deve ter 8 dígitos numéricos).`,
      );
    }
    throw new Error(
      `Erro ao consultar a API ViaCEP: HTTP ${response.status} - ${response.statusText}`,
    );
  }

  const data = (await response.json()) as ViaCepEndereco;

  // A API retorna { "erro": "true" } (string) quando o CEP não é encontrado
  if (data.erro === true || data.erro === "true") {
    throw new Error(
      `CEP "${cepLimpo}" não encontrado na base de dados do ViaCEP.`,
    );
  }

  return data;
}

/**
 * Busca CEPs a partir de informações de endereço (UF, cidade e logradouro).
 * @param uf Sigla do estado (ex: SP, RJ, RS)
 * @param cidade Nome da cidade (mínimo 3 caracteres)
 * @param logradouro Nome do logradouro/rua (mínimo 3 caracteres)
 */
async function buscarCepPorEndereco(
  uf: string,
  cidade: string,
  logradouro: string,
): Promise<ViaCepEndereco[]> {
  if (uf.length !== 2) {
    throw new Error(
      `UF inválida: "${uf}". A UF deve ser a sigla do estado com 2 letras (ex: SP, RJ, RS).`,
    );
  }

  if (cidade.length < 3) {
    throw new Error(
      `Nome da cidade muito curto: "${cidade}". Mínimo de 3 caracteres obrigatório.`,
    );
  }

  if (logradouro.length < 3) {
    throw new Error(
      `Nome do logradouro muito curto: "${logradouro}". Mínimo de 3 caracteres obrigatório.`,
    );
  }

  const ufFormatada = uf.toUpperCase().trim();
  const cidadeEncoded = encodeURIComponent(cidade.trim());
  const logradouroEncoded = encodeURIComponent(logradouro.trim());

  const url = `${BASE_URL}/${ufFormatada}/${cidadeEncoded}/${logradouroEncoded}/json/`;
  const response = await fetch(url);

  if (!response.ok) {
    if (response.status === 400) {
      throw new Error(
        `Parâmetros inválidos. Verifique: UF (2 letras), cidade e logradouro (mínimo 3 caracteres).`,
      );
    }
    throw new Error(
      `Erro ao consultar a API ViaCEP: HTTP ${response.status} - ${response.statusText}`,
    );
  }

  const data = (await response.json()) as ViaCepEndereco[];

  if (!Array.isArray(data) || data.length === 0) {
    throw new Error(
      `Nenhum endereço encontrado para: ${logradouro}, ${cidade}/${uf}.`,
    );
  }

  return data;
}

// ─── Formatadores de resposta ─────────────────────────────────────────────────

function formatarEndereco(endereco: ViaCepEndereco): string {
  const linhas: string[] = [];

  linhas.push(`📮 CEP: ${endereco.cep}`);

  if (endereco.logradouro) {
    const linha = endereco.complemento
      ? `📍 Logradouro: ${endereco.logradouro}, ${endereco.complemento}`
      : `📍 Logradouro: ${endereco.logradouro}`;
    linhas.push(linha);
  }

  if (endereco.unidade) {
    linhas.push(`🏢 Unidade: ${endereco.unidade}`);
  }

  if (endereco.bairro) {
    linhas.push(`🏘️  Bairro: ${endereco.bairro}`);
  }

  linhas.push(`🏙️  Cidade: ${endereco.localidade} - ${endereco.uf}`);

  if (endereco.estado) {
    linhas.push(`🗺️  Estado: ${endereco.estado}`);
  }

  if (endereco.regiao) {
    linhas.push(`🌎 Região: ${endereco.regiao}`);
  }

  if (endereco.ddd) {
    linhas.push(`📞 DDD: ${endereco.ddd}`);
  }

  if (endereco.ibge) {
    linhas.push(`🏛️  Código IBGE: ${endereco.ibge}`);
  }

  if (endereco.gia) {
    linhas.push(`💼 GIA: ${endereco.gia}`);
  }

  if (endereco.siafi) {
    linhas.push(`🔖 SIAFI: ${endereco.siafi}`);
  }

  return linhas.join("\n");
}

function formatarListaEnderecos(enderecos: ViaCepEndereco[]): string {
  const total = enderecos.length;
  const cabecalho = `✅ ${total} endereço(s) encontrado(s):\n${"─".repeat(50)}`;

  const itens = enderecos.map((end, i) => {
    const partes: string[] = [];
    partes.push(`\n[${i + 1}] CEP: ${end.cep}`);

    if (end.logradouro) {
      partes.push(
        `    Logradouro: ${end.logradouro}${end.complemento ? ` (${end.complemento})` : ""}`,
      );
    }

    if (end.bairro) {
      partes.push(`    Bairro: ${end.bairro}`);
    }

    partes.push(`    Cidade: ${end.localidade} - ${end.uf}`);

    return partes.join("\n");
  });

  return [cabecalho, ...itens].join("");
}

// ─── Criação do Servidor MCP ──────────────────────────────────────────────────

const server = new McpServer({
  name: "viacep-brasil-mcpserver",
  version: "1.0.0",
  description:
    "Servidor MCP para consulta de CEP e endereços do Brasil via API ViaCEP (https://viacep.com.br)",
});

// ─── Tool 1: Buscar endereço por CEP ─────────────────────────────────────────

server.registerTool(
  "buscar_endereco_por_cep",
  {
    description:
      "Consulta informações completas de um endereço brasileiro a partir do CEP (Código de Endereçamento Postal). " +
      "Retorna logradouro, bairro, cidade, estado, região, DDD, IBGE, GIA e SIAFI. " +
      "O CEP pode ser informado com ou sem hífen (ex: 01001-000 ou 01001000).",
    inputSchema: {
      cep: z
        .string()
        .describe(
          "CEP a ser consultado. Pode ser informado com ou sem hífen (ex: 01001-000 ou 01001000). Deve conter 8 dígitos numéricos.",
        ),
    },
  },
  async ({ cep }) => {
    try {
      const endereco = await buscarEnderecoPorCep(cep);
      const resultado = formatarEndereco(endereco);

      return {
        content: [
          {
            type: "text",
            text: `✅ Endereço encontrado para o CEP ${cep.replace(/\D/g, "")}:\n\n${resultado}`,
          },
        ],
      };
    } catch (error) {
      const mensagem =
        error instanceof Error ? error.message : "Erro desconhecido";
      return {
        content: [
          {
            type: "text",
            text: `❌ Erro ao buscar CEP: ${mensagem}`,
          },
        ],
        isError: true,
      };
    }
  },
);

// ─── Tool 2: Buscar CEP por endereço ─────────────────────────────────────────

server.registerTool(
  "buscar_cep_por_endereco",
  {
    description:
      "Pesquisa CEPs brasileiros a partir de informações de endereço: UF (sigla do estado), " +
      "cidade e logradouro (nome da rua/avenida/etc). " +
      "Retorna até 50 CEPs correspondentes, ordenados pela proximidade do nome do logradouro. " +
      "Útil quando o CEP não é conhecido mas o endereço sim.",
    inputSchema: {
      uf: z
        .string()
        .length(2)
        .describe(
          "Sigla do estado brasileiro com 2 letras maiúsculas (ex: SP, RJ, RS, MG, BA).",
        ),
      cidade: z
        .string()
        .min(3)
        .describe(
          "Nome da cidade/município. Mínimo de 3 caracteres. Exemplo: 'São Paulo', 'Porto Alegre', 'Rio de Janeiro'.",
        ),
      logradouro: z
        .string()
        .min(3)
        .describe(
          "Nome do logradouro (rua, avenida, praça, etc). Mínimo de 3 caracteres. Exemplo: 'Paulista', 'Domingos José'.",
        ),
    },
  },
  async ({ uf, cidade, logradouro }) => {
    try {
      const enderecos = await buscarCepPorEndereco(uf, cidade, logradouro);
      const resultado = formatarListaEnderecos(enderecos);

      return {
        content: [
          {
            type: "text",
            text: `Busca por: ${logradouro}, ${cidade}/${uf.toUpperCase()}\n\n${resultado}`,
          },
        ],
      };
    } catch (error) {
      const mensagem =
        error instanceof Error ? error.message : "Erro desconhecido";
      return {
        content: [
          {
            type: "text",
            text: `❌ Erro ao buscar endereço: ${mensagem}`,
          },
        ],
        isError: true,
      };
    }
  },
);

// ─── Resource: Documentação (README.md) ─────────────────────────────────────

server.registerResource(
  "readme",
  "viacep://docs/readme",
  {
    description:
      "Documentação completa do ViaCEP Brasil MCP Server: ferramentas disponíveis, " +
      "instalação, configuração em clientes MCP (VS Code, Claude, Cursor), " +
      "exemplos de uso e referência da API ViaCEP.",
    mimeType: "text/markdown",
  },
  async (_uri) => ({
    contents: [
      {
        uri: "viacep://docs/readme",
        mimeType: "text/markdown",
        text: README_CONTENT,
      },
    ],
  }),
);

// ─── Inicialização do transporte stdio ────────────────────────────────────────

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("✅ ViaCEP Brasil MCP Server iniciado via stdio.");
}

main().catch((error) => {
  console.error("💥 Erro fatal ao iniciar o servidor MCP:", error);
  process.exit(1);
});
