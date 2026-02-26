# ViaCEP Brasil MCP Server

Servidor MCP (Model Context Protocol) para consulta de CEP e endereços do Brasil, utilizando a API gratuita [ViaCEP](https://viacep.com.br/).

## Funcionalidades

Este servidor expõe duas ferramentas (tools) para LLMs:

### 🔍 `buscar_endereco_por_cep`

Consulta informações completas de um endereço a partir de um CEP.

**Parâmetros:**

- `cep` (string): CEP com 8 dígitos, com ou sem hífen (ex: `01001-000` ou `01001000`)

**Retorna:** logradouro, complemento, bairro, cidade, UF, estado, região, DDD, IBGE, GIA e SIAFI.

### 🗺️ `buscar_cep_por_endereco`

Pesquisa CEPs a partir de informações de endereço (até 50 resultados).

**Parâmetros:**

- `uf` (string): Sigla do estado com 2 letras (ex: `SP`, `RJ`, `RS`)
- `cidade` (string): Nome da cidade (mínimo 3 caracteres)
- `logradouro` (string): Nome do logradouro/rua (mínimo 3 caracteres)

## Instalação

```bash
npm install
npm run build
```

## Uso

### Iniciar o servidor (stdio)

```bash
npm start
```

### Testar com o MCP Inspector

```bash
# Interface Web (UI)
npx @modelcontextprotocol/inspector node build/index.js

# Modo CLI - Listar ferramentas
npx @modelcontextprotocol/inspector --cli node build/index.js --method tools/list

# Modo CLI - Buscar por CEP
npx @modelcontextprotocol/inspector --cli node build/index.js --method tools/call --tool-name buscar_endereco_por_cep --tool-arg cep=01001000

# Modo CLI - Buscar CEP por endereço
npx @modelcontextprotocol/inspector --cli node build/index.js --method tools/call --tool-name buscar_cep_por_endereco --tool-arg uf=SP --tool-arg cidade="São Paulo" --tool-arg logradouro=Paulista
```

## Integração com Clientes MCP

Adicione ao `mcp.json` do seu cliente:

```json
{
  "mcpServers": {
    "viacep-brasil": {
      "command": "node",
      "args": ["caminho/para/viacep-brasil-mcpserver/build/index.js"]
    }
  }
}
```

## API ViaCEP

- **CEP por endereço:** `GET https://viacep.com.br/ws/{cep}/json/`
- **Endereço por CEP:** `GET https://viacep.com.br/ws/{UF}/{cidade}/{logradouro}/json/`
- Retorna até 50 resultados por busca de endereço
- CEP inválido → HTTP 400 | CEP não encontrado → `{ "erro": true }`

## Tecnologias

- [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk) v1.x
- [Zod](https://zod.dev/) para validação de esquemas
- TypeScript + Node.js (ES modules)
