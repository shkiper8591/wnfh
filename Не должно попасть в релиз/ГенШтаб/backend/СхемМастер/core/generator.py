# -*- coding: utf-8 -*-
"""Генератор схемы мода «Мы не отсюда».

Переносит разбор сценарных файлов из wnfh_scheme_static.rpy в отдельный
Python 3-инструмент. Результат — обычные словари, пригодные для JSON.
"""

from __future__ import annotations

import ast
import hashlib
import json
import random
import re
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional, Sequence, Tuple


class SchemeGenerationError(Exception):
    pass


STATIC_CHOICE = "call screen wnfh_choice("
STATIC_FLAG = "wnfh_Data.FlagSet("
STATIC_POINTS = "wnfh_Data.AddLove_points("
DAYS_MARKER = "/days/"


def day_from_text(label: Optional[str], filename: Optional[str]) -> Optional[int]:
    label = label or ""
    filename = (filename or "").replace("\\", "/")

    if label in ("wnfh_prologue", "wnfh_intro"):
        return 0

    match = re.match(r"^d(\d+)", label)
    if match:
        return int(match.group(1))

    match = re.match(r"^wnfh_day_(\d+)", label)
    if match:
        return int(match.group(1))

    match = re.search(r"day_(\d+)", filename)
    if match:
        return int(match.group(1))

    if "wnfh_prologue" in filename:
        return 0
    return None


def parse_literal(text: str) -> Tuple[bool, Any]:
    text = text.strip()
    try:
        return True, ast.literal_eval(text)
    except Exception:
        pass
    try:
        return True, eval(text, {"__builtins__": {}}, {})
    except Exception:
        return False, None


def split_arguments(text: str) -> List[str]:
    result: List[str] = []
    depth = 0
    quote = None
    escaped = False
    start = 0
    index = 0
    while index < len(text):
        char = text[index]
        if quote is not None:
            if escaped:
                escaped = False
            elif char == "\\":
                escaped = True
            elif char == quote:
                quote = None
        elif char in ("'", '"'):
            quote = char
        elif char in "([{":
            depth += 1
        elif char in ")]}":
            depth -= 1
            if depth < 0:
                depth = 0
        elif char == "," and depth == 0:
            result.append(text[start:index])
            start = index + 1
        index += 1
    tail = text[start:]
    if tail.strip():
        result.append(tail)
    return result


def collect_inner(lines: Sequence[str], line_index: int, open_column: int) -> Tuple[str, int]:
    stack: List[str] = []
    quote = None
    escaped = False
    chars: List[str] = []
    index = line_index
    column = open_column
    started = False
    while index < len(lines):
        line = lines[index]
        while column < len(line):
            char = line[column]
            if quote is not None:
                if escaped:
                    escaped = False
                elif char == "\\":
                    escaped = True
                elif char == quote:
                    quote = None
                if started:
                    chars.append(char)
            elif char in ("'", '"'):
                quote = char
                if started:
                    chars.append(char)
            elif char == "(":
                if started:
                    stack.append(char)
                    chars.append(char)
                started = True
            elif char == ")":
                if started:
                    if not stack:
                        return "".join(chars), index
                    stack.pop()
                    chars.append(char)
            elif char == "[":
                if started:
                    stack.append(char)
                    chars.append(char)
            elif char == "]":
                if started:
                    if stack and stack[-1] == "[":
                        stack.pop()
                    chars.append(char)
            elif char == "{":
                if started:
                    stack.append(char)
                    chars.append(char)
            elif char == "}":
                if started:
                    if stack and stack[-1] == "{":
                        stack.pop()
                    chars.append(char)
            elif started:
                chars.append(char)
            column += 1
        if started:
            chars.append("\n")
        index += 1
        column = 0
    return "".join(chars), line_index


def points_signature(influence: Dict[str, int]) -> str:
    parts = []
    for tag in sorted(influence.keys()):
        try:
            parts.append("%s%+d" % (tag, int(influence[tag])))
        except Exception:
            pass
    return "_".join(parts)


def normalize_influence(value: Any, chars: Dict[str, Any]) -> Dict[str, int]:
    result: Dict[str, int] = {}
    if not isinstance(value, dict):
        return result
    for key, amount in value.items():
        if key is None:
            continue
        if key not in chars:
            continue
        if isinstance(amount, bool):
            continue
        if not isinstance(amount, (int, float)):
            continue
        amount = int(amount)
        if amount:
            result["%s" % key] = amount
    return result


def normalize_flags(value: Any, chars: Dict[str, Any]) -> Dict[str, Any]:
    result: Dict[str, Any] = {}
    if not isinstance(value, dict):
        return result
    for key, flag_value in value.items():
        if key is None:
            continue
        if key in chars:
            continue
        try:
            result["%s" % key] = flag_value
        except Exception:
            pass
    return result


