# -*- coding: utf-8 -*-
"""Сборка, наложение ручных правок, проверка и запекание JSON-схемы."""

from __future__ import annotations

import copy
import json
import os
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional, Sequence, Tuple

from . import generator, layout


TOOL_NAME = "СхемМастер"
TOOL_VERSION = "1.0.0"
FORMAT = "wnfh-scheme"
SCHEMA_VERSION = 1
GAME_VERSION = 2


class SchemaError(Exception):
    pass


def day_title(day: Any) -> str:
    try:
        day_int = int(day)
    except Exception:
        return ""
    if day_int == 0:
        return "Пролог"
    return "День %d" % day_int


def utc_now() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def empty_overrides() -> Dict[str, Any]:
    return {
        "positions": {},
        "hidden_nodes": [],
        "titles": {},
        "deleted_edges": [],
        "manual_edges": {},
        "offsets": {},
    }


def normalize_overrides(raw: Any) -> Dict[str, Any]:
    result = empty_overrides()
    if not isinstance(raw, dict):
        return result
    positions = raw.get("positions")
    if isinstance(positions, dict):
        for node_id, position in positions.items():
            if not isinstance(position, dict):
                continue
            try:
                result["positions"]["%s" % node_id] = {
                    "x": int(round(float(position.get("x", 0)))),
                    "y": int(round(float(position.get("y", 0)))),
                }
            except Exception:
                pass
    hidden = raw.get("hidden_nodes")
    if isinstance(hidden, list):
        seen = set()
        for node_id in hidden:
            node_id = "%s" % node_id
            if node_id not in seen:
                seen.add(node_id)
                result["hidden_nodes"].append(node_id)
    titles = raw.get("titles")
    if isinstance(titles, dict):
        for node_id, title in titles.items():
            if title is None:
                continue
            title = "%s" % title
            if title:
                result["titles"]["%s" % node_id] = title
    deleted = raw.get("deleted_edges")
    if isinstance(deleted, list):
        seen = set()
        for edge_id in deleted:
            edge_id = "%s" % edge_id
            if edge_id not in seen:
                seen.add(edge_id)
                result["deleted_edges"].append(edge_id)
    manual = raw.get("manual_edges")
    if isinstance(manual, dict):
        for _stored_id, edge in manual.items():
            normalized = normalize_manual_edge(edge)
            if normalized is not None:
                result["manual_edges"][normalized["id"]] = normalized
    offsets = raw.get("offsets")
    if isinstance(offsets, dict):
        for day_key, offset in offsets.items():
            if not isinstance(offset, dict):
                continue
            try:
                result["offsets"]["%s" % day_key] = {
                    "x": int(round(float(offset.get("x", 0)))),
                    "y": int(round(float(offset.get("y", 0)))),
                }
            except Exception:
                pass
    return result


def edge_option_token(option: Any) -> str:
    if option is None:
        return "-"
    return "%s" % option


def canonical_edge_id(source: Any, option: Any, target: Any) -> str:
    return "edge|%s|%s|%s" % (source, edge_option_token(option), target)


def normalize_manual_edge(edge: Any) -> Optional[Dict[str, Any]]:
    if not isinstance(edge, dict):
        return None
    source = edge.get("from")
    target = edge.get("to")
    if source is None or target is None:
        return None
    source = "%s" % source
    target = "%s" % target
    option = edge.get("option")
    if option is not None:
        option = "%s" % option
    try:
        day = int(edge.get("day"))
    except Exception:
        day = None
    replaces = edge.get("replaces")
    clean_replaces: List[str] = []
    if isinstance(replaces, list):
        seen = set()
        for item in replaces:
            item = "%s" % item
            if item not in seen:
                seen.add(item)
                clean_replaces.append(item)
    return {
        "id": canonical_edge_id(source, option, target),
        "from": source,
        "to": target,
        "option": option,
        "day": day,
        "manual": True,
        "replaces": clean_replaces,
    }


def geometry_key(edge: Dict[str, Any], grouped: bool) -> tuple:
    if grouped:
        return ("g", edge.get("from"), edge.get("to"))
    return ("e", edge.get("from"), edge.get("option"), edge.get("to"))


