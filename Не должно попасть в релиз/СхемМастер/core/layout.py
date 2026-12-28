# -*- coding: utf-8 -*-
"""Авторазметка, ортогональная маршрутизация и запекание раскладки схемы.

Раскладка хранит только геометрию. Цвета и состояние «открыто/текущее/новое»
игра рассчитывает сама по сохранённому прогрессу.
"""

from __future__ import annotations

import hashlib
import heapq
import json
from bisect import bisect_left, bisect_right
from typing import Any, Dict, Iterable, List, Optional, Sequence, Tuple

from .generator import assign_layers


CARD_W = 286
COL_W = 486
MIN_W = 1460
MIN_H = 760
LINE_H = 3
CLEARANCE = 14
LEAD = CLEARANCE + 1
TURN_PENALTY = 26
OVERLAP_PENALTY = 46
OVERLAP_STEP = 18
BRIDGE_RADIUS = 10
BRIDGE_HEIGHT = 16
BRIDGE_CLUSTER = 22
ROW_START_UNLOCKED = 88
ROW_HEIGHT_UNLOCKED = 38
# Минимальный отступ содержимого от левого/верхнего края поля. Если
# пользователь утащил блок в отрицательные координаты, вся раскладка дня
# сдвигается так, чтобы он снова оказался внутри прокручиваемой области.
ORIGIN_MARGIN = 32


def node_geometry(node: Dict[str, Any]) -> Dict[str, Any]:
    """Единые размеры карточки для закрытого и открытого состояния.

    В игре wnfh_scheme_build_node_view теперь тоже всегда использует полные
    размеры. Поэтому раскладка не «прыгает» при открытии узла и её можно
    запечь один раз.
    """
    kind = node.get("type", "")
    width = CARD_W
    if kind == "choice":
        rows_start = ROW_START_UNLOCKED
        row_h = ROW_HEIGHT_UNLOCKED
        options = node.get("options") or []
        count = len(options)
        if count < 1:
            count = 1
        height = rows_start + count * row_h + 8
    elif kind == "flag":
        rows_start = 0
        row_h = 0
        height = 96
    elif kind == "points":
        rows_start = 0
        row_h = 0
        influence = node.get("influence") or {}
        rows_count = 0
        for value in influence.values():
            try:
                if int(value):
                    rows_count += 1
            except Exception:
                pass
        if rows_count < 1:
            rows_count = 1
        height = 44 + rows_count * 24 + 12
        if height < 88:
            height = 88
    else:
        rows_start = 0
        row_h = 0
        height = 92
    return {
        "w": width,
        "h": height,
        "rows_start": rows_start,
        "row_h": row_h,
    }


def auto_layout(day_nodes: Dict[str, Dict[str, Any]], all_edges: Iterable[Dict[str, Any]]) -> Dict[str, Dict[str, int]]:
    node_ids = sorted(day_nodes.keys(), key=lambda node_id: (day_nodes[node_id].get("order", 0), node_id))
    by_id = {node_id: day_nodes[node_id] for node_id in node_ids}
    adjacency: Dict[str, List[str]] = {node_id: [] for node_id in node_ids}
    predecessors: Dict[str, List[str]] = {node_id: [] for node_id in node_ids}
    for edge in all_edges:
        source = edge.get("from")
        target = edge.get("to")
        if source in by_id and target in by_id:
            adjacency[source].append(target)
            predecessors[target].append(source)
    layers = assign_layers(node_ids, adjacency)
    layer_groups: Dict[int, List[str]] = {}
    for node_id in node_ids:
        layer_groups.setdefault(layers.get(node_id, 0), []).append(node_id)

    placed: Dict[str, Dict[str, Any]] = {}
    for layer_index in sorted(layer_groups.keys()):
        group = layer_groups[layer_index]
        desired: Dict[str, float] = {}
        for node_id in group:
            centers = []
            for predecessor in predecessors.get(node_id, []):
                placed_predecessor = placed.get(predecessor)
                if placed_predecessor is not None:
                    centers.append(placed_predecessor["y"] + placed_predecessor["h"] / 2.0)
            desired[node_id] = sum(centers) / len(centers) if centers else 0.0
        group.sort(key=lambda node_id: (desired[node_id], by_id[node_id].get("order", 0), node_id))
        cursor = ORIGIN_MARGIN
        for node_id in group:
            geometry = node_geometry(by_id[node_id])
            height = geometry["h"]
            has_predecessors = bool(predecessors.get(node_id))
            if layer_index == 0 or not has_predecessors:
                y = cursor
            else:
                y = int(desired[node_id] - height / 2.0)
                if y < cursor:
                    y = cursor
            placed[node_id] = {"x": ORIGIN_MARGIN + layer_index * COL_W, "y": y, "h": height}
            cursor = y + height + 30

    return {node_id: {"x": values["x"], "y": values["y"]} for node_id, values in placed.items()}