def choice_option(option: Any, index: int, chars: Dict[str, Any]) -> Dict[str, Any]:
    try:
        option = list(option)
    except Exception:
        option = []

    title = option[1] if len(option) > 1 else ""
    description = option[2] if len(option) > 2 else ""
    target = option[3] if len(option) > 3 else ""
    target = "%s" % (target if target is not None else "")
    if target.startswith("jump "):
        target = target[5:].strip()

    influence: Dict[str, int] = {}
    flags: Dict[str, Any] = {}
    if len(option) > 4:
        extra = option[4]
        if isinstance(extra, dict):
            for key, value in extra.items():
                if key is None:
                    continue
                if key in chars:
                    if isinstance(value, bool):
                        continue
                    if isinstance(value, (int, float)):
                        value = int(value)
                        if value:
                            influence["%s" % key] = value
                else:
                    flags["%s" % key] = value
        elif isinstance(extra, (list, tuple, set)):
            for item in extra:
                if item is not None:
                    flags["%s" % item] = True

    if len(option) > 5:
        for key, value in normalize_flags(option[5], chars).items():
            flags[key] = value

    option_key = target if target else ("opt_%d" % index)
    return {
        "key": option_key,
        "title": "%s" % title,
        "description": "%s" % description,
        "target": target,
        "influence": influence,
        "flags": flags,
    }


def assign_layers(node_ids: Sequence[str], adjacency: Dict[str, List[str]]) -> Dict[str, int]:
    index_counter = [0]
    stack: List[str] = []
    on_stack: Dict[str, bool] = {}
    indices: Dict[str, int] = {}
    lowlinks: Dict[str, int] = {}
    components: List[List[str]] = []
    component_of: Dict[str, int] = {}

    def strongconnect(node_id: str) -> None:
        indices[node_id] = index_counter[0]
        lowlinks[node_id] = index_counter[0]
        index_counter[0] += 1
        stack.append(node_id)
        on_stack[node_id] = True

        for target in adjacency.get(node_id, []):
            if target not in indices:
                strongconnect(target)
                if lowlinks[target] < lowlinks[node_id]:
                    lowlinks[node_id] = lowlinks[target]
            elif on_stack.get(target):
                if indices[target] < lowlinks[node_id]:
                    lowlinks[node_id] = indices[target]

        if lowlinks[node_id] == indices[node_id]:
            component_index = len(components)
            component_nodes: List[str] = []
            while True:
                member = stack.pop()
                on_stack[member] = False
                component_of[member] = component_index
                component_nodes.append(member)
                if member == node_id:
                    break
            components.append(component_nodes)

    for node_id in node_ids:
        if node_id not in indices:
            strongconnect(node_id)

    component_adjacency: List[Dict[int, bool]] = [{} for _ in components]
    component_indegree: List[int] = [0] * len(components)

    for source in node_ids:
        source_component = component_of.get(source)
        for target in adjacency.get(source, []):
            target_component = component_of.get(target)
            if target_component is None or target_component == source_component:
                continue
            component_adjacency[source_component][target_component] = True

    for source_component in range(len(components)):
        for target_component in component_adjacency[source_component].keys():
            component_indegree[target_component] += 1

    component_layers = [0] * len(components)
    queue: List[int] = []
    for component_index in range(len(components)):
        if component_indegree[component_index] == 0:
            queue.append(component_index)
    processed_components: Dict[int, bool] = {}
    while queue:
        component_index = queue.pop(0)
        if component_index in processed_components:
            continue
        processed_components[component_index] = True
        for target_component in component_adjacency[component_index].keys():
            candidate = component_layers[component_index] + 1
            if candidate > component_layers[target_component]:
                component_layers[target_component] = candidate
            component_indegree[target_component] -= 1
            if component_indegree[target_component] <= 0:
                queue.append(target_component)

    result: Dict[str, int] = {}
    for node_id in node_ids:
        component_index = component_of.get(node_id)
        result[node_id] = 0 if component_index is None else component_layers[component_index]
    return result


def _py2_shuffle(rng: random.Random, items: list) -> None:
    # Ren'Py 7.4 работает на Python 2.7: его shuffle/choice используют
    # random() и int(), а не getrandbits() из Python 3. Повторяем это,
    # чтобы генератор выбирал те же стрелки, что и старый разбор в игре.
    for index in range(len(items) - 1, 0, -1):
        other = int(rng.random() * (index + 1))
        items[index], items[other] = items[other], items[index]


def _py2_choice(rng: random.Random, items: Sequence[Any]) -> Any:
    return items[int(rng.random() * len(items))]


