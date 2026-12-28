# -*- coding: utf-8 -*-
"""Локальный сервер «Штаба мода».

Единая точка входа для команды: база знаний, конструктор вызовов,
проверка сценариев и встроенный «СхемМастер». Сервер слушает только
127.0.0.1 и не требует установки сторонних библиотек.

Запуск:  py -3 app.py
"""

from __future__ import annotations

import argparse
import importlib.util
import json
import mimetypes
import re
import sys
import threading
import time
import traceback
import webbrowser
from datetime import datetime
from http.server import ThreadingHTTPServer
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple
from urllib.parse import urlparse


TOOL_DIR = Path(__file__).resolve().parent
WORKSPACE = TOOL_DIR.parent.parent
WEB_DIR = TOOL_DIR / "web"
ASSETS_DIR = WEB_DIR / "assets"
KNOWLEDGE_PATH = TOOL_DIR / "data" / "knowledge.json"
SCHEM_DIR = TOOL_DIR.parent / "СхемМастер"
SCHEM_WEB_DIR = SCHEM_DIR / "web"

CHANNELS = (
    "sound",
    "sound2",
    "sound3",
    "sound_loop",
    "sound_loop2",
    "sound_loop3",
    "ambience",
    "ambience_2",
    "music",
)
TIME_VALUES = ("day", "sunset", "night", "rain", "prologue")
ACHIEVEMENT_KEYS_FALLBACK = (
    "seledka",
    "handass",
    "post",
    "bkrr",
    "apple",
    "shaokahn",
    "payday",
    "spirt",
    "alarm",
    "zaebist",
)


# ---------------------------------------------------------------------------
# Данные приложения
# ---------------------------------------------------------------------------


def load_knowledge(path: Path = KNOWLEDGE_PATH) -> Dict[str, Any]:
    with path.open("r", encoding="utf-8") as handle:
        document = json.load(handle)
    if not isinstance(document, dict):
        raise ValueError("Файл базы знаний должен содержать JSON-объект")
    if not isinstance(document.get("entries"), list) or not isinstance(document.get("categories"), list):
        raise ValueError("В базе знаний нет списков entries/categories")
    return document


_SCHEMASTER_MODULE = None


def load_schemaster_module():
    """Загружает существующий app.py СхемМастера как модуль, не запуская сервер."""
    global _SCHEMASTER_MODULE
    if _SCHEMASTER_MODULE is not None:
        return _SCHEMASTER_MODULE
    app_path = SCHEM_DIR / "app.py"
    if not app_path.exists():
        raise RuntimeError("Не найден СхемМастер: %s" % app_path)
    spec = importlib.util.spec_from_file_location("wnfh_schemmaster_app", str(app_path))
    if spec is None or spec.loader is None:
        raise RuntimeError("Не удалось загрузить модуль СхемМастера")
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    _SCHEMASTER_MODULE = module
    return module


def _read_text(path: Path) -> str:
    with path.open("r", encoding="utf-8") as handle:
        return handle.read()


def read_achievement_keys(mod_dir: Path) -> List[str]:
    path = mod_dir / "scripts" / "config" / "wnfh_lists.rpy"
    try:
        text = _read_text(path)
        match = re.search(r"wnfh_ach_list\s*=\s*\{(.*?)\n\s{4}\}", text, re.S)
        if match:
            keys = re.findall(r'^\s+"([^"]+)"\s*:\s*\[', match.group(1), re.M)
            if keys:
                return keys
    except Exception:
        pass
    return list(ACHIEVEMENT_KEYS_FALLBACK)


