# -*- coding: utf-8 -*-
"""Автотесты Штаба мода. Запуск из папки Штаб:

    py -3 -m unittest discover -s tests -v
"""

from __future__ import annotations

import http.client
import json
import re
import sys
import tempfile
import threading
import time
import unittest
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer
from pathlib import Path


TOOL_DIR = Path(__file__).resolve().parent.parent
WORKSPACE = TOOL_DIR.parent.parent
MOD_DIR = WORKSPACE / "Мы не отсюда" / "wnfh"
SCHEM_DIR = TOOL_DIR.parent / "СхемМастер"
PROJECT_PATH = SCHEM_DIR / "wnfh_scheme.project.json"
if str(TOOL_DIR) not in sys.path:
    sys.path.insert(0, str(TOOL_DIR))

import app as hub  # noqa: E402


REQUIRED_FUNCTION_IDS = {
    "wnfh_mute",
    "wnfh_set_volume",
    "wnfh_set_volume_all_channel",
    "wnfh_play_random",
    "wnfh_set_name",
    "wnfh_set_char_color",
    "wnfh_set_time",
    "wnfh_set_mode",
    "nvl_clear",
    "wnfh_set_slot_data",
    "wnfh_time_skip",
    "wnfh_Data.get_achievement",
    "wnfh_Data.achievements_clear",
    "wnfh_Data.FlagSet",
    "wnfh_Data.FlagGet",
    "wnfh_Data.getChoice_result_number",
    "wnfh_Data.getChoice_result_text",
    "wnfh_Data.getChoice_text",
    "wnfh_Data.getChoice_points_sum",
    "wnfh_Data.AddLove_points",
    "wnfh_logbook_unlock_character",
    "wnfh_logbook_unlock_fact",
    "wnfh_logbook_unlock_gallery",
    "wnfh_logbook_unlock_cg",
    "wnfh_logbook_unlock_art",
    "wnfh_logbook_unlock_background",
    "wnfh_logbook_reset_gallery",
}

REQUIRED_ARTICLE_IDS = {
    "start",
    "rules",
    "changes",
    "troubleshooting",
    "characters-tags",
    "choices-guide",
    "logbook-guide",
}

ALLOWED_CONTROLS = {
    "string",
    "text_opt",
    "number",
    "float",
    "int",
    "enum_string",
    "enum_raw",
    "transition",
    "spd_number",
    "flag_value",
    "list_expr",
    "dict_points",
}


class KnowledgeTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.knowledge = hub.load_knowledge()
        cls.entries = cls.knowledge["entries"]
        cls.functions = [entry for entry in cls.entries if entry.get("type") == "function"]
        cls.articles = [entry for entry in cls.entries if entry.get("type") == "article"]
        cls.by_id = {entry["id"]: entry for entry in cls.entries}

    def test_document_is_not_empty_and_dates_are_valid(self):
        self.assertRegex(self.knowledge["verified_at"], r"^\d{4}-\d{2}-\d{2}$")
        self.assertGreaterEqual(len(self.functions), 27)
        self.assertGreaterEqual(len(self.articles), 7)
        self.assertGreaterEqual(len(self.knowledge["categories"]), 9)

    def test_required_materials_are_present(self):
        function_ids = {entry["id"] for entry in self.functions}
        article_ids = {entry["id"] for entry in self.articles}
        self.assertTrue(REQUIRED_FUNCTION_IDS.issubset(function_ids), REQUIRED_FUNCTION_IDS - function_ids)
        self.assertTrue(REQUIRED_ARTICLE_IDS.issubset(article_ids), REQUIRED_ARTICLE_IDS - article_ids)

    def test_ids_are_unique_and_categories_are_known(self):
        ids = [entry["id"] for entry in self.entries]
        self.assertEqual(len(ids), len(set(ids)), "id материалов должны быть уникальны")
        category_ids = {category["id"] for category in self.knowledge["categories"]}
        for entry in self.entries:
            self.assertIn(entry["category"], category_ids, entry["id"])
            self.assertTrue(entry.get("title"))
            self.assertTrue(entry.get("summary"))

    def test_function_entries_are_well_formed(self):
        for entry in self.functions:
            with self.subTest(entry=entry["id"]):
                for field in ("qualified", "kind", "call_name", "signature", "format", "description", "returns", "examples", "notes", "source"):
                    self.assertIn(field, entry)
                self.assertIn(entry["kind"], ("python", "screen", "renpy"))
                self.assertIn(entry["format"], ("statement", "expression", "screen"))
                self.assertTrue(entry["examples"], "нужен хотя бы один пример")
                self.assertTrue(entry["notes"], "нужно хотя бы одно примечание")
                self.assertIn("path", entry["source"])
                for param in entry.get("params", []):
                    self.assertTrue(param.get("name"))
                    self.assertIn(param.get("control"), ALLOWED_CONTROLS, param.get("name"))
                    self.assertIn("required", param)
                    self.assertTrue(param.get("description"))
                    if param["required"]:
                        self.assertIsNotNone(param.get("sample"), "у обязательного параметра нужен sample для конструктора")
                    if param.get("control") in ("number", "float", "int"):
                        if param.get("default") is not None:
                            self.assertIsInstance(param["default"], (int, float))

    def test_article_entries_are_well_formed(self):
        for entry in self.articles:
            with self.subTest(entry=entry["id"]):
                self.assertIn("blocks", entry)
                self.assertTrue(entry["blocks"])
                for block in entry["blocks"]:
                    self.assertIn(block.get("kind"), ("p", "h", "list", "code", "callout", "table"))

    def test_documented_functions_match_source_lines(self):
        for entry in self.functions:
            if entry["kind"] == "renpy":
                self.assertEqual(entry["source"]["path"], "Ren'Py API")
                continue
            with self.subTest(entry=entry["id"]):
                source = entry["source"]
                target = WORKSPACE / source["path"]
                self.assertTrue(target.is_file(), "нет исходника %s" % target)
                lines = target.read_text(encoding="utf-8").splitlines()
                line = lines[int(source["line"]) - 1]
                method = entry["call_name"].split(".")[-1]
                if entry["kind"] == "screen":
                    self.assertIn("screen %s(" % method, line)
                else:
                    self.assertIn("def %s(" % method, line)
                for param in entry.get("params", []):
                    self.assertRegex(line, r"\b%s\b" % re.escape(param["name"]), "в сигнатуре нет параметра %s" % param["name"])

    def test_catalog_reads_current_sources(self):
        catalog = hub.build_catalog(MOD_DIR, PROJECT_PATH)
        self.assertEqual(catalog["achievement_keys"], list(hub.ACHIEVEMENT_KEYS_FALLBACK))
        self.assertEqual(catalog["time_values"], list(hub.TIME_VALUES))
        self.assertEqual(catalog["channels"], list(hub.CHANNELS))
        self.assertEqual(len(catalog["relationship_tags"]), 10)
        self.assertEqual(catalog["relationship_tags"][0], "kat")
        self.assertIn("d8_choice_n10", catalog["choice_ids"])
        self.assertTrue(any(character["tag"] == "kat" and character["name"] == "Катя" for character in catalog["characters"]))

    def test_knowledge_mentions_current_source_facts(self):
        flagset = self.by_id["wnfh_Data.FlagSet"]
        self.assertTrue(any("строк" in note.lower() for note in flagset["notes"]))
        self.assertTrue(any('"miku"' in example["code"] for example in flagset["examples"]))
        slot = self.by_id["wnfh_set_slot_data"]
        self.assertTrue(any("0–5" in note or "0-5" in note for note in slot["notes"]))
        choices = self.by_id["wnfh_Data.getChoice_result_number"]
        self.assertTrue(any("с 1" in note for note in choices["notes"]))
        lps = self.by_id["wnfh_Data.getChoice_points_sum"]
        self.assertIn("rollback", lps["description"])


class AuditTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.knowledge = hub.load_knowledge()

    def test_project_summary_and_schemaster_status(self):
        summary = hub.project_summary(PROJECT_PATH)
        self.assertGreater(summary["nodes"], 50)
        self.assertGreater(summary["edges"], 50)
        self.assertEqual(summary["days_count"], 7)
        self.assertIn("d8_choice_n10", summary["choice_ids"])
        schemaster = hub.load_schemaster_module()
        store = schemaster.Store(MOD_DIR, PROJECT_PATH)
        status = hub.compact_schemaster_status(store, PROJECT_PATH)
        self.assertTrue(status["project_exists"])
        self.assertIn("baked_matches_project", status)

    def test_real_audit_returns_expected_shape(self):
        catalog = hub.build_catalog(MOD_DIR, PROJECT_PATH)
        audit = hub.audit_mod(MOD_DIR, self.knowledge, catalog)
        self.assertGreater(audit["scanned_files"], 50)
        self.assertGreater(audit["scanned_lines"], 1000)
        self.assertIn("total", audit["summary"])
        self.assertIn("by_severity", audit["summary"])
        self.assertTrue(audit["disclaimer"])
        codes = {issue["code"] for issue in audit["issues"]}
        self.assertIn("invalid_time", codes)
        self.assertIn("flagset_comparison", codes)
        for issue in audit["issues"]:
            self.assertIn(issue["severity"], ("error", "warning", "info"))
            self.assertTrue(issue["file"].startswith("days/"))
            self.assertGreater(issue["line"], 0)
        self.assertIn("wnfh_Data.FlagSet", audit["usage"])

    def test_synthetic_audit_catches_all_rule_families(self):
        snippet = "\n".join(
            [
                "label demo:",
                "    wnfh_mute()",
                "    wnfh_set_time(\"prolog\")",
                "    $ wnfh_set_time(\"\")",
                "    $ wnfh_set_time(\"sunset\")",
                "    $ wnfh_set_mode(\"nvl\")",
                "    $ wnfh_set_mode(nvl)",
                "    $ wnfh_Data.get_achievement(\"nope\")",
                "    $ wnfh_Data.get_achievement(\"seledka\")",
                "    $ wnfh_get_achievement(\"seledka\")",
                "    $ wnfh_play_random(\"sound.ogg\")",
                "    $ wnfh_Data.AddLove_points(\"kat\")",
                "    $ wnfh_Data.AddLove_points({\"kat\": 1})",
                "    $ wnfh_Data.getChoice_result_points(\"a\", \"b\")",
                "    $ wnfh_Data.getChoice_result_number(\"missing\")",
                "    $ wnfh_Data.getChoice_result_number(\"d8_choice_n10\")",
                "    $ wnfh_Data.FlagSet(\"x\") == True",
                "    $ wnfh_set_volume(\"nope\", 0.5)",
                "    $ wnfh_set_volume(\"sound\", 1.5)",
                "    $ wnfh_set_volume(\"sound\", 0.5)",
                "    $ call screen wnfh_time_skip(\"ok\")",
                "    call screen wnfh_time_skip(\"ok\")",
                "    $ wnfh_time_skip(\"bad\")",
                "    # $ wnfh_set_time(\"bad\")",
                "    python:",
                "        wnfh_set_time(\"sunset\")",
            ]
        ) + "\n"
        with tempfile.TemporaryDirectory(prefix="wnfh-hub-test-") as temp:
            mod_dir = Path(temp)
            days = mod_dir / "scripts" / "days" / "day_1"
            days.mkdir(parents=True)
            (days / "demo.rpy").write_text(snippet, encoding="utf-8")
            audit = hub.audit_mod(
                mod_dir,
                self.knowledge,
                {"achievement_keys": ["seledka"], "choice_ids": ["d8_choice_n10"]},
            )
        codes = {issue["code"] for issue in audit["issues"]}
        expected = {
            "missing_dollar",
            "invalid_time",
            "mode_as_string",
            "unknown_achievement",
            "legacy_achievement_call",
            "random_without_list",
            "love_points_not_dict",
            "legacy_points_method",
            "unknown_choice_id",
            "flagset_comparison",
            "unknown_channel",
            "volume_out_of_range",
            "screen_with_dollar",
            "screen_as_function",
        }
        self.assertEqual(codes, expected)
        self.assertEqual(audit["summary"]["by_severity"]["error"], 13)
        self.assertEqual(audit["summary"]["by_severity"]["warning"], 3)
        invalid_lines = sorted(issue["line"] for issue in audit["issues"] if issue["code"] == "invalid_time")
        self.assertEqual(invalid_lines, [3, 4])
        issue_lines = {issue["line"] for issue in audit["issues"]}
        self.assertNotIn(24, issue_lines)  # комментарий
        self.assertNotIn(26, issue_lines)  # строка внутри python-блока: $ не нужен
        self.assertNotIn(25, issue_lines)  # сам заголовок python:

    def test_write_endpoints_are_not_exposed(self):
        schemaster = hub.load_schemaster_module()
        store = schemaster.Store(MOD_DIR, PROJECT_PATH)
        server = ThreadingHTTPServer(("127.0.0.1", 0), hub.make_hub_handler(store, MOD_DIR, PROJECT_PATH))
        server.daemon_threads = True
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        port = server.server_address[1]
        try:
            request = urllib.request.Request("http://127.0.0.1:%d/api/hub/audit" % port, data=b"{}", method="POST")
            with self.assertRaises(urllib.error.HTTPError) as context:
                urllib.request.urlopen(request, timeout=20)
            self.assertEqual(context.exception.code, 405)
        finally:
            server.shutdown()
            server.server_close()
            thread.join(timeout=2)


class HttpIntegrationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        schemaster = hub.load_schemaster_module()
        cls.store = schemaster.Store(MOD_DIR, PROJECT_PATH)
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), hub.make_hub_handler(cls.store, MOD_DIR, PROJECT_PATH))
        cls.server.daemon_threads = True
        cls.port = cls.server.server_address[1]
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
        time.sleep(0.05)

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join(timeout=2)

    def get(self, path):
        return urllib.request.urlopen("http://127.0.0.1:%d%s" % (self.port, path), timeout=30)

    def test_hub_ui_and_assets_are_served(self):
        with self.get("/") as response:
            html = response.read().decode("utf-8")
            self.assertEqual(response.status, 200)
            self.assertIn("Штаб мода", html)
            self.assertIn("/assets/app.js", html)
        for path, content_type in (
            ("/assets/app.js", "application/javascript"),
            ("/assets/app.css", "text/css"),
            ("/assets/core.js", "application/javascript"),
            ("/assets/favicon.svg", "image/svg+xml"),
        ):
            with self.subTest(path=path), self.get(path) as response:
                body = response.read()
                self.assertEqual(response.status, 200)
                self.assertIn(content_type, response.headers.get("Content-Type", ""))
                self.assertGreater(len(body), 300)

    def test_bootstrap_contains_current_docs_and_stats(self):
        with self.get("/api/hub/bootstrap") as response:
            payload = json.loads(response.read().decode("utf-8"))
        self.assertGreaterEqual(payload["stats"]["functions"], 27)
        self.assertGreaterEqual(payload["stats"]["articles"], 7)
        self.assertEqual(payload["stats"]["scheme_days"], 7)
        self.assertIn("d8_choice_n10", payload["catalog"]["choice_ids"])
        self.assertIn("seledka", payload["catalog"]["achievement_keys"])
        self.assertEqual(payload["knowledge"]["verified_at"], "2026-12-28")
        self.assertEqual(payload["knowledge"]["entries"][0]["id"], "start")

    def test_audit_endpoint_returns_json(self):
        with self.get("/api/hub/audit") as response:
            audit = json.loads(response.read().decode("utf-8"))
        self.assertGreater(audit["summary"]["total"], 0)
        self.assertIn("usage", audit)
        self.assertIn("issues", audit)
        self.assertEqual(audit["scope"], "scripts/days/**/*.rpy (кроме комментариев и docstring-ов)")

    def test_schemaster_is_mounted_in_the_same_server(self):
        with self.get("/tools/schemes/") as response:
            html = response.read().decode("utf-8")
            self.assertEqual(response.status, 200)
            self.assertIn("СхемМастер", html)
            self.assertIn("/app.js", html)
        with self.get("/app.css") as response:
            self.assertIn("text/css", response.headers.get("Content-Type", ""))
            response.read()
        with self.get("/api/status") as response:
            status = json.loads(response.read().decode("utf-8"))
        self.assertIn("status", status)
        self.assertIn("source_stale", status["status"])
        self.assertTrue(status["status"]["project_exists"])

    def test_path_traversal_is_rejected(self):
        connection = http.client.HTTPConnection("127.0.0.1", self.port, timeout=20)
        connection.request("GET", "/assets/../app.py")
        response = connection.getresponse()
        response.read()
        connection.close()
        self.assertEqual(response.status, 404)


class SchemasterBridgeTests(unittest.TestCase):
    """Проверяет, что POST-запросы СхемМастера проходят через общий сервер.

    Работает с временным файлом проекта и не трогает рабочий проект команды.
    """

    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory(prefix="wnfh-hub-schemes-")
        cls.project_path = Path(cls.temp.name) / "project.json"
        schemaster = hub.load_schemaster_module()
        cls.store = schemaster.Store(MOD_DIR, cls.project_path)
        cls.server = ThreadingHTTPServer(
            ("127.0.0.1", 0),
            hub.make_hub_handler(cls.store, MOD_DIR, cls.project_path),
        )
        cls.server.daemon_threads = True
        cls.port = cls.server.server_address[1]
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
        time.sleep(0.05)
        cls.base = "http://127.0.0.1:%d" % cls.port

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.thread.join(timeout=2)
        cls.temp.cleanup()

    def test_get_schema_and_post_save_via_hub(self):
        with urllib.request.urlopen(self.base + "/api/schema", timeout=60) as response:
            payload = json.loads(response.read().decode("utf-8"))
        schema = payload["schema"]
        self.assertEqual(schema.get("format"), "wnfh-scheme")
        self.assertTrue(self.project_path.exists())
        self.assertTrue((self.project_path.parent == Path(self.temp.name)))
        request = urllib.request.Request(
            self.base + "/api/save",
            data=json.dumps({"schema": schema}, ensure_ascii=False).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(request, timeout=60) as response:
            saved_payload = json.loads(response.read().decode("utf-8"))
        self.assertIn("schema", saved_payload)
        self.assertIn("Проект сохранён", saved_payload.get("message", ""))
        self.assertTrue(self.project_path.is_file())
        self.assertEqual(json.loads(self.project_path.read_text(encoding="utf-8")).get("format"), "wnfh-scheme")


if __name__ == "__main__":
    unittest.main()
