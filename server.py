"""Servidor local do Literadados: só arquivos de web/ (spec RNF-07, design D26).
O site publicado é estático (Cloudflare Workers, D47); a Diadorim consulta o banco no navegador (DuckDB-WASM). O MCP (/mcp) não roda
aqui: use `npx wrangler dev` (o teste dele é tests/mcp.test.mjs)."""
import io
import json
import os
import re
import sys
import tempfile
from fnmatch import fnmatch
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import seo

RAIZ = Path(__file__).parent
RASCUNHOS = ""  # pasta da prévia, com `python server.py rascunhos`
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

    def send_head(self):
        """Áudio do blog em trechos, como o Worker (CA-49.21): sem 206, mover a barra do player volta ao início."""
        pedido = re.fullmatch(r"bytes=(\d+)-(\d*)", self.headers.get("Range", ""))
        arquivo = Path(self.translate_path(self.path))
        if self.command != "GET" or not pedido or arquivo.name != "audio.mp3" or not arquivo.is_file():
            return super().send_head()
        dados = arquivo.read_bytes()
        de, ate = int(pedido[1]), min(int(pedido[2] or len(dados)), len(dados) - 1)
        if de > ate:
            self.send_error(416)
            return None
        self.send_response(206)
        self.send_header("Content-Type", "audio/mpeg")
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Range", f"bytes {de}-{ate}/{len(dados)}")
        self.send_header("Content-Length", str(ate - de + 1))
        self.end_headers()
        return io.BytesIO(dados[de:ate + 1])

    def translate_path(self, path):
        """Com `rascunhos`, as páginas geradas para a prévia (pasta temporária) vêm antes das de web/ (CA-49.2)."""
        normal = super().translate_path(path)
        if RASCUNHOS:
            previa = Path(RASCUNHOS) / Path(normal).relative_to(self.directory)
            if previa.is_file() or (previa / "index.html").is_file():
                return str(previa) + ("/" if normal.endswith("/") else "")
        return normal

    def log_message(self, fmt, *args):
        pass


def gerar_rascunhos() -> str:
    """Blog com os rascunhos, fora de web/: o que está em web/ na main vai ao ar (CA-49.2, D65)."""
    import duckdb
    import blog
    import build
    pasta = Path(tempfile.mkdtemp(prefix="literadados-rascunhos-"))
    con = duckdb.connect(str(RAIZ / "literadados.duckdb"), read_only=True)
    textos = blog.ler(con, RAIZ / "blog", rascunhos=True)
    for rel, pagina in blog.paginas(textos, blog.territorios(con)).items():
        (pasta / rel).parent.mkdir(parents=True, exist_ok=True)
        (pasta / rel).write_text(pagina, encoding="utf-8")
    blog.copiar_midia(textos, pasta)
    (pasta / "contexto-blog.json").write_text(json.dumps(build.contexto_blog(textos), ensure_ascii=False), encoding="utf-8")  # CA-49.16
    portal = (RAIZ / "web" / "index.html").read_text(encoding="utf-8")
    (pasta / "index.html").write_text(re.sub(r"<!-- build:blog -->.*?<!-- /build:blog -->", lambda _: blog.linha_portal(textos), portal, flags=re.S), encoding="utf-8")
    return str(pasta)


def main():
    global RASCUNHOS
    if "rascunhos" in sys.argv[1:]:
        local = os.environ.get("COMENTARIOS")  # Garrul local (comentarios/README.md), só na prévia
        if local:
            for _, valores in CABECALHOS:
                if "Content-Security-Policy" in valores:
                    valores["Content-Security-Policy"] = valores["Content-Security-Policy"].replace(seo.COMENTARIOS, local)
            seo.COMENTARIOS = local
        RASCUNHOS = gerar_rascunhos()
        print("Prévia com os rascunhos do blog")
    porta = int(os.environ.get("PORT", 8000))
    if not (RAIZ / "web" / "contexto-premios.json").exists():  # Diadorim por módulo (D37)
        raise SystemExit("web/contexto-premios.json não existe. Rode antes: python build.py")
    srv = ThreadingHTTPServer(("127.0.0.1", porta), partial(Handler, directory=str(RAIZ / "web")))
    print(f"Literadados em http://localhost:{porta}")
    srv.serve_forever()


if __name__ == "__main__":
    main()