def read_characters(mod_dir: Path) -> Dict[str, Any]:
    path = mod_dir / "scripts" / "config" / "wnfh_characters.rpy"
    order: List[str] = []
    characters: List[Dict[str, str]] = []
    try:
        text = _read_text(path)
        order_match = re.search(r"wnfh_character_order\s*=\s*\[(.*?)\]", text, re.S)
        if order_match:
            order = re.findall(r'"([^"]+)"', order_match.group(1))
        block_match = re.search(r"wnfh_characters\s*=\s*\{(.*?)\n\s{4}\}", text, re.S)
        if block_match:
            for line in block_match.group(1).splitlines():
                match = re.match(
                    r'\s*"([^"]+)"\s*:\s*\[\s*u?"([^"]+)"\s*,\s*"([^"]+)"',
                    line,
                )
                if not match:
                    continue
                tag, name, color = match.groups()
                # Служебный neutral с непечатным названием не показываем в конструкторе.
                if tag == "neutral":
                    continue
                characters.append({"tag": tag, "name": name, "color": color})
    except Exception:
        pass
    return {"order": order, "characters": characters}


def read_project_document(project_path: Path) -> Optional[Dict[str, Any]]:
    try:
        with project_path.open("r", encoding="utf-8") as handle:
            document = json.load(handle)
        return document if isinstance(document, dict) else None
    except Exception:
        return None


def project_summary(project_path: Path) -> Dict[str, Any]:
    document = read_project_document(project_path) or {}
    nodes = document.get("nodes") or {}
    edges = document.get("edges") or {}
    days = set()
    for key in (document.get("days") or {}).keys():
        try:
            days.add(int(key))
        except Exception:
            continue
    for node in nodes.values():
        try:
            days.add(int(node.get("day")))
        except Exception:
            continue
    choice_ids = sorted(
        {
            str(node.get("choice_id"))
            for node in nodes.values()
            if node.get("type") == "choice" and node.get("choice_id")
        }
    )
    return {
        "nodes": len(nodes),
        "edges": len(edges),
        "days": sorted(days),
        "days_count": len(days),
        "choice_ids": choice_ids,
        "generated_at": document.get("generated_at"),
    }


def compact_schemaster_status(scheme_store, project_path: Path) -> Dict[str, Any]:
    status = scheme_store.status()
    summary = project_summary(project_path)
    baked = status.get("baked") if isinstance(status.get("baked"), dict) else None
    return {
        "project_exists": bool(status.get("project_exists")),
        "baked_exists": bool(status.get("baked_exists")),
        "source_stale": bool(status.get("source_stale")),
        "baked_stale": bool(status.get("baked_stale")),
        "baked_matches_project": bool(status.get("baked_matches_project")),
        "fingerprint_error": status.get("fingerprint_error") or "",
        "project_path": status.get("project_path") or "",
        "baked_path": status.get("baked_path") or "",
        "baked": baked,
        "generated_at": summary.get("generated_at"),
        "nodes": summary["nodes"],
        "edges": summary["edges"],
        "days": summary["days"],
        "days_count": summary["days_count"],
        "choice_ids": summary["choice_ids"],
    }


def build_catalog(mod_dir: Path, project_path: Path) -> Dict[str, Any]:
    characters = read_characters(mod_dir)
    choice_ids = project_summary(project_path).get("choice_ids") or []
    return {
        "achievement_keys": read_achievement_keys(mod_dir),
        "channels": list(CHANNELS),
        "time_values": list(TIME_VALUES),
        "relationship_tags": list(characters.get("order") or []),
        "characters": characters.get("characters") or [],
        "choice_ids": choice_ids,
    }


# ---------------------------------------------------------------------------
# Проверка сценария
# ---------------------------------------------------------------------------


def _strip_comment(line: str) -> str:
    """Убирает комментарий, не трогая решётки внутри строковых литералов."""
    quote: Optional[str] = None
    escaped = False
    for index, char in enumerate(line):
        if quote:
            if escaped:
                escaped = False
            elif char == "\\":
                escaped = True
            elif char == quote:
                quote = None
        else:
            if char in ("'", '"'):
                quote = char
            elif char == "#":
                return line[:index]
    return line


