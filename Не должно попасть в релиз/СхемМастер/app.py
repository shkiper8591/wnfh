# -*- coding: utf-8 -*-
"""Локальный сервер «СхемМастера».

Запуск:  py -3 app.py
Откроется браузер с редактором. Сервер слушает только 127.0.0.1.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import mimetypes
import socket
import sys
import threading
import time
import traceback
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Dict, Optional
from urllib.parse import urlparse

TOOL_DIR = Path(__file__).resolve().parent
WORKSPACE = TOOL_DIR.parent.parent
WEB_DIR = TOOL_DIR / "web"


def parse_args(argv=None):
    parser = argparse.ArgumentParser(description="СхемМастер — редактор схемы мода «Мы не отсюда»")
    parser.add_argument("--mod", default=None, help="Папка wnfh/ мода (по умолчанию .../Мы не отсюда/wnfh)")
    parser.add_argument("--project", default=None, help="Файл проекта (по умолчанию СхемМастер/wnfh_scheme.project.json)")
    parser.add_argument("--port", type=int, default=8765, help="Порт (по умолчанию 8765; при занятости берётся следующий)")
    parser.add_argument("--no-browser", action="store_true", help="Не открывать браузер автоматически")
    return parser.parse_args(argv)


def schema_signature(document: Dict[str, Any]) -> str:
    """Отпечаток только той части схемы, которая важна игре."""
    nodes = {}
    for node_id, node in (document.get("nodes") or {}).items():
        nodes[node_id] = {
            "type": node.get("type"),
            "day": node.get("day"),
            "title": node.get("title"),
            "original_title": node.get("original_title"),
            "hidden": bool(node.get("hidden")),
            "order": node.get("order"),
            "flag": node.get("flag"),
            "value": node.get("value"),
            "influence": node.get("influence"),
            "options": node.get("options"),
        }
    edges = {}
    for edge_id, edge in (document.get("edges") or {}).items():
        edges[edge_id] = {
            "from": edge.get("from"),
            "to": edge.get("to"),
            "option": edge.get("option"),
            "day": edge.get("day"),
            "order": edge.get("order"),
            "manual": bool(edge.get("manual")),
        }
    layouts = {}
    for day, value in (document.get("layouts") or {}).items():
        if not isinstance(value, dict):
            continue
        layouts[str(day)] = {
            "width": value.get("width"),
            "height": value.get("height"),
            "nodes": value.get("nodes"),
            "routes": value.get("routes"),
        }
    payload = {
        "source": (document.get("source") or {}).get("fingerprint"),
        "nodes": nodes,
        "edges": edges,
        "layouts": layouts,
    }
    raw = json.dumps(payload, ensure_ascii=False, sort_keys=True, separators=(",", ":"), default=str)
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


class Store:
    def __init__(self, mod_dir: Path, project_path: Path):
        self.mod_dir = mod_dir
        self.project_path = project_path
        self.baked_path = mod_dir / "scripts" / "data" / "wnfh_scheme.json"

    # Импорт ядра внутри методов: сервер можно запустить даже без аргументов
    # из другой рабочей папки.
    @staticmethod
    def core():
        if str(TOOL_DIR) not in sys.path:
            sys.path.insert(0, str(TOOL_DIR))
        from core import generator, layout, schema  # noqa: F401

        return generator, layout, schema

    def relative(self, path: Path) -> str:
        try:
            return path.resolve().relative_to(WORKSPACE.resolve()).as_posix()
        except Exception:
            return str(path)

    def characters_for_editor(self) -> Dict[str, Any]:
        try:
            generator, _layout, _schema = self.core()
            chars = generator.read_characters(self.mod_dir / "scripts" / "config" / "wnfh_characters.rpy")
        except Exception:
            return {}
        result = {}
        for tag, value in chars.items():
            try:
                info = value if isinstance(value, list) else []
                name = info[0] if info and info[0] else tag
                color = info[1] if len(info) > 1 and info[1] else "#D8D8D8"
                result["%s" % tag] = {"name": "%s" % name, "color": "%s" % color}
            except Exception:
                continue
        return result

    def status(self, schema_doc: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        _generator, _layout, schema = self.core()
        if schema_doc is None:
            try:
                schema_doc = schema.read_json(self.project_path)
            except Exception:
                schema_doc = None
        try:
            current_fp = schema.current_fingerprint(self.mod_dir)
        except Exception as error:
            current_fp = None
            fingerprint_error = "%s" % error
        else:
            fingerprint_error = ""
        baked_meta = None
        baked_stale = True
        baked_matches_project = False
        if self.baked_path.exists():
            try:
                baked_doc = schema.read_json(self.baked_path)
                baked_fp = (baked_doc.get("source") or {}).get("fingerprint")
                if isinstance(schema_doc, dict):
                    baked_matches_project = schema_signature(baked_doc) == schema_signature(schema_doc)
                baked_meta = {
                    "generated_at": baked_doc.get("generated_at"),
                    "baked_at": baked_doc.get("baked_at"),
                    "fingerprint": baked_fp,
                    "schema_version": baked_doc.get("schema_version"),
                    "game_version": baked_doc.get("game_version"),
                    "size": self.baked_path.stat().st_size,
                }
                baked_stale = bool(current_fp is None or baked_fp != current_fp)
            except Exception as error:
                baked_meta = {"error": "%s" % error}
        project_fp = ((schema_doc or {}).get("source") or {}).get("fingerprint") if isinstance(schema_doc, dict) else None
        return {
            "workspace": str(WORKSPACE),
            "mod_dir": str(self.mod_dir),
            "project_path": self.relative(self.project_path),
            "baked_path": self.relative(self.baked_path),
            "project_exists": self.project_path.exists(),
            "baked_exists": self.baked_path.exists(),
            "source_fingerprint": current_fp,
            "project_fingerprint": project_fp,
            "source_stale": bool(project_fp is None or current_fp is None or project_fp != current_fp),
            "fingerprint_error": fingerprint_error,
            "baked": baked_meta,
            "baked_stale": baked_stale,
            "baked_matches_project": baked_matches_project,
        }

    def ensure_project(self) -> Dict[str, Any]:
        _generator, _layout, schema = self.core()
        if self.project_path.exists():
            return schema.read_json(self.project_path)
        if self.baked_path.exists():
            document = schema.read_json(self.baked_path)
            document["overrides"] = schema.empty_overrides()
            if not document.get("characters"):
                document["characters"] = self.characters_for_editor()
            document["report"] = {
                "source_changed": False,
                "added_nodes": [],
                "removed_nodes": [],
                "added_edges": [],
                "removed_edges": [],
                "orphan_overrides": [],
                "days": sorted(int(day) for day in (document.get("days") or {}).keys() if str(day).lstrip("-").isdigit()),
                "node_count": len(document.get("nodes") or {}),
                "edge_count": len(document.get("edges") or {}),
            }
            document["validation"] = schema.validate_schema_dict(document)
            schema.write_json_atomic(self.project_path, document)
            return document
        document = schema.generate_schema(self.mod_dir)
        schema.write_json_atomic(self.project_path, document)
        return document

    def save_project(self, client_schema: Dict[str, Any]) -> Dict[str, Any]:
        _generator, _layout, schema = self.core()
        project = schema.save_project_document(client_schema)
        schema.write_json_atomic(self.project_path, project)
        return project

    def bake(self, client_schema: Dict[str, Any]) -> Dict[str, Any]:
        _generator, _layout, schema = self.core()
        project = schema.save_project_document(client_schema)
        baked = schema.bake_document(project, self.mod_dir, check_sources=True)
        schema.write_json_atomic(self.project_path, project)
        schema.write_json_atomic(self.baked_path, baked)
        return project


def make_handler(store: Store):
    class Handler(BaseHTTPRequestHandler):
        server_version = "SchemeMaster/1.0"

        def log_message(self, fmt, *args):  # тише в консоли
            try:
                sys.stdout.write("[%s] %s\n" % (time.strftime("%H:%M:%S"), fmt % args))
                sys.stdout.flush()
            except Exception:
                pass

        def _send_json(self, status_code: int, payload: Dict[str, Any]):
            body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self.send_response(status_code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)

        def _read_json(self) -> Dict[str, Any]:
            length = int(self.headers.get("Content-Length", "0") or "0")
            if length <= 0:
                return {}
            if length > 100 * 1024 * 1024:
                raise ValueError("Слишком большой запрос")
            raw = self.rfile.read(length)
            value = json.loads(raw.decode("utf-8"))
            if not isinstance(value, dict):
                raise ValueError("Ожидался JSON-объект")
            return value

        def _serve_static(self, path: str):
            if path in ("", "/"):
                path = "/index.html"
            relative = path.lstrip("/")
            if ".." in relative or "\\" in relative:
                self.send_error(404)
                return
            target = (WEB_DIR / relative).resolve()
            try:
                target.relative_to(WEB_DIR.resolve())
            except Exception:
                self.send_error(404)
                return
            if not target.is_file():
                self.send_error(404)
                return
            content = target.read_bytes()
            content_type = mimetypes.guess_type(str(target))[0] or "application/octet-stream"
            if target.suffix == ".js":
                content_type = "application/javascript"
            elif target.suffix == ".css":
                content_type = "text/css"
            elif target.suffix == ".html":
                content_type = "text/html"
            self.send_response(200)
            self.send_header("Content-Type", content_type + "; charset=utf-8")
            self.send_header("Content-Length", str(len(content)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(content)

        def do_GET(self):
            parsed = urlparse(self.path)
            try:
                if parsed.path == "/api/schema":
                    document = store.ensure_project()
                    self._send_json(200, {"schema": document, "status": store.status(document)})
                elif parsed.path == "/api/status":
                    self._send_json(200, {"status": store.status()})
                else:
                    self._serve_static(parsed.path)
            except Exception as error:
                traceback.print_exc()
                self._send_json(500, {"error": "%s" % error})

        def do_POST(self):
            parsed = urlparse(self.path)
            try:
                payload = self._read_json()
                _generator, _layout, core_schema = store.core()
                if parsed.path == "/api/generate":
                    current = payload.get("schema") if isinstance(payload.get("schema"), dict) else None
                    if current is None:
                        try:
                            current = core_schema.read_json(store.project_path)
                        except Exception:
                            current = None
                    document = core_schema.generate_schema(store.mod_dir, current)
                    core_schema.write_json_atomic(store.project_path, document)
                    self._send_json(
                        200,
                        {
                            "schema": document,
                            "status": store.status(document),
                            "message": "Схема пересобрана из сценария. Ручные позиции, заголовки и стрелки сохранены.",
                            "report": document.get("report"),
                        },
                    )
                elif parsed.path == "/api/relayout":
                    if not isinstance(payload.get("schema"), dict):
                        raise ValueError("Нет схемы")
                    day = int(payload.get("day"))
                    document = payload["schema"]
                    day_layout = core_schema.relayout_day(document, day)
                    self._send_json(
                        200,
                        {
                            "layout": day_layout,
                            "validation": document.get("validation") or core_schema.validate_schema_dict(document),
                            "positions": (document.get("overrides") or {}).get("positions") or {},
                            "offsets": (document.get("overrides") or {}).get("offsets") or {},
                        },
                    )
                elif parsed.path == "/api/save":
                    if not isinstance(payload.get("schema"), dict):
                        raise ValueError("Нет схемы")
                    document = store.save_project(payload["schema"])
                    self._send_json(
                        200,
                        {
                            "schema": document,
                            "status": store.status(document),
                            "message": "Проект сохранён.",
                        },
                    )
                elif parsed.path == "/api/bake":
                    if not isinstance(payload.get("schema"), dict):
                        raise ValueError("Нет схемы")
                    document = store.bake(payload["schema"])
                    self._send_json(
                        200,
                        {
                            "schema": document,
                            "status": store.status(document),
                            "message": "Схема запечена в мод: %s" % store.relative(store.baked_path),
                        },
                    )
                elif parsed.path == "/api/load_baked":
                    if not store.baked_path.exists():
                        raise ValueError("Запечённой схемы ещё нет")
                    baked = core_schema.read_json(store.baked_path)
                    try:
                        current = core_schema.read_json(store.project_path)
                        characters = current.get("characters") or {}
                    except Exception:
                        characters = {}
                    if not characters:
                        characters = store.characters_for_editor()
                    baked["overrides"] = core_schema.empty_overrides()
                    baked["characters"] = characters
                    baked["report"] = {
                        "source_changed": False,
                        "added_nodes": [],
                        "removed_nodes": [],
                        "added_edges": [],
                        "removed_edges": [],
                        "orphan_overrides": [],
                        "days": sorted(int(day) for day in (baked.get("days") or {}).keys() if str(day).lstrip("-").isdigit()),
                        "node_count": len(baked.get("nodes") or {}),
                        "edge_count": len(baked.get("edges") or {}),
                    }
                    baked = core_schema.recompute_layouts(baked, only_stale=True)
                    baked["validation"] = core_schema.validate_schema_dict(baked)
                    core_schema.write_json_atomic(store.project_path, baked)
                    self._send_json(
                        200,
                        {
                            "schema": baked,
                            "status": store.status(baked),
                            "message": "Загружена запечённая схема. Ручные правки из проекта заменены её состоянием.",
                        },
                    )
                else:
                    self._send_json(404, {"error": "Неизвестный адрес API"})
            except Exception as error:
                traceback.print_exc()
                self._send_json(400, {"error": "%s" % error})

    return Handler


def find_port(start: int) -> int:
    for port in range(start, start + 50):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
            try:
                probe.bind(("127.0.0.1", port))
                return port
            except OSError:
                continue
    raise RuntimeError("Не удалось найти свободный порт")


def main(argv=None) -> int:
    args = parse_args(argv)
    if str(TOOL_DIR) not in sys.path:
        sys.path.insert(0, str(TOOL_DIR))
    from core import schema as core_schema

    mod_dir = Path(args.mod).resolve() if args.mod else (WORKSPACE / "Мы не отсюда" / "wnfh").resolve()
    project_path = Path(args.project).resolve() if args.project else (TOOL_DIR / "wnfh_scheme.project.json").resolve()
    if not mod_dir.exists():
        print("Папка мода не найдена: %s" % mod_dir)
        return 2
    if not WEB_DIR.exists():
        print("Не найдена папка web: %s" % WEB_DIR)
        return 2

    store = Store(mod_dir, project_path)
    try:
        document = store.ensure_project()
    except Exception as error:
        print("Не удалось подготовить проект схемы: %s" % error)
        traceback.print_exc()
        return 2

    port = find_port(args.port)
    server = ThreadingHTTPServer(("127.0.0.1", port), make_handler(store))
    url = "http://127.0.0.1:%d/" % port
    print("=" * 64)
    print("СхемМастер запущен")
    print("  Редактор: %s" % url)
    print("  Проект:   %s" % project_path)
    print("  Запечь в: %s" % store.baked_path)
    print("  Дней: %s, узлов: %s, стрелок: %s" % (
        len(document.get("days") or {}),
        len(document.get("nodes") or {}),
        len(document.get("edges") or {}),
    ))
    print("Закройте это окно или нажмите Ctrl+C, чтобы остановить.")
    print("=" * 64)
    sys.stdout.flush()
    if not args.no_browser:
        threading.Timer(0.6, lambda: webbrowser.open(url, new=2)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nОстановлено пользователем.")
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
