"""In-memory synthetic fixture for the 同路小站 H5. No I/O or real user data."""
from copy import deepcopy
from datetime import datetime, timedelta, timezone
from hashlib import sha256
import re
import secrets
from threading import RLock
import time
from uuid import uuid4


ZONE = timezone(timedelta(hours=8))
TTL_SECONDS = 30 * 60
CHANNELS = ("poster", "qr", "share", "demo")
POLICY_TEXT = "了解站点政策"
HANDOFF_TEXT = "转人工"
POLICY = {
    "title": "示例站点到访说明",
    "body": "在预约时段前往所选示例站的接待处。可在预约页改约或取消，不收取费用。",
    "source": "同路小站 · 虚构站点手册 demo-v1",
    "disclaimer": "仅用于界面演示，不代表任何真实招聘条件、收入或录用承诺。",
}
STEPS = (
    ("birth_ym", "请选择示例出生年月。", {"1998-05": "1998-05", "2001-09": "2001-09"}),
    ("area_text", "请选择示例意向街道。", {"云杉街道": "云杉街道", "晴川街道": "晴川街道"}),
    ("job_type", "希望采用哪种工作形式？", {"全职": "fulltime", "兼职": "parttime", "待定": "undecided"}),
    ("has_ebike", "示例骑手有电动车吗？", {"已有电动车": True, "暂时没有": False, "尚未确定": None}),
    ("start_text", "预计什么时候可以到岗？", {"本周可到岗": "本周可到岗", "下周可到岗": "下周可到岗"}),
    ("experience_text", "有过配送经历吗？", {"做过配送": "做过配送", "初次尝试": "初次尝试"}),
    ("health_cert", "请选择示例健康证状态。", {"已持有": "holding", "办理中": "processing",
                                       "暂无": "none", "暂不清楚": "unknown"}),
)
OPTIONS = {field: choices for field, _, choices in STEPS}
# Fixed fictional coordinates near zero. No GPS, geocoding or route lookup.
STATION_DATA = (
    ("b4e13240-54f1-4d8e-b1b4-816e41070001", "云杉示例站", 0.00, 0.01, 1.2, 3,
     "沿示例地图中的云杉步道前行，到达蓝色雨棚。", "在蓝色雨棚下找到演示接待台。", "虚构分机 A"),
    ("b4e13240-54f1-4d8e-b1b4-816e41070002", "晴川示例站", 0.01, 0.00, 2.4, 2,
     "沿示例地图中的晴川栈桥前行，到达橙色标识。", "从橙色标识旁的入口进入演示大厅。", "虚构分机 B"),
    ("b4e13240-54f1-4d8e-b1b4-816e41070003", "风铃示例站", 0.02, 0.02, 3.7, 4,
     "沿示例地图中的风铃花径前行，到达绿色门廊。", "在绿色门廊旁的演示接待区等候。", "虚构分机 C"),
)
ERRORS = {
    "invalid_request": (400, "请求格式不正确，请使用页面提供的选项。"),
    "invalid_consent": (400, "请先阅读并同意演示说明，确认时间后再继续。"),
    "invalid_choice": (400, "请选择当前步骤提供的示例选项。"),
    "session_expired": (401, "演示会话不存在或已过期，请重新开始。"),
    "local_only": (403, "请在本机演示页面内操作。"),
    "minor_ended": (403, "未成年演示已结束，不能继续填写或预约。"),
    "not_found": (404, "未找到对应的演示内容。"),
    "method_not_allowed": (405, "当前操作方式不受支持。"),
    "state_conflict": (409, "当前步骤不支持此操作，请刷新进度后重试。"),
    "request_conflict": (409, "本次提交标识已使用，请刷新进度后重试。"),
    "slot_unavailable": (409, "该示例时段不可用，请重新选择。原预约保持不变。"),
    "body_too_large": (413, "请求超出演示范围，请只使用示例选项。"),
    "json_required": (415, "演示只接受 JSON 数据，请从页面重试。"),
    "internal_error": (500, "本地演示暂时不可用，请稍后重试。"),
}
_ISO = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}"
                  r"(?:\.[0-9]{1,6})?(?:Z|[+-][0-9]{2}:[0-9]{2})")
_REQUEST_ID = re.compile(r"[A-Za-z0-9_.:-]{1,96}")


class APIError(Exception):
    def __init__(self, code):
        self.code = code
        self.status, self.message = ERRORS[code]

    def payload(self):
        return {"code": self.code, "message": self.message}


def require(ok, code="invalid_request"):
    if not ok:
        raise APIError(code)


