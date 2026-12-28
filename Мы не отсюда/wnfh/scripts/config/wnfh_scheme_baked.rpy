init -996 python:
    # ------------------------------------------------------------------
    # Запечённая схема из «СхемМастера» (Не должно попасть в релиз).
    #
    # Игра читает готовый JSON: узлы, стрелки, координаты и линии.
    # Если файла нет, он повреждён, версия не совпала или сценарий .rpy
    # изменился после запекания — молча возвращаемся к старому разбору
    # сценария во время выполнения. Так обновление сюжета не ломает схему.
    # ------------------------------------------------------------------
    import hashlib as wnfh_scheme_baked_hashlib
    import json as wnfh_scheme_baked_json

    WNFH_SCHEME_BAKED_PATH = "wnfh/scripts/data/wnfh_scheme.json"
    WNFH_SCHEME_BAKED_FORMAT = "wnfh-scheme"
    WNFH_SCHEME_BAKED_VERSION = 1
    wnfh_scheme_baked_loaded = False
    wnfh_scheme_baked_catalog = None
    wnfh_scheme_baked_status = u"not_loaded"
    wnfh_scheme_baked_error = u""
    wnfh_scheme_baked_fingerprint = u""
    wnfh_scheme_baked_file_fingerprint = u""
    wnfh_scheme_baked_used_path = u""


    def wnfh_scheme_baked_raw_bytes(value):
        if isinstance(value, unicode):
            return value.encode("utf-8")
        return value


    def wnfh_scheme_baked_source_key(normalized):
        marked = u"/" + (normalized or u"").replace(u"\\", u"/")
        position = marked.find(u"/days/")
        if position < 0:
            return None
        return u"days/" + marked[position + len(u"/days/"):]


    def wnfh_scheme_baked_normalize_text(raw):
        if isinstance(raw, unicode):
            text = raw
        else:
            try:
                text = raw.decode("utf-8")
            except Exception:
                text = raw.decode("utf-8", "replace")
        if text.startswith(u"\ufeff"):
            text = text.lstrip(u"\ufeff")
        text = text.replace(u"\r\n", u"\n").replace(u"\r", u"\n")
        return text.encode("utf-8")


    def wnfh_scheme_baked_current_fingerprint(normalized_text=False):
        # Повторяет отпечаток СхемМастера: содержимое всех .rpy под days/
        # (кроме test/ и файлов на _), затем список ключей персонажей.
        entries_by_key = {}
        try:
            names = renpy.list_files()
        except Exception:
            names = []
        try:
            opener = getattr(renpy, "notl_file", None) or renpy.file
        except Exception:
            opener = renpy.file
        for name in names:
            if name is None:
                continue
            normalized = (u"%s" % name).replace(u"\\", u"/")
            marked = u"/" + normalized
            if not normalized.endswith(u".rpy"):
                continue
            if u"/days/" not in marked:
                continue
            if u"/test/" in marked:
                continue
            if normalized.split(u"/")[-1].startswith(u"_"):
                continue
            key = wnfh_scheme_baked_source_key(normalized)
            if key is None:
                continue
            if key in entries_by_key:
                continue
            try:
                handle = opener(normalized)
                raw = handle.read()
                handle.close()
            except Exception:
                continue
            raw = wnfh_scheme_baked_raw_bytes(raw)
            if normalized_text:
                raw = wnfh_scheme_baked_normalize_text(raw)
            entries_by_key[key] = raw
        entries = sorted(entries_by_key.items(), key=lambda item: item[0])

        hasher = wnfh_scheme_baked_hashlib.sha256()
        for key, raw in entries:
            hasher.update(key.encode("utf-8"))
            hasher.update(b"\0")
            hasher.update(raw)
            hasher.update(b"\0")
        hasher.update(b"characters\0")
        try:
            character_keys = sorted([u"%s" % key for key in wnfh_characters.keys()])
        except Exception:
            character_keys = []
        hasher.update(u",".join(character_keys).encode("utf-8"))
        return hasher.hexdigest()


    def wnfh_scheme_baked_open_file():
        # В разных сборках/лаунчерах префикс поиска может отличаться,
        # поэтому сначала пробуем штатный путь, затем ищем файл по
        # списку ресурсов Ren'Py. Это не влияет на проверку отпечатка.
        candidates = [
            WNFH_SCHEME_BAKED_PATH,
            "scripts/data/wnfh_scheme.json",
            "wnfh/data/wnfh_scheme.json",
            "data/wnfh_scheme.json",
        ]
        try:
            for name in renpy.list_files():
                if name is None:
                    continue
                normalized = (u"%s" % name).replace(u"\\", u"/")
                if normalized.endswith(u"scripts/data/wnfh_scheme.json"):
                    if normalized not in candidates:
                        candidates.append(normalized)
        except Exception:
            pass
        for candidate in candidates:
            try:
                handle = renpy.file(candidate)
                return candidate, handle
            except Exception:
                continue
        return None, None


    def wnfh_scheme_baked_preload():
        global wnfh_scheme_baked_loaded
        global wnfh_scheme_baked_catalog
        global wnfh_scheme_baked_status
        global wnfh_scheme_baked_error
        global wnfh_scheme_baked_fingerprint
        global wnfh_scheme_baked_file_fingerprint
        global wnfh_scheme_baked_used_path

        wnfh_scheme_baked_loaded = True
        wnfh_scheme_baked_catalog = None
        wnfh_scheme_baked_error = u""
        wnfh_scheme_baked_status = u"loading"
        wnfh_scheme_baked_used_path = u""
        try:
            used_path, handle = wnfh_scheme_baked_open_file()
            if handle is None:
                raise IOError(u"файл wnfh_scheme.json не найден")
            wnfh_scheme_baked_used_path = used_path
            raw = handle.read()
            handle.close()
            if not isinstance(raw, unicode):
                try:
                    raw = raw.decode("utf-8")
                except Exception:
                    raw = raw.decode("utf-8", "replace")
            document = wnfh_scheme_baked_json.loads(raw)
        except Exception as error:
            wnfh_scheme_baked_status = u"missing"
            wnfh_scheme_baked_error = u"%s" % error
            return

        try:
            if not isinstance(document, wnfh_scheme_builtin_dict):
                raise ValueError(u"корень JSON не объект")
            if document.get("format") != WNFH_SCHEME_BAKED_FORMAT:
                raise ValueError(u"неизвестный формат схемы")
            if int(document.get("schema_version", 0)) != WNFH_SCHEME_BAKED_VERSION:
                raise ValueError(u"неподдерживаемая версия формата")
            if int(document.get("game_version", 0)) != WNFH_SCHEME_VERSION:
                raise ValueError(u"схема собрана для другой версии игры")
            nodes = document.get("nodes")
            edges = document.get("edges")
            layouts = document.get("layouts")
            if not isinstance(nodes, wnfh_scheme_builtin_dict) or not isinstance(edges, wnfh_scheme_builtin_dict) or not isinstance(layouts, wnfh_scheme_builtin_dict):
                raise ValueError(u"в схеме нет обязательных разделов")
            source = document.get("source") or {}
            if not isinstance(source, wnfh_scheme_builtin_dict):
                raise ValueError(u"повреждён раздел source")
            file_fingerprint = u"%s" % (source.get("fingerprint") or u"")
            wnfh_scheme_baked_file_fingerprint = file_fingerprint
            current_fingerprint = wnfh_scheme_baked_current_fingerprint(False)
            wnfh_scheme_baked_fingerprint = current_fingerprint
            matched = bool(file_fingerprint and file_fingerprint == current_fingerprint)
            if not matched:
                # Запасной отпечаток по тексту с нормализованными переводами
                # строк: на случай другой сборки Ren'Py/кодировки перевода.
                stored_text = u"%s" % (source.get("fingerprint_text") or u"")
                if stored_text:
                    try:
                        matched = stored_text == wnfh_scheme_baked_current_fingerprint(True)
                    except Exception:
                        matched = False
            if not file_fingerprint or not matched:
                wnfh_scheme_baked_status = u"stale"
                wnfh_scheme_baked_error = u"сценарий изменился после запекания"
                return
            wnfh_scheme_baked_catalog = {
                "days": document.get("days") or {},
                "nodes": nodes,
                "edges": edges,
                "all_edges": document.get("all_edges") or {},
                "layouts": layouts,
                "baked": True,
                "authoritative_edges": True,
                "ignore_orphan_nodes": True,
            }
            wnfh_scheme_baked_status = u"ok"
        except Exception as error:
            wnfh_scheme_baked_status = u"error"
            wnfh_scheme_baked_error = u"%s" % error


    def wnfh_scheme_baked_get_catalog():
        if not wnfh_scheme_baked_loaded:
            wnfh_scheme_baked_preload()
        if wnfh_scheme_baked_status == u"ok":
            return wnfh_scheme_baked_catalog
        return None


    def wnfh_scheme_baked_info():
        return {
            "status": wnfh_scheme_baked_status,
            "error": wnfh_scheme_baked_error,
            "fingerprint": wnfh_scheme_baked_file_fingerprint,
            "current_fingerprint": wnfh_scheme_baked_fingerprint,
            "path": wnfh_scheme_baked_used_path,
        }

init 5 python:
    # Все init-блоки мода уже выполнены: wnfh_characters и функции разбора
    # доступны. Чтение JSON здесь, при запуске игры, а не при открытии экрана.
    try:
        wnfh_scheme_baked_preload()
    except Exception:
        pass