def _geometry_all(
    nodes: Dict[str, Dict[str, Any]],
    positions: Dict[str, Dict[str, Any]],
) -> Dict[str, Dict[str, Any]]:
    result: Dict[str, Dict[str, Any]] = {}
    for node_id, node in nodes.items():
        position = positions.get(node_id) or {"x": 0, "y": 0}
        geo = node_geometry(node)
        result[node_id] = {
            "id": node_id,
            "x": int(round(position.get("x", 0))),
            "y": int(round(position.get("y", 0))),
            "w": geo["w"],
            "h": geo["h"],
            "rows_start": geo["rows_start"],
            "row_h": geo["row_h"],
            "kind": node.get("type", ""),
            "branching": bool(node.get("branching", True)) if node.get("type") == "choice" else True,
            "options": node.get("options") or [],
            "hidden": bool(node.get("hidden")),
        }
    return result


def _option_index(node: Dict[str, Any], option_key: Any) -> Optional[int]:
    for index, option in enumerate(node.get("options") or []):
        if option.get("key") == option_key:
            return index
    return None


def _port_point(node: Dict[str, Any], side: str, variable: float) -> Tuple[float, float]:
    x = float(node["x"])
    y = float(node["y"])
    w = float(node["w"])
    h = float(node["h"])
    if side == "R":
        return x + w, variable
    if side == "L":
        return x, variable
    if side == "B":
        return variable, y + h
    return variable, y


def _outward(side: str) -> Tuple[int, int]:
    if side == "R":
        return 1, 0
    if side == "L":
        return -1, 0
    if side == "B":
        return 0, 1
    return 0, -1


def _choose_sides(source: Dict[str, Any], target: Dict[str, Any]) -> Tuple[str, str]:
    if source.get("kind") == "choice" and source.get("branching", True):
        if target["x"] + target["w"] / 2.0 >= source["x"] + source["w"] / 2.0:
            return "R", "L"
        return "L", "R"

    if target["x"] + target["w"] / 2.0 >= source["x"] + source["w"] / 2.0:
        h_gap = target["x"] - (source["x"] + source["w"])
        h_sides = ("R", "L")
    else:
        h_gap = source["x"] - (target["x"] + target["w"])
        h_sides = ("L", "R")
    if target["y"] + target["h"] / 2.0 >= source["y"] + source["h"] / 2.0:
        v_gap = target["y"] - (source["y"] + source["h"])
        v_sides = ("B", "T")
    else:
        v_gap = source["y"] - (target["y"] + target["h"])
        v_sides = ("T", "B")
    if h_gap >= v_gap:
        return h_sides
    return v_sides


def _spread(count: int, center: float, span: float, margin: float, max_step: float) -> List[float]:
    if count <= 1:
        return [center]
    available = max(0.0, span - 2.0 * margin)
    step = min(max_step, available / float(count - 1))
    total = step * (count - 1)
    first = center - total / 2.0
    return [first + step * index for index in range(count)]


def _option_row_center(node: Dict[str, Any], option_key: Any) -> float:
    index = _option_index(node, option_key)
    count = len(node.get("options") or [])
    rows_start = node.get("rows_start", ROW_START_UNLOCKED)
    row_h = node.get("row_h", ROW_HEIGHT_UNLOCKED)
    if index is None:
        if count < 1:
            count = 1
        return node["y"] + rows_start + ((count - 1) / 2.0) * row_h + 12.0
    return node["y"] + rows_start + index * row_h + 12.0