def _triple_quote_after(line: str, current: Optional[str]) -> Optional[str]:
    """Отслеживает многострочные docstring-и, чтобы не искать в них вызовы."""
    state = current
    for match in _TRIPLE_TOKEN_RE.finditer(line):
        token = match.group(0)
        if state == token:
            state = None
        elif state is None:
            state = token
    return state


_TRIPLE_TOKEN_RE = re.compile(r'"""|\'\'\'')
_PYTHON_BLOCK_RE = re.compile(
    r"^\s*(?:init\s+-?\d+\s+)?python(?:\s+\w+)*\s*:\s*$"
)
_DIRECT_CALL_RE = re.compile(r"^(?P<name>wnfh_Data\.[A-Za-z_]\w*|wnfh_[A-Za-z_]\w*|nvl_clear)\s*\(")
_TIME_CALL_RE = re.compile(
    r"(?<![\w.])wnfh_set_time\s*\(\s*(?:time_of_day\s*=\s*)?(?P<q>[\"'])(?P<value>.*?)(?P=q)"
)
_MODE_STRING_RE = re.compile(
    r"(?<![\w.])wnfh_set_mode\s*\(\s*(?P<q>[\"'])(?P<value>.*?)(?P=q)"
)
_ACHIEVEMENT_RE = re.compile(
    r"(?<![\w.])wnfh_Data\.get_achievement\s*\(\s*(?P<q>[\"'])(?P<value>[^\"']+)(?P=q)"
)
_TOP_ACHIEVEMENT_RE = re.compile(r"(?<![\w.])wnfh_get_achievement\s*\(")
_RANDOM_STRING_RE = re.compile(
    r"(?<![\w.])wnfh_play_random\s*\(\s*(?P<q>[\"'])(?P<value>[^\"']*)(?P=q)"
)
_LOVE_POINTS_BAD_RE = re.compile(
    r"(?<![\w.])wnfh_Data\.AddLove_points\s*\(\s*(?P<bad>[\"'\[])"
)
_LEGACY_POINTS_RE = re.compile(r"wnfh_Data\.getChoice_result_points\s*\(")
_CHOICE_LITERAL_RE = re.compile(
    r"wnfh_Data\.getChoice_result_(?:number|text)\s*\(\s*(?P<q>[\"'])(?P<value>[^\"']+)(?P=q)"
)
_CHOICE_TITLE_LITERAL_RE = re.compile(
    r"wnfh_Data\.getChoice_text\s*\(\s*(?P<q>[\"'])(?P<value>[^\"']+)(?P=q)"
)
_VOLUME_CHANNEL_RE = re.compile(
    r"(?<![\w.])wnfh_set_volume\s*\(\s*(?P<q>[\"'])(?P<value>[^\"']*)(?P=q)"
)
_VOLUME_VALUE_RE = re.compile(
    r"wnfh_set_volume\s*\(\s*[\"'][^\"']+[\"']\s*,\s*(?:value\s*=\s*)?(?P<num>-?\d+(?:\.\d+)?)"
)
_FLAGSET_COMPARISON_RE = re.compile(r"wnfh_Data\.FlagSet\s*\([^\n]*\)\s*==")
_SCREEN_DOLLAR_RE = re.compile(r"\$\s*call\s+screen\s+wnfh_time_skip\s*\(")
_SCREEN_AS_FUNCTION_RE = re.compile(r"(?<![\w.])\$?\s*wnfh_time_skip\s*\(")