def build_catalog(sources: Sequence[Tuple[str, str]], chars: Dict[str, Any]) -> Dict[str, Any]:
    """Собрать каталог узлов и рёбер из уже прочитанных исходников.

    sources: [(resource_name, text)], resource_name оканчивается на .rpy.
    """
    catalog_nodes: Dict[str, Dict[str, Any]] = {}
    catalog_days: Dict[int, bool] = {}
    catalog_edges: Dict[str, Dict[str, Any]] = {}
    label_locations: Dict[str, Tuple[list, int]] = {}
    file_blocks: List[list] = []
    event_sequence: List[str] = []

    def add_day(day: Optional[int]) -> None:
        if day is None:
            return
        try:
            catalog_days[int(day)] = True
        except Exception:
            pass

    def add_node(node: Dict[str, Any]) -> Optional[str]:
        node_id = node.get("id")
        if not node_id:
            return None
        if node_id not in catalog_nodes:
            node["order"] = 0
            catalog_nodes[node_id] = node
            event_sequence.append(node_id)
        return node_id

    def line_indent(raw: str) -> int:
        expanded = raw.expandtabs(4)
        return len(expanded) - len(expanded.lstrip(" "))

    def next_meaningful(lines: Sequence[str], index: int) -> int:
        while index < len(lines):
            stripped = lines[index].strip()
            if stripped and not stripped.startswith("#"):
                return index
            index += 1
        return index

    def child_indent(lines: Sequence[str], index: int, parent_indent: int) -> Optional[int]:
        candidate = next_meaningful(lines, index)
        if candidate >= len(lines):
            return None
        indent = line_indent(lines[candidate])
        if indent > parent_indent:
            return indent
        return None

    def node_common(
        node_id: str, kind: str, day: int, title: str, label: Optional[str], filename: str, line_number: int
    ) -> Dict[str, Any]:
        return {
            "id": node_id,
            "type": kind,
            "day": int(day),
            "title": title,
            "scene": "",
            "label": label,
            "file": filename,
            "file_name": filename.replace("\\", "/").split("/")[-1],
            "line": int(line_number),
        }

    def parse_flag_call(
        lines: Sequence[str], line_index: int, raw_line: str, open_column: int, label: Optional[str], filename: str, day: int
    ) -> Optional[str]:
        inner, _end_index = collect_inner(lines, line_index, open_column)
        arguments = split_arguments(inner)
        if not arguments:
            return None
        ok, key = parse_literal(arguments[0])
        if not ok or not isinstance(key, str):
            return None
        value: Any = True
        if len(arguments) > 1:
            ok, value = parse_literal(arguments[1])
            if not ok:
                return None
        try:
            value_token = json.dumps(value, sort_keys=True, ensure_ascii=True)
        except Exception:
            return None
        node_id = "flag|%s|%s|%s|" % (label, key, value_token)
        node = node_common(node_id, "flag", day, "Флаг: %s" % key, label, filename, line_index + 1)
        node["flag"] = "%s" % key
        node["value"] = value
        node["initiator"] = ""
        add_node(node)
        return node_id

    def parse_points_call(
        lines: Sequence[str], line_index: int, open_column: int, label: Optional[str], filename: str, day: int
    ) -> Optional[str]:
        inner, _end_index = collect_inner(lines, line_index, open_column)
        arguments = split_arguments(inner)
        if not arguments:
            return None
        ok, raw_points = parse_literal(arguments[0])
        if not ok or not isinstance(raw_points, dict):
            return None
        influence = normalize_influence(raw_points, chars)
        if not influence:
            return None
        signature = points_signature(influence)
        node_id = "points|%s|%s" % (label, signature)
        node = node_common(node_id, "points", day, influence_text(influence, chars), label, filename, line_index + 1)
        node["influence"] = influence
        add_node(node)
        return node_id

    def parse_direct_events(
        lines: Sequence[str], line_index: int, raw_line: str, label: Optional[str], filename: str, day: int
    ) -> List[str]:
        events: List[str] = []
        calls: List[Tuple[int, str]] = []
        for marker in (STATIC_FLAG, STATIC_POINTS):
            search_from = 0
            while True:
                position = raw_line.find(marker, search_from)
                if position < 0:
                    break
                calls.append((position, marker))
                search_from = position + len(marker)
        calls.sort()
        for position, marker in calls:
            open_column = position + len(marker) - 1
            if marker == STATIC_FLAG:
                event_id = parse_flag_call(lines, line_index, raw_line, open_column, label, filename, day)
            else:
                event_id = parse_points_call(lines, line_index, open_column, label, filename, day)
            if event_id:
                events.append(event_id)
        return events

    def parse_choice_call(
        lines: Sequence[str], line_index: int, raw_line: str, label: Optional[str], filename: str, day: int
    ) -> Tuple[Optional[Dict[str, Any]], int]:
        position = raw_line.find(STATIC_CHOICE)
        if position < 0:
            return None, line_index
        open_column = position + len("call screen wnfh_choice")
        inner, end_index = collect_inner(lines, line_index, open_column)
        arguments = split_arguments(inner)
        if len(arguments) < 2:
            return None, end_index
        ok, meta = parse_literal(arguments[-1])
        if not ok or not isinstance(meta, (list, tuple)) or len(meta) < 2:
            return None, end_index

        options = []
        used_keys: Dict[str, bool] = {}
        for option_index, argument in enumerate(arguments[:-1]):
            ok, raw_option = parse_literal(argument)
            if not ok:
                continue
            option = choice_option(raw_option, option_index, chars)
            key = option.get("key")
            if key in used_keys:
                option["key"] = "%s_%d" % (key, option_index)
            used_keys[option.get("key")] = True
            options.append(option)

        node_id = "choice|%s|%s" % (label or filename.replace("\\", "/").split("/")[-1], meta[0])
        node = node_common(node_id, "choice", day, "%s" % meta[1], label, filename, line_index + 1)
        node["choice_id"] = "%s" % meta[0]
        node["options"] = options
        add_node(node)
        return {"kind": "simple", "line": line_index + 1, "events": [node_id]}, end_index

    def parse_menu(
        lines: Sequence[str], line_index: int, base_indent: int, label: Optional[str], filename: str, day: int
    ) -> Tuple[Dict[str, Any], int]:
        branches: List[list] = []
        index = line_index + 1
        first = next_meaningful(lines, index)
        body_indent = None
        if first < len(lines) and line_indent(lines[first]) > base_indent:
            body_indent = line_indent(lines[first])
        if body_indent is None:
            return {"kind": "menu", "branches": branches, "line": line_index + 1}, index
        index = first
        while index < len(lines):
            stripped = lines[index].strip()
            if not stripped or stripped.startswith("#"):
                index += 1
                continue
            indent = line_indent(lines[index])
            if indent < body_indent:
                break
            if indent == body_indent and stripped.endswith(":"):
                nested_indent = child_indent(lines, index + 1, body_indent)
                if nested_indent is None:
                    branches.append([])
                    index += 1
                else:
                    branch_nodes, index = parse_block(lines, index + 1, nested_indent, label, filename, day)
                    branches.append(branch_nodes)
                continue
            index += 1
        return {"kind": "menu", "branches": branches, "line": line_index + 1}, index

    def parse_block(
        lines: Sequence[str],
        start_index: int,
        base_indent: int,
        label_context: Optional[str],
        filename: str,
        file_day: Optional[int],
    ) -> Tuple[list, int]:
        items: list = []
        index = start_index
        while index < len(lines):
            raw_line = lines[index]
            stripped = raw_line.strip()
            if not stripped or stripped.startswith("#"):
                index += 1
                continue
            indent = line_indent(raw_line)
            if indent < base_indent:
                break
            if indent > base_indent:
                index += 1
                continue

            label_match = re.match(r"^label\s+([A-Za-z_][A-Za-z0-9_]*)\s*:\s*$", stripped)
            if label_match:
                label_name = label_match.group(1)
                label_day = day_from_text(label_name, filename)
                if label_day is not None:
                    add_day(label_day)
                items.append({"kind": "label", "name": label_name, "line": index + 1})
                nested_indent = child_indent(lines, index + 1, base_indent)
                index += 1
                if nested_indent is not None:
                    child_nodes, index = parse_block(lines, index, nested_indent, label_name, filename, label_day if label_day is not None else file_day)
                    items.extend(child_nodes)
                continue

            if re.match(r"^if\s+.*:\s*$", stripped):
                branches = []
                else_block = None
                nested_indent = child_indent(lines, index + 1, base_indent)
                index += 1
                if nested_indent is None:
                    body: list = []
                else:
                    body, index = parse_block(lines, index, nested_indent, label_context, filename, file_day)
                branches.append(body)
                while True:
                    following = next_meaningful(lines, index)
                    if following >= len(lines) or line_indent(lines[following]) != base_indent:
                        break
                    following_text = lines[following].strip()
                    elif_match = re.match(r"^elif\s+.*:\s*$", following_text)
                    else_match = re.match(r"^else\s*:\s*$", following_text)
                    if not elif_match and not else_match:
                        break
                    nested_indent = child_indent(lines, following + 1, base_indent)
                    index = following + 1
                    if nested_indent is None:
                        body = []
                    else:
                        body, index = parse_block(lines, index, nested_indent, label_context, filename, file_day)
                    if else_match:
                        else_block = body
                        break
                    branches.append(body)
                items.append({"kind": "if", "branches": branches, "else": else_block, "line": index})
                continue

            if re.match(r"^while\s+.*:\s*$", stripped):
                nested_indent = child_indent(lines, index + 1, base_indent)
                index += 1
                if nested_indent is None:
                    body = []
                else:
                    body, index = parse_block(lines, index, nested_indent, label_context, filename, file_day)
                items.append({"kind": "while", "body": body, "line": index})
                continue

            if re.match(r"^menu(\s+.*)?:\s*$", stripped):
                menu_node, index = parse_menu(lines, index, base_indent, label_context, filename, file_day)
                items.append(menu_node)
                continue

            if stripped.startswith(STATIC_CHOICE):
                choice_node, choice_end = parse_choice_call(lines, index, raw_line, label_context, filename, file_day)
                if choice_node is not None:
                    items.append(choice_node)
                index = choice_end + 1
                continue

            if stripped.startswith("$") and (STATIC_FLAG in stripped or STATIC_POINTS in stripped):
                events = parse_direct_events(lines, index, raw_line, label_context, filename, file_day)
                if events:
                    items.append({"kind": "simple", "line": index + 1, "events": events})
                index += 1
                continue

            if stripped.endswith(":") and not stripped.startswith(('"', "'")):
                nested_indent = child_indent(lines, index + 1, base_indent)
                index += 1
                if nested_indent is not None:
                    body, index = parse_block(lines, index, nested_indent, label_context, filename, file_day)
                    items.append({"kind": "block", "body": body, "line": index})
                continue

            kind = "simple"
            flow = None
            target = None
            jump_match = re.match(r"^jump\s+([A-Za-z_][A-Za-z0-9_]*)\s*$", stripped)
            call_match = re.match(r"^call\s+(?!screen\b)([A-Za-z_][A-Za-z0-9_]*)\s*$", stripped)
            if jump_match:
                flow = "jump"
                target = jump_match.group(1)
            elif call_match:
                flow = "call"
                target = call_match.group(1)
            elif stripped == "return":
                flow = "return"
            if flow is not None:
                items.append({"kind": kind, "line": index + 1, "flow": flow, "target": target, "events": []})
            index += 1
        return items, index

    for filename, text in sources:
        text = text or ""
        file_day = day_from_text("", filename)
        if file_day is not None:
            add_day(file_day)
        lines = text.replace("\r\n", "\n").replace("\r", "\n").split("\n")
        if lines and lines[0].startswith("\ufeff"):
            lines[0] = lines[0].lstrip("\ufeff")
        top_block, _end = parse_block(lines, 0, 0, None, filename, file_day)
        file_blocks.append(top_block)
        for item_index, item in enumerate(top_block):
            if item.get("kind") == "label":
                label_locations[item.get("name")] = (top_block, item_index)

    for order, node_id in enumerate(event_sequence, start=1):
        catalog_nodes[node_id]["order"] = order

    def annotate_block(block: list, outer_stack: tuple) -> None:
        for local_index, node in enumerate(block):
            kind = node.get("kind")
            if kind == "simple":
                events = node.get("events") or []
                for event_index, event_id in enumerate(events):
                    event_node = catalog_nodes.get(event_id)
                    if event_node is None:
                        continue
                    if event_index < len(events) - 1:
                        event_node["_inline_next"] = events[event_index + 1]
                    elif event_node.get("type") != "choice":
                        event_node["_after"] = (block, local_index + 1, tuple(outer_stack))
            elif kind == "if":
                branch_outer = (("branch", block, local_index + 1),) + tuple(outer_stack)
                for branch in node.get("branches") or []:
                    annotate_block(branch, branch_outer)
                if node.get("else") is not None:
                    annotate_block(node.get("else"), branch_outer)
            elif kind in ("while", "block", "menu"):
                branch_outer = (("branch", block, local_index + 1),) + tuple(outer_stack)
                if kind == "menu":
                    for branch in node.get("branches") or []:
                        annotate_block(branch, branch_outer)
                else:
                    annotate_block(node.get("body") or [], branch_outer)

    for top_block in file_blocks:
        annotate_block(top_block, ())

    def trace_from(block: list, index: int, outer_stack: tuple) -> List[str]:
        results: List[str] = []
        result_seen: Dict[str, bool] = {}
        visited: Dict[Any, bool] = {}
        states = [(block, index, tuple(outer_stack))]
        while states:
            block, index, stack = states.pop()
            while True:
                key = (id(block), index, tuple((frame[0], id(frame[1]), frame[2]) for frame in stack))
                if key in visited:
                    break
                visited[key] = True
                if index >= len(block):
                    if stack:
                        frame = stack[0]
                        stack = stack[1:]
                        block, index = frame[1], frame[2]
                        continue
                    break
                node = block[index]
                kind = node.get("kind")
                if kind == "label":
                    index += 1
                    continue
                if kind == "simple":
                    events = node.get("events") or []
                    if events:
                        event_id = events[0]
                        if event_id not in result_seen:
                            result_seen[event_id] = True
                            results.append(event_id)
                        break
                    flow = node.get("flow")
                    if flow == "jump":
                        location = label_locations.get(node.get("target"))
                        call_stack = tuple(frame for frame in stack if frame[0] == "call")
                        if location is None:
                            break
                        block, index = location
                        stack = call_stack
                        continue
                    if flow == "call":
                        location = label_locations.get(node.get("target"))
                        if location is None:
                            index += 1
                            continue
                        stack = (("call", block, index + 1),) + stack
                        block, index = location
                        continue
                    if flow == "return":
                        returned = False
                        for stack_index, frame in enumerate(stack):
                            if frame[0] == "call":
                                block, index = frame[1], frame[2]
                                stack = stack[stack_index + 1 :]
                                returned = True
                                break
                        if not returned:
                            break
                        continue
                    index += 1
                    continue
                if kind == "if":
                    branch_stack = (("branch", block, index + 1),) + stack
                    for branch in node.get("branches") or []:
                        states.append((branch, 0, branch_stack))
                    if node.get("else") is None:
                        states.append((block, index + 1, stack))
                    else:
                        states.append((node.get("else"), 0, branch_stack))
                    break
                if kind == "menu":
                    branch_stack = (("branch", block, index + 1),) + stack
                    branches = node.get("branches") or []
                    for branch in branches:
                        states.append((branch, 0, branch_stack))
                    if not branches:
                        states.append((block, index + 1, stack))
                    break
                if kind == "while":
                    branch_stack = (("branch", block, index + 1),) + stack
                    states.append((node.get("body") or [], 0, branch_stack))
                    states.append((block, index + 1, stack))
                    break
                if kind == "block":
                    branch_stack = (("branch", block, index + 1),) + stack
                    states.append((node.get("body") or [], 0, branch_stack))
                    break
                index += 1
        return results

    def add_edge(source_id: Optional[str], option_key: Optional[str], target_id: Optional[str]) -> None:
        if not source_id or not target_id or source_id == target_id:
            return
        source_node = catalog_nodes.get(source_id)
        target_node = catalog_nodes.get(target_id)
        if source_node is None or target_node is None:
            return
        if source_node.get("day") != target_node.get("day"):
            return
        option_token = option_key if option_key is not None else "-"
        edge_id = "edge|%s|%s|%s" % (source_id, option_token, target_id)
        if edge_id in catalog_edges:
            return
        catalog_edges[edge_id] = {
            "id": edge_id,
            "from": source_id,
            "to": target_id,
            "option": option_key,
            "day": source_node.get("day"),
            "order": len(catalog_edges) + 1,
        }

    for node_id in event_sequence:
        node = catalog_nodes.get(node_id)
        if node is None:
            continue
        if node.get("type") == "choice":
            option_sets = []
            for option in node.get("options") or []:
                target = option.get("target")
                if not target:
                    option_sets.append(frozenset())
                    continue
                location = label_locations.get(target)
                if location is None:
                    option_sets.append(frozenset())
                    continue
                next_ids = trace_from(location[0], location[1], [])
                option_sets.append(frozenset(next_ids))
                for next_id in next_ids:
                    add_edge(node_id, option.get("key"), next_id)
            if option_sets:
                first_set = option_sets[0]
                node["branching"] = any(option_set != first_set for option_set in option_sets[1:])
            else:
                node["branching"] = False
            continue
        inline_next = node.get("_inline_next")
        if inline_next:
            add_edge(node_id, None, inline_next)
        after = node.get("_after")
        if after is not None:
            for next_id in trace_from(after[0], after[1], after[2]):
                add_edge(node_id, None, next_id)

    all_edges = dict(catalog_edges)
    ordered_all_edges = sorted(all_edges.values(), key=lambda item: item.get("order", 0))
    port_groups: Dict[tuple, List[str]] = {}
    port_group_order: List[tuple] = []
    port_edges: Dict[tuple, Dict[str, Dict[str, Any]]] = {}
    for edge in ordered_all_edges:
        source = edge.get("from")
        source_node = catalog_nodes.get(source)
        if source_node is None:
            continue
        if source_node.get("type") == "choice":
            group_key = (source, edge.get("option"))
        else:
            group_key = (source, None)
        if group_key not in port_groups:
            port_groups[group_key] = []
            port_edges[group_key] = {}
            port_group_order.append(group_key)
        target = edge.get("to")
        if target not in port_edges[group_key]:
            port_edges[group_key][target] = edge
            port_groups[group_key].append(target)

    nodes_by_day: Dict[Any, List[str]] = {}
    for node_id in event_sequence:
        node = catalog_nodes.get(node_id)
        if node is None:
            continue
        nodes_by_day.setdefault(node.get("day"), []).append(node_id)
    groups_by_day: Dict[Any, List[tuple]] = {}
    for group_key in port_group_order:
        source_node = catalog_nodes.get(group_key[0])
        if source_node is None:
            continue
        groups_by_day.setdefault(source_node.get("day"), []).append(group_key)

    original_incoming: Dict[str, int] = {}
    for edge in all_edges.values():
        target = edge.get("to")
        original_incoming[target] = original_incoming.get(target, 0) + 1

    day_layers: Dict[Any, Dict[str, int]] = {}
    for day in nodes_by_day.keys():
        day_node_ids = nodes_by_day[day]
        adjacency: Dict[str, List[str]] = {node_id: [] for node_id in day_node_ids}
        for edge in all_edges.values():
            source = edge.get("from")
            target = edge.get("to")
            if source in adjacency and target in adjacency:
                adjacency[source].append(target)
        try:
            day_layers[day] = assign_layers(day_node_ids, adjacency)
        except Exception:
            day_layers[day] = {}

    chosen_targets: Dict[tuple, str] = {}

    def popcount(mask: int) -> int:
        return int(mask).bit_count()

    for day in nodes_by_day.keys():
        day_nodes = nodes_by_day[day]
        day_groups = [group_key for group_key in groups_by_day.get(day, []) if port_groups.get(group_key)]
        node_index = {node_id: position for position, node_id in enumerate(day_nodes)}
        candidates: Dict[tuple, List[str]] = {}
        source_positions: Dict[tuple, int] = {}
        day_node_layers = day_layers.get(day, {})
        for group_key in day_groups:
            source_layer = day_node_layers.get(group_key[0], 0)
            candidates[group_key] = [
                target
                for target in port_groups[group_key]
                if target in node_index and (not day_node_layers or day_node_layers.get(target, 0) > source_layer)
            ]
            source_positions[group_key] = node_index[group_key[0]]
        root_mask = 0
        day_roots = [node_id for node_id in day_nodes if original_incoming.get(node_id, 0) == 0]
        if not day_roots and day_nodes:
            day_roots = [day_nodes[0]]
        for node_id in day_roots:
            root_mask |= 1 << node_index[node_id]

        def evaluate_ports(selection: Dict[tuple, str]) -> int:
            adjacency_masks = [0] * len(day_nodes)
            for group_key in day_groups:
                target = selection.get(group_key)
                if target is None or target not in node_index:
                    continue
                adjacency_masks[source_positions[group_key]] |= 1 << node_index[target]
            seen = 0
            frontier = root_mask
            while frontier:
                seen |= frontier
                next_frontier = 0
                bits = frontier
                while bits:
                    lowest = bits & -bits
                    next_frontier |= adjacency_masks[lowest.bit_length() - 1]
                    bits ^= lowest
                frontier = next_frontier & ~seen
            return popcount(seen)

        start_selections: List[Dict[tuple, str]] = []
        if day_groups:
            start_selections.append({key: candidates[key][0] for key in day_groups if candidates[key]})
            start_selections.append({key: candidates[key][-1] for key in day_groups if candidates[key]})
            start_selections.append(
                {
                    key: min(candidates[key], key=lambda target: catalog_nodes.get(target, {}).get("order", 0))
                    for key in day_groups
                    if candidates[key]
                }
            )
            start_selections.append(
                {
                    key: max(candidates[key], key=lambda target: catalog_nodes.get(target, {}).get("order", 0))
                    for key in day_groups
                    if candidates[key]
                }
            )
            rng = random.Random(12345 + (int(day) if day is not None else 0))
            for _random_index in range(4):
                start_selections.append(
                    {
                        key: _py2_choice(rng, candidates[key])
                        for key in day_groups
                        if candidates[key]
                    }
                )

        multi_groups = [key for key in day_groups if len(candidates.get(key, [])) > 1]
        best_reach = -1
        best_selection: Dict[tuple, str] = {}
        for start_selection in start_selections:
            selection = dict(start_selection)
            score = evaluate_ports(selection)
            improved = True
            while improved:
                improved = False
                order = list(multi_groups)
                _py2_shuffle(rng, order)
                for group_key in order:
                    current_target = selection.get(group_key)
                    best_target = current_target
                    best_local = score
                    for target in candidates[group_key]:
                        if target == current_target:
                            continue
                        selection[group_key] = target
                        candidate_score = evaluate_ports(selection)
                        if candidate_score > best_local:
                            best_local = candidate_score
                            best_target = target
                    selection[group_key] = best_target
                    if best_target != current_target:
                        score = best_local
                        improved = True
            if score > best_reach:
                best_reach = score
                best_selection = dict(selection)
        for group_key in day_groups:
            if best_selection.get(group_key) is not None:
                chosen_targets[group_key] = best_selection[group_key]

    selected_edges: Dict[str, Dict[str, Any]] = {}
    for group_key in port_group_order:
        target = chosen_targets.get(group_key)
        if target is None:
            continue
        edge = port_edges[group_key].get(target)
        if edge is not None:
            selected_edges[edge.get("id")] = edge
    catalog_edges = selected_edges

    outgoing_by_source: Dict[str, List[Dict[str, Any]]] = {}
    for edge in catalog_edges.values():
        outgoing_by_source.setdefault(edge.get("from"), []).append(edge)
    for node_id, node in catalog_nodes.items():
        if node.get("type") != "choice":
            continue
        option_keys = [option.get("key") for option in (node.get("options") or [])]
        target_by_option: Dict[Any, Any] = {}
        extra_targets = []
        for edge in outgoing_by_source.get(node_id, []):
            option_key = edge.get("option")
            target_by_option[option_key] = edge.get("to")
            if option_key not in option_keys:
                extra_targets.append(edge.get("to"))
        option_targets = [target_by_option.get(option_key) for option_key in option_keys]
        option_targets.extend(extra_targets)
        if option_targets:
            first_target = option_targets[0]
            node["branching"] = any(target != first_target for target in option_targets[1:])
        else:
            node["branching"] = False

    for node in catalog_nodes.values():
        node.pop("_inline_next", None)
        node.pop("_after", None)

    return {
        "days": catalog_days,
        "nodes": catalog_nodes,
        "edges": catalog_edges,
        "all_edges": all_edges,
    }


