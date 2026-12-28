# -*- coding: utf-8 -*-
"""Автотесты ядра СхемМастера. Запуск: py -3 -m unittest discover -s tests"""

from __future__ import annotations

import shutil
import sys
import tempfile
import unittest
from pathlib import Path

TOOL_DIR = Path(__file__).resolve().parent.parent
WORKSPACE = TOOL_DIR.parent.parent
MOD_DIR = WORKSPACE / "Мы не отсюда" / "wnfh"
if str(TOOL_DIR) not in sys.path:
    sys.path.insert(0, str(TOOL_DIR))

from core import generator, layout, schema  # noqa: E402


class RealProjectTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.raw = generator.generate_raw(MOD_DIR)
        cls.document = schema.compose_schema(cls.raw)

    def test_real_project_generates_nodes_and_edges(self):
        self.assertGreater(len(self.document["nodes"]), 50)
        self.assertGreater(len(self.document["edges"]), 50)
        self.assertIn(8, [int(day) for day in self.document["days"].keys()])
        self.assertIn("flag|d8_begunok_canon|d8_begunok|true|", self.document["nodes"])

    def test_real_project_has_valid_layouts(self):
        self.assertEqual(self.document["validation"], [])
        for day_key, day_layout in self.document["layouts"].items():
            day_nodes = [node for node in self.document["nodes"].values() if str(node["day"]) == str(day_key)]
            if not day_nodes:
                continue
            for node in day_nodes:
                self.assertIn(node["id"], day_layout["nodes"])
            day_edges = [edge for edge in self.document["edges"].values() if str(edge["day"]) == str(day_key)]
            route_keys = set()
            for route in day_layout["routes"]:
                route_keys.add(schema.geometry_key(route, bool(route["grouped"])))
            for edge in day_edges:
                source = self.document["nodes"][edge["from"]]
                if source.get("hidden") or self.document["nodes"][edge["to"]].get("hidden"):
                    continue
                grouped = source.get("type") == "choice" and not source.get("branching", True)
                self.assertIn(schema.geometry_key(edge, grouped), route_keys, "нет линии для %s" % edge["id"])

    def test_runtime_sizes_are_canonical(self):
        for node in self.document["nodes"].values():
            geometry = layout.node_geometry(node)
            if node["type"] == "choice":
                self.assertEqual(geometry["rows_start"], 88)
                self.assertEqual(geometry["row_h"], 38)
                self.assertEqual(geometry["h"], 88 + max(1, len(node.get("options") or [])) * 38 + 8)
            elif node["type"] == "flag":
                self.assertEqual(geometry["h"], 96)
            elif node["type"] == "points":
                self.assertGreaterEqual(geometry["h"], 88)
            else:
                self.assertEqual(geometry["h"], 92)

    def test_fingerprint_deterministic(self):
        first = schema.current_fingerprint(MOD_DIR)
        second = schema.current_fingerprint(MOD_DIR)
        self.assertEqual(first, second)
        self.assertEqual(first, self.document["source"]["fingerprint"])

    def test_bake_document_strips_editor_state(self):
        baked = schema.bake_document(self.document, MOD_DIR, check_sources=True)
        self.assertNotIn("overrides", baked)
        self.assertNotIn("report", baked)
        self.assertEqual(baked["format"], schema.FORMAT)
        self.assertEqual(baked["schema_version"], schema.SCHEMA_VERSION)
        self.assertIn("layouts", baked)