class AuditContext:
    def __init__(
        self,
        knowledge: Dict[str, Any],
        achievement_keys: Sequence[str],
        choice_ids: Optional[Sequence[str]] = None,
    ):
        self.knowledge = knowledge
        self.achievement_keys = set(achievement_keys)
        self.choice_ids = set(choice_ids or [])
        self.functions = [entry for entry in knowledge.get("entries", []) if entry.get("type") == "function"]
        self.call_names = {entry.get("call_name") or entry.get("name") for entry in self.functions}
        self.entries_by_call_name = {
            entry.get("call_name") or entry.get("name"): entry for entry in self.functions
        }
        self.usage = {name: 0 for name in self.call_names if isinstance(name, str)}
        usage_names = sorted(
            (name for name in self.call_names if isinstance(name, str)),
            key=len,
            reverse=True,
        )
        self.usage_pattern = (
            re.compile(
                r"(?<![\w.])(?P<name>"
                + "|".join(re.escape(name) for name in usage_names)
                + r")\s*\("
            )
            if usage_names
            else None
        )
        self.usage_hints = tuple(
            sorted(
                {
                    name.split("_", 1)[0] + "_" if "_" in name else name
                    for name in usage_names
                }
            )
        )


def _issue(
    issues: List[Dict[str, Any]],
    severity: str,
    code: str,
    file_path: str,
    line_no: int,
    function: str,
    message: str,
    hint: str,
    excerpt: str,
) -> None:
    issues.append(
        {
            "severity": severity,
            "code": code,
            "file": file_path,
            "line": line_no,
            "function": function,
            "message": message,
            "hint": hint,
            "excerpt": excerpt[:180],
        }
    )