def influence_text(effects: Dict[str, int], chars: Dict[str, Any]) -> str:
    if not effects:
        return "Без влияния"
    parts = []
    for tag in sorted(effects.keys()):
        try:
            value = int(effects[tag])
        except Exception:
            continue
        if not value:
            continue
        name = tag
        try:
            info = chars.get(tag)
            if info and info[0]:
                name = info[0]
        except Exception:
            pass
        parts.append("%s %+d" % (name, value))
    if not parts:
        return "Без влияния"
    return ", ".join(parts)


def read_characters(config_path: Path) -> Dict[str, Any]:
    text = config_path.read_text(encoding="utf-8-sig")
    match = re.search(r"wnfh_characters\s*=\s*\{", text)
    if not match:
        raise SchemeGenerationError("Не найден словарь wnfh_characters в %s" % config_path)
    start = text.find("{", match.start())
    depth = 0
    quote = None
    escaped = False
    end = None
    index = start
    while index < len(text):
        char = text[index]
        if quote is not None:
            if escaped:
                escaped = False
            elif char == "\\":
                escaped = True
            elif char == quote:
                quote = None
        elif char in ("'", '"'):
            quote = char
        elif char == "#":
            newline = text.find("\n", index)
            if newline < 0:
                break
            index = newline
        elif char == "{":
            depth += 1
        elif char == "}":
            depth -= 1
            if depth == 0:
                end = index + 1
                break
        index += 1
    if end is None:
        raise SchemeGenerationError("Не удалось разобрать словарь wnfh_characters")
    raw = text[start:end]
    try:
        value = ast.literal_eval(raw)
    except Exception as error:
        raise SchemeGenerationError("Не удалось прочитать wnfh_characters: %s" % error)
    if not isinstance(value, dict):
        raise SchemeGenerationError("wnfh_characters не является словарём")
    return value


