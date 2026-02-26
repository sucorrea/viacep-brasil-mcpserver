# ─── Stage 1: Build ───────────────────────────────────────────────────────────
FROM node:22-alpine AS builder

WORKDIR /app

# Copia os arquivos de dependências primeiro para aproveitar cache de camadas
COPY package*.json ./
COPY tsconfig.json ./

# Instala todas as dependências (incluindo devDependencies para o build)
RUN npm ci

# Copia o código-fonte e compila o TypeScript
COPY src/ ./src/
RUN npm run build

# Remove devDependencies para deixar apenas as dependências de produção
RUN npm prune --production

# ─── Stage 2: Production ──────────────────────────────────────────────────────
FROM node:22-alpine AS production

# Metadados da imagem
LABEL org.opencontainers.image.title="ViaCEP Brasil MCP Server"
LABEL org.opencontainers.image.description="MCP Server para consulta de CEP e endereços do Brasil via API ViaCEP"
LABEL org.opencontainers.image.source="https://github.com/seu-usuario/viacep-brasil-mcpserver"
LABEL org.opencontainers.image.licenses="MIT"

WORKDIR /app

# Cria usuário não-root para segurança
RUN addgroup -S mcpgroup && adduser -S mcpuser -G mcpgroup

# Copia apenas os artefatos necessários do estágio de build
COPY --from=builder /app/build/ ./build/
COPY --from=builder /app/node_modules/ ./node_modules/
COPY --from=builder /app/package.json ./package.json

# Define o proprietário dos arquivos
RUN chown -R mcpuser:mcpgroup /app

# Usa o usuário não-root
USER mcpuser

# O servidor MCP usa stdio — não expõe portas de rede
# Executa o servidor MCP via stdio
ENTRYPOINT ["node", "build/index.js"]