def _assign_ports(edge_records: List[Dict[str, Any]], geo: Dict[str, Dict[str, Any]]) -> None:
    source_groups: Dict[tuple, List[Dict[str, Any]]] = {}
    fixed_groups: Dict[tuple, List[Dict[str, Any]]] = {}
    target_groups: Dict[tuple, List[Dict[str, Any]]] = {}

    for record in edge_records:
        source = record["source"]
        target = record["target"]
        source_side, target_side = _choose_sides(source, target)
        record["source_side"] = source_side
        record["target_side"] = target_side
        fixed = source["kind"] == "choice" and source["branching"]
        if fixed:
            fixed_groups.setdefault((source["id"], source_side, record["edge"].get("option")), []).append(record)
        else:
            source_groups.setdefault((source["id"], source_side), []).append(record)
        target_groups.setdefault((target["id"], target_side), []).append(record)

    def source_center(record: Dict[str, Any]) -> float:
        target = record["target"]
        source = record["source"]
        if record["source_side"] in ("L", "R"):
            return target["y"] + target["h"] / 2.0
        return target["x"] + target["w"] / 2.0

    def target_center(record: Dict[str, Any]) -> float:
        source = record["source"]
        if record["target_side"] in ("L", "R"):
            return source["y"] + source["h"] / 2.0
        return source["x"] + source["w"] / 2.0

    for key, records in source_groups.items():
        node_id, side = key
        node = geo[node_id]
        records.sort(key=lambda record: (source_center(record), record["order"], record["edge"].get("id", "")))
        if side in ("L", "R"):
            values = _spread(len(records), node["y"] + node["h"] / 2.0, node["h"], 16.0, 11.0)
            for record, value in zip(records, values):
                record["source_variable"] = value
        else:
            values = _spread(len(records), node["x"] + node["w"] / 2.0, node["w"], 16.0, 14.0)
            for record, value in zip(records, values):
                record["source_variable"] = value

    for (node_id, side, option_key), records in fixed_groups.items():
        node = geo[node_id]
        base = _option_row_center(node, option_key)
        row_h = node.get("row_h", ROW_HEIGHT_UNLOCKED)
        records.sort(key=lambda record: (record["order"], record["edge"].get("id", "")))
        values = _spread(len(records), base, max(8.0, row_h - 4.0), 1.5, 6.0)
        for record, value in zip(records, values):
            record["source_variable"] = value

    for key, records in target_groups.items():
        node_id, side = key
        node = geo[node_id]
        records.sort(key=lambda record: (target_center(record), record["order"], record["edge"].get("id", "")))
        if side in ("L", "R"):
            values = _spread(len(records), node["y"] + node["h"] / 2.0, node["h"], 16.0, 9.0)
            for record, value in zip(records, values):
                record["target_variable"] = value
        else:
            values = _spread(len(records), node["x"] + node["w"] / 2.0, node["w"], 16.0, 12.0)
            for record, value in zip(records, values):
                record["target_variable"] = value

    for record in edge_records:
        source = record["source"]
        target = record["target"]
        source_port = _port_point(source, record["source_side"], record["source_variable"])
        target_port = _port_point(target, record["target_side"], record["target_variable"])
        so = _outward(record["source_side"])
        to = _outward(record["target_side"])
        record["source_port"] = source_port
        record["target_port"] = target_port
        record["start_point"] = (source_port[0] + so[0] * LEAD, source_port[1] + so[1] * LEAD)
        record["goal_point"] = (target_port[0] + to[0] * LEAD, target_port[1] + to[1] * LEAD)


def _compress_points(points: List[Tuple[float, float]]) -> List[Tuple[float, float]]:
    cleaned: List[Tuple[float, float]] = []
    for point in points:
        ix, iy = int(round(point[0])), int(round(point[1]))
        if not cleaned or cleaned[-1] != (ix, iy):
            cleaned.append((ix, iy))
    if len(cleaned) <= 2:
        return cleaned
    result = [cleaned[0]]
    for index in range(1, len(cleaned) - 1):
        a = result[-1]
        b = cleaned[index]
        c = cleaned[index + 1]
        if (a[0] == b[0] == c[0]) or (a[1] == b[1] == c[1]):
            continue
        result.append(b)
    result.append(cleaned[-1])
    return result


def _polyline_to_rects(points: Sequence[Tuple[float, float]]) -> List[Dict[str, Any]]:
    rects: List[Dict[str, Any]] = []
    for first, second in zip(points, points[1:]):
        x1, y1 = int(round(first[0])), int(round(first[1]))
        x2, y2 = int(round(second[0])), int(round(second[1]))
        if x1 == x2 and y1 != y2:
            top, bottom = (y1, y2) if y1 < y2 else (y2, y1)
            rects.append({"x": x1 - 1, "y": top, "w": LINE_H, "h": bottom - top, "orient": "v"})
        elif y1 == y2 and x1 != x2:
            left, right = (x1, x2) if x1 < x2 else (x2, x1)
            rects.append({"x": left, "y": y1 - 1, "w": right - left, "h": LINE_H, "orient": "h"})
    return rects


def _fallback_points(record: Dict[str, Any]) -> List[Tuple[float, float]]:
    start = record["start_point"]
    goal = record["goal_point"]
    candidates = [
        [start, (goal[0], start[1]), goal],
        [start, (start[0], goal[1]), goal],
    ]
    return candidates[0]


