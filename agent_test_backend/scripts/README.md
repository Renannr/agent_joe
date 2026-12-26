# Scripts de debug do backend

CLI tools para investigar o que a API **não** expõe: o `run_data` bruto do
`joe_memory.db` — tool results, dumps de erro, metadata do run. A sessions API
(`_rebuild_history`) descarta tool results de propósito, então todo debug de
sessão ("o que o Joe fez", "que tool falhou", "o que o modelo alucinou") passa
por aqui.

## inspect_session.py

**Quando usar**: pedidos como *"veja a sessão X"*, *"veja as tool calls da
sessão X"*, *"o que deu erro nesse run"*. O `session_id` é o que aparece na
URL do front: `http://localhost:5173/chat/<session_id>`.

### Uso

```bash
# a partir de agent_test_backend/ (ou de qualquer CWD — o DB é resolvido via __file__)
uv run python scripts/inspect_session.py <session_id>            # visão geral
uv run python scripts/inspect_session.py <session_id> --tools    # só tool calls + resultados
uv run python scripts/inspect_session.py <session_id> --errors   # só resultados com cara de erro
uv run python scripts/inspect_session.py <session_id> --raw <run_id>  # JSON completo de um run
```

### O que cada view imprime

| view | conteúdo |
|---|---|
| padrão | runs da sessão (cronológico) com role + conteúdo truncado (200) + tool calls com args |
| `--tools` | pares `[call] tool args=...` → `[result tool] ...` na ordem cronológica |
| `--errors` | tool results contendo `error`/`failed`/`exception`/`traceback` (heurística — pode pegar texto legítimo com a palavra "error") |
| `--raw` | `run_data` completo (messages, events, metrics, reasoning_steps, requirements…) |

### Notas

- **Read-only**: o DB abre com `mode=ro` — nunca escreve em `joe_memory.db`
- **CWD-independente**: resolve `joe_memory.db` como `<dir do script>/../joe_memory.db`
- **Schema consultado**: `agno_runs(run_id, status, run_data, created_at)` filtrando
  por `session_id` — se o agno mudar o schema, ajustar `load_runs()`
- Conteúdo é truncado com `…` pra caber no terminal; para o texto integral, `--raw`
- Para listar sessões (com name/preview), a API já serve: `GET /api/sessions`