def audit_file(path: Path, relative_name: str, context: AuditContext) -> Tuple[int, List[Dict[str, Any]]]:
    issues: List[Dict[str, Any]] = []
    scanned_lines = 0
    python_indent: Optional[int] = None
    triple: Optional[str] = None
    try:
        lines = path.read_text(encoding="utf-8").splitlines()
    except Exception:
        return 0, issues

    for line_no, raw in enumerate(lines, 1):
        scanned_lines += 1
        line = raw
        had_triple = triple is not None
        triple = _triple_quote_after(line, triple)
        if had_triple:
            continue
        code = _strip_comment(line)
        stripped = code.strip()
        if not stripped:
            # Пустая строка не завершает python-блок.
            continue
        if triple is not None:
            # Строка открыла docstring — код до неё в сценариях не встречается.
            continue

        indent = len(code) - len(code.lstrip(" \t"))
        if python_indent is not None and indent <= python_indent:
            python_indent = None

        # Учитываем использования функции в активном коде (без комментариев/docstring-ов).
        if context.usage_pattern is not None and any(
            marker in code for marker in context.usage_hints
        ):
            for match in context.usage_pattern.finditer(code):
                call_name = match.group("name")
                context.usage[call_name] = context.usage.get(call_name, 0) + 1

        if _PYTHON_BLOCK_RE.match(code):
            python_indent = indent
            continue

        # Экран таймскипа — не Python-функция.
        if _SCREEN_DOLLAR_RE.search(code):
            _issue(
                issues,
                "error",
                "screen_with_dollar",
                relative_name,
                line_no,
                "wnfh_time_skip",
                "Экран таймскипа вызван с $.",
                "Уберите $ и используйте: call screen wnfh_time_skip(...).",
                stripped,
            )
        elif _SCREEN_AS_FUNCTION_RE.search(code) and "call screen" not in code and not code.lstrip().startswith("screen "):
            if not re.search(r"screen\s+wnfh_time_skip|def\s+wnfh_time_skip", code):
                _issue(
                    issues,
                    "error",
                    "screen_as_function",
                    relative_name,
                    line_no,
                    "wnfh_time_skip",
                    "wnfh_time_skip вызван как Python-функция.",
                    "Таймскип вызывается только как экран: call screen wnfh_time_skip(...).",
                    stripped,
                )

        # Вызов функции в начале строки без $ (вне python-блока).
        if python_indent is None:
            direct = _DIRECT_CALL_RE.match(stripped)
            if direct:
                name = direct.group("name")
                entry = context.entries_by_call_name.get(name)
                if entry is not None and entry.get("kind") != "screen":
                    _issue(
                        issues,
                        "error",
                        "missing_dollar",
                        relative_name,
                        line_no,
                        name,
                        "Вызов функции Python начинается без $.",
                        "Поставьте $ перед вызовом: $ %s(...)." % name,
                        stripped,
                    )

        # Тема дня/суток.
        for match in _TIME_CALL_RE.finditer(code):
            value = match.group("value")
            if value not in TIME_VALUES:
                _issue(
                    issues,
                    "error",
                    "invalid_time",
                    relative_name,
                    line_no,
                    "wnfh_set_time",
                    "Недопустимое значение времени суток: %r." % value,
                    "Допустимы только: %s." % ", ".join('"%s"' % item for item in TIME_VALUES),
                    stripped,
                )

        for match in _MODE_STRING_RE.finditer(code):
            _issue(
                issues,
                "error",
                "mode_as_string",
                relative_name,
                line_no,
                "wnfh_set_mode",
                "Режим передан строкой: %r." % match.group("value"),
                "Используйте идентификаторы adv или nvl без кавычек: $ wnfh_set_mode(nvl).",
                stripped,
            )

        # Достижения.
        for match in _ACHIEVEMENT_RE.finditer(code):
            value = match.group("value")
            if value not in context.achievement_keys:
                _issue(
                    issues,
                    "error",
                    "unknown_achievement",
                    relative_name,
                    line_no,
                    "wnfh_Data.get_achievement",
                    "Достижение %r не найдено в wnfh_ach_list." % value,
                    "Сверьте ключ со списком wnfh_ach_list в scripts/config/wnfh_lists.rpy.",
                    stripped,
                )
        if _TOP_ACHIEVEMENT_RE.search(code) and not re.search(r"def\s+wnfh_get_achievement", code):
            _issue(
                issues,
                "error",
                "legacy_achievement_call",
                relative_name,
                line_no,
                "wnfh_Data.get_achievement",
                "Встретился вызов устаревшего имени wnfh_get_achievement.",
                "В основном сценарии используйте $ wnfh_Data.get_achievement(\"ключ\").",
                stripped,
            )

        # Случайный звук: аргумент-строка вместо списка.
        for match in _RANDOM_STRING_RE.finditer(code):
            _issue(
                issues,
                "error",
                "random_without_list",
                relative_name,
                line_no,
                "wnfh_play_random",
                "В wnfh_play_random передана строка вместо списка.",
                "Передайте список: $ wnfh_play_random([wnfh_sfx_list[\"meow1\"], wnfh_sfx_list[\"meow2\"]]).",
                stripped,
            )

        if _LOVE_POINTS_BAD_RE.search(code):
            _issue(
                issues,
                "error",
                "love_points_not_dict",
                relative_name,
                line_no,
                "wnfh_Data.AddLove_points",
                "В AddLove_points передан не словарь.",
                "Используйте фигурные скобки и пары «тег: число»: $ wnfh_Data.AddLove_points({\"kat\": 1}).",
                stripped,
            )

        if _LEGACY_POINTS_RE.search(code):
            _issue(
                issues,
                "error",
                "legacy_points_method",
                relative_name,
                line_no,
                "wnfh_Data.getChoice_result_points",
                "Вызван нерабочий унаследованный метод getChoice_result_points.",
                "В текущем коде он всегда выбрасывает исключение. Для суммы используйте getChoice_points_sum.",
                stripped,
            )

        for match in _VOLUME_CHANNEL_RE.finditer(code):
            channel = match.group("value")
            if channel not in CHANNELS:
                _issue(
                    issues,
                    "error",
                    "unknown_channel",
                    relative_name,
                    line_no,
                    "wnfh_set_volume",
                    "Неизвестный аудиоканал: %r." % channel,
                    "Допустимые каналы: %s." % ", ".join(CHANNELS),
                    stripped,
                )
        for match in _VOLUME_VALUE_RE.finditer(code):
            try:
                volume = float(match.group("num"))
            except ValueError:
                continue
            if volume < 0.0 or volume > 1.0:
                _issue(
                    issues,
                    "warning",
                    "volume_out_of_range",
                    relative_name,
                    line_no,
                    "wnfh_set_volume",
                    "Громкость вне рекомендуемого диапазона 0.0–1.0: %s." % match.group("num"),
                    "Код не ограничивает значение; используйте диапазон 0.0–1.0 осознанно.",
                    stripped,
                )

        if context.choice_ids:
            for pattern in (_CHOICE_LITERAL_RE, _CHOICE_TITLE_LITERAL_RE):
                for match in pattern.finditer(code):
                    choice_id = match.group("value")
                    if choice_id not in context.choice_ids:
                        _issue(
                            issues,
                            "warning",
                            "unknown_choice_id",
                            relative_name,
                            line_no,
                            "getChoice_result_number",
                            "ID выбора %r не найден в текущей схеме." % choice_id,
                            "Проверьте ID в метаданных вызова wnfh_choice или в СхемМастере.",
                            stripped,
                        )

        if _FLAGSET_COMPARISON_RE.search(code):
            _issue(
                issues,
                "warning",
                "flagset_comparison",
                relative_name,
                line_no,
                "wnfh_Data.FlagSet",
                "Результат FlagSet сравнивается с помощью ==.",
                "Сравнение ничего не меняет. Для установки оставьте $ wnfh_Data.FlagSet(\"флаг\"), для проверки используйте FlagGet.",
                stripped,
            )

    return scanned_lines, issues