def _route_polylines(
    edge_records: List[Dict[str, Any]],
    geo: Dict[str, Dict[str, Any]],
) -> Dict[int, List[Tuple[float, float]]]:
    visible_nodes = [node for node in geo.values() if not node.get("hidden")]
    if not edge_records:
        return {}
    obstacles = [
        (
            node["x"] - CLEARANCE,
            node["y"] - CLEARANCE,
            node["x"] + node["w"] + CLEARANCE,
            node["y"] + node["h"] + CLEARANCE,
        )
        for node in visible_nodes
    ]

    x_bounds = sorted(set([item[0] for item in obstacles] + [item[2] for item in obstacles]))
    y_bounds = sorted(set([item[1] for item in obstacles] + [item[3] for item in obstacles]))
    xs_set = set()
    ys_set = set()
    for left, top, right, bottom in obstacles:
        xs_set.add(left - 1)
        xs_set.add(right + 1)
        ys_set.add(top - 1)
        ys_set.add(bottom + 1)
    for first, second in zip(x_bounds, x_bounds[1:]):
        if second - first > 6:
            xs_set.add((first + second) // 2)
    for first, second in zip(y_bounds, y_bounds[1:]):
        if second - first > 6:
            ys_set.add((first + second) // 2)

    extremes_x = [item[0] for item in obstacles] + [item[2] for item in obstacles]
    extremes_y = [item[1] for item in obstacles] + [item[3] for item in obstacles]
    for record in edge_records:
        for point in (record["start_point"], record["goal_point"]):
            xs_set.add(int(round(point[0])))
            ys_set.add(int(round(point[1])))
            extremes_x.append(point[0])
            extremes_y.append(point[1])
    if extremes_x:
        xs_set.add(max(1, int(round(min(extremes_x))) - 28))
        xs_set.add(int(round(max(extremes_x))) + 28)
        ys_set.add(max(1, int(round(min(extremes_y))) - 28))
        ys_set.add(int(round(max(extremes_y))) + 28)

    xs = sorted(xs_set)
    ys = sorted(ys_set)
    x_index = {value: index for index, value in enumerate(xs)}
    y_index = {value: index for index, value in enumerate(ys)}
    nx = len(xs)
    ny = len(ys)
    open_grid = [bytearray(b"\x01" * nx) for _ in range(ny)]
    for left, top, right, bottom in obstacles:
        ix0 = bisect_right(xs, left)
        ix1 = bisect_left(xs, right)
        iy0 = bisect_right(ys, top)
        iy1 = bisect_left(ys, bottom)
        if ix0 >= ix1 or iy0 >= iy1:
            continue
        for iy in range(iy0, iy1):
            row = open_grid[iy]
            for ix in range(ix0, ix1):
                row[ix] = 0

    occupancy_h: Dict[Tuple[int, int], int] = {}
    occupancy_v: Dict[Tuple[int, int], int] = {}
    directions = [(1, 0), (-1, 0), (0, 1), (0, -1)]

    def astar(
        start_px: Tuple[int, int],
        goal_px: Tuple[int, int],
    ) -> Optional[Tuple[List[Tuple[int, int]], List[Tuple[int, int]]]]:
        sx, sy = x_index.get(start_px[0]), y_index.get(start_px[1])
        gx, gy = x_index.get(goal_px[0]), y_index.get(goal_px[1])
        if sx is None or sy is None or gx is None or gy is None:
            return None
        if not open_grid[sy][sx] or not open_grid[gy][gx]:
            return None
        start_state = (sx, sy, -1)
        gscore: Dict[Tuple[int, int, int], int] = {start_state: 0}
        came: Dict[Tuple[int, int, int], Tuple[int, int, int]] = {}
        counter = 0
        heap: List[Tuple[int, int, int, int, int, int]] = [
            (abs(xs[gx] - xs[sx]) + abs(ys[gy] - ys[sy]), 0, 0, 0, sx, sy, -1)
        ]
        final_state = None
        while heap:
            _f, _h, _counter, current_g, ix, iy, direction = heapq.heappop(heap)
            state = (ix, iy, direction)
            if current_g != gscore.get(state):
                continue
            if ix == gx and iy == gy:
                final_state = state
                break
            for ndir, (dx, dy) in enumerate(directions):
                jx, jy = ix + dx, iy + dy
                if jx < 0 or jx >= nx or jy < 0 or jy >= ny:
                    continue
                if not open_grid[jy][jx]:
                    continue
                step_length = abs(xs[jx] - xs[ix]) if dx else abs(ys[jy] - ys[iy])
                cost = step_length
                if direction != -1 and direction != ndir:
                    cost += TURN_PENALTY
                if dx:
                    key = (iy, min(ix, jx))
                    used = occupancy_h.get(key, 0)
                    if used:
                        cost += OVERLAP_PENALTY + OVERLAP_STEP * used
                else:
                    key = (ix, min(iy, jy))
                    used = occupancy_v.get(key, 0)
                    if used:
                        cost += OVERLAP_PENALTY + OVERLAP_STEP * used
                ng = current_g + cost
                new_state = (jx, jy, ndir)
                if ng < gscore.get(new_state, 1 << 60):
                    gscore[new_state] = ng
                    came[new_state] = state
                    counter += 1
                    h = abs(xs[gx] - xs[jx]) + abs(ys[gy] - ys[jy])
                    heapq.heappush(heap, (ng + h, h, counter, ng, jx, jy, ndir))
        if final_state is None:
            return None
        states = [final_state]
        while states[-1] != start_state:
            states.append(came[states[-1]])
        states.reverse()
        points = [(xs[ix], ys[iy]) for ix, iy, _direction in states]
        return states, points

    routes: Dict[int, List[Tuple[float, float]]] = {}
    for record in edge_records:
        start_point = record["start_point"]
        goal_point = record["goal_point"]
        start_px = (int(round(start_point[0])), int(round(start_point[1])))
        goal_px = (int(round(goal_point[0])), int(round(goal_point[1])))
        found = astar(start_px, goal_px)
        if found is not None:
            states, grid_points = found
            for first, second in zip(states, states[1:]):
                ix, iy = first[0], first[1]
                jx, jy = second[0], second[1]
                if ix != jx:
                    key = (iy, min(ix, jx))
                    occupancy_h[key] = occupancy_h.get(key, 0) + 1
                else:
                    key = (ix, min(iy, jy))
                    occupancy_v[key] = occupancy_v.get(key, 0) + 1
            full_points: List[Tuple[float, float]] = [record["source_port"]]
            full_points.extend((float(x), float(y)) for x, y in grid_points)
            full_points.append(record["target_port"])
            routes[record["index"]] = _compress_points(full_points)
        else:
            fallback = _fallback_points(record)
            full_points = [record["source_port"]] + fallback + [record["target_port"]]
            routes[record["index"]] = _compress_points(full_points)
    return routes


def _apply_bridges(
    route_rects: Dict[int, List[Dict[str, Any]]],
) -> Tuple[Dict[int, List[Dict[str, Any]]], Dict[int, List[List[int]]]]:
    horizontals: List[Dict[str, Any]] = []
    verticals: List[Dict[str, Any]] = []
    for route_index, rects in route_rects.items():
        for seg_index, rect in enumerate(rects):
            if rect["orient"] == "h":
                horizontals.append(
                    {
                        "route": route_index,
                        "seg_index": seg_index,
                        "x1": rect["x"],
                        "x2": rect["x"] + rect["w"],
                        "y": rect["y"] + rect["h"] / 2.0,
                    }
                )
            else:
                verticals.append(
                    {
                        "route": route_index,
                        "seg_index": seg_index,
                        "x": rect["x"] + rect["w"] / 2.0,
                        "y1": rect["y"],
                        "y2": rect["y"] + rect["h"],
                    }
                )

    crossings: Dict[int, List[Tuple[float, int]]] = {}
    epsilon = 2.0
    for h_index, horizontal in enumerate(horizontals):
        for v_index, vertical in enumerate(verticals):
            if not (horizontal["x1"] + epsilon < vertical["x"] < horizontal["x2"] - epsilon):
                continue
            if not (vertical["y1"] + epsilon < horizontal["y"] < vertical["y2"] - epsilon):
                continue
            crossings.setdefault(h_index, []).append((vertical["x"], v_index))

    new_horizontal: Dict[Tuple[int, int], List[Dict[str, Any]]] = {}
    new_vertical: Dict[Tuple[int, int], List[Dict[str, Any]]] = {}
    cuts: Dict[Tuple[int, int], List[Tuple[float, float]]] = {}
    bridges: Dict[int, List[List[int]]] = {}

    def horizontal_piece(x1: float, x2: float, y: float) -> Dict[str, Any]:
        left = int(round(x1))
        right = int(round(x2))
        top = int(round(y)) - 1
        return {"x": left, "y": top, "w": right - left, "h": LINE_H, "orient": "h"}

    for h_index, horizontal in enumerate(horizontals):
        segment_crossings = sorted(crossings.get(h_index, []), key=lambda item: item[0])
        clusters: List[List[Tuple[float, int]]] = []
        cluster: List[Tuple[float, int]] = []
        for crossing in segment_crossings:
            if cluster and crossing[0] - cluster[-1][0] > BRIDGE_CLUSTER:
                clusters.append(cluster)
                cluster = []
            cluster.append(crossing)
        if cluster:
            clusters.append(cluster)
        cursor = float(horizontal["x1"])
        pieces: List[Dict[str, Any]] = []
        for cluster in clusters:
            gap_start = max(horizontal["x1"], cluster[0][0] - BRIDGE_RADIUS)
            gap_end = min(horizontal["x2"], cluster[-1][0] + BRIDGE_RADIUS)
            if gap_end - gap_start < 6.0:
                continue
            if gap_start > cursor:
                pieces.append(horizontal_piece(cursor, gap_start, horizontal["y"]))
            span = gap_end - gap_start
            bridges.setdefault(horizontal["route"], []).append(
                [
                    int(round(gap_start - span * 0.1)),
                    int(round(horizontal["y"] - 14.0)),
                    int(round(span * 1.2)),
                    BRIDGE_HEIGHT,
                ]
            )
            for _vx, v_index in cluster:
                vertical = verticals[v_index]
                cuts.setdefault((vertical["route"], vertical["seg_index"]), []).append(
                    (horizontal["y"] - 14.0, horizontal["y"] + 3.0)
                )
            cursor = gap_end
        if horizontal["x2"] > cursor:
            pieces.append(horizontal_piece(cursor, horizontal["x2"], horizontal["y"]))
        new_horizontal[(horizontal["route"], horizontal["seg_index"])] = [
            piece for piece in pieces if piece["w"] > 0
        ]

    for v_index, vertical in enumerate(verticals):
        key = (vertical["route"], vertical["seg_index"])
        segment_cuts = sorted(cuts.get(key, []))
        merged: List[List[float]] = []
        for cut_start, cut_end in segment_cuts:
            if merged and cut_start <= merged[-1][1] + 0.01:
                if cut_end > merged[-1][1]:
                    merged[-1][1] = cut_end
            else:
                merged.append([cut_start, cut_end])
        cursor = float(vertical["y1"])
        pieces = []
        for cut_start, cut_end in merged:
            clipped_start = max(vertical["y1"], cut_start)
            clipped_end = min(vertical["y2"], cut_end)
            if clipped_start > cursor:
                top = int(round(cursor))
                bottom = int(round(clipped_start))
                if bottom > top:
                    pieces.append(
                        {
                            "x": int(round(vertical["x"])) - 1,
                            "y": top,
                            "w": LINE_H,
                            "h": bottom - top,
                            "orient": "v",
                        }
                    )
            if clipped_end > cursor:
                cursor = clipped_end
        if vertical["y2"] > cursor:
            top = int(round(cursor))
            bottom = int(round(vertical["y2"]))
            if bottom > top:
                pieces.append(
                    {
                        "x": int(round(vertical["x"])) - 1,
                        "y": top,
                        "w": LINE_H,
                        "h": bottom - top,
                        "orient": "v",
                    }
                )
        new_vertical[key] = pieces

    rebuilt: Dict[int, List[Dict[str, Any]]] = {route_index: [] for route_index in route_rects.keys()}
    for (route_index, _seg_index), pieces in new_horizontal.items():
        rebuilt[route_index].extend(pieces)
    for (route_index, _seg_index), pieces in new_vertical.items():
        rebuilt[route_index].extend(pieces)
    return rebuilt, bridges


def _segments_from_polylines(
    routes_geometry: Dict[int, List[Tuple[float, float]]],
) -> Tuple[Dict[int, List[List[int]]], Dict[int, List[List[int]]]]:
    route_rects = {
        route_index: _polyline_to_rects(points)
        for route_index, points in routes_geometry.items()
    }
    rebuilt, bridges = _apply_bridges(route_rects)
    segments: Dict[int, List[List[int]]] = {}
    for route_index, rects in rebuilt.items():
        segments[route_index] = [
            [rect["x"], rect["y"], rect["w"], rect["h"], rect["orient"]]
            for rect in rects
            if rect["w"] > 0 and rect["h"] > 0
        ]
    return segments, bridges


def layout_digest(day: int, nodes_geo: Dict[str, Dict[str, Any]], edges: Sequence[Dict[str, Any]]) -> str:
    node_rows = []
    for node_id in sorted(nodes_geo.keys()):
        node = nodes_geo[node_id]
        node_rows.append(
            [
                node_id,
                node["x"],
                node["y"],
                node["w"],
                node["h"],
                bool(node.get("hidden")),
                node.get("rows_start", 0),
                node.get("row_h", 0),
            ]
        )
    edge_rows = []
    for edge in sorted(edges, key=lambda item: item.get("id", "")):
        edge_rows.append(
            [
                edge.get("id"),
                edge.get("from"),
                edge.get("to"),
                edge.get("option"),
                bool(edge.get("day") == day),
            ]
        )
    payload = json.dumps([int(day), node_rows, edge_rows], ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def _layout_geometry(
    day_nodes: Dict[str, Dict[str, Any]],
    all_edges: Iterable[Dict[str, Any]],
    positions_override: Optional[Dict[str, Dict[str, Any]]] = None,
    day_offset: Optional[Dict[str, Any]] = None,
) -> Tuple[Dict[str, Dict[str, Any]], Dict[str, int]]:
    auto_positions = auto_layout(day_nodes, all_edges)
    positions = {node_id: dict(value) for node_id, value in auto_positions.items()}
    if day_offset:
        try:
            offset_x = int(round(float(day_offset.get("x", 0))))
            offset_y = int(round(float(day_offset.get("y", 0))))
        except Exception:
            offset_x = 0
            offset_y = 0
        if offset_x or offset_y:
            for position in positions.values():
                position["x"] += offset_x
                position["y"] += offset_y
    if positions_override:
        for node_id, position in positions_override.items():
            if node_id in positions:
                positions[node_id] = {
                    "x": int(round(position.get("x", positions[node_id]["x"]))),
                    "y": int(round(position.get("y", positions[node_id]["y"]))),
                }
    geo_all = _geometry_all(day_nodes, positions)
    shift_x = 0
    shift_y = 0
    if geo_all:
        min_x = min(node["x"] for node in geo_all.values())
        min_y = min(node["y"] for node in geo_all.values())
        if min_x < ORIGIN_MARGIN:
            shift_x = ORIGIN_MARGIN - min_x
        if min_y < ORIGIN_MARGIN:
            shift_y = ORIGIN_MARGIN - min_y
        if shift_x or shift_y:
            for node in geo_all.values():
                node["x"] += shift_x
                node["y"] += shift_y
    return geo_all, {"x": shift_x, "y": shift_y}


def _day_edges_for_layout(
    day: int,
    geo_all: Dict[str, Dict[str, Any]],
    edges: Iterable[Dict[str, Any]],
) -> List[Dict[str, Any]]:
    visible_ids = {node_id for node_id, node in geo_all.items() if not node.get("hidden")}
    day_edges = []
    for edge in edges:
        source = edge.get("from")
        target = edge.get("to")
        if source not in visible_ids or target not in visible_ids:
            continue
        if source == target:
            continue
        if edge.get("day") not in (None, day):
            continue
        day_edges.append(edge)
    day_edges.sort(key=lambda edge: (edge.get("order", 0), edge.get("id", "")))
    return day_edges


def layout_inputs(
    day: int,
    day_nodes: Dict[str, Dict[str, Any]],
    all_edges: Iterable[Dict[str, Any]],
    edges: Iterable[Dict[str, Any]],
    positions_override: Optional[Dict[str, Dict[str, Any]]] = None,
    day_offset: Optional[Dict[str, Any]] = None,
) -> Tuple[Dict[str, Dict[str, Any]], List[Dict[str, Any]]]:
    geo_all, _shift = _layout_geometry(day_nodes, all_edges, positions_override, day_offset)
    return geo_all, _day_edges_for_layout(day, geo_all, edges)


def compute_day_layout(
    day: int,
    day_nodes: Dict[str, Dict[str, Any]],
    all_edges: Iterable[Dict[str, Any]],
    edges: Iterable[Dict[str, Any]],
    positions_override: Optional[Dict[str, Dict[str, Any]]] = None,
    day_offset: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """Посчитать раскладку одного дня.

    day_nodes — все узлы дня, включая скрытые.
    edges — итоговые видимые стрелки (скрытые узлы в них не участвуют).
    positions_override — ручные координаты из overrides.positions.
    """
    geo_all, origin_shift = _layout_geometry(day_nodes, all_edges, positions_override, day_offset)
    day_edges = _day_edges_for_layout(day, geo_all, edges)
    edge_records: List[Dict[str, Any]] = []
    for index, edge in enumerate(day_edges):
        source = geo_all.get(edge.get("from"))
        target = geo_all.get(edge.get("to"))
        if source is None or target is None:
            continue
        edge_records.append(
            {
                "index": index,
                "edge": edge,
                "order": edge.get("order", 0),
                "source": source,
                "target": target,
                "grouped": bool(source["kind"] == "choice" and not source["branching"]),
            }
        )
    _assign_ports(edge_records, geo_all)
    polylines = _route_polylines(edge_records, geo_all)
    segments_by_index, bridges_by_index = _segments_from_polylines(polylines)

    routes_output: List[Dict[str, Any]] = []
    for record in edge_records:
        index = record["index"]
        routes_output.append(
            {
                "from": record["edge"].get("from"),
                "to": record["edge"].get("to"),
                "option": record["edge"].get("option"),
                "grouped": record["grouped"],
                "source_port": [int(round(record["source_port"][0])), int(round(record["source_port"][1]))],
                "target_port": [int(round(record["target_port"][0])), int(round(record["target_port"][1]))],
                "segments": segments_by_index.get(index, []),
                "bridges": bridges_by_index.get(index, []),
            }
        )

    max_x = 0
    max_y = 0
    for node in geo_all.values():
        max_x = max(max_x, node["x"] + node["w"])
        max_y = max(max_y, node["y"] + node["h"])
    for route in routes_output:
        for seg in route["segments"]:
            max_x = max(max_x, seg[0] + seg[2])
            max_y = max(max_y, seg[1] + seg[3])
        for bridge in route["bridges"]:
            max_x = max(max_x, bridge[0] + bridge[2])
            max_y = max(max_y, bridge[1] + bridge[3])

    layout_nodes = {}
    for node_id, node in geo_all.items():
        layout_nodes[node_id] = {
            "x": node["x"],
            "y": node["y"],
            "w": node["w"],
            "h": node["h"],
            "hidden": bool(node.get("hidden")),
        }
    result = {
        "day": int(day),
        "width": max(MIN_W, max_x + 48),
        "height": max(MIN_H, max_y + 48),
        "nodes": layout_nodes,
        "routes": routes_output,
        "digest": layout_digest(day, geo_all, day_edges),
        "origin_shift": origin_shift,
    }
    return result


def layout_matches(layout: Optional[Dict[str, Any]], nodes_geo: Dict[str, Dict[str, Any]], edges: Sequence[Dict[str, Any]], day: int) -> bool:
    if not isinstance(layout, dict):
        return False
    try:
        expected = layout_digest(day, nodes_geo, edges)
    except Exception:
        return False
    return layout.get("digest") == expected


def make_layout(day: int, day_nodes: Dict[str, Dict[str, Any]], all_edges: Iterable[Dict[str, Any]], edges: Iterable[Dict[str, Any]], overrides: Optional[Dict[str, Any]]) -> Dict[str, Any]:
    day_all_edges = list(all_edges)
    day_offset = ((overrides or {}).get("offsets") or {}).get(str(day))
    geo_all, day_edges = layout_inputs(day, day_nodes, day_all_edges, edges, (overrides or {}).get("positions") or {}, day_offset)
    positions = {node_id: {"x": node["x"], "y": node["y"]} for node_id, node in geo_all.items()}
    # compute_day_layout сам пересчитает auto_layout; ручные координаты
    # передаём поверх, чтобы не потерять итоговые позиции скрытых узлов.
    return compute_day_layout(day, day_nodes, day_all_edges, edges, positions)


def validate_layout_edges(layout: Dict[str, Any], day_nodes: Dict[str, Dict[str, Any]], edges: Sequence[Dict[str, Any]]) -> List[str]:
    issues: List[str] = []
    layout_nodes = layout.get("nodes") or {}
    for edge in edges:
        source = edge.get("from")
        target = edge.get("to")
        if source == target:
            issues.append("Связь ведёт сама в себя: %s" % source)
        if source not in day_nodes:
            issues.append("У связи нет исходного узла: %s" % source)
        if target not in day_nodes:
            issues.append("У связи нет целевого узла: %s" % target)
        node = day_nodes.get(source)
        if node and source in layout_nodes and target in layout_nodes:
            sx, sy = layout_nodes[source]["x"], layout_nodes[source]["y"]
            sw, sh = layout_nodes[source]["w"], layout_nodes[source]["h"]
            tx, ty = layout_nodes[target]["x"], layout_nodes[target]["y"]
            tw, th = layout_nodes[target]["w"], layout_nodes[target]["h"]
            if sx < tx + tw and tx < sx + sw and sy < ty + th and ty < sy + sh:
                issues.append("Карточки накладываются друг на друга: %s и %s" % (source, target))
    return issues