class SyntheticProjectTests(unittest.TestCase):
    def setUp(self):
        self.temp_dir = Path(tempfile.mkdtemp(prefix="schemmaster-tests-"))
        self.mod_dir = self.temp_dir / "wnfh"
        self.config_dir = self.mod_dir / "scripts" / "config"
        self.day_dir = self.mod_dir / "scripts" / "days" / "day_8"
        self.config_dir.mkdir(parents=True)
        self.day_dir.mkdir(parents=True)
        (self.config_dir / "wnfh_characters.rpy").write_text(
            'init -3 python:\n    wnfh_characters = {\n'
            '        "kat": [u"Катя", "#FF97BB"],\n'
            '        "un": [u"Лена", "#B956FF"],\n'
            '    }\n',
            encoding="utf-8",
        )
        self.story_path = self.day_dir / "wnfh_day_8_test.rpy"
        self.story_path.write_text(
            "label d8_test:\n"
            "    $ wnfh_Data.FlagSet(\"f1\", True)\n"
            "    $ wnfh_Data.FlagSet(\"f1b\", True)\n"
            "    call screen wnfh_choice(\n"
            "        [\"a\", \"Выбрать А\", \"Описание\", \"jump d8_a\", {\"kat\": 2, \"flagx\": True}, {\"f2\": True}],\n"
            "        [\"b\", \"Выбрать Б\", \"Описание\", \"jump d8_b\", {\"un\": 1}],\n"
            "        [\"ch1\", \"Заголовок выбора\"])\n"
            "\n"
            "label d8_a:\n"
            "    $ wnfh_Data.AddLove_points({\"kat\": 3})\n"
            "    jump d8_end\n"
            "\n"
            "label d8_b:\n"
            "    $ wnfh_Data.FlagSet(\"f3\", \"yes\")\n"
            "    return\n"
            "\n"
            "label d8_end:\n"
            "    return\n",
            encoding="utf-8",
        )

    def tearDown(self):
        shutil.rmtree(self.temp_dir, ignore_errors=True)

    def test_generation(self):
        document = schema.generate_schema(self.mod_dir)
        nodes = document["nodes"]
        edges = document["edges"]
        self.assertEqual(document["validation"], [])
        self.assertTrue(any(node["type"] == "choice" for node in nodes.values()))
        self.assertTrue(any(node["type"] == "flag" for node in nodes.values()))
        self.assertTrue(any(node["type"] == "points" for node in nodes.values()))
        choice = next(node for node in nodes.values() if node["type"] == "choice")
        self.assertEqual(choice["title"], "Заголовок выбора")
        self.assertEqual([option["key"] for option in choice["options"]], ["d8_a", "d8_b"])
        self.assertTrue(choice["branching"])
        self.assertTrue(any(edge["option"] == "d8_a" for edge in edges.values()))
        self.assertTrue(any(edge["option"] == "d8_b" for edge in edges.values()))

    def test_set_grouping_and_source_update_preserve_manual_edits(self):
        document = schema.generate_schema(self.mod_dir)
        nodes = document["nodes"]
        edges = document["edges"]
        all_edges = document["all_edges"]

        # Кандидат для удаления: авто-стрелка, оба конца которой останутся в сценарии.
        removable = None
        for edge in edges.values():
            if not edge.get("manual") and edge.get("from") in nodes and edge.get("to") in nodes:
                removable = edge
                break
        self.assertIsNotNone(removable)
        removable_from = removable["from"]
        removable_to = removable["to"]
        manual_source, target_id = [
            node_id for node_id in nodes.keys()
            if node_id not in (removable_from, removable_to)
        ][:2]
        hidden_node = next(
            node_id for node_id in nodes.keys()
            if node_id not in (removable_from, removable_to, manual_source, target_id)
        )

        overrides = document["overrides"]
        overrides["positions"][manual_source] = {"x": 999, "y": 321}
        overrides["hidden_nodes"].append(hidden_node)
        overrides["titles"][removable_from] = "Ручной заголовок"
        overrides["deleted_edges"].append(removable["id"])
        manual_id = schema.canonical_edge_id(manual_source, None, target_id)
        overrides["manual_edges"][manual_id] = {
            "id": manual_id,
            "from": manual_source,
            "to": target_id,
            "option": None,
            "day": nodes[target_id]["day"],
            "manual": True,
            "replaces": [],
        }
        edited = schema.compose_schema(generator.generate_raw(self.mod_dir), document)
        self.assertNotIn(removable["id"], edited["edges"])
        self.assertIn(manual_id, edited["edges"])
        self.assertIn(manual_id, edited["overrides"]["manual_edges"])
        self.assertEqual(edited["nodes"][removable_from]["title"], "Ручной заголовок")
        self.assertEqual(edited["overrides"]["positions"][manual_source], {"x": 999, "y": 321})
        self.assertIn(hidden_node, edited["overrides"]["hidden_nodes"])
        self.assertTrue(edited["nodes"][hidden_node]["hidden"])

        # Меняем сценарий: добавляем новый флаг и новую метку.
        story = self.story_path.read_text(encoding="utf-8")
        story = story.replace(
            "label d8_end:\n    return\n",
            "label d8_end:\n    $ wnfh_Data.FlagSet(\"new_flag\", True)\n    return\n",
        )
        self.story_path.write_text(story, encoding="utf-8")
        raw_after = generator.generate_raw(self.mod_dir)
        self.assertNotEqual(raw_after["source"]["fingerprint"], document["source"]["fingerprint"])
        updated = schema.compose_schema(raw_after, edited)
        self.assertTrue(updated["report"]["source_changed"])
        self.assertTrue(any(node.get("flag") == "new_flag" for node in updated["nodes"].values()))
        self.assertEqual(updated["nodes"][removable_from]["title"], "Ручной заголовок")
        self.assertIn(hidden_node, updated["overrides"]["hidden_nodes"])
        self.assertEqual(updated["overrides"]["positions"][manual_source], {"x": 999, "y": 321})
        self.assertIn(manual_id, updated["overrides"]["manual_edges"])
        # Правки не должны ломать раскладку после обновления сценария.
        self.assertFalse([issue for issue in updated["validation"] if issue["level"] == "error"])

    def test_bake_rejects_stale_sources(self):
        document = schema.generate_schema(self.mod_dir)
        story = self.story_path.read_text(encoding="utf-8")
        self.story_path.write_text(story + "\n# changed\n", encoding="utf-8")
        with self.assertRaises(schema.SchemaError):
            schema.bake_document(document, self.mod_dir, check_sources=True)

    def test_negative_manual_position_is_normalized_and_stable(self):
        document = schema.generate_schema(self.mod_dir)
        node_id = next(iter(document["nodes"].keys()))
        document["overrides"]["positions"][node_id] = {"x": -100, "y": -500}
        updated = schema.compose_schema(generator.generate_raw(self.mod_dir), document)
        layout_after = updated["layouts"]["8"]
        self.assertGreaterEqual(layout_after["nodes"][node_id]["y"], layout.ORIGIN_MARGIN)
        self.assertGreaterEqual(layout_after["nodes"][node_id]["x"], layout.ORIGIN_MARGIN)
        self.assertGreaterEqual(updated["overrides"]["positions"][node_id]["y"], layout.ORIGIN_MARGIN)
        for route in layout_after["routes"]:
            for segment in route["segments"]:
                self.assertGreaterEqual(segment[0], 0)
                self.assertGreaterEqual(segment[1], 0)
            for bridge in route["bridges"]:
                self.assertGreaterEqual(bridge[0], 0)
                self.assertGreaterEqual(bridge[1], 0)
        # Повторная пересборка не должна сдвигать ручную позицию ещё раз.
        again = schema.compose_schema(generator.generate_raw(self.mod_dir), updated)
        self.assertEqual(again["overrides"]["positions"][node_id], updated["overrides"]["positions"][node_id])
        self.assertEqual(again["layouts"]["8"]["nodes"][node_id], layout_after["nodes"][node_id])
        self.assertEqual(again["layouts"]["8"]["width"], layout_after["width"])
        self.assertEqual(again["layouts"]["8"]["height"], layout_after["height"])


if __name__ == "__main__":
    unittest.main()