def audit_mod(
    mod_dir: Path,
    knowledge: Dict[str, Any],
    catalog: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    catalog = catalog or {}
    context = AuditContext(
        knowledge,
        catalog.get("achievement_keys") or ACHIEVEMENT_KEYS_FALLBACK,
        catalog.get("choice_ids") or [],
    )
    days_dir = mod_dir / "scripts" / "days"
    files = sorted(days_dir.rglob("*.rpy")) if days_dir.exists() else []
    all_issues: List[Dict[str, Any]] = []
    scanned_lines = 0
    for path in files:
        relative = path.relative_to(mod_dir / "scripts").as_posix()
        count, issues = audit_file(path, relative, context)
        scanned_lines += count
        all_issues.extend(issues)

    severity_rank = {"error": 0, "warning": 1, "info": 2}
    all_issues.sort(
        key=lambda item: (
            severity_rank.get(item["severity"], 9),
            item["file"],
            item["line"],
            item["code"],
        )
    )
    by_severity = {"error": 0, "warning": 0, "info": 0}
    for issue in all_issues:
        by_severity[issue["severity"]] = by_severity.get(issue["severity"], 0) + 1
    return {
        "generated_at": datetime.now().astimezone().isoformat(timespec="seconds"),
        "scope": "scripts/days/**/*.rpy (кроме комментариев и docstring-ов)",
        "scanned_files": len(files),
        "scanned_lines": scanned_lines,
        "summary": {
            "total": len(all_issues),
            "by_severity": by_severity,
        },
        "issues": all_issues,
        "usage": {
            name: count
            for name, count in sorted(context.usage.items(), key=lambda pair: (-pair[1], pair[0]))
        },
        "disclaimer": (
            "Это эвристическая проверка по шаблонам, а не полноценный разбор Ren'Py/Python. "
            "Она не заменяет запуск игры, Shift+R и Ren'Py lint; неоднозначные случаи лучше "
            "проверять вручную."
        ),
    }


# ---------------------------------------------------------------------------
# HTTP-сервер
# ---------------------------------------------------------------------------


def hub_bootstrap_payload(scheme_store, mod_dir: Path, project_path: Path) -> Dict[str, Any]:
    knowledge = load_knowledge()
    catalog = build_catalog(mod_dir, project_path)
    schemes = compact_schemaster_status(scheme_store, project_path)
    audit = audit_mod(mod_dir, knowledge, catalog)
    functions = [entry for entry in knowledge.get("entries", []) if entry.get("type") == "function"]
    articles = [entry for entry in knowledge.get("entries", []) if entry.get("type") == "article"]
    return {
        "app": {
            "name": "Штаб мода",
            "subtitle": "Мы не отсюда",
            "version": "1.0.0",
            "verified_at": knowledge.get("verified_at"),
        },
        "knowledge": knowledge,
        "catalog": catalog,
        "stats": {
            "functions": len(functions),
            "articles": len(articles),
            "documents": len(functions) + len(articles),
            "categories": len(knowledge.get("categories", [])),
            "scheme_nodes": schemes.get("nodes", 0),
            "scheme_edges": schemes.get("edges", 0),
            "scheme_days": schemes.get("days_count", 0),
        },
        "schemaster": schemes,
        "audit_summary": audit.get("summary"),
    }


def hub_status_payload(scheme_store, project_path: Path) -> Dict[str, Any]:
    schemes = compact_schemaster_status(scheme_store, project_path)
    return {
        "schemaster": schemes,
        "stats": {
            "scheme_nodes": schemes.get("nodes", 0),
            "scheme_edges": schemes.get("edges", 0),
            "scheme_days": schemes.get("days_count", 0),
        },
    }


def _mime_for(target: Path) -> str:
    content_type = mimetypes.guess_type(str(target))[0] or "application/octet-stream"
    if target.suffix == ".js":
        content_type = "application/javascript"
    elif target.suffix == ".css":
        content_type = "text/css"
    elif target.suffix == ".html":
        content_type = "text/html"
    elif target.suffix == ".svg":
        content_type = "image/svg+xml"
    elif target.suffix in (".json", ".md", ".txt"):
        content_type = "text/plain"
    if content_type.startswith("text/") or content_type in ("application/javascript", "image/svg+xml", "application/json"):
        return content_type + "; charset=utf-8"
    return content_type


def make_hub_handler(scheme_store, mod_dir: Path, project_path: Path):
    """Наследует обработчик СхемМастера и добавляет к нему маршруты Штаба."""
    schemaster = load_schemaster_module()
    BaseHandler = schemaster.make_handler(scheme_store)

    class HubHandler(BaseHandler):
        server_version = "WnfhHub/1.0"

        def _send_bytes(self, status_code: int, content: bytes, content_type: str):
            self.send_response(status_code)
            self.send_header("Content-Type", content_type)
            self.send_header("Content-Length", str(len(content)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(content)

        def _serve_hub_file(self, relative: str, base_dir: Optional[Path] = None):
            if not relative:
                relative = "index.html"
            if ".." in relative or "\\" in relative or relative.startswith("/"):
                self.send_error(404)
                return
            base = (base_dir or WEB_DIR).resolve()
            target = (base / relative).resolve()
            try:
                target.relative_to(base)
            except Exception:
                self.send_error(404)
                return
            if not target.is_file():
                self.send_error(404)
                return
            self._send_bytes(200, target.read_bytes(), _mime_for(target))

        def _serve_schemes_page(self):
            target = SCHEM_WEB_DIR / "index.html"
            if not target.is_file():
                self.send_error(404)
                return
            self._send_bytes(200, target.read_bytes(), "text/html; charset=utf-8")

        def do_GET(self):
            parsed = urlparse(self.path)
            path = parsed.path
            try:
                if path in ("/", "/index.html"):
                    self._serve_hub_file("index.html")
                    return
                if path.startswith("/assets/"):
                    self._serve_hub_file(path[len("/assets/"):], ASSETS_DIR)
                    return
                if path in ("/tools/schemes", "/tools/schemes/"):
                    self._serve_schemes_page()
                    return
                if path == "/api/hub/bootstrap":
                    self._send_json(200, hub_bootstrap_payload(scheme_store, mod_dir, project_path))
                    return
                if path == "/api/hub/status":
                    self._send_json(200, hub_status_payload(scheme_store, project_path))
                    return
                if path == "/api/hub/audit":
                    knowledge = load_knowledge()
                    catalog = build_catalog(mod_dir, project_path)
                    self._send_json(200, audit_mod(mod_dir, knowledge, catalog))
                    return
                if path == "/api/hub/health":
                    self._send_json(
                        200,
                        {
                            "ok": True,
                            "knowledge": str(KNOWLEDGE_PATH),
                            "mod": str(mod_dir),
                            "schemes": str(SCHEM_DIR),
                        },
                    )
                    return
                super().do_GET()
            except Exception as error:
                traceback.print_exc()
                self._send_json(500, {"error": "%s" % error})

        def do_POST(self):
            parsed = urlparse(self.path)
            if parsed.path.startswith("/api/hub/"):
                self._send_json(405, {"error": "Метод не поддерживается: Штаб работает только на чтение."})
                return
            super().do_POST()

    return HubHandler


def parse_args(argv: Optional[Sequence[str]] = None):
    parser = argparse.ArgumentParser(
        description="Штаб мода — база знаний, инструменты и СхемМастер в одном приложении"
    )
    parser.add_argument(
        "--mod",
        default=None,
        help="Папка wnfh/ мода (по умолчанию .../Мы не отсюда/wnfh)",
    )
    parser.add_argument(
        "--project",
        default=None,
        help="Файл проекта СхемМастера (по умолчанию СхемМастер/wnfh_scheme.project.json)",
    )
    parser.add_argument(
        "--port",
        type=int,
        default=8766,
        help="Порт (по умолчанию 8766; при занятости берётся следующий)",
    )
    parser.add_argument("--no-browser", action="store_true", help="Не открывать браузер автоматически")
    return parser.parse_args(argv)


def main(argv: Optional[Sequence[str]] = None) -> int:
    args = parse_args(argv)
    schemaster = load_schemaster_module()
    mod_dir = Path(args.mod).resolve() if args.mod else (WORKSPACE / "Мы не отсюда" / "wnfh").resolve()
    project_path = (
        Path(args.project).resolve()
        if args.project
        else (SCHEM_DIR / "wnfh_scheme.project.json").resolve()
    )
    if not mod_dir.exists():
        print("Папка мода не найдена: %s" % mod_dir)
        return 2
    if not (SCHEM_DIR / "app.py").exists() or not (SCHEM_DIR / "web" / "index.html").exists():
        print("Не найден СхемМастер рядом со Штабом: %s" % SCHEM_DIR)
        return 2
    try:
        knowledge = load_knowledge()
    except Exception as error:
        print("Не удалось прочитать базу знаний %s: %s" % (KNOWLEDGE_PATH, error))
        traceback.print_exc()
        return 2
    if not WEB_DIR.exists():
        print("Не найдена папка web: %s" % WEB_DIR)
        return 2

    scheme_store = schemaster.Store(mod_dir, project_path)
    try:
        port = schemaster.find_port(args.port)
    except Exception as error:
        print("Не удалось подобрать свободный порт: %s" % error)
        return 2
    handler = make_hub_handler(scheme_store, mod_dir, project_path)
    server = ThreadingHTTPServer(("127.0.0.1", port), handler)
    server.daemon_threads = True
    url = "http://127.0.0.1:%d/" % port
    functions = [entry for entry in knowledge.get("entries", []) if entry.get("type") == "function"]
    articles = [entry for entry in knowledge.get("entries", []) if entry.get("type") == "article"]
    print("=" * 68)
    print("Штаб мода запущен")
    print("  Приложение:  %s" % url)
    print("  СхемМастер:  %s/tools/schemes/" % url.rstrip("/"))
    print("  База знаний: %s" % KNOWLEDGE_PATH)
    print("  Мод:         %s" % mod_dir)
    print("  Проект схемы:%s" % project_path)
    print("  Материалов:  %d (функций: %d, статей: %d)" % (len(functions) + len(articles), len(functions), len(articles)))
    print("Закройте это окно или нажмите Ctrl+C, чтобы остановить.")
    print("=" * 68)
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
