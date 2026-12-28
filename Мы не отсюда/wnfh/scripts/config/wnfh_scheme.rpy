default wnfh_scheme_run = {"events": []}
default wnfh_scheme_current_day = None
default wnfh_scheme_current_label = None
default wnfh_scheme_current_scene = None
default wnfh_scheme_action_source = None


init -997 python:
    import __builtin__ as wnfh_scheme_builtins
    import copy
    import io
    import json as wnfh_scheme_json
    import os
    import re

    WNFH_SCHEME_VERSION = 2
    wnfh_scheme_last_error = None
    wnfh_scheme_builtin_dict = wnfh_scheme_builtins.dict
    wnfh_scheme_builtin_list = wnfh_scheme_builtins.list
    wnfh_scheme_builtin_tuple = wnfh_scheme_builtins.tuple
    wnfh_scheme_builtin_min = wnfh_scheme_builtins.min
    wnfh_scheme_builtin_max = wnfh_scheme_builtins.max
    wnfh_scheme_builtin_sum = wnfh_scheme_builtins.sum

    # ------------------------------------------------------------------
    # Хранилище
    #
    # persistent.wnfh_scheme_data — глобальные открытия всех прохождений.
    # wnfh_scheme_run (default)      — маршрут текущего сохранения.
    # wnfh_scheme.json               — читаемая выгрузка, не источник истины.
    # ------------------------------------------------------------------

    def wnfh_scheme_empty_data():
        return {
            "version": WNFH_SCHEME_VERSION,
            "nodes": {},
            "edges": {},
            "visited_days": {},
            "next_order": 1,
        }


    def wnfh_scheme_get_data():
        try:
            data = persistent.wnfh_scheme_data
        except Exception:
            data = None

        if not isinstance(data, wnfh_scheme_builtin_dict) or data.get("version") != WNFH_SCHEME_VERSION:
            return wnfh_scheme_empty_data()

        if not isinstance(data.get("nodes"), wnfh_scheme_builtin_dict):
            data["nodes"] = {}
        if not isinstance(data.get("edges"), wnfh_scheme_builtin_dict):
            data["edges"] = {}
        if not isinstance(data.get("visited_days"), wnfh_scheme_builtin_dict):
            data["visited_days"] = {}
        if not isinstance(data.get("next_order"), int):
            data["next_order"] = 1
        return data


    def wnfh_scheme_get_run():
        try:
            run = wnfh_scheme_run
        except Exception:
            run = None
        if not isinstance(run, wnfh_scheme_builtin_dict) or not isinstance(run.get("events"), wnfh_scheme_builtin_list):
            return {"events": []}
        return run


    def wnfh_scheme_day_title(day):
        try:
            day = int(day)
        except Exception:
            return u""
        if day == 0:
            return u"Пролог"
        return u"День %d" % day


    def wnfh_scheme_day_short_title(day):
        try:
            day = int(day)
        except Exception:
            return u""
        if day == 0:
            return u"Пролог"
        return u"День %d" % day


    def wnfh_scheme_day_from_text(label, filename):
        label = label or u""
        filename = (filename or u"").replace(u"\\", u"/")

        if label in (u"wnfh_prologue", u"wnfh_intro"):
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

        if u"wnfh_prologue" in filename:
            return 0
        return None


    def wnfh_scheme_score_name(tag):
        try:
            info = wnfh_characters.get(tag)
            if info and info[0]:
                return info[0]
        except Exception:
            pass
        return u"%s" % tag


    def wnfh_scheme_score_color(tag):
        try:
            info = wnfh_characters.get(tag)
            if info and len(info) > 1 and info[1]:
                return info[1]
        except Exception:
            pass
        return u"#D8D8D8"


    def wnfh_scheme_score_keys(effects):
        ordered = []
        extras = []
        try:
            known_order = wnfh_character_order
        except Exception:
            known_order = []
        for tag in known_order:
            if tag in effects:
                ordered.append(tag)
        for tag in effects.keys():
            if tag not in ordered:
                extras.append(tag)
        extras.sort()
        return ordered + extras


    def wnfh_scheme_influence_text(effects):
        if not effects:
            return u"Без влияния"
        parts = []
        for tag in wnfh_scheme_score_keys(effects):
            try:
                value = int(effects[tag])
            except Exception:
                continue
            if value == 0:
                continue
            parts.append(u"%s %+d" % (wnfh_scheme_score_name(tag), value))
        if not parts:
            return u"Без влияния"
        return u", ".join(parts)


    def wnfh_scheme_points_signature(influence):
        parts = []
        for tag in sorted(influence.keys()):
            try:
                parts.append(u"%s%+d" % (tag, int(influence[tag])))
            except Exception:
                pass
        return u"_".join(parts)


    def wnfh_scheme_flag_text(value):
        if value is True:
            return u"Да"
        if value is False:
            return u"Нет"
        return u"%s" % (value,)


    def wnfh_scheme_short(text, limit):
        text = u"%s" % (text if text is not None else u"")
        if len(text) <= limit:
            return text
        if limit <= 3:
            return text[:limit]
        return text[:limit - 3].rstrip() + u"..."


    def wnfh_scheme_theme_colors():
        try:
            colors = wnfh_tint_color[renpy.store.wnfh_tymeofday]
        except Exception:
            try:
                colors = wnfh_tint_color["night"]
            except Exception:
                colors = ["#3CCFA2", "#009F89", "#000A20", "#A1C7D1"]
        return {
            "accent": colors[0],
            "line": colors[1],
            "background": colors[2],
            "light": colors[3],
        }


    def wnfh_scheme_with_alpha(color, alpha):
        try:
            text = u"%s" % color
            if text.startswith(u"#"):
                text = text[1:]
            if len(text) == 3:
                text = text[0] * 2 + text[1] * 2 + text[2] * 2
            if len(text) == 6:
                alpha = int(alpha * 255)
                if alpha < 0:
                    alpha = 0
                if alpha > 255:
                    alpha = 255
                return u"#%s%02x" % (text, alpha)
        except Exception:
            pass
        return color


    def wnfh_scheme_color_parts(color):
        # Возвращает цвет без прозрачности и отдельную альфу: по ним
        # тонируется белая картинка мостика.
        try:
            text = u"%s" % color
            if text.startswith(u"#"):
                text = text[1:]
            if len(text) == 3:
                text = text[0] * 2 + text[1] * 2 + text[2] * 2
            if len(text) == 8:
                alpha = int(text[6:8], 16) / 255.0
                return u"#" + text[:6], alpha
            if len(text) == 6:
                return u"#" + text, 1.0
        except Exception:
            pass
        return u"#FFFFFF", 1.0


    def wnfh_scheme_influence_markup(effects, muted_color=u"#8FA0B8"):
        if not effects:
            return u"{color=%s}%s{/color}" % (muted_color, u"Без влияния")
        parts = []
        for tag in wnfh_scheme_score_keys(effects):
            try:
                value = int(effects[tag])
            except Exception:
                continue
            if not value:
                continue
            parts.append(u"{color=%s}%s %+d{/color}" % (wnfh_scheme_score_color(tag), wnfh_scheme_score_name(tag), value))
        if not parts:
            return u"{color=%s}%s{/color}" % (muted_color, u"Без влияния")
        return u"  ".join(parts)


    def wnfh_scheme_option_effect_markup(option, theme):
        muted = wnfh_scheme_with_alpha(theme["light"], 0.55)
        parts = []
        influence = option.get("influence") or {}
        flags = option.get("flags") or {}
        if influence:
            parts.append(wnfh_scheme_influence_markup(influence, muted))
        if flags:
            flag_parts = []
            for flag_key, flag_value in flags.items():
                flag_parts.append(u"%s=%s" % (flag_key, wnfh_scheme_flag_text(flag_value)))
            parts.append(u"{color=%s}%s %s{/color}" % (theme["accent"], u"Флаг:", u", ".join(flag_parts)))
        if not parts:
            return u"{color=%s}%s{/color}" % (muted, u"Без влияния")
        return u"  ".join(parts)


    def wnfh_scheme_merged_data():
        discovered = wnfh_scheme_get_data()
        try:
            catalog = wnfh_scheme_get_catalog()
        except Exception:
            catalog = {"days": {}, "nodes": {}, "edges": {}}

        static_nodes = catalog.get("nodes", {})
        static_edges = catalog.get("edges", {})
        authoritative_edges = bool(catalog.get("authoritative_edges"))
        ignore_orphan_nodes = bool(catalog.get("ignore_orphan_nodes"))
        merged_nodes = {}
        max_order = 0
        for node_id, node in static_nodes.items():
            if node.get("hidden"):
                continue
            merged_nodes[node_id] = node
            try:
                order = int(node.get("order", 0))
                if order > max_order:
                    max_order = order
            except Exception:
                pass

        orphan_order = max_order
        for node_id, node in discovered.get("nodes", {}).items():
            if node_id in static_nodes:
                if static_nodes[node_id].get("hidden"):
                    continue
                merged_node = dict(node)
                merged_node["order"] = static_nodes[node_id].get("order", node.get("order", 0))
                merged_node["branching"] = static_nodes[node_id].get("branching", True)
                merged_nodes[node_id] = merged_node
            else:
                if ignore_orphan_nodes:
                    # Запечённая схема — источник истины по составу узлов.
                    # Узлы, которых в ней уже нет, могли остаться только в
                    # старых сохранениях; не даём им ломать готовую раскладку.
                    continue
                merged_node = dict(node)
                orphan_order += 1
                merged_node["order"] = orphan_order
                merged_node["branching"] = node.get("branching", True)
                merged_nodes[node_id] = merged_node

        merged_edges = {}
        for edge_id, edge in static_edges.items():
            merged_edges[edge_id] = edge
        for edge_id, edge in discovered.get("edges", {}).items():
            if authoritative_edges:
                source_id = edge.get("from")
                target_id = edge.get("to")
                if source_id in static_nodes and target_id in static_nodes:
                    # В запечённой схеме набор стрелок уже итоговый:
                    # удалённые вручную стрелки не должны возвращаться
                    # из сохранённого прогресса.
                    continue
                if ignore_orphan_nodes:
                    continue
            merged_edges[edge_id] = edge

        return {
            "nodes": merged_nodes,
            "edges": merged_edges,
            "opened_nodes": discovered.get("nodes", {}),
            "opened_edges": discovered.get("edges", {}),
            "catalog": catalog,
        }


    def wnfh_scheme_resolve_choice_node(file_name, choice_id, line=None):
        try:
            catalog_nodes = wnfh_scheme_get_catalog().get("nodes", {})
        except Exception:
            return None
        fallback = None
        for node_id, node in catalog_nodes.items():
            if node.get("type") != u"choice":
                continue
            if node.get("file_name") != file_name:
                continue
            if u"%s" % node.get("choice_id") != u"%s" % choice_id:
                continue
            if line is not None and int(node.get("line", 0)) == int(line):
                return node_id
            if fallback is None:
                fallback = node_id
        return fallback


    def wnfh_scheme_resolve_flag_node(file_name, line, key, value):
        try:
            catalog_nodes = wnfh_scheme_get_catalog().get("nodes", {})
        except Exception:
            return None
        try:
            value_token = wnfh_scheme_json.dumps(value, sort_keys=True, ensure_ascii=True)
        except Exception:
            value_token = None
        fallback = None
        for node_id, node in catalog_nodes.items():
            if node.get("type") != u"flag":
                continue
            if node.get("file_name") != file_name:
                continue
            if u"%s" % node.get("flag") != u"%s" % key:
                continue
            if value_token is not None:
                try:
                    catalog_token = wnfh_scheme_json.dumps(node.get("value"), sort_keys=True, ensure_ascii=True)
                except Exception:
                    catalog_token = None
                if catalog_token != value_token:
                    continue
            if line is not None and int(node.get("line", 0)) == int(line):
                return node_id
            if fallback is None:
                fallback = node_id
        return fallback


    def wnfh_scheme_resolve_points_node(file_name, line, signature):
        try:
            catalog_nodes = wnfh_scheme_get_catalog().get("nodes", {})
        except Exception:
            return None
        fallback = None
        for node_id, node in catalog_nodes.items():
            if node.get("type") != u"points":
                continue
            if node.get("file_name") != file_name:
                continue
            if wnfh_scheme_points_signature(node.get("influence") or {}) != signature:
                continue
            if line is not None and int(node.get("line", 0)) == int(line):
                return node_id
            if fallback is None:
                fallback = node_id
        return fallback


    def wnfh_scheme_normalize_influence(value):
        result = {}
        if not isinstance(value, wnfh_scheme_builtin_dict):
            return result
        try:
            characters = wnfh_characters
        except Exception:
            characters = {}
        for key, amount in value.items():
            if key is None:
                continue
            if key not in characters:
                continue
            if isinstance(amount, bool):
                continue
            if not isinstance(amount, (int, long, float)):
                continue
            amount = int(amount)
            if amount:
                result[u"%s" % key] = amount
        return result


    def wnfh_scheme_normalize_flags(value):
        result = {}
        if not isinstance(value, wnfh_scheme_builtin_dict):
            return result
        try:
            characters = wnfh_characters
        except Exception:
            characters = {}
        for key, flag_value in value.items():
            if key is None:
                continue
            if key in characters:
                continue
            try:
                result[u"%s" % key] = flag_value
            except Exception:
                pass
        return result


    def wnfh_scheme_choice_option(option, index):
        try:
            option = wnfh_scheme_builtin_list(option)
        except Exception:
            option = []

        title = option[1] if len(option) > 1 else u""
        description = option[2] if len(option) > 2 else u""
        target = option[3] if len(option) > 3 else u""
        target = u"%s" % (target if target is not None else u"")
        if target.startswith(u"jump "):
            target = target[5:].strip()

        influence = {}
        flags = {}
        if len(option) > 4:
            extra = option[4]
            if isinstance(extra, wnfh_scheme_builtin_dict):
                for key, value in extra.items():
                    if key is None:
                        continue
                    if key in wnfh_characters:
                        if isinstance(value, bool):
                            continue
                        if isinstance(value, (int, long, float)):
                            value = int(value)
                            if value:
                                influence[u"%s" % key] = value
                    else:
                        flags[u"%s" % key] = value
            elif isinstance(extra, (wnfh_scheme_builtin_list, wnfh_scheme_builtin_tuple, set)):
                for item in extra:
                    if item is not None:
                        flags[u"%s" % item] = True

        if len(option) > 5:
            for key, value in wnfh_scheme_normalize_flags(option[5]).items():
                flags[key] = value

        option_key = target if target else (u"opt_%d" % index)
        return {
            "key": option_key,
            "title": u"%s" % title,
            "description": u"%s" % description,
            "target": target,
            "influence": influence,
            "flags": flags,
        }


    def wnfh_scheme_source_info(use_action_source=True):
        label = getattr(store, "wnfh_scheme_current_label", None)
        filename = u"unknown"
        line = 0

        if use_action_source:
            try:
                pending = store.wnfh_scheme_action_source
            except Exception:
                pending = None
            if isinstance(pending, wnfh_scheme_builtin_dict) and pending.get("label"):
                label = pending.get("label")
                filename = pending.get("file") or filename
                line = pending.get("line") or 0

        if not label or filename == u"unknown":
            try:
                current_file, current_line = renpy.get_filename_line()
                if current_file:
                    filename = current_file
                    line = current_line
            except Exception:
                pass

        day = wnfh_scheme_day_from_text(label, filename)
        if day is None:
            try:
                day = int(store.wnfh_scheme_current_day)
            except Exception:
                day = None
        if day is None:
            return None
        return {
            "label": label or u"",
            "file": u"%s" % filename,
            "file_name": os.path.basename((u"%s" % filename).replace(u"\\", u"/")),
            "line": int(line or 0),
            "day": int(day),
        }


    def wnfh_scheme_is_test_source(label, filename):
        filename = (filename or u"").replace(u"\\", u"/")
        if u"/test/" in filename or filename.startswith(u"test/"):
            return True
        label = label or u""
        if label.startswith(u"test_") or label.startswith(u"wnfh_test"):
            return True
        return False


    def wnfh_scheme_export_json(data=None):
        try:
            if data is None:
                data = wnfh_scheme_get_data()

            days = {}
            day_numbers = set()
            for key in data.get("visited_days", {}).keys():
                try:
                    day_numbers.add(int(key))
                except Exception:
                    pass
            for node in data.get("nodes", {}).values():
                try:
                    day_numbers.add(int(node.get("day")))
                except Exception:
                    pass

            nodes_by_day = {}
            for node_id, node in data.get("nodes", {}).items():
                try:
                    day = int(node.get("day"))
                except Exception:
                    continue
                nodes_by_day.setdefault(day, []).append(node)

            edges_by_day = {}
            for edge_id, edge in data.get("edges", {}).items():
                try:
                    day = int(edge.get("day"))
                except Exception:
                    continue
                edges_by_day.setdefault(day, []).append(edge)

            for day in sorted(day_numbers):
                day_nodes = nodes_by_day.get(day, [])
                day_edges = edges_by_day.get(day, [])
                day_nodes.sort(key=lambda item: item.get("order", 0))
                day_edges.sort(key=lambda item: item.get("order", 0))
                days[u"%d" % day] = {
                    "title": wnfh_scheme_day_title(day),
                    "visited": bool(data.get("visited_days", {}).get(u"%d" % day)),
                    "node_ids": [item.get("id") for item in day_nodes],
                    "edge_ids": [item.get("id") for item in day_edges],
                }

            exported_edges = []
            for edge_id, edge in data.get("edges", {}).items():
                exported_edges.append(edge)
            exported_edges.sort(key=lambda item: item.get("order", 0))

            exported = {
                "version": WNFH_SCHEME_VERSION,
                "description": u"Автоматическая схема прохождений мода «Мы не отсюда».",
                "days": days,
                "nodes": data.get("nodes", {}),
                "edges": exported_edges,
            }

            target_dir = renpy.config.savedir
            if not target_dir:
                target_dir = os.getcwd()
            target_path = os.path.join(target_dir, "wnfh_scheme.json")

            handle = io.open(target_path, "w", encoding="utf-8")
            try:
                handle.write(unicode(wnfh_scheme_json.dumps(exported, ensure_ascii=False, indent=2, sort_keys=True)))
            finally:
                handle.close()
        except Exception:
            pass


    def wnfh_scheme_commit(data):
        data["version"] = WNFH_SCHEME_VERSION
        persistent.wnfh_scheme_data = data
        try:
            renpy.save_persistent()
        except Exception:
            pass
        wnfh_scheme_export_json(data)


    def wnfh_scheme_reset_progress():
        """Полностью очистить прогресс схемы: глобальные открытия и маршрут текущего сохранения."""
        try:
            data = wnfh_scheme_empty_data()
            persistent.wnfh_scheme_data = data
            store.wnfh_scheme_run = {"events": []}
            wnfh_scheme_export_json(data)
            try:
                renpy.save_persistent()
            except Exception:
                pass
            return True
        except Exception:
            return False


    def wnfh_scheme_mark_day_visited(day):
        try:
            day = int(day)
        except Exception:
            return
        data = copy.deepcopy(wnfh_scheme_get_data())
        key = u"%d" % day
        if data["visited_days"].get(key):
            return
        data["visited_days"][key] = True
        wnfh_scheme_commit(data)


    def wnfh_scheme_set_scene(scene):
        try:
            store.wnfh_scheme_current_scene = u"%s" % (scene if scene is not None else u"")
        except Exception:
            pass


    def wnfh_scheme_record_node(node, option_key=None):
        try:
            data = copy.deepcopy(wnfh_scheme_get_data())
            run = copy.deepcopy(wnfh_scheme_get_run())
            day = int(node.get("day"))
            node_id = node.get("id")
            if not node_id:
                return False

            nodes = data["nodes"]
            edges = data["edges"]
            first = node_id not in nodes

            if first:
                node["order"] = data["next_order"]
                data["next_order"] += 1
                nodes[node_id] = node
            else:
                old_node = nodes.get(node_id, {})
                keep_order = old_node.get("order", data["next_order"])
                if "order" not in old_node:
                    data["next_order"] += 1
                node["order"] = keep_order

                if node.get("type") == "choice":
                    old_targets = {}
                    for old_option in old_node.get("options", []):
                        old_targets[old_option.get("key")] = old_option.get("target")
                    new_targets = {}
                    for new_option in node.get("options", []):
                        new_targets[new_option.get("key")] = new_option.get("target")
                    for option_key_old in old_targets.keys():
                        if new_targets.get(option_key_old) != old_targets.get(option_key_old):
                            remove_ids = []
                            for edge_id, edge in edges.items():
                                if edge.get("from") == node_id and edge.get("option") == option_key_old:
                                    remove_ids.append(edge_id)
                            for edge_id in remove_ids:
                                del edges[edge_id]

                nodes[node_id] = node

            events = run["events"]
            previous = None
            if events:
                previous = events[-1]
                try:
                    if int(previous.get("day", -1)) != day:
                        previous = None
                except Exception:
                    previous = None

            edge_is_new = False
            if previous is not None:
                previous_node = previous.get("node")
                if previous_node != node_id:
                    previous_option = previous.get("option")
                    previous_option_token = previous_option if previous_option is not None else u"-"
                    edge_id = u"edge|%s|%s|%s" % (previous_node, previous_option_token, node_id)
                    if edge_id not in edges:
                        edges[edge_id] = {
                            "id": edge_id,
                            "from": previous_node,
                            "to": node_id,
                            "option": previous_option,
                            "day": day,
                            "order": data["next_order"],
                        }
                        data["next_order"] += 1
                        edge_is_new = True
                    else:
                        edges[edge_id]["day"] = day

            events.append({
                "node": node_id,
                "day": day,
                "option": option_key,
                "new": first,
                "edge_new": edge_is_new,
            })
            store.wnfh_scheme_run = run
            data["visited_days"][u"%d" % day] = True
            wnfh_scheme_commit(data)
            return True
        except Exception as error:
            wnfh_scheme_last_error = u"%s" % error
            return False


    def wnfh_scheme_record_choice(meta, choices, selected_index, source_label=None, source_file=None, source_line=None):
        try:
            if not meta or len(meta) < 2:
                return False

            label = source_label or getattr(store, "wnfh_scheme_current_label", None) or u""
            filename = source_file or u"unknown"
            if wnfh_scheme_is_test_source(label, filename):
                return False
            line = source_line or 0
            day = wnfh_scheme_day_from_text(label, filename)
            if day is None:
                try:
                    day = int(store.wnfh_scheme_current_day)
                except Exception:
                    day = None
            if day is None:
                return False

            options = []
            used_keys = {}
            for index, raw_option in enumerate(choices):
                option = wnfh_scheme_choice_option(raw_option, index)
                key = option["key"]
                if key in used_keys:
                    option["key"] = u"%s_%d" % (key, index)
                used_keys[option["key"]] = True
                options.append(option)

            file_name = os.path.basename((u"%s" % filename).replace(u"\\", u"/"))
            node_id = u"choice|%s|%s" % (label or file_name, u"%s" % meta[0])
            resolved_id = wnfh_scheme_resolve_choice_node(file_name, meta[0], line)
            if resolved_id:
                node_id = resolved_id
            node = {
                "id": node_id,
                "type": "choice",
                "day": int(day),
                "title": u"%s" % meta[1],
                "scene": getattr(store, "wnfh_scheme_current_scene", None) or u"",
                "label": label,
                "file": u"%s" % filename,
                "file_name": file_name,
                "line": int(line or 0),
                "choice_id": u"%s" % meta[0],
                "options": options,
            }

            selected_key = None
            try:
                selected_index = int(selected_index)
                if 0 <= selected_index < len(options):
                    selected_key = options[selected_index]["key"]
            except Exception:
                selected_key = None

            return wnfh_scheme_record_node(node, selected_key)
        except Exception as error:
            wnfh_scheme_last_error = u"%s" % error
            return False


    def wnfh_scheme_record_flag(key, value=True, initiator=None):
        # Флаги, которые choice выставляет как побочный эффект выбранного
        # варианта, уже показаны в самой ветке выбора. Отдельными узлами
        # становятся только прямые вызовы FlagSet из сценария.
        if getattr(store, "wnfh_scheme_action_source", None):
            return False
        source = wnfh_scheme_source_info()
        if source is None:
            return False
        if wnfh_scheme_is_test_source(source["label"], source["file"]):
            return False
        try:
            try:
                value_token = wnfh_scheme_json.dumps(value, sort_keys=True, ensure_ascii=True)
            except Exception:
                value_token = u"%s" % (value,)
            initiator_token = u"%s" % initiator if initiator is not None else u""
            node_id = u"flag|%s|%s|%s|%s" % (source["label"], key, value_token, initiator_token)
            resolved_id = wnfh_scheme_resolve_flag_node(source["file_name"], source["line"], key, value)
            if resolved_id:
                node_id = resolved_id
            node = {
                "id": node_id,
                "type": "flag",
                "day": source["day"],
                "title": u"Флаг: %s" % key,
                "scene": getattr(store, "wnfh_scheme_current_scene", None) or u"",
                "label": source["label"],
                "file": source["file"],
                "file_name": source["file_name"],
                "line": source["line"],
                "flag": u"%s" % key,
                "value": value,
                "initiator": u"%s" % initiator if initiator is not None else u"",
            }
            return wnfh_scheme_record_node(node, None)
        except Exception as error:
            wnfh_scheme_last_error = u"%s" % error
            return False


    def wnfh_scheme_record_points(points):
        if not isinstance(points, wnfh_scheme_builtin_dict):
            return False
        source = wnfh_scheme_source_info()
        if source is None:
            return False
        if wnfh_scheme_is_test_source(source["label"], source["file"]):
            return False
        influence = wnfh_scheme_normalize_influence(points)
        if not influence:
            return False
        try:
            signature = wnfh_scheme_points_signature(influence)
            node_id = u"points|%s|%s" % (source["label"], signature)
            resolved_id = wnfh_scheme_resolve_points_node(source["file_name"], source["line"], signature)
            if resolved_id:
                node_id = resolved_id
            node = {
                "id": node_id,
                "type": "points",
                "day": source["day"],
                "title": wnfh_scheme_influence_text(influence),
                "scene": getattr(store, "wnfh_scheme_current_scene", None) or u"",
                "label": source["label"],
                "file": source["file"],
                "file_name": source["file_name"],
                "line": source["line"],
                "influence": influence,
            }
            return wnfh_scheme_record_node(node, None)
        except Exception as error:
            wnfh_scheme_last_error = u"%s" % error
            return False


    def wnfh_choice_add_to_bd(data, all_choices, source_label, source_file, source_line):
        # Сначала узел схемы, затем существующая запись выбора и её побочные флаги.
        try:
            store.wnfh_scheme_action_source = {
                "label": source_label,
                "file": source_file,
                "line": source_line,
            }
            wnfh_scheme_record_choice(data[1], all_choices[:-1], data[2], source_label, source_file, source_line)
            data_set = wnfh_find_Operand(data, "prod", str(data[1][0]))
            wnfh_Data.write(str(data[1][0]), {
                "type": "choice",
                "Название выбора": str(data[1][1]),
                "Выбранно": data[2] + 1,
                "Текст выбора": data[0][1],
                "Влияние на персонажей": data_set,
                "rollback": False,
            })
        finally:
            store.wnfh_scheme_action_source = None
        return True


    def wnfh_scheme_available_days():
        data = wnfh_scheme_get_data()
        days = {}
        try:
            for day in wnfh_scheme_get_catalog().get("days", {}).keys():
                days[int(day)] = True
        except Exception:
            pass
        for key in data.get("visited_days", {}).keys():
            try:
                days[int(key)] = True
            except Exception:
                pass
        for node in data.get("nodes", {}).values():
            try:
                days[int(node.get("day"))] = True
            except Exception:
                pass
        # Раздел «Пролог» в меню схемы не показываем.
        if 0 in days:
            del days[0]
        return sorted(days.keys())


    def wnfh_scheme_default_day():
        days = wnfh_scheme_available_days()
        if not days:
            return None
        try:
            current = int(store.wnfh_scheme_current_day)
            if current in days:
                return current
        except Exception:
            pass
        data = wnfh_scheme_get_data()
        opened_days = {}
        for node in data.get("nodes", {}).values():
            try:
                opened_days[int(node.get("day"))] = True
            except Exception:
                pass
        candidates = [day for day in days if day in opened_days]
        if candidates:
            return candidates[-1]
        if 7 in days:
            return 7
        return days[0]


    def wnfh_scheme_day_new_ids(day):
        try:
            day = int(day)
        except Exception:
            return []
        result = []
        seen = {}
        for event in wnfh_scheme_get_run().get("events", []):
            try:
                if int(event.get("day", -1)) != day:
                    continue
            except Exception:
                continue
            if not event.get("new"):
                continue
            node_id = event.get("node")
            if node_id not in seen:
                seen[node_id] = True
                result.append(node_id)
        return result


    def wnfh_scheme_on_label(name, abnormal=False):
        try:
            store.wnfh_scheme_current_label = name
        except Exception:
            pass

        filename = u""
        try:
            node = renpy.game.script.namemap.get(name)
            filename = getattr(node, "filename", u"") or u""
        except Exception:
            pass

        day = wnfh_scheme_day_from_text(name, filename)
        if day is None:
            return
        try:
            store.wnfh_scheme_current_day = day
        except Exception:
            pass
        wnfh_scheme_mark_day_visited(day)


    def wnfh_scheme_install_label_callback():
        previous = getattr(renpy.config, "label_callback", None)
        if previous is not None and getattr(previous, "wnfh_scheme_callback", False):
            return

        def wnfh_scheme_label_callback(name, abnormal=False, _previous=previous):
            if _previous is not None:
                try:
                    _previous(name, abnormal)
                except Exception:
                    pass
            try:
                wnfh_scheme_on_label(name, abnormal)
            except Exception:
                pass

        wnfh_scheme_label_callback.wnfh_scheme_callback = True
        renpy.config.label_callback = wnfh_scheme_label_callback


    wnfh_scheme_install_label_callback()


    # ------------------------------------------------------------------
    # Автоматическая раскладка схемы
    #
    # Узлы и рёбра берутся из persistent-хранилища. Ручных координат,
    # описаний дней и списков выборов здесь нет: новая сцена с вызовом
    # wnfh_choice / FlagSet / AddLove_points появляется сама.
    # ------------------------------------------------------------------

    WNFH_SCHEME_CARD_W = 286
    # Зазор между столбцами (200 px) разделён на зону заглушек «?» и зону
    # вертикальных каналов, поэтому линии больше не проходят через карточки.
    WNFH_SCHEME_COL_W = 486
    WNFH_SCHEME_MIN_W = 1460
    WNFH_SCHEME_MIN_H = 760
    WNFH_SCHEME_LINE_H = 3
    WNFH_SCHEME_CHANNEL_PAD_LEFT = 60
    WNFH_SCHEME_CHANNEL_PAD_RIGHT = 14
    WNFH_SCHEME_BUS_TOP_GAP = 40
    WNFH_SCHEME_BUS_STEP = 16
    WNFH_SCHEME_BRIDGE_RADIUS = 10
    WNFH_SCHEME_BRIDGE_HEIGHT = 16
    WNFH_SCHEME_BRIDGE_CLUSTER = 22
    WNFH_SCHEME_STUB_LINE = 30
    WNFH_SCHEME_STUB_BOX = 16
    # Разнос точек выхода и входа. Выходы привязаны к строкам вариантов
    # выбора, входы — к левому краю карточки-адресата.
    WNFH_SCHEME_PORT_EXIT_STEP = 6
    WNFH_SCHEME_PORT_ENTRY_STEP = 7
    WNFH_SCHEME_PORT_MARGIN = 20

    def wnfh_scheme_route_edges(views, edges, view_by_id, layers, row_centers, color_for_edge):
        # Ортогональная трассировка:
        #  - короткая связь (соседние слои) идёт через свой вертикальный
        #    канал в зазоре между столбцами;
        #  - длинная связь спускается по каналу к отдельной нижней шине,
        #    проходит по ней и поднимается к адресату по своему каналу.
        # Вертикали существуют только в зазорах, горизонтали — только в
        # пределах зазора или на шинах ниже всех карточек. Поэтому линия
        # не может пройти под узлом.
        routes = []
        for edge in edges:
            source = view_by_id.get(edge.get("from"))
            target = view_by_id.get(edge.get("to"))
            if source is None or target is None:
                continue
            start_x = source["x"] + source["w"]
            end_x = target["x"]
            if end_x <= start_x:
                continue
            source_layer = layers.get(source["id"], 0)
            target_layer = layers.get(target["id"], 0)
            if target_layer <= source_layer:
                continue

            if source["kind"] == "choice" and source.get("branching", True):
                option_key = edge.get("option")
                start_base = row_centers.get((source["id"], option_key))
                if start_base is None:
                    start_base = source["y"] + source["h"] / 2.0
                start_group = ("option", source["id"], u"%s" % (option_key,))
                start_available = wnfh_scheme_builtin_max(6.0, source["row_h"] - 4.0)
            elif source["kind"] == "choice":
                # Локальный выбор не ветвится, но его общая линия должна
                # выходить из блока вариантов, а не из середины заголовка.
                option_count = len(source.get("options", []))
                if option_count:
                    first_center = source["y"] + source["rows_start"] + 12
                    last_center = source["y"] + source["rows_start"] + (option_count - 1) * source["row_h"] + 12
                    start_base = (first_center + last_center) / 2.0
                else:
                    start_base = source["y"] + source["h"] / 2.0
                start_group = ("choice-local", source["id"])
                start_available = wnfh_scheme_builtin_max(12.0, source["h"] - WNFH_SCHEME_PORT_MARGIN)
            else:
                start_base = source["y"] + source["h"] / 2.0
                start_group = ("node", source["id"])
                start_available = wnfh_scheme_builtin_max(12.0, source["h"] - WNFH_SCHEME_PORT_MARGIN)

            end_base = target["y"] + target["h"] / 2.0
            route = {
                "index": len(routes),
                "edge": edge,
                "source": source,
                "target": target,
                "source_layer": source_layer,
                "target_layer": target_layer,
                "start_x": float(start_x),
                "start_y": float(start_base),
                "start_base": float(start_base),
                "start_group": start_group,
                "start_available": start_available,
                "end_x": float(end_x),
                "end_y": float(end_base),
                "end_base": float(end_base),
                "end_group": target["id"],
                "end_available": wnfh_scheme_builtin_max(12.0, target["h"] - WNFH_SCHEME_PORT_MARGIN),
                "exit_x": None,
                "entry_x": None,
                "bus_y": None,
                "color": color_for_edge(edge),
            }
            routes.append(route)

        def distribute_ports(routes_for_group, base_field, y_field, available_field, step):
            if len(routes_for_group) <= 1:
                for port_route in routes_for_group:
                    port_route[y_field] = port_route[base_field]
                return
            available = routes_for_group[0][available_field]
            if step * (len(routes_for_group) - 1) > available:
                step = available / float(len(routes_for_group) - 1)
            for position, port_route in enumerate(routes_for_group):
                offset = (position - (len(routes_for_group) - 1) / 2.0) * step
                port_route[y_field] = port_route[base_field] + offset

        # Входы в один узел: сверху вниз по положению источников, чтобы
        # линии шли параллельно и не перекрещивались у самой карточки.
        entry_groups = {}
        for route in routes:
            entry_groups.setdefault(route["end_group"], []).append(route)
        for group_key in entry_groups.keys():
            group = entry_groups[group_key]
            group.sort(key=lambda item: (item["source"]["y"] + item["source"]["h"] / 2.0, item["source"]["x"], item["index"]))
            distribute_ports(group, "end_base", "end_y", "end_available", WNFH_SCHEME_PORT_ENTRY_STEP)

        # Выходы: у выбора — из строки своего варианта, у локального
        # выбора — из блока вариантов, у остальных узлов — по центру.
        exit_groups = {}
        for route in routes:
            exit_groups.setdefault(route["start_group"], []).append(route)
        for group_key in exit_groups.keys():
            group = exit_groups[group_key]
            group.sort(key=lambda item: (item["target"]["y"] + item["target"]["h"] / 2.0, item["target"]["x"], item["index"]))
            distribute_ports(group, "start_base", "start_y", "start_available", WNFH_SCHEME_PORT_EXIT_STEP)

        gap_usages = {}
        for route in routes:
            index = route["index"]
            source_layer = route["source_layer"]
            target_layer = route["target_layer"]
            if target_layer == source_layer + 1:
                gap_usages.setdefault(source_layer, []).append({
                    "route": index,
                    "role": "adjacent",
                    "anchor": (route["start_y"] + route["end_y"]) / 2.0,
                    "start_y": route["start_y"],
                    "end_y": route["end_y"],
                    "has_start": True,
                    "has_end": True,
                    "span_top": wnfh_scheme_builtin_min(route["start_y"], route["end_y"]),
                    "span_bottom": wnfh_scheme_builtin_max(route["start_y"], route["end_y"]),
                })
            else:
                gap_usages.setdefault(source_layer, []).append({
                    "route": index,
                    "role": "exit",
                    "anchor": route["start_y"],
                    "start_y": route["start_y"],
                    "end_y": None,
                    "has_start": True,
                    "has_end": False,
                    "span_top": route["start_y"],
                    "span_bottom": None,
                })
                gap_usages.setdefault(target_layer - 1, []).append({
                    "route": index,
                    "role": "entry",
                    "anchor": route["end_y"],
                    "start_y": None,
                    "end_y": route["end_y"],
                    "has_start": False,
                    "has_end": True,
                    "span_top": route["end_y"],
                    "span_bottom": None,
                })

        def span_contains(usage, y):
            if y is None:
                return False
            if y <= usage["span_top"] + 2.0:
                return False
            if usage["span_bottom"] is None:
                return True
            return y < usage["span_bottom"] - 2.0

        def usage_crossings_pair(left, right):
            count = 0
            if right.get("has_start") and span_contains(left, right.get("start_y")):
                count += 1
            if left.get("has_end") and span_contains(right, left.get("end_y")):
                count += 1
            return count

        def order_crossings(order):
            total = 0
            for first_index in range(len(order)):
                first = order[first_index]
                for second_index in range(first_index + 1, len(order)):
                    total += usage_crossings_pair(first, order[second_index])
            return total

        def order_self_crossings(order):
            total = 0
            for first_index in range(len(order)):
                first = order[first_index]
                for second_index in range(first_index + 1, len(order)):
                    second = order[second_index]
                    if first["route"] == second["route"]:
                        total += usage_crossings_pair(first, second)
            return total

        # В каждом зазоре — уникальный канал для каждого использования.
        # Начальный порядок — по нижнему якорю (сверху вниз), затем локальный
        # поиск уменьшает число пересечений «горизонталь через вертикаль».
        # Порядок с самопересечением длинной связи не допускается.
        for gap in gap_usages.keys():
            usages = gap_usages[gap]
            previous_right = 8 + gap * WNFH_SCHEME_COL_W + WNFH_SCHEME_CARD_W
            next_left = 8 + (gap + 1) * WNFH_SCHEME_COL_W
            zone_start = float(previous_right + WNFH_SCHEME_CHANNEL_PAD_LEFT)
            zone_end = float(next_left - WNFH_SCHEME_CHANNEL_PAD_RIGHT)
            if zone_end <= zone_start:
                zone_start = float(previous_right + 4)
                zone_end = float(next_left - 4)
            usages.sort(key=lambda item: (-item["anchor"], item["route"]))
            best_crossings = order_crossings(usages)
            best_self = order_self_crossings(usages)
            improved = True
            while improved:
                improved = False
                for usage_index in range(len(usages)):
                    moving = usages[usage_index]
                    remaining = usages[:usage_index] + usages[usage_index + 1:]
                    for target_index in range(len(remaining) + 1):
                        candidate = remaining[:target_index] + [moving] + remaining[target_index:]
                        candidate_crossings = order_crossings(candidate)
                        candidate_self = order_self_crossings(candidate)
                        if candidate_self < best_self or (candidate_self == best_self and candidate_crossings < best_crossings):
                            usages = candidate
                            best_crossings = candidate_crossings
                            best_self = candidate_self
                            improved = True
                            break
                    if improved:
                        break
            gap_usages[gap] = usages
            count = len(usages)
            zone_width = zone_end - zone_start
            last_x = None
            for position_index, usage in enumerate(usages):
                channel_x = int(round(zone_start + zone_width * (position_index + 1) / float(count + 1)))
                if last_x is not None and channel_x <= last_x:
                    channel_x = last_x + 1
                last_x = channel_x
                route = routes[usage["route"]]
                if usage["role"] == "adjacent":
                    route["exit_x"] = channel_x
                    route["entry_x"] = channel_x
                elif usage["role"] == "exit":
                    route["exit_x"] = channel_x
                else:
                    route["entry_x"] = channel_x

        max_bottom = 0
        for view in views:
            bottom = view["y"] + view["h"]
            if bottom > max_bottom:
                max_bottom = bottom
        bus_top = max_bottom + WNFH_SCHEME_BUS_TOP_GAP
        bus_bottom = 0
        long_routes = [route for route in routes if route["target_layer"] > route["source_layer"] + 1]

        def bus_pair_crossings(upper, lower):
            count = 0
            left = upper["exit_x"]
            right = upper["entry_x"]
            if left + 2 < lower["exit_x"] < right - 2:
                count += 1
            if left + 2 < lower["entry_x"] < right - 2:
                count += 1
            return count

        def bus_order_crossings(order):
            total = 0
            for first_index in range(len(order)):
                first = order[first_index]
                for second_index in range(first_index + 1, len(order)):
                    total += bus_pair_crossings(first, order[second_index])
            return total

        # Чем длиннее шина, тем ниже она должна проходить: короткие шины
        # сверху пересекают меньше чужих вертикалей. Затем порядок шин
        # уточняется локальным поиском.
        long_routes.sort(key=lambda route: (route["target_layer"] - route["source_layer"], route["index"]))
        best_bus_crossings = bus_order_crossings(long_routes)
        improved = True
        while improved:
            improved = False
            for route_index in range(len(long_routes)):
                moving = long_routes[route_index]
                remaining = long_routes[:route_index] + long_routes[route_index + 1:]
                for target_index in range(len(remaining) + 1):
                    candidate = remaining[:target_index] + [moving] + remaining[target_index:]
                    candidate_crossings = bus_order_crossings(candidate)
                    if candidate_crossings < best_bus_crossings:
                        long_routes = candidate
                        best_bus_crossings = candidate_crossings
                        improved = True
                        break
                if improved:
                    break
        for bus_index, route in enumerate(long_routes):
            route["bus_y"] = bus_top + bus_index * WNFH_SCHEME_BUS_STEP
            bus_bottom = route["bus_y"]

        horizontal = []
        vertical = []

        def add_horizontal(route, x1, x2, y, role):
            if x2 - x1 <= 0.01:
                return
            horizontal.append({
                "edge": route["index"],
                "x1": float(x1),
                "x2": float(x2),
                "y": float(y),
                "color": route["color"],
                "role": role,
            })

        def add_vertical(route, x, y1, y2, role):
            if abs(y2 - y1) <= 0.01:
                return
            if y1 > y2:
                y1, y2 = y2, y1
            vertical.append({
                "edge": route["index"],
                "x": float(x),
                "y1": float(y1),
                "y2": float(y2),
                "color": route["color"],
                "role": role,
            })

        for route in routes:
            if route["target_layer"] == route["source_layer"] + 1:
                channel_x = route["exit_x"]
                add_horizontal(route, route["start_x"], channel_x, route["start_y"], "short-start")
                add_vertical(route, channel_x, route["start_y"], route["end_y"], "short")
                add_horizontal(route, channel_x, route["end_x"], route["end_y"], "short-end")
            else:
                exit_x = route["exit_x"]
                entry_x = route["entry_x"]
                bus_y = route["bus_y"]
                add_horizontal(route, route["start_x"], exit_x, route["start_y"], "long-start")
                add_vertical(route, exit_x, route["start_y"], bus_y, "long-exit")
                add_horizontal(route, exit_x, entry_x, bus_y, "bus")
                add_vertical(route, entry_x, bus_y, route["end_y"], "long-entry")
                add_horizontal(route, entry_x, route["end_x"], route["end_y"], "long-end")

        # Ищем пересечения «горизонталь поверх вертикали». Концы отрезков
        # (углы и Т-образные стыки) пересечениями не считаются.
        epsilon = 2.0
        crossings = {}
        total_crossings = 0
        self_crossings = 0
        bus_crossings = 0
        vertical_roles = {}
        for horizontal_index, segment in enumerate(horizontal):
            for vertical_index, vertical_segment in enumerate(vertical):
                if not (segment["x1"] + epsilon < vertical_segment["x"] < segment["x2"] - epsilon):
                    continue
                if not (vertical_segment["y1"] + epsilon < segment["y"] < vertical_segment["y2"] - epsilon):
                    continue
                crossings.setdefault(horizontal_index, []).append((vertical_segment["x"], vertical_index))
                total_crossings += 1
                if segment["edge"] == vertical_segment["edge"]:
                    self_crossings += 1
                if segment["role"] == "bus":
                    bus_crossings += 1
                role = vertical_segment["role"]
                vertical_roles[role] = vertical_roles.get(role, 0) + 1

        drawn_edges = []

        def add_horizontal_rect(x1, x2, y, color, edge_index):
            left = int(round(x1))
            right = int(round(x2))
            if right <= left:
                return
            drawn_edges.append({
                "x": left,
                "y": int(round(y)) - WNFH_SCHEME_LINE_H / 2,
                "w": right - left,
                "h": WNFH_SCHEME_LINE_H,
                "color": color,
                "edge": edge_index,
                "orient": "h",
            })

        def add_vertical_rect(x, y1, y2, color, edge_index):
            top = int(round(y1))
            bottom = int(round(y2))
            if bottom <= top:
                return
            drawn_edges.append({
                "x": int(round(x)) - WNFH_SCHEME_LINE_H / 2,
                "y": top,
                "w": WNFH_SCHEME_LINE_H,
                "h": bottom - top,
                "color": color,
                "edge": edge_index,
                "orient": "v",
            })

        radius = WNFH_SCHEME_BRIDGE_RADIUS
        bridges = []
        vertical_cuts = {}
        bridged_crossings = 0

        for horizontal_index, segment in enumerate(horizontal):
            segment_crossings = sorted(crossings.get(horizontal_index, []), key=lambda item: item[0])
            clusters = []
            cluster = []
            for crossing in segment_crossings:
                if cluster and crossing[0] - cluster[-1][0] > WNFH_SCHEME_BRIDGE_CLUSTER:
                    clusters.append(cluster)
                    cluster = []
                cluster.append(crossing)
            if cluster:
                clusters.append(cluster)

            cursor = segment["x1"]
            for cluster in clusters:
                gap_start = wnfh_scheme_builtin_max(segment["x1"], cluster[0][0] - radius)
                gap_end = wnfh_scheme_builtin_min(segment["x2"], cluster[-1][0] + radius)
                if gap_end - gap_start < 6.0:
                    continue
                if gap_start > cursor:
                    add_horizontal_rect(cursor, gap_start, segment["y"], segment["color"], segment["edge"])
                span = gap_end - gap_start
                rgb_color, alpha = wnfh_scheme_color_parts(segment["color"])
                bridged_crossings += len(cluster)
                bridges.append({
                    # В экране xpos/ypos с дробным значением считаются долей
                    # ширины/высоты родителя, поэтому координаты — целые px.
                    "x": int(round(gap_start - span * 0.1)),
                    "y": int(round(segment["y"] - 14.0)),
                    "w": int(round(span * 1.2)),
                    "h": int(WNFH_SCHEME_BRIDGE_HEIGHT),
                    "color": rgb_color,
                    "alpha": alpha,
                })
                # Вертикальная линия скрыта под аркой: от верхней точки
                # арки до чуть ниже её основания.
                for crossing in cluster:
                    vertical_cuts.setdefault(crossing[1], []).append((segment["y"] - 14.0, segment["y"] + 3.0))
                cursor = gap_end
            if segment["x2"] > cursor:
                add_horizontal_rect(cursor, segment["x2"], segment["y"], segment["color"], segment["edge"])

        for vertical_index, segment in enumerate(vertical):
            cuts = vertical_cuts.get(vertical_index, [])
            if not cuts:
                add_vertical_rect(segment["x"], segment["y1"], segment["y2"], segment["color"], segment["edge"])
                continue
            cuts.sort()
            merged = []
            for cut_start, cut_end in cuts:
                if merged and cut_start <= merged[-1][1] + 0.01:
                    if cut_end > merged[-1][1]:
                        merged[-1][1] = cut_end
                else:
                    merged.append([cut_start, cut_end])
            cursor = segment["y1"]
            for cut_start, cut_end in merged:
                clipped_start = wnfh_scheme_builtin_max(segment["y1"], cut_start)
                clipped_end = wnfh_scheme_builtin_min(segment["y2"], cut_end)
                if clipped_start > cursor:
                    add_vertical_rect(segment["x"], cursor, clipped_start, segment["color"], segment["edge"])
                if clipped_end > cursor:
                    cursor = clipped_end
            if segment["y2"] > cursor:
                add_vertical_rect(segment["x"], cursor, segment["y2"], segment["color"], segment["edge"])

        stats = {
            "routes": len(routes),
            "long_routes": len(long_routes),
            "crossings": total_crossings,
            "self_crossings": self_crossings,
            "bridges": len(bridges),
            "unbridged_crossings": total_crossings - bridged_crossings,
            "bus_crossings": bus_crossings,
            "vertical_crossings": vertical_roles,
            "max_channels": wnfh_scheme_builtin_max([len(usages) for usages in gap_usages.values()]) if gap_usages else 0,
        }
        return drawn_edges, bridges, bus_bottom, stats

    def wnfh_scheme_type_label(kind):
        if kind == "choice":
            return u"ВЫБОР"
        if kind == "flag":
            return u"ФЛАГ"
        if kind == "points":
            return u"ОТНОШЕНИЯ"
        return u"СОБЫТИЕ"


    def wnfh_scheme_type_color(kind):
        if kind == "choice":
            return u"#EBC76D"
        if kind == "flag":
            return u"#6ED6CF"
        if kind == "points":
            return u"#F18DAF"
        return u"#B7C3D6"


    def wnfh_scheme_day_nodes(data, day):
        result = []
        for node in data.get("nodes", {}).values():
            try:
                if int(node.get("day")) == day:
                    result.append(node)
            except Exception:
                pass
        result.sort(key=lambda item: item.get("order", 0))
        return result


    def wnfh_scheme_day_edges(data, day, nodes_by_id):
        result = []
        for edge in data.get("edges", {}).values():
            try:
                if int(edge.get("day")) != day:
                    continue
            except Exception:
                continue
            if edge.get("from") not in nodes_by_id:
                continue
            if edge.get("to") not in nodes_by_id:
                continue
            result.append(edge)
        result.sort(key=lambda item: item.get("order", 0))
        return result


    def wnfh_scheme_build_node_view(node, is_current, current_option, is_new, has_path_options, opened, theme):
        kind = node.get("type", u"")
        node_id = node.get("id")
        width = WNFH_SCHEME_CARD_W
        type_label = wnfh_scheme_type_label(kind)
        branching = bool(node.get("branching", True)) if kind == "choice" else True
        locked = not bool(opened)
        if locked:
            is_current = False
            is_new = False
        elif kind == "choice" and not branching:
            type_label = u"ВЫБОР (ЛОКАЛЬНЫЙ)"

        if is_new:
            line_color = theme["light"]
            glow_color = theme["accent"]
        elif is_current:
            line_color = theme["accent"]
            glow_color = theme["accent"]
        else:
            line_color = theme["line"]
            glow_color = theme["accent"]

        if locked:
            line_alpha = 0.35
            base_alpha = 0.42
            title_color = wnfh_scheme_with_alpha(theme["light"], 0.5)
            type_color = wnfh_scheme_with_alpha(theme["line"], 0.7)
        else:
            line_alpha = 1.0
            base_alpha = 1.0
            title_color = u"#FFFFFF"
            type_color = theme["accent"]

        view = {
            "id": node_id,
            "kind": kind,
            "type_label": type_label,
            "type_color": type_color,
            "title": u"%s" % (node.get("title") or u""),
            "scene": u"%s" % (node.get("scene") or u""),
            "label": u"%s" % (node.get("label") or u""),
            "file_name": u"%s" % (node.get("file_name") or u""),
            "line": node.get("line", 0),
            "w": width,
            "locked": bool(locked),
            "branching": branching,
            "background_color": theme["background"],
            "line_color": line_color,
            "gradient_color": theme["accent"],
            "base_alpha": base_alpha,
            "line_alpha": line_alpha,
            "title_color": title_color,
            "type_color": type_color,
            "badge_color": theme["accent"],
            "glow_color": glow_color,
            "glow": bool(is_new and not locked),
            "new_badge": u"НОВОЕ" if (is_new and not locked) else u"",
            "is_current": bool(is_current and not locked),
            "is_new": bool(is_new and not locked),
            "options": [],
            "rows_start": 0,
            "row_h": 26,
            "point_rows": [],
            "flag_value_text": u"",
            "flag_value_color": theme["accent"],
            "title_display": u"НЕ ОТКРЫТО" if locked else u"",
            "placeholder_color": wnfh_scheme_with_alpha(theme["line"], 0.25),
            "lock_color": wnfh_scheme_with_alpha(theme["line"], 0.7),
        }

        if kind == "choice":
            options = node.get("options", [])
            # Размеры карточки не зависят от того, открыт ли узел:
            # так запечённая раскладка остаётся действительной при любом
            # прогрессе игрока и карточки не прыгают при открытии.
            rows_start = 88
            row_h = 38
            view["rows_start"] = rows_start
            view["row_h"] = row_h
            if not locked:
                view["title_display"] = wnfh_scheme_short(view["title"], 92)
            for option in options:
                option_key = option.get("key")
                if locked:
                    view["options"].append({
                        "key": option_key,
                        "label": u"",
                        "row_bg": u"#00000000",
                        "marker_color": u"#00000000",
                        "text_color": u"#00000000",
                        "effect_text": u"",
                        "selected": False,
                        "opened": False,
                    })
                    continue
                selected = bool(is_current and current_option == option_key)
                path_opened = (not branching) or (option_key in has_path_options)
                if selected:
                    row_bg = wnfh_scheme_with_alpha(theme["accent"], 0.24)
                    marker_color = theme["accent"]
                    option_text_color = u"#FFFFFF"
                elif path_opened:
                    row_bg = u"#00000000"
                    marker_color = theme["line"]
                    option_text_color = u"#FFFFFF"
                else:
                    row_bg = u"#00000000"
                    marker_color = wnfh_scheme_with_alpha(theme["light"], 0.35)
                    option_text_color = wnfh_scheme_with_alpha(theme["light"], 0.64)
                view["options"].append({
                    "key": option_key,
                    "label": wnfh_scheme_short(option.get("title") or u"", 40),
                    "row_bg": row_bg,
                    "marker_color": marker_color,
                    "text_color": option_text_color,
                    "effect_text": wnfh_scheme_option_effect_markup(option, theme),
                    "selected": selected,
                    "opened": path_opened,
                })
            count = len(options)
            if count < 1:
                count = 1
            view["h"] = rows_start + count * row_h + 8
        elif kind == "flag":
            view["h"] = 96
            if not locked:
                view["title_display"] = wnfh_scheme_short(u"Флаг: %s" % (node.get("flag") or u""), 42)
                view["flag_value_text"] = u"Значение: %s" % wnfh_scheme_flag_text(node.get("value"))
        elif kind == "points":
            influence = node.get("influence") or {}
            for tag in wnfh_scheme_score_keys(influence):
                try:
                    amount = int(influence.get(tag, 0))
                except Exception:
                    continue
                if not amount:
                    continue
                view["point_rows"].append({
                    "text": wnfh_scheme_short(u"%s %+d" % (wnfh_scheme_score_name(tag), amount), 30),
                    "color": wnfh_scheme_score_color(tag),
                })
            if not view["point_rows"]:
                view["point_rows"].append({"text": u"Без изменений", "color": wnfh_scheme_with_alpha(theme["light"], 0.55)})
            view["h"] = 44 + len(view["point_rows"]) * 24 + 12
            if view["h"] < 88:
                view["h"] = 88
        else:
            view["h"] = 92
            if not locked:
                view["title_display"] = wnfh_scheme_short(view["title"], 64)

        return view


    def wnfh_scheme_assign_layers(node_ids, adjacency):
        # Сюжет может содержать возвраты (например, повторный поиск).
        # Сжимаем такие циклы в компоненты сильной связности и считаем
        # слои уже по получившемуся DAG, чтобы узлы не оказывались в нулевом столбце.
        index_counter = [0]
        stack = []
        on_stack = {}
        indices = {}
        lowlinks = {}
        components = []
        component_of = {}

        def strongconnect(node_id):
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
                component_nodes = []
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

        component_adjacency = []
        component_indegree = []
        for component_index in range(len(components)):
            component_adjacency.append({})
            component_indegree.append(0)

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
        queue = []
        for component_index in range(len(components)):
            if component_indegree[component_index] == 0:
                queue.append(component_index)
        processed_components = {}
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

        result = {}
        for node_id in node_ids:
            component_index = component_of.get(node_id)
            if component_index is None:
                result[node_id] = 0
            else:
                result[node_id] = component_layers[component_index]
        return result


    def wnfh_scheme_build_layout(day, recap=False):
        layout = {
            "day": day,
            "nodes": [],
            "node_map": {},
            "edges": [],
            "bridges": [],
            "stubs": [],
            "width": WNFH_SCHEME_MIN_W,
            "height": WNFH_SCHEME_MIN_H,
            "new_count": 0,
            "node_count": 0,
            "opened_count": 0,
            "recap": bool(recap),
            "empty": True,
        }
        try:
            day = int(day)
        except Exception:
            return layout
        layout["day"] = day

        merged = wnfh_scheme_merged_data()
        data = {
            "nodes": merged["nodes"],
            "edges": merged["edges"],
        }
        opened_nodes = merged["opened_nodes"]
        opened_edges = merged["opened_edges"]
        theme = wnfh_scheme_theme_colors()
        run_events = []
        for event in wnfh_scheme_get_run().get("events", []):
            try:
                if int(event.get("day", -1)) == day:
                    run_events.append(event)
            except Exception:
                pass

        current_by_node = {}
        for event in run_events:
            current_by_node[event.get("node")] = event

        current_edges = {}
        new_edges = {}
        new_ids = {}
        for index, event in enumerate(run_events):
            node_id = event.get("node")
            if event.get("new") and node_id not in new_ids:
                new_ids[node_id] = True
            if index:
                previous = run_events[index - 1]
                edge_key = (previous.get("node"), previous.get("option"), node_id)
                current_edges[edge_key] = True
                if event.get("edge_new"):
                    new_edges[edge_key] = True

        nodes = wnfh_scheme_day_nodes(data, day)
        nodes_by_id = {}
        for node in nodes:
            nodes_by_id[node.get("id")] = node
        edges = wnfh_scheme_day_edges(data, day, nodes_by_id)

        # Для раскладки берём полный граф (все возможные следующие события),
        # а не только выбранные для рисования связи. Иначе узлы, оставшиеся
        # без входящей линии, уехали бы в самый левый столбец, хотя в
        # сюжете они находятся далеко в середине.
        layer_edge_data = {}
        catalog_data = merged.get("catalog", {})
        if isinstance(catalog_data, wnfh_scheme_builtin_dict):
            for edge_id, edge in catalog_data.get("all_edges", {}).items():
                layer_edge_data[edge_id] = edge
        for edge_id, edge in opened_edges.items():
            layer_edge_data[edge_id] = edge
        if layer_edge_data:
            layer_edges = wnfh_scheme_day_edges({"nodes": data["nodes"], "edges": layer_edge_data}, day, nodes_by_id)
        else:
            layer_edges = list(edges)

        edge_option_targets = {}
        edges_by_option = {}
        for edge in edges:
            source = edge.get("from")
            option_key = edge.get("option")
            if option_key is not None:
                edge_option_targets[(source, option_key)] = True
            edges_by_option.setdefault(source, []).append(edge)

        views = []
        view_by_id = {}
        for node in nodes:
            node_id = node.get("id")
            current_event = current_by_node.get(node_id)
            current_option = current_event.get("option") if current_event else None
            has_path_options = {}
            for option in node.get("options", []):
                option_key = option.get("key")
                if (node_id, option_key) in edge_option_targets:
                    has_path_options[option_key] = True
            is_new = bool(recap and node_id in new_ids)
            view = wnfh_scheme_build_node_view(
                node,
                current_event is not None,
                current_option,
                is_new,
                has_path_options,
                node_id in opened_nodes,
                theme,
            )
            view["order"] = node.get("order", 0)
            views.append(view)
            view_by_id[node_id] = view

        nonbranching_sources = {}
        for view in views:
            if view["kind"] == "choice" and not view.get("branching", True):
                nonbranching_sources[view["id"]] = True

        if nonbranching_sources:
            grouped_edges = {}
            visual_edges = []
            for edge in edges:
                source = edge.get("from")
                if source in nonbranching_sources:
                    grouped_edges.setdefault((source, edge.get("to")), []).append(edge)
                else:
                    visual_edges.append(edge)
            for edge_group in grouped_edges.values():
                representative = None
                for candidate in edge_group:
                    if (candidate.get("from"), candidate.get("option"), candidate.get("to")) in current_edges:
                        representative = candidate
                        break
                if representative is None:
                    for candidate in edge_group:
                        if candidate.get("id") in opened_edges:
                            representative = candidate
                            break
                if representative is None:
                    representative = edge_group[0]
                visual_edges.append(representative)
            edges = visual_edges

        # Запечённая раскладка используется, только если она полностью
        # покрывает видимые узлы дня и все итоговые стрелки. Если сценарий
        # или сохранение принесли что-то незнакомое — ниже сработает старый
        # автоматический расчёт, поэтому схема не может «потерять» узлы.
        baked_layout = None
        baked_routes = {}
        baked_shift_x = 0
        baked_shift_y = 0
        use_baked_layout = False
        catalog_data = merged.get("catalog", {})
        if isinstance(catalog_data, wnfh_scheme_builtin_dict) and catalog_data.get("baked"):
            baked_layouts = catalog_data.get("layouts") or {}
            candidate_layout = baked_layouts.get(u"%s" % day)
            if isinstance(candidate_layout, wnfh_scheme_builtin_dict):
                candidate_nodes = candidate_layout.get("nodes") or {}
                nodes_present = True
                for view in views:
                    if view["id"] not in candidate_nodes:
                        nodes_present = False
                        break
                if nodes_present:
                    candidate_routes = {}
                    for baked_route in candidate_layout.get("routes") or []:
                        if not isinstance(baked_route, wnfh_scheme_builtin_dict):
                            continue
                        if baked_route.get("grouped"):
                            route_key = ("g", baked_route.get("from"), baked_route.get("to"))
                        else:
                            route_key = ("e", baked_route.get("from"), baked_route.get("option"), baked_route.get("to"))
                        candidate_routes[route_key] = baked_route
                    routes_present = True
                    for edge in edges:
                        source_view = view_by_id.get(edge.get("from"))
                        if source_view is not None and source_view.get("kind") == "choice" and not source_view.get("branching", True):
                            route_key = ("g", edge.get("from"), edge.get("to"))
                        else:
                            route_key = ("e", edge.get("from"), edge.get("option"), edge.get("to"))
                        if route_key not in candidate_routes:
                            routes_present = False
                            break
                    if routes_present:
                        baked_layout = candidate_layout
                        baked_routes = candidate_routes
                        use_baked_layout = True

        node_ids = [view["id"] for view in views]
        adjacency = {}
        indegree = {}
        predecessors = {}
        for node_id in node_ids:
            adjacency[node_id] = []
            indegree[node_id] = 0
            predecessors[node_id] = []
        for edge in layer_edges:
            source = edge.get("from")
            target = edge.get("to")
            if source not in view_by_id or target not in view_by_id:
                continue
            adjacency[source].append(target)
            predecessors[target].append(source)
            indegree[target] += 1

        layers = wnfh_scheme_assign_layers(node_ids, adjacency)

        if use_baked_layout:
            baked_nodes = baked_layout.get("nodes") or {}
            for view in views:
                rect = baked_nodes.get(view["id"]) or {}
                try:
                    view["x"] = int(rect.get("x", view.get("x", 0)))
                except Exception:
                    view["x"] = 0
                try:
                    view["y"] = int(rect.get("y", view.get("y", 0)))
                except Exception:
                    view["y"] = 0
                try:
                    view["w"] = int(rect.get("w", view.get("w", WNFH_SCHEME_CARD_W)))
                except Exception:
                    pass
                try:
                    view["h"] = int(rect.get("h", view.get("h", 92)))
                except Exception:
                    pass
            # Старые запечённые раскладки могли содержать отрицательные
            # координаты (блок утащили выше/левее поля). Сдвигаем весь
            # рисунок в положительную область, чтобы до него можно было
            # докрутить. Новый СхемМастер уже сохраняет координаты с запасом.
            min_baked_x = None
            min_baked_y = None
            for view in views:
                if min_baked_x is None or view["x"] < min_baked_x:
                    min_baked_x = view["x"]
                if min_baked_y is None or view["y"] < min_baked_y:
                    min_baked_y = view["y"]
            for baked_route_item in baked_layout.get("routes") or []:
                if not isinstance(baked_route_item, wnfh_scheme_builtin_dict):
                    continue
                for baked_segment in baked_route_item.get("segments") or []:
                    if len(baked_segment) < 2:
                        continue
                    if min_baked_x is None or baked_segment[0] < min_baked_x:
                        min_baked_x = baked_segment[0]
                    if min_baked_y is None or baked_segment[1] < min_baked_y:
                        min_baked_y = baked_segment[1]
                for baked_bridge_item in baked_route_item.get("bridges") or []:
                    if len(baked_bridge_item) < 2:
                        continue
                    if min_baked_x is None or baked_bridge_item[0] < min_baked_x:
                        min_baked_x = baked_bridge_item[0]
                    if min_baked_y is None or baked_bridge_item[1] < min_baked_y:
                        min_baked_y = baked_bridge_item[1]
            if min_baked_x is not None and min_baked_x < 8:
                baked_shift_x = int(8 - min_baked_x)
            if min_baked_y is not None and min_baked_y < 8:
                baked_shift_y = int(8 - min_baked_y)
            if baked_shift_x or baked_shift_y:
                for view in views:
                    view["x"] += baked_shift_x
                    view["y"] += baked_shift_y
        else:
            layer_groups = {}
            for node_id in node_ids:
                layer = layers.get(node_id, 0)
                layer_groups.setdefault(layer, []).append(view_by_id[node_id])

            placed = {}
            for layer_index in sorted(layer_groups.keys()):
                group = layer_groups[layer_index]
                for view in group:
                    centers = []
                    for predecessor in predecessors.get(view["id"], []):
                        placed_predecessor = placed.get(predecessor)
                        if placed_predecessor is not None:
                            centers.append(placed_predecessor["y"] + placed_predecessor["h"] / 2.0)
                    if centers:
                        view["_desired"] = wnfh_scheme_builtin_sum(centers) / len(centers)
                    else:
                        view["_desired"] = 0.0
                group.sort(key=lambda item: (item["_desired"], item.get("order", 0)))
                cursor = 0
                for view in group:
                    has_predecessors = bool(predecessors.get(view["id"]))
                    if layer_index == 0 or not has_predecessors:
                        y = cursor
                    else:
                        y = int(view["_desired"] - view["h"] / 2.0)
                        if y < cursor:
                            y = cursor
                    view["x"] = 8 + layer_index * WNFH_SCHEME_COL_W
                    view["y"] = y
                    cursor = y + view["h"] + 30
                    placed[view["id"]] = view
                    view.pop("_desired", None)

        row_centers = {}
        for view in views:
            if view["kind"] != "choice":
                continue
            for index, option in enumerate(view["options"]):
                row_centers[(view["id"], option["key"])] = view["y"] + view["rows_start"] + index * view["row_h"] + 12

        opened_groups = {}
        for opened_edge in opened_edges.values():
            opened_source = opened_edge.get("from")
            if opened_source in nonbranching_sources:
                opened_groups[(opened_source, opened_edge.get("to"))] = True

        def edge_matches_event(edge, event_key):
            if edge.get("from") != event_key[0] or edge.get("to") != event_key[2]:
                return False
            if edge.get("from") in nonbranching_sources:
                return True
            return edge.get("option") == event_key[1]

        def edge_is_opened(edge):
            if edge.get("id") in opened_edges:
                return True
            if edge.get("from") in nonbranching_sources:
                return (edge.get("from"), edge.get("to")) in opened_groups
            return False

        def edge_emphasis(edge):
            if recap:
                for event_key in new_edges.keys():
                    if edge_matches_event(edge, event_key):
                        return 3
            for event_key in current_edges.keys():
                if edge_matches_event(edge, event_key):
                    return 2
            if edge_is_opened(edge):
                return 1
            return 0

        def edge_color(edge):
            emphasis = edge_emphasis(edge)
            if emphasis == 3:
                return wnfh_scheme_with_alpha(theme["light"], 0.95)
            if emphasis == 2:
                return wnfh_scheme_with_alpha(theme["accent"], 0.95)
            if emphasis == 1:
                return wnfh_scheme_with_alpha(theme["line"], 0.86)
            return wnfh_scheme_with_alpha(theme["line"], 0.32)

        if use_baked_layout:
            drawn_edges = []
            bridges = []
            bus_bottom = 0
            route_stats = {"routes": len(edges), "baked": True}
            for edge in edges:
                source_view = view_by_id.get(edge.get("from"))
                if source_view is not None and source_view.get("kind") == "choice" and not source_view.get("branching", True):
                    route_key = ("g", edge.get("from"), edge.get("to"))
                else:
                    route_key = ("e", edge.get("from"), edge.get("option"), edge.get("to"))
                baked_route = baked_routes.get(route_key)
                if baked_route is None:
                    continue
                edge_color_value = edge_color(edge)
                rgb_color, alpha = wnfh_scheme_color_parts(edge_color_value)
                for segment in baked_route.get("segments") or []:
                    if len(segment) < 4:
                        continue
                    drawn_edges.append({
                        "x": int(segment[0]) + baked_shift_x,
                        "y": int(segment[1]) + baked_shift_y,
                        "w": int(segment[2]),
                        "h": int(segment[3]),
                        "color": edge_color_value,
                        "edge": edge.get("id"),
                        "orient": segment[4] if len(segment) > 4 else u"h",
                    })
                for baked_bridge in baked_route.get("bridges") or []:
                    if len(baked_bridge) < 4:
                        continue
                    bridges.append({
                        "x": int(baked_bridge[0]) + baked_shift_x,
                        "y": int(baked_bridge[1]) + baked_shift_y,
                        "w": int(baked_bridge[2]),
                        "h": int(baked_bridge[3]),
                        "color": rgb_color,
                        "alpha": alpha,
                    })
        else:
            drawn_edges, bridges, bus_bottom, route_stats = wnfh_scheme_route_edges(
                views,
                edges,
                view_by_id,
                layers,
                row_centers,
                edge_color,
            )

        stubs = []
        for view in views:
            if view["kind"] != "choice" or not view.get("branching", True):
                continue
            for index, option in enumerate(view["options"]):
                option_key = option["key"]
                if (view["id"], option_key) in edge_option_targets:
                    continue
                start_x = view["x"] + view["w"]
                start_y = view["y"] + view["rows_start"] + index * view["row_h"] + 12
                if view.get("locked"):
                    color = wnfh_scheme_with_alpha(theme["line"], 0.22)
                elif option.get("selected"):
                    color = wnfh_scheme_with_alpha(theme["accent"], 0.7)
                else:
                    color = wnfh_scheme_with_alpha(theme["line"], 0.38)
                stubs.append({
                    "line_x": start_x,
                    "line_y": start_y - 1,
                    "line_w": WNFH_SCHEME_STUB_LINE,
                    "line_h": WNFH_SCHEME_LINE_H,
                    "box_x": start_x + WNFH_SCHEME_STUB_LINE,
                    "box_y": start_y - WNFH_SCHEME_STUB_BOX / 2,
                    "box_size": WNFH_SCHEME_STUB_BOX,
                    "color": color,
                })

        max_x = 0
        max_y = 0
        for view in views:
            if view["x"] + view["w"] > max_x:
                max_x = view["x"] + view["w"]
            if view["y"] + view["h"] > max_y:
                max_y = view["y"] + view["h"]

        layout["nodes"] = views
        layout["node_map"] = view_by_id
        layout["edges"] = drawn_edges
        layout["bridges"] = bridges
        layout["route_stats"] = route_stats
        layout["stubs"] = stubs
        layout["layers"] = layers
        if use_baked_layout:
            try:
                baked_width = int(baked_layout.get("width") or 0)
            except Exception:
                baked_width = 0
            try:
                baked_height = int(baked_layout.get("height") or 0)
            except Exception:
                baked_height = 0
            layout["width"] = wnfh_scheme_builtin_max(WNFH_SCHEME_MIN_W, max_x + 48, baked_width + baked_shift_x)
            layout["height"] = wnfh_scheme_builtin_max(WNFH_SCHEME_MIN_H, max_y + 48, baked_height + baked_shift_y)
        else:
            layout["width"] = wnfh_scheme_builtin_max(WNFH_SCHEME_MIN_W, max_x + 48)
            layout_bottom = max_y
            if bus_bottom > layout_bottom:
                layout_bottom = bus_bottom
            layout["height"] = wnfh_scheme_builtin_max(WNFH_SCHEME_MIN_H, layout_bottom + 48)
        layout["new_count"] = len(new_ids) if recap else 0
        layout["node_count"] = len(views)
        opened_count = 0
        for view in views:
            if not view.get("locked"):
                opened_count += 1
        layout["opened_count"] = opened_count
        layout["empty"] = not bool(views)
        return layout


    def wnfh_scheme_build_detail(day, node_id, recap=False):
        if node_id is None:
            return None
        try:
            day = int(day)
        except Exception:
            return None
        merged = wnfh_scheme_merged_data()
        data = {
            "nodes": merged["nodes"],
            "edges": merged["edges"],
        }
        opened_nodes = merged["opened_nodes"]
        opened_edges = merged["opened_edges"]
        node = data.get("nodes", {}).get(node_id)
        if node is None:
            return None
        try:
            if int(node.get("day")) != day:
                return None
        except Exception:
            return None

        kind = node.get("type")
        theme = wnfh_scheme_theme_colors()
        muted = wnfh_scheme_with_alpha(theme["light"], 0.62)
        soft = wnfh_scheme_with_alpha(theme["light"], 0.74)
        if node_id not in opened_nodes:
            return {
                "locked": True,
                "kind_label": wnfh_scheme_type_label(kind),
                "kind_color": wnfh_scheme_with_alpha(theme["line"], 0.7),
                "title": u"НЕ ОТКРЫТО",
                "status": u"",
                "status_color": muted,
                "meta_lines": [{
                    "text": u"Этот узел ещё не открыт. Продолжайте прохождение, чтобы увидеть его содержимое.",
                    "color": muted,
                }],
                "option_rows": [],
                "info_rows": [],
                "is_choice": False,
                "branch_note": u"",
            }

        run_events = []
        our_events = []
        for event in wnfh_scheme_get_run().get("events", []):
            try:
                if int(event.get("day", -1)) == day:
                    run_events.append(event)
            except Exception:
                continue
        for event in run_events:
            if event.get("node") == node_id:
                our_events.append(event)

        current_event = our_events[-1] if our_events else None
        current_option = current_event.get("option") if current_event else None
        is_current = current_event is not None
        is_new = False
        if current_event is not None:
            for event in our_events:
                if event.get("new"):
                    is_new = True
        if not recap:
            is_new = False

        if is_new:
            status = u"НОВОЕ В ЭТОМ ПРОХОЖДЕНИИ"
            status_color = theme["light"]
        elif is_current:
            status = u"ТЕКУЩИЙ МАРШРУТ"
            status_color = theme["accent"]
        else:
            status = u"ОТКРЫТО РАНЕЕ"
            status_color = soft

        meta_lines = []
        scene_name = node.get("scene") or u""
        if scene_name:
            meta_lines.append({"text": u"Сцена: %s" % scene_name, "color": soft})
        else:
            meta_lines.append({"text": u"Сцена не указана", "color": muted})
        if node.get("file_name"):
            source_text = u"%s" % node.get("file_name")
            if node.get("line"):
                source_text += u":%s" % node.get("line")
            meta_lines.append({"text": u"Источник: %s" % source_text, "color": muted})

        option_rows = []
        info_rows = []
        branch_note = u""
        branching = bool(node.get("branching", True)) if kind == "choice" else True
        if kind == "choice":
            opened_options = {}
            if branching:
                for edge in data.get("edges", {}).values():
                    if edge.get("from") != node_id:
                        continue
                    if edge.get("id") not in opened_edges:
                        continue
                    if edge.get("option") is not None:
                        opened_options[edge.get("option")] = True
            else:
                branch_note = u"Этот выбор меняет реплики и последствия, но все его варианты ведут к одним и тем же следующим ключевым событиям."
            for index, option in enumerate(node.get("options", [])):
                option_key = option.get("key")
                selected = bool(is_current and current_option == option_key)
                parts = []
                influence = option.get("influence") or {}
                if influence:
                    parts.append(wnfh_scheme_influence_markup(influence, muted))
                if option.get("flags"):
                    flag_parts = []
                    for flag_key, flag_value in option.get("flags").items():
                        flag_parts.append(u"%s=%s" % (flag_key, wnfh_scheme_flag_text(flag_value)))
                    parts.append(u"{color=%s}%s %s{/color}" % (theme["accent"], u"Флаги:", u", ".join(flag_parts)))
                if not parts:
                    parts.append(u"{color=%s}%s{/color}" % (muted, u"Без влияния"))
                if branching:
                    if option_key in opened_options:
                        parts.append(u"{color=%s}%s{/color}" % (soft, u"ветка открыта"))
                    else:
                        parts.append(u"{color=%s}%s{/color}" % (muted, u"ветка не открыта"))
                if selected:
                    parts.append(u"{color=%s}%s{/color}" % (theme["accent"], u"выбрано сейчас"))
                option_rows.append({
                    "text": u"%d. %s" % (index + 1, option.get("title") or u""),
                    "sub": u"   ".join(parts),
                    "color": theme["accent"] if selected else u"#FFFFFF",
                    "sub_color": soft,
                    "selected": selected,
                })
                if option.get("description"):
                    info_rows.append({
                        "text": u"%d. %s" % (index + 1, option.get("description")),
                        "color": muted,
                    })
        elif kind == "flag":
            info_rows.append({"text": u"Флаг: %s" % (node.get("flag") or u""), "color": u"#FFFFFF"})
            info_rows.append({"text": u"Значение: %s" % wnfh_scheme_flag_text(node.get("value")), "color": theme["accent"]})
            if node.get("initiator"):
                info_rows.append({"text": u"Инициатор: %s" % node.get("initiator"), "color": muted})
        elif kind == "points":
            influence = node.get("influence") or {}
            for tag in wnfh_scheme_score_keys(influence):
                try:
                    amount = int(influence.get(tag, 0))
                except Exception:
                    continue
                if not amount:
                    continue
                info_rows.append({
                    "text": u"%s: %+d" % (wnfh_scheme_score_name(tag), amount),
                    "color": wnfh_scheme_score_color(tag),
                })

        return {
            "locked": False,
            "kind_label": u"ВЫБОР (ЛОКАЛЬНЫЙ)" if kind == "choice" and not branching else wnfh_scheme_type_label(kind),
            "kind_color": theme["accent"],
            "title": u"%s" % (node.get("title") or u""),
            "status": status,
            "status_color": status_color,
            "meta_lines": meta_lines,
            "option_rows": option_rows,
            "info_rows": info_rows,
            "is_choice": kind == "choice",
            "branch_note": branch_note,
        }


    def wnfh_scheme_legend():
        theme = wnfh_scheme_theme_colors()
        return [
            {"color": theme["accent"], "text": u"Текущий маршрут", "locked": False},
            {"color": theme["light"], "text": u"Новое в этом прохождении", "locked": False},
            {"color": theme["line"], "text": u"Открыто ранее", "locked": False},
            {"color": wnfh_scheme_with_alpha(theme["line"], 0.4), "text": u"Не открыто", "locked": True},
        ]
