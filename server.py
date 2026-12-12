"""Servidor local do Literadados: só arquivos de web/ (spec RNF-07, design D26).
O site publicado é estático (Cloudflare Workers, D47); a Diadorim consulta o banco no navegador (DuckDB-WASM). O MCP (/mcp) não roda
aqui: use `npx wrangler dev` (o teste dele é tests/mcp.test.mjs)."""
import os
from fnmatch import fnmatch
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import seo

RAIZ = Path(__file__).parent
# Mesmos cabeçalhos do site publicado (web/_headers, CSP incluído, D45/D47), para o desenvolvimento ver o que o site vê.
CABECALHOS = seo.ler_headers(RAIZ / "web" / "_headers") if (RAIZ / "web" / "_headers").exists() else []


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".parquet": "application/vnd.apache.parquet", ".mjs": "text/javascript"}

    def end_headers(self):
        caminho = self.path.split("?")[0]
        for padrao, valores in CABECALHOS:
            if fnmatch(caminho, padrao):
                for k, v in valores.items():
                    if k not in ("Cache-Control", "Content-Type"):  # o servidor já manda os dois
                        self.send_header(k, v)
        # Revalida a cada carga (304 se nada mudou): sem isso, módulos ES antigos ficam presos no cache.
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def log_message(self, fmt, *args):
        pass


def main():
    porta = int(os.environ.get("PORT", 8000))
    if not (RAIZ / "web" / "contexto-premios.json").exists():  # Diadorim por módulo (D37)
        raise SystemExit("web/contexto-premios.json não existe. Rode antes: python build.py")
    srv = ThreadingHTTPServer(("127.0.0.1", porta), partial(Handler, directory=str(RAIZ / "web")))
    print(f"Literadados em http://localhost:{porta}")
    srv.serve_forever()


if __name__ == "__main__":
    main()