def iso(value, code="invalid_request"):
    require(type(value) is str and _ISO.fullmatch(value), code)
    if value[-1] != "Z":
        require(int(value[-5:-3]) < 24 and int(value[-2:]) < 60, code)
    try:
        return datetime.fromisoformat(value)
    except (ValueError, OverflowError):
        raise APIError(code) from None


def station_list(created):
    slots = []
    for day, hour, minute in ((1, 10, 30), (1, 15, 0), (2, 9, 30)):
        start = (created + timedelta(days=day)).replace(hour=hour, minute=minute, second=0, microsecond=0)
        slots.append({"slot_start": start.isoformat(),
                      "label": ("明天" if day == 1 else "后天") + start.strftime(" %H:%M")})
    return [dict(id=ref, name=name, lat=lat, lng=lng, distance_km=distance, open_quota=quota,
                 slots=slots, directions=directions, arrival=arrival, contact=contact)
            for ref, name, lat, lng, distance, quota, directions, arrival, contact in STATION_DATA]


class Session:
    def __init__(self, body, now, deadline):
        require(body.keys() <= {"source_channel", "consent_version", "consent_at", "scenario"})
        require(body.get("consent_version") == "demo-v1", "invalid_consent")
        iso(body.get("consent_at"), "invalid_consent")
        require(body.get("scenario") in ("adult", "minor"))
        require("source_channel" not in body or type(body["source_channel"]) is str)
        self.id = str(uuid4())
        self.deadline = deadline
        self.consent = {"consent_at": body["consent_at"], "consent_version": "demo-v1"}
        self.minor = body["scenario"] == "minor"
        self.status = "end_minor" if self.minor else "collecting"
        self.policy = None
        self.booking = None
        self.candidate = None
        self.fields = []
        self.messages = []
        self.requests = {}
        self.stations = []
        if self.minor:
            self.say("未成年演示到此结束。未建立求职档案，也不会安排预约。")
            return
        channel = body.get("source_channel")
        self.candidate = dict(
            id=str(uuid4()), name_token="demo-name-a", phone_token="demo-phone-a",
            display_name="示例骑手 A", phone_mask="演示分机 A",
            source_channel=channel if channel in CHANNELS else "demo",
            station_id=None, status=self.status, **self.consent,
            retention_until=(now + timedelta(seconds=TTL_SECONDS)).isoformat(),
            created_at=now.isoformat(), updated_at=now.isoformat(),
            **dict.fromkeys(OPTIONS),
        )
        self.stations = station_list(now)
        self.say("你好，我是同路小站的 AI 演示助手。只用示例选项，别填真实资料。" + STEPS[0][1])

    def say(self, text, user=None):
        if user is not None:
            self.messages.append({"role": "user", "text": user})
        self.messages.append({"role": "assistant", "text": text})

    def update(self, now, status=None):
        if status:
            self.status = status
        self.candidate.update(status=self.status, updated_at=now.isoformat())

    def state(self):
        actions = {"complete": "show_stations", "booked": "booking_confirmed",
                   "handoff": "handoff", "end_minor": "end_minor"}
        return {
            "status": self.status,
            "reply": self.messages[-1]["text"],
            "quick_replies": list(STEPS[len(self.fields)][2]) if self.status == "collecting" else [],
            "progress": {"done": len(self.fields), "total": len(STEPS), "fields": self.fields},
            "actions": [actions[self.status]] if self.status in actions else [],
            "messages": self.messages, "policy": self.policy,
            "candidate": self.candidate, "booking": self.booking,
        }

    def transfer(self, now, user=None):
        if self.status != "handoff":
            self.update(now, "handoff")
            self.say("已进入模拟人工转接。这里没有真实客服接收资料，你仍可导出或删除演示记录。", user)

    def message(self, body, now):
        require(body.keys() <= {"text", "request_id"} and type(body.get("text")) is str)
        text = body["text"]
        key = None
        if "request_id" in body:
            request_id = body["request_id"]
            require(type(request_id) is str and _REQUEST_ID.fullmatch(request_id))
            key = sha256(request_id.encode("ascii")).digest()
            if key in self.requests:
                require(self.requests[key] == text, "request_conflict")
                return
        if text == POLICY_TEXT:
            self.policy = POLICY
            self.say("已为你打开示例站点政策。查看政策不影响填写进度。", text)
        elif text == HANDOFF_TEXT:
            self.transfer(now, text)
        else:
            require(self.status == "collecting", "state_conflict")
            field, _, choices = STEPS[len(self.fields)]
            require(text in choices, "invalid_choice")
            self.candidate[field] = choices[text]
            self.fields.append(field)
            full = len(self.fields) == len(STEPS)
            self.update(now, "complete" if full else "collecting")
            self.say("示例资料已填好。现在可以选择站点和到访时段。" if full
                     else STEPS[len(self.fields)][1], text)
        if key is not None:
            self.requests[key] = text

    def correct(self, body, now):
        require(body.keys() == {"field", "value"})
        field, value = body["field"], body["value"]
        require(type(field) is str and type(value) is str and field in self.fields
                and value in OPTIONS[field], "invalid_choice")
        target = OPTIONS[field][value]
        if self.candidate[field] != target:
            self.candidate[field] = target
            self.update(now)
            next_step = STEPS[len(self.fields)][1] if self.status == "collecting" else ""
            self.say("示例资料已更正。" + next_step)

    def reserve(self, body, now, booking_id=None):
        require(self.status in ("complete", "booked"), "state_conflict")
        require(body.keys() == {"station_id", "slot_start"})
        if booking_id is not None:
            require(self.booking and self.booking["id"] == booking_id, "not_found")
            require(self.booking["status"] == "booked", "state_conflict")
        station = next((s for s in self.stations if s["id"] == body["station_id"]), None)
        require(station, "not_found")
        requested = iso(body["slot_start"])
        slot = next((s for s in station["slots"] if iso(s["slot_start"]) == requested), None)
        require(slot and requested > now and station["open_quota"] > 0, "slot_unavailable")
        if self.status == "booked":
            if (self.booking["station_id"], self.booking["slot_start"]) == (station["id"], slot["slot_start"]):
                return
            require(booking_id is not None, "state_conflict")
        # Construct and validate the replacement before changing either record.
        replacement = dict(
            id=booking_id or str(uuid4()), candidate_id=self.candidate["id"], status="booked",
            station_id=station["id"], station_name=station["name"], **slot,
            directions=station["directions"], arrival=station["arrival"], contact=station["contact"],
        )
        self.booking = replacement
        self.candidate["station_id"] = station["id"]
        self.update(now, "booked")
        self.say(("已改约至" if booking_id else "已完成模拟预约，") + station["name"] + "，" + slot["label"] + "。")

    def dispatch(self, action, ref, body, now):
        if action in ("session", "message"):
            require(ref == self.id, "not_found")
        if action in ("session", "profile"):
            return self.state()
        if action == "export":
            return dict(demo=True, exported_at=now.isoformat(), candidate=self.candidate,
                        booking=self.booking, **self.consent)
        require(not self.minor, "minor_ended")
        if action == "message":
            self.message(body, now)
        elif action == "handoff":
            require(not body)
            self.transfer(now)
        elif action == "correct":
            self.correct(body, now)
        elif action == "stations":
            require(self.status in ("complete", "booked"), "state_conflict")
            return {"stations": self.stations}
        elif action in ("reserve", "move"):
            self.reserve(body, now, ref)
        elif action == "cancel":
            require(not body)
            require(self.booking and self.booking["id"] == ref, "not_found")
            if self.booking["status"] != "cancelled":
                self.booking["status"] = "cancelled"
                self.candidate["station_id"] = None
                self.update(now, "handoff" if self.status == "handoff" else "complete")
                self.say("模拟预约已取消。" + ("可重新选择站点。" if self.status == "complete" else ""))
        else:
            raise APIError("not_found")
        return self.state()


class Demo:
    """One process, one lock for replay-safe changes, a fixed non-sliding lifetime."""

    def __init__(self, clock=time.monotonic, now=None):
        self.clock = clock
        self.now = now or (lambda: datetime.now(ZONE))
        self.lock = RLock()
        self.sessions = {}

    def purge(self):
        with self.lock:
            point = self.clock()
            for token in [key for key, s in self.sessions.items() if point >= s.deadline]:
                del self.sessions[token]

    def execute(self, action, ref, token, body):
        with self.lock:
            self.purge()
            now = self.now()
            if action == "create":
                session = Session(body, now, self.clock() + TTL_SECONDS)
                token = secrets.token_urlsafe(32)
                self.sessions[token] = session
                return dict(session_id=session.id, session_token=token, state=deepcopy(session.state()))
            session = self.sessions.get(token)
            require(session, "session_expired")
            if action == "delete":
                del self.sessions[token]
                return {"deleted": True}
            return deepcopy(session.dispatch(action, ref, body, now))