def _apply_layout_shift_to_overrides(overrides: Dict[str, Any], day: int, day_nodes: Dict[str, Any], layout_result: Dict[str, Any]) -> None:
    shift = layout_result.get("origin_shift") or {}
    try:
        shift_x = int(shift.get("x", 0))
        shift_y = int(shift.get("y", 0))
    except Exception:
        return
    if not shift_x and not shift_y:
        return
    offsets = overrides.setdefault("offsets", {})
    day_key = "%s" % day
    old_offset = offsets.get(day_key) or {}
    offsets[day_key] = {
        "x": int(round(old_offset.get("x", 0))) + shift_x,
        "y": int(round(old_offset.get("y", 0))) + shift_y,
    }
    positions = overrides.get("positions") or {}
    for node_id in day_nodes.keys():
        if node_id in positions:
            positions[node_id]["x"] = int(round(positions[node_id].get("x", 0))) + shift_x
            positions[node_id]["y"] = int(round(positions[node_id].get("y", 0))) + shift_y


def source_is_grouped(node: Optional[Dict[str, Any]]) -> bool:
    return bool(node and node.get("type") == "choice" and not node.get("branching", True))


def compose_schema(raw: Dict[str, Any], existing_schema: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    existing_schema = existing_schema if isinstance(existing_schema, dict) else {}
    overrides = normalize_overrides(existing_schema.get("overrides"))
    old_nodes = existing_schema.get("nodes") if isinstance(existing_schema.get("nodes"), dict) else {}
    old_edges = existing_schema.get("edges") if isinstance(existing_schema.get("edges"), dict) else {}
    old_source = existing_schema.get("source") if isinstance(existing_schema.get("source"), dict) else {}

    nodes: Dict[str, Dict[str, Any]] = copy.deepcopy(raw.get("nodes") or {})
    hidden = set(overrides["hidden_nodes"])
    for node_id, node in nodes.items():
        node["original_title"] = node.get("title", "")
        if node_id in overrides["titles"]:
            node["title"] = overrides["titles"][node_id]
            node["title_overridden"] = True
        else:
            node["title_overridden"] = False
        node["hidden"] = node_id in hidden

    all_edges = copy.deepcopy(raw.get("all_edges") or {})
    auto_selected = raw.get("edges") or {}
    deleted = set(overrides["deleted_edges"])
    diagnostics: List[Dict[str, Any]] = []
    auto_ids_seen = set()

    def endpoints_valid(edge: Dict[str, Any]) -> bool:
        source = edge.get("from")
        target = edge.get("to")
        if source not in nodes or target not in nodes:
            return False
        if source == target:
            return False
        source_node = nodes[source]
        target_node = nodes[target]
        if source_node.get("day") != target_node.get("day"):
            return False
        return True

    # Сначала автоматические стрелки, пережившие ручные удаления.
    auto_survivors = []
    for edge_id, edge in auto_selected.items():
        auto_ids_seen.add(edge_id)
        if edge_id in deleted:
            continue
        if not endpoints_valid(edge):
            continue
        auto_survivors.append(edge)
    auto_survivors.sort(key=lambda item: (item.get("order", 0), item.get("id", "")))

    auto_groups: Dict[tuple, List[Dict[str, Any]]] = {}
    auto_group_order: List[tuple] = []
    for edge in auto_survivors:
        grouped = source_is_grouped(nodes.get(edge.get("from")))
        key = geometry_key(edge, grouped)
        if key not in auto_groups:
            auto_groups[key] = []
            auto_group_order.append(key)
        auto_groups[key].append(edge)

    auto_edges: Dict[tuple, Dict[str, Any]] = {}
    for key in auto_group_order:
        group = auto_groups[key]
        group_sorted = sorted(group, key=lambda item: (item.get("order", 0), item.get("id", "")))
        representative = copy.deepcopy(group_sorted[0])
        representative["manual"] = False
        representative["collapsed_from"] = [item.get("id") for item in group_sorted]
        representative["replaces"] = []
        auto_edges[key] = representative

    # Ручные стрелки имеют приоритет над автоматической группой с той же геометрией.
    manual_groups: Dict[tuple, Dict[str, Any]] = {}
    for stored_id in sorted(overrides["manual_edges"].keys()):
        edge = copy.deepcopy(overrides["manual_edges"][stored_id])
        if not endpoints_valid(edge):
            diagnostics.append(
                {
                    "level": "warning",
                    "message": "Ручная связь «%s» не попала в схему: узлы удалены, скрыты или находятся в разных днях." % stored_id,
                }
            )
            continue
        source_node = nodes.get(edge.get("from"))
        edge["day"] = source_node.get("day")
        grouped = source_is_grouped(source_node)
        key = geometry_key(edge, grouped)
        if key in manual_groups:
            continue
        edge["id"] = canonical_edge_id(edge.get("from"), edge.get("option"), edge.get("to"))
        edge["manual"] = True
        edge["collapsed_from"] = []
        manual_groups[key] = edge

    final_edges_sorted: List[Tuple[int, int, Dict[str, Any]]] = []
    for key in auto_group_order:
        if key in manual_groups:
            continue
        edge = auto_edges[key]
        final_edges_sorted.append((0, edge.get("order", 0), edge))
    for key in sorted(manual_groups.keys()):
        edge = manual_groups[key]
        final_edges_sorted.append((1, 0, edge))
    final_edges_sorted.sort(key=lambda item: (item[0], item[1], item[2].get("id", "")))
    final_edges: Dict[str, Dict[str, Any]] = {}
    for order, (_group, _old_order, edge) in enumerate(final_edges_sorted, start=1):
        edge["order"] = order
        final_edges[edge["id"]] = edge

    orphan_messages: List[str] = []
    for node_id in sorted(overrides["positions"].keys()):
        if node_id not in nodes:
            orphan_messages.append("Ручная позиция для исчезнувшего узла: %s" % node_id)
    for node_id in sorted(overrides["titles"].keys()):
        if node_id not in nodes:
            orphan_messages.append("Ручной заголовок для исчезнувшего узла: %s" % node_id)
    for node_id in sorted(hidden):
        if node_id not in nodes:
            orphan_messages.append("Скрытый узел исчез из сценария: %s" % node_id)
    for edge_id in sorted(deleted):
        if edge_id not in auto_ids_seen:
            orphan_messages.append("Удалённая стрелка больше не существует в сценарии: %s" % edge_id)

    days_int = set()
    for day in (raw.get("days") or {}).keys():
        try:
            days_int.add(int(day))
        except Exception:
            pass
    for node in nodes.values():
        try:
            days_int.add(int(node.get("day")))
        except Exception:
            pass
    days = {}
    for day in sorted(days_int):
        days[str(day)] = True

    all_edges_list = list(all_edges.values())
    all_edges_by_day: Dict[int, List[Dict[str, Any]]] = {}
    for edge in all_edges_list:
        try:
            day_value = int(edge.get("day"))
        except Exception:
            continue
        all_edges_by_day.setdefault(day_value, []).append(edge)

    layouts: Dict[str, Any] = {}
    for day in sorted(days_int):
        day_key = str(day)
        day_nodes = {
            node_id: node
            for node_id, node in nodes.items()
            if _safe_int(node.get("day")) == day
        }
        day_edges = [
            edge for edge in final_edges.values() if _safe_int(edge.get("day")) == day
        ]
        day_all_edges = all_edges_by_day.get(day, [])
        day_layout = layout.compute_day_layout(
            day,
            day_nodes,
            day_all_edges,
            day_edges,
            overrides["positions"],
            (overrides.get("offsets") or {}).get(day_key),
        )
        _apply_layout_shift_to_overrides(overrides, day, day_nodes, day_layout)
        layouts[day_key] = day_layout

    added_nodes = sorted(set(nodes.keys()) - set(old_nodes.keys()))
    removed_nodes = sorted(set(old_nodes.keys()) - set(nodes.keys()))
    added_edges = sorted(set(final_edges.keys()) - set(old_edges.keys()))
    removed_edges = sorted(set(old_edges.keys()) - set(final_edges.keys()))
    report = {
        "source_changed": bool(old_source.get("fingerprint")) and old_source.get("fingerprint") != (raw.get("source") or {}).get("fingerprint"),
        "added_nodes": added_nodes,
        "removed_nodes": removed_nodes,
        "added_edges": added_edges,
        "removed_edges": removed_edges,
        "orphan_overrides": orphan_messages + [item["message"] for item in diagnostics],
        "days": sorted(days_int),
        "node_count": len(nodes),
        "edge_count": len(final_edges),
    }

    characters: Dict[str, Any] = {}
    for tag, info in (raw.get("characters_data") or {}).items():
        try:
            characters[tag] = {"name": info[0], "color": info[1]}
        except Exception:
            pass

    schema = {
        "format": FORMAT,
        "schema_version": SCHEMA_VERSION,
        "game_version": GAME_VERSION,
        "generator": {"name": TOOL_NAME, "version": TOOL_VERSION},
        "generated_at": utc_now(),
        "source": raw.get("source") or {},
        "days": days,
        "characters": characters,
        "nodes": nodes,
        "edges": final_edges,
        "all_edges": all_edges,
        "layouts": layouts,
        "overrides": overrides,
        "stats": {
            "days": len(days_int),
            "nodes": len(nodes),
            "visible_nodes": sum(1 for node in nodes.values() if not node.get("hidden")),
            "edges": len(final_edges),
            "files": raw.get("files_count", 0),
        },
        "report": report,
        "validation": validate_schema_dict({"nodes": nodes, "edges": final_edges, "layouts": layouts, "days": days, "all_edges": all_edges}),
    }
    return schema


def _safe_int(value: Any) -> Optional[int]:
    try:
        return int(value)
    except Exception:
        return None


def generate_schema(mod_dir: Path, existing_schema: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    raw = generator.generate_raw(mod_dir)
    return compose_schema(raw, existing_schema)


def current_fingerprint(mod_dir: Path) -> str:
    scripts_dir = Path(mod_dir) / "scripts"
    chars = generator.read_characters(scripts_dir / "config" / "wnfh_characters.rpy")
    sources = generator.discover_day_sources(scripts_dir / "days")
    digest, _files, _text_digest = generator.fingerprint(sources, chars)
    return digest


def source_is_stale(schema: Dict[str, Any], mod_dir: Path) -> bool:
    stored = (schema.get("source") or {}).get("fingerprint")
    if not stored:
        return True
    try:
        return current_fingerprint(Path(mod_dir)) != stored
    except Exception:
        return True


def _nodes_for_day(schema: Dict[str, Any], day: int) -> Dict[str, Dict[str, Any]]:
    return {
        node_id: node
        for node_id, node in (schema.get("nodes") or {}).items()
        if _safe_int(node.get("day")) == day
    }


def _edges_for_day(schema: Dict[str, Any], day: int) -> List[Dict[str, Any]]:
    return [
        edge
        for edge in (schema.get("edges") or {}).values()
        if _safe_int(edge.get("day")) == day
    ]


def recompute_layouts(schema: Dict[str, Any], only_stale: bool = False) -> Dict[str, Any]:
    overrides = normalize_overrides(schema.get("overrides"))
    nodes = schema.get("nodes") or {}
    edges = schema.get("edges") or {}
    all_edges = list((schema.get("all_edges") or {}).values())
    layouts = schema.get("layouts") if isinstance(schema.get("layouts"), dict) else {}
    days = set()
    for day in (schema.get("days") or {}).keys():
        value = _safe_int(day)
        if value is not None:
            days.add(value)
    for node in nodes.values():
        value = _safe_int(node.get("day"))
        if value is not None:
            days.add(value)
    result: Dict[str, Any] = {}
    for day in sorted(days):
        day_nodes = _nodes_for_day(schema, day)
        day_edges = _edges_for_day(schema, day)
        day_all_edges = [edge for edge in all_edges if _safe_int(edge.get("day")) == day]
        day_layout = layout.compute_day_layout(
            day,
            day_nodes,
            day_all_edges,
            day_edges,
            overrides["positions"],
            (overrides.get("offsets") or {}).get(str(day)),
        )
        _apply_layout_shift_to_overrides(overrides, day, day_nodes, day_layout)
        result[str(day)] = day_layout
    schema["layouts"] = result
    schema["overrides"] = overrides
    return schema


def relayout_day(schema: Dict[str, Any], day: int) -> Dict[str, Any]:
    overrides = normalize_overrides(schema.get("overrides"))
    schema["overrides"] = overrides
    day_nodes = _nodes_for_day(schema, day)
    day_edges = _edges_for_day(schema, day)
    day_all_edges = [
        edge
        for edge in (schema.get("all_edges") or {}).values()
        if _safe_int(edge.get("day")) == day
    ]
    layout_result = layout.compute_day_layout(
        day,
        day_nodes,
        day_all_edges,
        day_edges,
        overrides["positions"],
        (overrides.get("offsets") or {}).get(str(day)),
    )
    _apply_layout_shift_to_overrides(overrides, day, day_nodes, layout_result)
    layouts = schema.get("layouts") if isinstance(schema.get("layouts"), dict) else {}
    layouts[str(day)] = layout_result
    schema["layouts"] = layouts
    schema["overrides"] = overrides
    schema["validation"] = validate_schema_dict(schema)
    return layout_result


def validate_schema_dict(schema: Dict[str, Any]) -> List[Dict[str, Any]]:
    issues: List[Dict[str, Any]] = []
    nodes = schema.get("nodes") or {}
    edges = schema.get("edges") or {}
    layouts = schema.get("layouts") or {}

    for node_id, node in nodes.items():
        if node.get("id") != node_id:
            issues.append({"level": "warning", "message": "ID узла не совпадает с ключом: %s" % node_id})
        if node.get("type") not in ("choice", "flag", "points"):
            issues.append({"level": "warning", "message": "Неизвестный тип узла %s: %s" % (node_id, node.get("type"))})

    seen_geometry: Dict[tuple, str] = {}
    for edge_id, edge in edges.items():
        source = edge.get("from")
        target = edge.get("to")
        day = _safe_int(edge.get("day"))
        if source not in nodes:
            issues.append({"level": "error", "message": "Связь %s ссылается на несуществующий исходный узел" % edge_id, "day": day})
            continue
        if target not in nodes:
            issues.append({"level": "error", "message": "Связь %s ссылается на несуществующий целевой узел" % edge_id, "day": day})
            continue
        source_node = nodes[source]
        target_node = nodes[target]
        if source == target:
            issues.append({"level": "error", "message": "Связь %s ведёт сама в себя" % edge_id, "day": day})
        if _safe_int(source_node.get("day")) != _safe_int(target_node.get("day")):
            issues.append({"level": "error", "message": "Связь %s соединяет разные дни" % edge_id, "day": day})
        if source_node.get("type") != "choice" and edge.get("option") is not None:
            issues.append({"level": "warning", "message": "У не-выбора %s указан вариант связи" % source, "day": day})
        if source_node.get("type") == "choice":
            option_keys = [option.get("key") for option in (source_node.get("options") or [])]
            if edge.get("option") is not None and edge.get("option") not in option_keys:
                issues.append({"level": "warning", "message": "Связь %s использует отсутствующий вариант %s" % (edge_id, edge.get("option")), "day": day})
        grouped = source_is_grouped(source_node)
        key = geometry_key(edge, grouped)
        other = seen_geometry.get(key)
        if other is not None:
            issues.append({"level": "warning", "message": "Стрелки %s и %s имеют одинаковую геометрию и будут наложены" % (other, edge_id), "day": day})
        seen_geometry[key] = edge_id
        if edge_id != canonical_edge_id(source, edge.get("option"), target):
            issues.append({"level": "warning", "message": "ID связи %s не канонический" % edge_id, "day": day})

    for day_key, day_layout in layouts.items():
        day = _safe_int(day_key)
        if day is None:
            continue
        day_nodes = _nodes_for_day(schema, day)
        layout_nodes = day_layout.get("nodes") or {}
        for node_id in day_nodes.keys():
            if node_id not in layout_nodes:
                issues.append({"level": "error", "message": "В раскладке дня %s нет узла %s" % (day, node_id), "day": day})
        # Пересечения карточек — предупреждение, а не запрет: пользователь может
        # намеренно поставить блоки рядом и поправить стрелки вручную.
        ids = sorted(day_nodes.keys())
        for index, first_id in enumerate(ids):
            first = layout_nodes.get(first_id)
            if first is None:
                continue
            for second_id in ids[index + 1 :]:
                second = layout_nodes.get(second_id)
                if second is None:
                    continue
                if (
                    first["x"] < second["x"] + second["w"]
                    and second["x"] < first["x"] + first["w"]
                    and first["y"] < second["y"] + second["h"]
                    and second["y"] < first["y"] + first["h"]
                ):
                    issues.append(
                        {
                            "level": "warning",
                            "message": "Карточки %s и %s накладываются друг на друга" % (first_id, second_id),
                            "day": day,
                        }
                    )
        route_keys = set()
        for route in day_layout.get("routes") or []:
            grouped = bool(route.get("grouped"))
            route_keys.add(geometry_key(route, grouped))
        for edge in _edges_for_day(schema, day):
            if edge.get("from") not in day_nodes or edge.get("to") not in day_nodes:
                continue
            if day_nodes[edge.get("from")].get("hidden") or day_nodes[edge.get("to")].get("hidden"):
                continue
            grouped = source_is_grouped(day_nodes.get(edge.get("from")))
            if geometry_key(edge, grouped) not in route_keys:
                issues.append({"level": "error", "message": "Для связи %s не проложена линия" % edge.get("id"), "day": day})
    return issues


def validate_schema(schema: Dict[str, Any]) -> List[Dict[str, Any]]:
    issues = validate_schema_dict(schema)
    for issue in issues:
        if issue.get("level") == "error":
            continue
    return issues


def bake_document(schema: Dict[str, Any], mod_dir: Path, check_sources: bool = True) -> Dict[str, Any]:
    if not isinstance(schema, dict):
        raise SchemaError("Схема пустая или повреждена")
    if schema.get("format") != FORMAT:
        raise SchemaError("Неизвестный формат схемы: %s" % schema.get("format"))
    if _safe_int(schema.get("schema_version")) != SCHEMA_VERSION:
        raise SchemaError("Неподдерживаемая версия схемы: %s" % schema.get("schema_version"))
    if _safe_int(schema.get("game_version")) != GAME_VERSION:
        raise SchemaError("Схема собрана для другой версии игры (%s вместо %s)" % (schema.get("game_version"), GAME_VERSION))
    if check_sources:
        stored = (schema.get("source") or {}).get("fingerprint")
        current = current_fingerprint(Path(mod_dir))
        if not stored or stored != current:
            raise SchemaError(
                "Исходники сценария изменились после последней генерации. "
                "Сначала нажмите «Обновить из сценария», затем запекайте."
            )
    schema = copy.deepcopy(schema)
    schema["overrides"] = normalize_overrides(schema.get("overrides"))
    schema = recompute_layouts(schema, only_stale=True)
    issues = validate_schema_dict(schema)
    errors = [issue for issue in issues if issue.get("level") == "error"]
    if errors:
        raise SchemaError("Схема содержит ошибки: " + "; ".join(issue["message"] for issue in errors[:5]))
    baked = copy.deepcopy(schema)
    baked.pop("overrides", None)
    baked.pop("report", None)
    baked.pop("characters", None)
    baked.pop("validation", None)
    baked["baked_at"] = utc_now()
    return baked


def save_project_document(schema: Dict[str, Any]) -> Dict[str, Any]:
    if not isinstance(schema, dict):
        raise SchemaError("Схема пустая или повреждена")
    if schema.get("format") != FORMAT:
        raise SchemaError("Неизвестный формат схемы: %s" % schema.get("format"))
    schema = copy.deepcopy(schema)
    schema["overrides"] = normalize_overrides(schema.get("overrides"))
    schema = recompute_layouts(schema, only_stale=True)
    schema["validation"] = validate_schema_dict(schema)
    schema["generated_at"] = schema.get("generated_at") or utc_now()
    return schema


def write_json_atomic(path: Path, document: Dict[str, Any]) -> None:
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(document, ensure_ascii=False, indent=2, sort_keys=False) + "\n"
    fd, temp_name = tempfile.mkstemp(prefix=path.name + ".", suffix=".tmp", dir=str(path.parent))
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as handle:
            handle.write(text)
        os.replace(temp_name, path)
    except Exception:
        try:
            os.unlink(temp_name)
        except Exception:
            pass
        raise


def read_json(path: Path) -> Dict[str, Any]:
    with open(path, "r", encoding="utf-8-sig") as handle:
        value = json.load(handle)
    if not isinstance(value, dict):
        raise SchemaError("Файл схемы должен содержать JSON-объект")
    return value
