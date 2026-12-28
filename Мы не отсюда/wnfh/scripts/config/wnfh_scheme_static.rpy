init -996 python:
    import ast as wnfh_scheme_ast
    import random as wnfh_scheme_random

    wnfh_scheme_catalog_cache = None
    wnfh_scheme_catalog_error = None

    WNFH_SCHEME_STATIC_CHOICE = "call screen wnfh_choice("
    WNFH_SCHEME_STATIC_FLAG = "wnfh_Data.FlagSet("
    WNFH_SCHEME_STATIC_POINTS = "wnfh_Data.AddLove_points("

    def wnfh_scheme_read_story_sources():
        sources = []
        try:
            names = renpy.list_files()
        except Exception:
            names = []
        for name in names:
            if name is None:
                continue
            name = u"%s" % name
            normalized = name.replace(u"\\", u"/")
            if not normalized.endswith(u".rpy"):
                continue
            marked = u"/" + normalized
            if u"/days/" not in marked:
                continue
            if u"/test/" in marked:
                continue
            if normalized.split(u"/")[-1].startswith(u"_"):
                continue
            try:
                handle = renpy.file(normalized)
                raw = handle.read()
                handle.close()
            except Exception:
                continue
            if not isinstance(raw, unicode):
                try:
                    raw = raw.decode(u"utf-8")
                except Exception:
                    try:
                        raw = raw.decode(u"utf-8", u"replace")
                    except Exception:
                        continue
            sources.append((normalized, raw))
        sources.sort()
        return sources


    def wnfh_scheme_get_catalog():
        global wnfh_scheme_catalog_cache
        global wnfh_scheme_catalog_error

        if wnfh_scheme_catalog_cache is not None:
            return wnfh_scheme_catalog_cache
        try:
            baked_catalog = wnfh_scheme_baked_get_catalog()
        except Exception:
            baked_catalog = None
        if baked_catalog is not None:
            wnfh_scheme_catalog_cache = baked_catalog
            return wnfh_scheme_catalog_cache
        try:
            sources = wnfh_scheme_read_story_sources()
            wnfh_scheme_catalog_cache = wnfh_scheme_build_catalog(sources)
        except Exception as error:
            wnfh_scheme_catalog_error = u"%s" % error
            wnfh_scheme_catalog_cache = {
                "days": {},
                "nodes": {},
                "edges": {},
            }
        return wnfh_scheme_catalog_cache


    def wnfh_scheme_build_catalog(sources):
        catalog_nodes = {}
        catalog_days = {}
        catalog_edges = {}
        label_locations = {}
        file_blocks = []
        event_sequence = []

        def add_day(day):
            if day is None:
                return
            try:
                catalog_days[int(day)] = True
            except Exception:
                pass

        def add_node(node):
            node_id = node.get("id")
            if not node_id:
                return None
            if node_id not in catalog_nodes:
                node["order"] = 0
                catalog_nodes[node_id] = node
                event_sequence.append(node_id)
            return node_id

        def line_indent(raw):
            expanded = raw.expandtabs(4)
            return len(expanded) - len(expanded.lstrip(u" "))

        def next_meaningful(lines, index):
            while index < len(lines):
                stripped = lines[index].strip()
                if stripped and not stripped.startswith(u"#"):
                    return index
                index += 1
            return index

        def child_indent(lines, index, parent_indent):
            candidate = next_meaningful(lines, index)
            if candidate >= len(lines):
                return None
            indent = line_indent(lines[candidate])
            if indent > parent_indent:
                return indent
            return None

        def parse_literal(text):
            text = text.strip()
            try:
                return True, wnfh_scheme_ast.literal_eval(text)
            except Exception:
                pass
            try:
                return True, eval(text, {"__builtins__": {}}, {})
            except Exception:
                return False, None

        def split_arguments(text):
            result = []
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
                    elif char == u"\\":
                        escaped = True
                    elif char == quote:
                        quote = None
                elif char in (u"'", u'"'):
                    quote = char
                elif char in u"([{":
                    depth += 1
                elif char in u")]}":
                    depth -= 1
                    if depth < 0:
                        depth = 0
                elif char == u"," and depth == 0:
                    result.append(text[start:index])
                    start = index + 1
                index += 1
            tail = text[start:]
            if tail.strip():
                result.append(tail)
            return result

        def collect_inner(lines, line_index, open_column):
            stack = []
            quote = None
            escaped = False
            chars = []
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
                        elif char == u"\\":
                            escaped = True
                        elif char == quote:
                            quote = None
                        if started:
                            chars.append(char)
                    elif char in (u"'", u'"'):
                        quote = char
                        if started:
                            chars.append(char)
                    elif char == u"(":
                        if started:
                            stack.append(char)
                            chars.append(char)
                        started = True
                    elif char == u")":
                        if started:
                            if not stack:
                                return u"".join(chars), index
                            stack.pop()
                            chars.append(char)
                    elif char == u"[":
                        if started:
                            stack.append(char)
                            chars.append(char)
                    elif char == u"]":
                        if started:
                            if stack and stack[-1] == u"[":
                                stack.pop()
                            chars.append(char)
                    elif char == u"{":
                        if started:
                            stack.append(char)
                            chars.append(char)
                    elif char == u"}":
                        if started:
                            if stack and stack[-1] == u"{":
                                stack.pop()
                            chars.append(char)
                    elif started:
                        chars.append(char)
                    column += 1
                if started:
                    chars.append(u"\n")
                index += 1
                column = 0
            return u"".join(chars), line_index

        def node_common(node_id, kind, day, title, label, filename, line_number):
            return {
                "id": node_id,
                "type": kind,
                "day": int(day),
                "title": title,
                "scene": u"",
                "label": label,
                "file": filename,
                "file_name": filename.replace(u"\\", u"/").split(u"/")[-1],
                "line": int(line_number),
            }

        def parse_flag_call(lines, line_index, raw_line, open_column, label, filename, day):
            inner, _end_index = collect_inner(lines, line_index, open_column)
            arguments = split_arguments(inner)
            if not arguments:
                return None
            ok, key = parse_literal(arguments[0])
            if not ok or not isinstance(key, basestring):
                return None
            value = True
            if len(arguments) > 1:
                ok, value = parse_literal(arguments[1])
                if not ok:
                    return None
            try:
                value_token = wnfh_scheme_json.dumps(value, sort_keys=True, ensure_ascii=True)
            except Exception:
                return None
            node_id = u"flag|%s|%s|%s|" % (label, key, value_token)
            node = node_common(node_id, u"flag", day, u"Флаг: %s" % key, label, filename, line_index + 1)
            node["flag"] = u"%s" % key
            node["value"] = value
            node["initiator"] = u""
            add_node(node)
            return node_id

        def parse_points_call(lines, line_index, open_column, label, filename, day):
            inner, _end_index = collect_inner(lines, line_index, open_column)
            arguments = split_arguments(inner)
            if not arguments:
                return None
            ok, raw_points = parse_literal(arguments[0])
            if not ok or not isinstance(raw_points, wnfh_scheme_builtin_dict):
                return None
            influence = wnfh_scheme_normalize_influence(raw_points)
            if not influence:
                return None
            signature = wnfh_scheme_points_signature(influence)
            node_id = u"points|%s|%s" % (label, signature)
            node = node_common(node_id, u"points", day, wnfh_scheme_influence_text(influence), label, filename, line_index + 1)
            node["influence"] = influence
            add_node(node)
            return node_id

        def parse_direct_events(lines, line_index, raw_line, label, filename, day):
            events = []
            calls = []
            for marker in (WNFH_SCHEME_STATIC_FLAG, WNFH_SCHEME_STATIC_POINTS):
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
                if marker == WNFH_SCHEME_STATIC_FLAG:
                    event_id = parse_flag_call(lines, line_index, raw_line, open_column, label, filename, day)
                else:
                    event_id = parse_points_call(lines, line_index, open_column, label, filename, day)
                if event_id:
                    events.append(event_id)
            return events

        def parse_choice_call(lines, line_index, raw_line, label, filename, day):
            position = raw_line.find(WNFH_SCHEME_STATIC_CHOICE)
            if position < 0:
                return None, line_index
            open_column = position + len(u"call screen wnfh_choice")
            inner, end_index = collect_inner(lines, line_index, open_column)
            arguments = split_arguments(inner)
            if len(arguments) < 2:
                return None, end_index
            ok, meta = parse_literal(arguments[-1])
            if not ok or not isinstance(meta, (wnfh_scheme_builtin_list, wnfh_scheme_builtin_tuple)) or len(meta) < 2:
                return None, end_index

            options = []
            used_keys = {}
            for option_index, argument in enumerate(arguments[:-1]):
                ok, raw_option = parse_literal(argument)
                if not ok:
                    continue
                option = wnfh_scheme_choice_option(raw_option, option_index)
                key = option.get("key")
                if key in used_keys:
                    option["key"] = u"%s_%d" % (key, option_index)
                used_keys[option.get("key")] = True
                options.append(option)

            node_id = u"choice|%s|%s" % (label or filename.replace(u"\\", u"/").split(u"/")[-1], meta[0])
            node = node_common(node_id, u"choice", day, u"%s" % meta[1], label, filename, line_index + 1)
            node["choice_id"] = u"%s" % meta[0]
            node["options"] = options
            add_node(node)
            return {"kind": u"simple", "line": line_index + 1, "events": [node_id]}, end_index

        def parse_menu(lines, line_index, base_indent, label, filename, day, label_context=None):
            branches = []
            index = line_index + 1
            first = next_meaningful(lines, index)
            body_indent = None
            if first < len(lines) and line_indent(lines[first]) > base_indent:
                body_indent = line_indent(lines[first])
            if body_indent is None:
                return {"kind": u"menu", "branches": branches, "line": line_index + 1}, index
            index = first
            while index < len(lines):
                stripped = lines[index].strip()
                if not stripped or stripped.startswith(u"#"):
                    index += 1
                    continue
                indent = line_indent(lines[index])
                if indent < body_indent:
                    break
                if indent == body_indent and stripped.endswith(u":"):
                    nested_indent = child_indent(lines, index + 1, body_indent)
                    if nested_indent is None:
                        branches.append([])
                        index += 1
                    else:
                        branch_nodes, index = parse_block(lines, index + 1, nested_indent, label, filename, day)
                        branches.append(branch_nodes)
                    continue
                index += 1
            return {"kind": u"menu", "branches": branches, "line": line_index + 1}, index

        def parse_block(lines, start_index, base_indent, label_context, filename, file_day):
            items = []
            index = start_index
            while index < len(lines):
                raw_line = lines[index]
                stripped = raw_line.strip()
                if not stripped or stripped.startswith(u"#"):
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
                    label_day = wnfh_scheme_day_from_text(label_name, filename)
                    if label_day is not None:
                        add_day(label_day)
                    items.append({"kind": u"label", "name": label_name, "line": index + 1})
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
                        body = []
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
                    items.append({"kind": u"if", "branches": branches, "else": else_block, "line": index})
                    continue

                if re.match(r"^while\s+.*:\s*$", stripped):
                    nested_indent = child_indent(lines, index + 1, base_indent)
                    index += 1
                    if nested_indent is None:
                        body = []
                    else:
                        body, index = parse_block(lines, index, nested_indent, label_context, filename, file_day)
                    items.append({"kind": u"while", "body": body, "line": index})
                    continue

                if re.match(r"^menu(\s+.*)?:\s*$", stripped):
                    menu_node, index = parse_menu(lines, index, base_indent, label_context, filename, file_day)
                    items.append(menu_node)
                    continue

                if stripped.startswith(u"call screen wnfh_choice("):
                    choice_node, choice_end = parse_choice_call(lines, index, raw_line, label_context, filename, file_day)
                    if choice_node is not None:
                        items.append(choice_node)
                    index = choice_end + 1
                    continue

                if stripped.startswith(u"$") and (WNFH_SCHEME_STATIC_FLAG in stripped or WNFH_SCHEME_STATIC_POINTS in stripped):
                    events = parse_direct_events(lines, index, raw_line, label_context, filename, file_day)
                    if events:
                        items.append({"kind": u"simple", "line": index + 1, "events": events})
                    index += 1
                    continue

                if stripped.endswith(u":") and not stripped.startswith((u'"', u"'")):
                    nested_indent = child_indent(lines, index + 1, base_indent)
                    index += 1
                    if nested_indent is not None:
                        body, index = parse_block(lines, index, nested_indent, label_context, filename, file_day)
                        items.append({"kind": u"block", "body": body, "line": index})
                    continue

                kind = u"simple"
                flow = None
                target = None
                jump_match = re.match(r"^jump\s+([A-Za-z_][A-Za-z0-9_]*)\s*$", stripped)
                call_match = re.match(r"^call\s+(?!screen\b)([A-Za-z_][A-Za-z0-9_]*)\s*$", stripped)
                if jump_match:
                    flow = u"jump"
                    target = jump_match.group(1)
                elif call_match:
                    flow = u"call"
                    target = call_match.group(1)
                elif stripped == u"return":
                    flow = u"return"
                if flow is not None:
                    items.append({"kind": kind, "line": index + 1, "flow": flow, "target": target, "events": []})
                index += 1
            return items, index

        # Разбираем файлы и получаем плоский поток верхнего уровня с метками.
        for filename, text in sources:
            file_day = wnfh_scheme_day_from_text(u"", filename)
            if file_day is not None:
                add_day(file_day)
            lines = text.replace(u"\r\n", u"\n").replace(u"\r", u"\n").split(u"\n")
            if lines and lines[0].startswith(u"\ufeff"):
                lines[0] = lines[0].lstrip(u"\ufeff")
            top_block, _end = parse_block(lines, 0, 0, None, filename, file_day)
            file_blocks.append(top_block)
            for item_index, item in enumerate(top_block):
                if item.get("kind") == u"label":
                    label_locations[item.get("name")] = (top_block, item_index)

        for order, node_id in enumerate(event_sequence, start=1):
            catalog_nodes[node_id]["order"] = order

        # Каждому событию назначаем продолжение выполнения в плоском потоке.
        def annotate_block(block, outer_stack):
            for local_index, node in enumerate(block):
                kind = node.get("kind")
                if kind == u"simple":
                    events = node.get("events") or []
                    for event_index, event_id in enumerate(events):
                        event_node = catalog_nodes.get(event_id)
                        if event_node is None:
                            continue
                        if event_index < len(events) - 1:
                            event_node["_inline_next"] = events[event_index + 1]
                        elif event_node.get("type") != u"choice":
                            event_node["_after"] = (block, local_index + 1, tuple(outer_stack))
                elif kind == u"if":
                    branch_outer = (("branch", block, local_index + 1),) + tuple(outer_stack)
                    for branch in node.get("branches") or []:
                        annotate_block(branch, branch_outer)
                    if node.get("else") is not None:
                        annotate_block(node.get("else"), branch_outer)
                elif kind in (u"while", u"block", u"menu"):
                    branch_outer = (("branch", block, local_index + 1),) + tuple(outer_stack)
                    if kind == u"menu":
                        for branch in node.get("branches") or []:
                            annotate_block(branch, branch_outer)
                    else:
                        annotate_block(node.get("body") or [], branch_outer)

        for top_block in file_blocks:
            annotate_block(top_block, [])

        def trace_from(block, index, outer_stack):
            results = []
            result_seen = {}
            visited = {}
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
                    if kind == u"label":
                        index += 1
                        continue
                    if kind == u"simple":
                        events = node.get("events") or []
                        if events:
                            event_id = events[0]
                            if event_id not in result_seen:
                                result_seen[event_id] = True
                                results.append(event_id)
                            break
                        flow = node.get("flow")
                        if flow == u"jump":
                            location = label_locations.get(node.get("target"))
                            call_stack = tuple(frame for frame in stack if frame[0] == u"call")
                            if location is None:
                                break
                            block, index = location
                            stack = call_stack
                            continue
                        if flow == u"call":
                            location = label_locations.get(node.get("target"))
                            if location is None:
                                index += 1
                                continue
                            stack = (("call", block, index + 1),) + stack
                            block, index = location
                            continue
                        if flow == u"return":
                            returned = False
                            for stack_index, frame in enumerate(stack):
                                if frame[0] == u"call":
                                    block, index = frame[1], frame[2]
                                    stack = stack[stack_index + 1:]
                                    returned = True
                                    break
                            if not returned:
                                break
                            continue
                        index += 1
                        continue
                    if kind == u"if":
                        branch_stack = (("branch", block, index + 1),) + stack
                        for branch in node.get("branches") or []:
                            states.append((branch, 0, branch_stack))
                        if node.get("else") is None:
                            states.append((block, index + 1, stack))
                        else:
                            states.append((node.get("else"), 0, branch_stack))
                        break
                    if kind == u"menu":
                        branch_stack = (("branch", block, index + 1),) + stack
                        branches = node.get("branches") or []
                        for branch in branches:
                            states.append((branch, 0, branch_stack))
                        if not branches:
                            states.append((block, index + 1, stack))
                        break
                    if kind == u"while":
                        branch_stack = (("branch", block, index + 1),) + stack
                        states.append((node.get("body") or [], 0, branch_stack))
                        states.append((block, index + 1, stack))
                        break
                    if kind == u"block":
                        branch_stack = (("branch", block, index + 1),) + stack
                        states.append((node.get("body") or [], 0, branch_stack))
                        break
                    index += 1
            return results

        def add_edge(source_id, option_key, target_id):
            if not source_id or not target_id or source_id == target_id:
                return
            source_node = catalog_nodes.get(source_id)
            target_node = catalog_nodes.get(target_id)
            if source_node is None or target_node is None:
                return
            if source_node.get("day") != target_node.get("day"):
                return
            option_token = option_key if option_key is not None else u"-"
            edge_id = u"edge|%s|%s|%s" % (source_id, option_token, target_id)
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
            if node.get("type") == u"choice":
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
                    branch_found = False
                    for option_set in option_sets[1:]:
                        if option_set != first_set:
                            branch_found = True
                            break
                    node["branching"] = branch_found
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

        # ------------------------------------------------------------------
        # Один выход — одна следующая цель.
        #
        # Сценарий может ветвиться не только выбором, но и обычными if:
        # тогда после варианта выбора достижимо сразу несколько ключевых
        # событий. Для схемы это не развилка выбора, поэтому из каждого
        # выхода (вариант выбора или единственный выход флага/очков)
        # выбирается ровно одна следующая цель. Цели выбираются так, чтобы
        # как можно больше узлов осталось достижимо из исходных корней дня.
        # ------------------------------------------------------------------
        all_edges = dict(catalog_edges)
        ordered_all_edges = sorted(all_edges.values(), key=lambda item: item.get("order", 0))
        port_groups = {}
        port_group_order = []
        port_edges = {}
        for edge in ordered_all_edges:
            source = edge.get("from")
            source_node = catalog_nodes.get(source)
            if source_node is None:
                continue
            if source_node.get("type") == u"choice":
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

        nodes_by_day = {}
        for node_id in event_sequence:
            node = catalog_nodes.get(node_id)
            if node is None:
                continue
            nodes_by_day.setdefault(node.get("day"), []).append(node_id)
        groups_by_day = {}
        for group_key in port_group_order:
            source_node = catalog_nodes.get(group_key[0])
            if source_node is None:
                continue
            groups_by_day.setdefault(source_node.get("day"), []).append(group_key)

        original_incoming = {}
        for edge in all_edges.values():
            target = edge.get("to")
            original_incoming[target] = original_incoming.get(target, 0) + 1

        # Слои полного графа нужны ещё до выбора цели: возврат назад
        # (цикл) не должен становиться отдельной веткой варианта. Цели
        # выбираем только среди следующих слоёв — так каждая выбранная
        # связь действительно рисуется следующей стрелкой.
        day_layers = {}
        for day in nodes_by_day.keys():
            day_node_ids = nodes_by_day[day]
            adjacency = {}
            for node_id in day_node_ids:
                adjacency[node_id] = []
            for edge in all_edges.values():
                source = edge.get("from")
                target = edge.get("to")
                if source in adjacency and target in adjacency:
                    adjacency[source].append(target)
            try:
                day_layers[day] = wnfh_scheme_assign_layers(day_node_ids, adjacency)
            except Exception:
                day_layers[day] = {}

        chosen_targets = {}

        def popcount(mask):
            count = 0
            while mask:
                mask &= mask - 1
                count += 1
            return count

        for day in nodes_by_day.keys():
            day_nodes = nodes_by_day[day]
            day_groups = [group_key for group_key in groups_by_day.get(day, []) if port_groups.get(group_key)]
            node_index = {}
            for position, node_id in enumerate(day_nodes):
                node_index[node_id] = position
            candidates = {}
            source_positions = {}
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

            def evaluate_ports(selection):
                adjacency = [0] * len(day_nodes)
                for group_key in day_groups:
                    target = selection.get(group_key)
                    if target is None or target not in node_index:
                        continue
                    adjacency[source_positions[group_key]] |= 1 << node_index[target]
                seen = 0
                frontier = root_mask
                while frontier:
                    seen |= frontier
                    next_frontier = 0
                    bits = frontier
                    while bits:
                        lowest = bits & -bits
                        next_frontier |= adjacency[lowest.bit_length() - 1]
                        bits ^= lowest
                    frontier = next_frontier & ~seen
                return popcount(seen)

            start_selections = []
            if day_groups:
                start_selections.append(dict((key, candidates[key][0]) for key in day_groups if candidates[key]))
                start_selections.append(dict((key, candidates[key][-1]) for key in day_groups if candidates[key]))
                start_selections.append(dict(
                    (key, wnfh_scheme_builtin_min(candidates[key], key=lambda target: catalog_nodes.get(target, {}).get("order", 0)))
                    for key in day_groups
                    if candidates[key]
                ))
                start_selections.append(dict(
                    (key, wnfh_scheme_builtin_max(candidates[key], key=lambda target: catalog_nodes.get(target, {}).get("order", 0)))
                    for key in day_groups
                    if candidates[key]
                ))
                rng = wnfh_scheme_random.Random(12345 + (int(day) if day is not None else 0))
                for random_index in range(4):
                    start_selections.append(dict(
                        (key, rng.choice(candidates[key]))
                        for key in day_groups
                        if candidates[key]
                    ))

            multi_groups = [key for key in day_groups if len(candidates.get(key, [])) > 1]
            best_reach = -1
            best_selection = {}
            for start_selection in start_selections:
                selection = dict(start_selection)
                score = evaluate_ports(selection)
                improved = True
                while improved:
                    improved = False
                    order = list(multi_groups)
                    rng.shuffle(order)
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

        selected_edges = {}
        for group_key in port_group_order:
            target = chosen_targets.get(group_key)
            if target is None:
                continue
            edge = port_edges[group_key].get(target)
            if edge is not None:
                selected_edges[edge.get("id")] = edge
        catalog_edges = selected_edges

        # Пересчитываем «локальный/ветвящийся» уже по выбранным целям:
        # выбор — развилка только тогда, когда его варианты ведут в разные
        # следующие узлы.
        outgoing_by_source = {}
        for edge in catalog_edges.values():
            outgoing_by_source.setdefault(edge.get("from"), []).append(edge)
        for node_id, node in catalog_nodes.items():
            if node.get("type") != u"choice":
                continue
            option_keys = [option.get("key") for option in (node.get("options") or [])]
            target_by_option = {}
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