def discover_day_sources(days_dir: Path) -> List[Dict[str, Any]]:
    """Найти .rpy-сценарии дней и вернуть их с ключами, не зависящими от префикса мода."""
    result: List[Dict[str, Any]] = []
    if not days_dir.exists():
        return result
    for path in sorted(days_dir.rglob("*.rpy")):
        rel = path.relative_to(days_dir).as_posix()
        parts = rel.split("/")
        if any(part == "test" for part in parts[:-1]):
            continue
        if parts[-1].startswith("_"):
            continue
        raw = path.read_bytes()
        try:
            text = raw.decode("utf-8")
        except UnicodeDecodeError:
            text = raw.decode("utf-8", "replace")
        resource_name = "wnfh/scripts/days/" + rel
        result.append(
            {
                "key": "days/" + rel,
                "relative": rel,
                "path": str(path),
                "resource": resource_name,
                "bytes": raw,
                "text": text,
            }
        )
    result.sort(key=lambda item: item["key"])
    return result


def fingerprint(sources: Sequence[Dict[str, Any]], chars: Dict[str, Any]) -> Tuple[str, List[Dict[str, Any]], str]:
    hasher = hashlib.sha256()
    text_hasher = hashlib.sha256()
    files_meta: List[Dict[str, Any]] = []
    character_bytes = ",".join(sorted(chars.keys())).encode("utf-8")
    for item in sorted(sources, key=lambda entry: entry["key"]):
        key_bytes = item["key"].encode("utf-8")
        raw = item["bytes"]
        hasher.update(key_bytes)
        hasher.update(b"\0")
        hasher.update(raw)
        hasher.update(b"\0")
        text = item.get("text") or ""
        if text.startswith("\ufeff"):
            text = text.lstrip("\ufeff")
        text = text.replace("\r\n", "\n").replace("\r", "\n").encode("utf-8")
        text_hasher.update(key_bytes)
        text_hasher.update(b"\0")
        text_hasher.update(text)
        text_hasher.update(b"\0")
        files_meta.append(
            {
                "path": item["key"],
                "sha256": hashlib.sha256(raw).hexdigest(),
                "size": len(raw),
            }
        )
    hasher.update(b"characters\0")
    hasher.update(character_bytes)
    text_hasher.update(b"characters\0")
    text_hasher.update(character_bytes)
    return hasher.hexdigest(), files_meta, text_hasher.hexdigest()


