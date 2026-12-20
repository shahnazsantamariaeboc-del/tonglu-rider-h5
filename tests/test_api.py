"""End-to-end tests against an isolated loopback port with only demo fixtures."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import redirect_stderr
from datetime import datetime, timedelta
import http.client
from io import StringIO
import json
from pathlib import Path
import re
import sys
from threading import Thread
import unittest
from uuid import UUID


ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "mock"))
from demo_flow import Demo, ERRORS, STEPS, TTL_SECONDS, ZONE
from server import DemoServer, PREFIX


CONTRACT = json.loads((ROOT / "docs" / "openapi.json").read_text(encoding="utf-8"))
START = datetime(2035, 5, 8, 9, 0, tzinfo=ZONE)
CONSENT = dict(source_channel="qr", consent_version="demo-v1",
               consent_at="2035-05-08T01:00:00.000Z", scenario="adult")


def schema_check(schema, data):
    """Check the response schema subset actually used in this demo contract."""
    if "$ref" in schema:
        node = CONTRACT
        for name in schema["$ref"][2:].split("/"):
            node = node[name]
        return schema_check(node, data)
    if "anyOf" in schema:
        return any(schema_check(option, data) for option in schema["anyOf"])
    if "const" in schema:
        return type(data) is type(schema["const"]) and data == schema["const"]
    kinds = {"string": (str,), "array": (list,), "object": (dict,), "boolean": (bool,),
             "integer": (int,), "number": (int, float), "null": (type(None),)}
    accepted = schema["type"]
    if isinstance(accepted, str):
        accepted = [accepted]
    if not any(type(data) in kinds[k] for k in accepted):
        return False
    if "enum" in schema and data not in schema["enum"]:
        return False
    if isinstance(data, dict):
        properties = schema["properties"]
        if not set(schema["required"]) <= set(data) <= set(properties):
            return False
        return all(schema_check(properties[k], v) for k, v in data.items())
    if isinstance(data, list):
        if not schema.get("minItems", 0) <= len(data) <= schema.get("maxItems", len(data)):
            return False
        if schema.get("uniqueItems") and len(set(data)) != len(data):
            return False
        return all(schema_check(schema["items"], item) for item in data)
    if isinstance(data, str):
        if schema.get("format") == "date-time":
            return datetime.fromisoformat(data).tzinfo is not None
        return len(data) >= schema.get("minLength", 0) and re.fullmatch(schema.get("pattern", r"(?s).*"), data) is not None
    if type(data) in (int, float):
        return schema.get("minimum", data) <= data <= schema.get("maximum", data)
    return True


class LocalAPI(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.seconds = 0
        demo = Demo(clock=lambda: cls.seconds, now=lambda: START + timedelta(seconds=cls.seconds))
        cls.server = DemoServer(port=0, demo=demo)
        cls.port = cls.server.server_port
        cls.thread = Thread(target=cls.server.serve_forever, kwargs={"poll_interval": 0.02}, daemon=True)
        cls.thread.start()

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.thread.join(timeout=3)
        cls.server.server_close()

    def setUp(self):
        with self.server.demo.lock:
            self.server.demo.sessions.clear()
            type(self).seconds = 0
        self.token = None
        self.session_id = None

    def request(self, verb, path, data=None, headers=None):
        extra = {"Origin": "http://127.0.0.1:" + str(self.port), "Sec-Fetch-Site": "same-origin"}
        if self.token:
            extra["X-Session-Token"] = self.token
        if data is not None:
            extra["Content-Type"] = "application/json; charset=utf-8"
            if not isinstance(data, bytes):
                data = json.dumps(data, ensure_ascii=False).encode("utf-8")
        extra.update(headers or {})
        connection = http.client.HTTPConnection("127.0.0.1", self.port, timeout=4)
        try:
            connection.request(verb, path, body=data, headers=extra)
            response = connection.getresponse()
            return response.status, response.headers, response.read()
        finally:
            connection.close()

    def api(self, verb, path, body=None, *, error=None, headers=None):
        status, metadata, raw = self.request(verb, PREFIX + path, body, headers)
        self.assertEqual(metadata.get_content_type(), "application/json")
        self.assertEqual(metadata.get_content_charset(), "utf-8")
        self.assertEqual(metadata["Cache-Control"], "no-store")
        self.assertIsNone(metadata["Access-Control-Allow-Origin"])
        result = json.loads(raw.decode("utf-8"))
        if error:
            expected, message = ERRORS[error]
            self.assertEqual(status, expected)
            self.assertEqual(result, {"code": error, "message": message})
            self.assertTrue(schema_check(CONTRACT["components"]["schemas"]["Error"], result))
            return result
        self.assertEqual(status, 200, result.get("code"))
        template = re.sub(r"/[0-9a-f-]{36}(?=/|$)", "/{id}", path)
        schema = CONTRACT["paths"][template][verb.lower()]["responses"]["200"]["content"]["application/json"]["schema"]
        self.assertTrue(schema_check(schema, result), (template, verb))
        if "messages" in result:
            self.assertEqual(result["messages"][-1], {"role": "assistant", "text": result["reply"]})
            self.assertEqual(result["progress"]["done"], len(result["progress"]["fields"]))
            self.assertEqual(result["progress"]["total"], 7)
        if path == "/me/export":
            self.assertIn("attachment", metadata["Content-Disposition"])
            self.assertNotIn(self.token.encode(), raw)
            self.assertEqual(set(result), {"demo", "exported_at", "candidate", "booking", "consent_version", "consent_at"})
        return result

    def start(self, **overrides):
        self.token = None
        reply = self.api("POST", "/agent/sessions", CONSENT | overrides)
        self.token = reply["session_token"]
        self.session_id = reply["session_id"]
        self.path = "/agent/sessions/" + self.session_id
        return reply["state"]

    def message(self, text, request_id=None, error=None):
        body = dict(text=text)
        if request_id is not None:
            body["request_id"] = request_id
        return self.api("POST", self.path + "/messages", body, error=error)

    def complete(self):
        state = self.start()
        chosen = ["1998-05", "云杉街道", "全职", "已有电动车", "本周可到岗", "做过配送", "已持有"]
        for i, phrase in enumerate(chosen):
            self.assertEqual(state["quick_replies"][0], phrase)
            state = self.message(phrase, "step-" + str(i))
            self.assertEqual(state["progress"]["done"], i + 1)
        self.assertEqual(state["status"], "complete")
        self.assertEqual(state["actions"], ["show_stations"])
        self.assertEqual(state["quick_replies"], [])
        return state

    @staticmethod
    def choice(station, slot=0):
        return {"station_id": station["id"], "slot_start": station["slots"][slot]["slot_start"]}

    def test_synthetic_station_coordinates_and_contract_fields(self):
        self.complete()
        stations = self.api("GET", "/stations")["stations"]
        expected = [("云杉示例站", 0.0, 0.01), ("晴川示例站", 0.01, 0.0), ("风铃示例站", 0.02, 0.02)]
        self.assertEqual([(s["name"], s["lat"], s["lng"]) for s in stations], expected)
        self.assertEqual(self.api("GET", "/stations")["stations"], stations)
        schemas = CONTRACT["components"]["schemas"]
        for index, field in enumerate(("lat", "lng"), 1):
            spec = schemas["Station"]["properties"][field]
            self.assertEqual(spec["type"], "number")
            self.assertEqual(spec["examples"], [row[index] for row in expected])
        required = {
            "Created": "session_id session_token state",
            "State": "reply quick_replies progress actions messages policy candidate booking status",
            "Message": "role text",
            "Progress": "done total fields",
            "Policy": "title body source disclaimer",
            "Station": "id name lat lng distance_km open_quota slots directions arrival contact",
            "Slot": "slot_start label",
            "Booking": "id candidate_id station_id station_name slot_start label status directions arrival contact",
            "Candidate": ("id name_token phone_token birth_ym area_text job_type has_ebike start_text "
                          "experience_text health_cert source_channel station_id status consent_version "
                          "consent_at retention_until created_at updated_at display_name phone_mask"),
            "Export": "demo exported_at candidate booking consent_version consent_at",
            "Deleted": "deleted",
            "Error": "code message",
        }
        for name, fields in required.items():
            self.assertEqual(set(schemas[name]["required"]), set(fields.split()), name)
            self.assertEqual(set(schemas[name]["properties"]), set(fields.split()), name)

    def test_channels_consent_and_empty_synthetic_profile(self):
        for channel in ("poster", "qr", "share", "demo", "other"):
            state = self.start(source_channel=channel)
            candidate = state["candidate"]
            self.assertEqual(candidate["source_channel"], "demo" if channel == "other" else channel)
            self.assertEqual(candidate["consent_at"], CONSENT["consent_at"])
            self.assertEqual(candidate["consent_version"], "demo-v1")
            self.assertEqual(candidate["phone_mask"], "演示分机 A")
            self.assertEqual(datetime.fromisoformat(candidate["retention_until"]), START + timedelta(minutes=30))
            self.assertTrue(all(candidate[field] is None for field, _, _ in STEPS))
            self.assertIn("AI", state["reply"])
            self.assertEqual(self.api("GET", self.path), state)
        for changes in ({"consent_version": "old"}, {"consent_at": "2035-05-08T01:00:00"},
                        {"consent_at": "2035-02-31T01:00:00Z"}, {"consent_at": ""}):
            self.api("POST", "/agent/sessions", CONSENT | changes, error="invalid_consent")
        self.api("POST", "/agent/sessions", CONSENT | {"scenario":"other"}, error="invalid_request")
        self.api("POST", "/agent/sessions", CONSENT | {"extra":"not-an-option"}, error="invalid_request")

    def test_minor_has_no_candidate_options_or_booking(self):
        state = self.start(scenario="minor")
        self.assertEqual((state["status"], state["actions"]), ("end_minor", ["end_minor"]))
        self.assertEqual((state["progress"]["done"], state["quick_replies"]), (0, []))
        self.assertIsNone(state["candidate"])
        self.assertIsNone(state["booking"])
        self.message("1998-05", error="minor_ended")
        for verb, route, body in (("POST", "/bookings", {}), ("GET", "/stations", None),
                                  ("PATCH", "/me", {}), ("POST", "/handoff", {})):
            self.api(verb, route, body, error="minor_ended")
        self.assertEqual(self.api("GET", "/me"), state)
        self.assertIsNone(self.api("GET", "/me/export")["candidate"])
        self.assertTrue(self.api("DELETE", "/me")["deleted"])
        self.api("GET", self.path, error="session_expired")

    def test_policy_progress_retry_and_recovery(self):
        state = self.start()
        self.api("GET", "/stations", error="state_conflict")
        self.api("POST", "/bookings", {}, error="state_conflict")
        self.message("全职", error="invalid_choice")
        self.message("非快捷语句", error="invalid_choice")
        self.assertEqual(self.api("GET", "/me"), state)
        policy = self.message("了解站点政策", "first-policy")
        self.assertTrue(policy["policy"]["source"])
        self.assertEqual(policy["progress"], state["progress"])
        first = self.message("2001-09", "step-a")
        self.assertEqual(self.message("2001-09", "step-a"), first)
        self.message("1998-05", "step-a", error="request_conflict")
        later = self.message("晴川街道")
        self.assertEqual(self.api("GET", self.path), later)
        self.assertEqual(self.message("2001-09", "step-a"), later)
        self.assertEqual(later["policy"], policy["policy"])
        self.assertEqual(len(later["messages"]), 7)
        self.assertEqual(later["progress"]["fields"], ["birth_ym", "area_text"])

    def test_profile_corrections_include_false_and_null_without_losing_progress(self):
        self.start()
        self.api("PATCH", "/me", {"field":"area_text", "value":"晴川街道"}, error="invalid_choice")
        state = self.complete()
        for key, _, choices in STEPS:
            for phrase, value in choices.items():
                corrected = self.api("PATCH", "/me", dict(field=key, value=phrase))
                self.assertEqual(corrected["candidate"][key], value)
                self.assertEqual(corrected["progress"], state["progress"])
        self.api("PATCH", "/me", dict(field="phone_token",value="extra"), error="invalid_choice")
        self.api("PATCH", "/me", dict(field="job_type",value="fulltime"), error="invalid_choice")
        exported = self.api("GET", "/me/export")
        self.assertEqual(exported["candidate"], self.api("GET", "/me")["candidate"])
        self.assertIsNone(exported["candidate"]["has_ebike"])

    def test_e2e_book_retry_move_cancel_rebook_export_delete(self):
        state = self.complete()
        stations = self.api("GET", "/stations")["stations"]
        self.assertGreaterEqual(len(stations), 2)
        for station in stations:
            UUID(station["id"])
            self.assertGreaterEqual(len(station["slots"]), 2)
            self.assertNotRegex(station["contact"], r"[0-9]")
            self.assertTrue(all(datetime.fromisoformat(slot["slot_start"]) > START for slot in station["slots"]))
        one, two = self.choice(stations[0]), self.choice(stations[1], 1)
        booked = self.api("POST", "/bookings", one)
        self.assertEqual(booked["actions"], ["booking_confirmed"])
        self.assertEqual(booked["booking"]["candidate_id"], state["candidate"]["id"])
        self.assertEqual(booked["candidate"]["station_id"], stations[0]["id"])
        self.assertEqual(self.api("POST", "/bookings", one), booked)
        self.api("POST", "/bookings", two, error="state_conflict")
        identity = booked["booking"]["id"]
        UUID(identity)
        path = "/bookings/" + identity
        self.api("PATCH", path, two | {"slot_start":"2035-05-09T05:00:00Z"}, error="slot_unavailable")
        self.api("PATCH", path, two | {"station_id":state["candidate"]["id"]}, error="not_found")
        self.assertEqual(self.api("GET", self.path), booked)
        moved = self.api("PATCH", path, two)
        self.assertEqual(moved["booking"]["id"], identity)
        self.assertEqual(moved["booking"]["station_id"], two["station_id"])
        self.assertEqual(self.api("PATCH", path, two), moved)
        self.assertEqual(self.api("GET", "/me/export")["booking"], moved["booking"])
        cancelled = self.api("POST", path + "/cancel", {})
        self.assertEqual(cancelled["actions"], ["show_stations"])
        self.assertEqual(cancelled["booking"]["status"], "cancelled")
        self.assertIsNone(cancelled["candidate"]["station_id"])
        self.assertEqual(self.api("POST", path + "/cancel", {}), cancelled)
        self.api("PATCH", path, one, error="state_conflict")
        new = self.api("POST", "/bookings", one)
        self.assertNotEqual(new["booking"]["id"], identity)
        self.api("POST", path + "/cancel", {}, error="not_found")
        self.assertEqual(self.api("GET", "/me"), new)
        self.assertEqual(self.api("DELETE", "/me"), {"deleted":True})
        self.assertFalse(self.server.demo.sessions)
        self.api("GET", "/me/export", error="session_expired")
        self.api("GET", self.path, error="session_expired")

    def test_simultaneous_retries_are_idempotent(self):
        self.start()
        with ThreadPoolExecutor(max_workers=4) as pool:
            states = list(pool.map(lambda _: self.message("1998-05", "retry-once"), range(4)))
        self.assertTrue(all(s == states[0] for s in states))
        self.assertEqual(len(states[0]["messages"]), 3)
        self.complete()
        selection = self.choice(self.api("GET", "/stations")["stations"][0])
        with ThreadPoolExecutor(max_workers=4) as pool:
            results = list(pool.map(lambda _: self.api("POST", "/bookings", selection), range(4)))
        self.assertTrue(all(s == results[0] for s in results))
        self.assertEqual(len(results[0]["messages"]), 16)

    def test_two_browsers_keep_independent_profiles_and_bookings(self):
        self.complete()
        first_token = self.token
        station = self.api("GET", "/stations")["stations"][0]
        first = self.api("POST", "/bookings", self.choice(station))
        self.complete()
        second = self.api("POST", "/bookings", self.choice(station))
        self.assertNotEqual(first["booking"]["id"], second["booking"]["id"])
        self.assertNotEqual(first["candidate"]["id"], second["candidate"]["id"])
        self.api("POST", "/bookings/" + first["booking"]["id"] + "/cancel", {}, error="not_found")
        before = self.api("GET", "/me")
        after = self.api("PATCH", "/me", {"field":"has_ebike","value":"暂时没有"})
        self.assertIs(after["candidate"]["has_ebike"], False)
        self.assertEqual(before["booking"], after["booking"])
        self.api("DELETE", "/me")
        self.token = first_token
        self.assertEqual(self.api("GET", "/me"), first)

    def test_handoff_from_chat_and_profile_is_simulated(self):
        for from_chat in (True, False):
            self.start()
            state = self.message("转人工") if from_chat else self.api("POST", "/handoff", {})
            self.assertEqual((state["status"], state["actions"]), ("handoff", ["handoff"]))
            self.assertIn("模拟", state["reply"])
            self.assertEqual(self.api("POST", "/handoff", {}), state)
            self.assertEqual(self.api("GET", "/me/export")["candidate"], state["candidate"])
            self.assertTrue(self.api("DELETE", "/me")["deleted"])

    def test_fixed_lifetime_and_isolated_token_scope(self):
        self.api("GET", "/me", error="session_expired")
        self.start()
        first_path, first_token = self.path, self.token
        self.start()
        self.api("GET", first_path, error="not_found")
        self.assertNotEqual(self.token, first_token)
        type(self).seconds = TTL_SECONDS - 1
        self.message("1998-05")
        type(self).seconds = TTL_SECONDS
        self.server.service_actions()
        self.assertFalse(self.server.demo.sessions)
        self.api("GET", "/me", error="session_expired")

    def test_local_request_contract_and_no_request_logging(self):
        capture = StringIO()
        with redirect_stderr(capture):
            self.start()
            self.api("GET", "/me?token=demo-placeholder", error="invalid_request")
            self.api("GET", "/me", error="local_only", headers={"Origin":"http://localhost:1"})
            self.api("POST", "/handoff", b"{", error="invalid_request")
            self.api("POST", "/handoff", b"[]", error="invalid_request")
            self.api("POST", "/handoff", b"{}", headers={"Content-Type":"text/plain"}, error="json_required")
            self.api("POST", "/handoff", b" " * 4097, error="body_too_large")
            self.api("PUT", "/me", error="method_not_allowed")
            self.api("GET", "/absent", error="not_found")
        self.assertEqual(capture.getvalue(), "")

    def test_entry_and_static_allowlist(self):
        for path in ("/docs/openapi.json", "/mock/server.py", "/ui/main.jsx", "/tests/test_api.py",
                     "/assets/other.js", "/assets/app.js.map"):
            self.assertEqual(self.request("GET", path)[0], 404)
        built = (ROOT / "dist" / "index.html").is_file()
        self.assertEqual(self.request("GET", "/", headers={"Host":"outside.invalid"})[0],403)
        for path in ("/", "/?source_channel=qr", "/?scenario=minor", "/index.html"):
            status, headers, raw = self.request("GET", path)
            self.assertEqual(status, 200 if built else 404)
            if built:
                self.assertEqual(headers.get_content_type(), "text/html")
                self.assertIn(b"<html", raw.lower())
        if built:
            assets = [p for p in (ROOT / "dist" / "assets").iterdir() if p.suffix in (".js",".css")]
            self.assertTrue(assets)
            for file in assets:
                response = self.request("GET", "/assets/" + file.name)
                self.assertEqual((response[0], response[2]), (200,file.read_bytes()))

    def test_contract_operations_and_error_examples(self):
        self.assertEqual(CONTRACT["openapi"], "3.1.0")
        self.assertEqual(CONTRACT["servers"], [{"url":"/api/v1"}])
        self.assertEqual(CONTRACT["components"]["securitySchemes"]["DemoSession"]["name"], "X-Session-Token")
        ops = [op for path in CONTRACT["paths"].values() for op in path.values()]
        self.assertEqual(len({op["operationId"] for op in ops}), 12)
        self.assertEqual([op["operationId"] for op in ops if op.get("security") == []], ["createSession"])
        def verify_refs(value):
            if isinstance(value, list):
                for child in value:
                    verify_refs(child)
            if isinstance(value, dict):
                if "$ref" in value:
                    self.assertTrue(value["$ref"].startswith("#/components/"))
                    target = CONTRACT
                    for key in value["$ref"][2:].split("/"):
                        target = target[key]
                    self.assertIsInstance(target, dict)
                for child in value.values():
                    verify_refs(child)
        verify_refs(CONTRACT)
        for key,(status,message) in ERRORS.items():
            response = CONTRACT["components"]["responses"]["Error"+str(status)]
            data = response["content"]["application/json"]["examples"][key]["value"]
            self.assertEqual(data, {"code": key,"message": message})


if __name__ == "__main__":
    unittest.main(verbosity=2)