def generate_raw(mod_dir: Path) -> Dict[str, Any]:
    scripts_dir = mod_dir / "scripts"
    days_dir = scripts_dir / "days"
    characters_path = scripts_dir / "config" / "wnfh_characters.rpy"
    if not mod_dir.exists():
        raise SchemeGenerationError("Папка мода не найдена: %s" % mod_dir)
    if not days_dir.exists():
        raise SchemeGenerationError("Папка сценариев не найдена: %s" % days_dir)
    chars = read_characters(characters_path)
    sources = discover_day_sources(days_dir)
    if not sources:
        raise SchemeGenerationError("В папке сценариев нет .rpy-файлов: %s" % days_dir)
    parsed_sources = [(item["resource"], item["text"]) for item in sources]
    catalog = build_catalog(parsed_sources, chars)
    digest, files_meta, text_digest = fingerprint(sources, chars)
    catalog["source"] = {
        "fingerprint": digest,
        "fingerprint_text": text_digest,
        "files": files_meta,
        "characters": sorted(chars.keys()),
    }
    catalog["characters_data"] = {
        key: (value[0] if isinstance(value, list) and value and value[0] else key,
              value[1] if isinstance(value, list) and len(value) > 1 and value[1] else "#D8D8D8")
        for key, value in chars.items()
    }
    catalog["files_count"] = len(sources)
    return catalog
