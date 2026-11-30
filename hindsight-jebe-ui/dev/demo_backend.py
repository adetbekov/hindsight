"""Local Hindsight 1.3.0 with a synthetic dataset, for developing hindsight-jebe-ui without Docker or an LLM key.

Boots the system-tests provider stub (deterministic LLM + embeddings) in this process, starts `hindsight-api`
against it on an embedded Postgres, retains a fictional day into two banks, then runs a second "night" pass:
new documents plus POST /consolidate, which changes two observations and adds new ones. Keeps serving until Ctrl-C.

Everything here is invented ("Alex", a demo store); no real memories. See README.md for setup.
"""

from __future__ import annotations

import os
import re
import socket
import subprocess
import sys
import tempfile
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

import httpx
from hindsight_client import Hindsight
from hindsight_system_tests import Stubs, start_stub_server
from hindsight_system_tests.payloads import Consolidation, Observation, ObservationUpdate, extracted, fact, shown_observations
from hindsight_system_tests.server import stub_environment

PORT = int(os.environ.get("DEMO_PORT", "8888"))
URL = f"http://127.0.0.1:{PORT}"
NOW = datetime.now(timezone.utc).replace(second=0, microsecond=0)
TODAY = NOW.replace(hour=0, minute=0)

# Each document: bank, minutes-ago or (day offset, hh, mm), tags, content, extracted facts.
DAY = [
    ("yeldos-memory", TODAY - timedelta(days=1) + timedelta(hours=19), ["source:hermes"],
     "Alex said he prefers green tea over coffee in the mornings. Alex is planning a trip to Almaty in December.",
     [fact("Alex prefers green tea over coffee in the mornings", who="Alex", entities=["Alex"]),
      fact("Alex is planning a trip to Almaty in December", who="Alex", entities=["Alex", "Almaty"])]),
    ("yeldos-memory", TODAY + timedelta(hours=9, minutes=10), ["source:hermes", "scope:work"],
     "Alex ran the design review for the onboarding flow at nine.",
     [fact("Alex ran the design review for the onboarding flow", who="Alex", entities=["Alex"], fact_kind="event",
           fact_type="assistant", occurred_start=(TODAY + timedelta(hours=9)).isoformat())]),
    ("yeldos-memory", TODAY + timedelta(hours=13, minutes=40), ["source:pendant", "scope:personal"],
     "Pendant note: Alex walked six kilometres in the park around one.",
     [fact("Alex walked six kilometres in the park", who="Alex", entities=["Alex"], fact_kind="event",
           occurred_start=(TODAY + timedelta(hours=13)).isoformat())]),
    ("yeldos-memory", TODAY + timedelta(hours=15, minutes=5), ["source:hermes"],
     "Alex mentioned the bakery on the corner sells good sourdough.",
     [fact("The bakery on the corner sells good sourdough", entities=["bakery"])]),
    ("split-the-bill", TODAY + timedelta(hours=11, minutes=20), ["source:hermes"],
     "Receipt parser now handles QR receipts from the demo store. The beta group grew to forty testers.",
     [fact("The receipt parser handles QR receipts from the demo store", entities=["receipt parser", "demo store"]),
      fact("The beta group grew to forty testers", entities=["beta group"])]),
]

NIGHT = [
    ("yeldos-memory", NOW - timedelta(minutes=30), ["source:hermes"],
     "Alex switched to matcha last week. Alex booked flights to Almaty for December 12. Alex started learning Kazakh on weekends.",
     [fact("Alex switched from green tea to matcha last week", who="Alex", entities=["Alex"]),
      fact("Alex booked flights to Almaty for December 12", who="Alex", entities=["Alex", "Almaty"]),
      fact("Alex started learning Kazakh on weekends", who="Alex", entities=["Alex"])]),
    ("split-the-bill", NOW - timedelta(minutes=20), ["source:hermes"],
     "Receipt parser accuracy reached ninety-seven percent on the synthetic test set.",
     [fact("Receipt parser accuracy reached 97% on the synthetic test set", entities=["receipt parser"])]),
]

# Fact needle -> observation it creates.
CREATES = {
    "green tea over coffee": "Alex prefers green tea in the mornings",
    "trip to Almaty": "Alex is planning a December trip to Almaty",
    "QR receipts": "The receipt parser supports QR receipts",
    "forty testers": "The beta has about forty testers",
    "learning Kazakh": "Alex is learning Kazakh on weekends",
    "accuracy reached": "Receipt parser accuracy is about 97%",
}
# Fact needle -> (existing observation, its new text).
UPDATES = {
    "matcha": ("Alex prefers green tea in the mornings", "Alex now prefers matcha over green tea in the mornings"),
    "booked flights": ("Alex is planning a December trip to Almaty", "Alex has booked flights to Almaty for December 12"),
}


def consolidate(request) -> Consolidation:
    text = request.user_text
    batch = text[text.rfind("### New facts"): text.rfind("### Existing observations")]
    facts = re.findall(r"^\[(F\d+)\]\s*(.*)$", batch, re.MULTILINE)
    shown = shown_observations(request)
    creates, updates = [], []
    for fid, body in facts:
        for needle, (old, new) in UPDATES.items():
            if needle in body:
                if old in shown:
                    updates.append(ObservationUpdate(text=new, observation_id=shown[old], source_fact_ids=[fid]))
                else:
                    creates.append(Observation(text=new, source_fact_ids=[fid]))
        creates += [Observation(text=o, source_fact_ids=[fid]) for n, o in CREATES.items() if n in body]
    return Consolidation(creates=creates, updates=updates)


def wait_idle(client: Hindsight, bank: str, timeout: float = 120) -> None:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        ops = httpx.get(f"{URL}/v1/default/banks/{bank}/operations", params={"limit": 100}).json()["operations"]
        if all(o["status"] in ("completed", "failed", "cancelled") for o in ops):
            failed = [o for o in ops if o["status"] == "failed"]
            if failed:
                print(f"! {bank}: {len(failed)} failed operations: {failed[0].get('error_message')}", file=sys.stderr)
            return
        time.sleep(0.5)
    raise TimeoutError(f"{bank} still busy")


def retain(client: Hindsight, docs) -> None:
    for bank, at, tags, content, facts in docs:
        client.retain(bank_id=bank, content=content, timestamp=at, tags=tags,
                      metadata={"source": tags[0].split(":")[1]})
    for bank in {d[0] for d in docs}:
        wait_idle(client, bank)


def port_is_free(port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        try:
            s.bind(("127.0.0.1", port))
        except OSError:
            return False
    return True


def main() -> None:
    # The seed deletes and recreates both banks: never let it reach a server that is not our own
    # (e.g. an SSH tunnel to the real Hindsight on the default port).
    if not port_is_free(PORT):
        sys.exit(f"port {PORT} is busy; refusing to seed a server this script did not start. Set DEMO_PORT.")
    stubs = Stubs()
    for _bank, _at, _tags, content, facts in DAY + NIGHT:
        stubs.llm.on_step("extract_facts", contains=content[:40]).returns(extracted(*facts))
    stubs.llm.on_step("consolidate").answers_with(consolidate)
    stub = start_stub_server(stubs)

    run_dir = Path(tempfile.mkdtemp(prefix="jebe-demo-"))
    (run_dir / ".env").write_text("")  # stop hindsight-api from loading a developer .env
    env = {k: v for k, v in os.environ.items() if not k.startswith("HINDSIGHT_API_")}
    env.update(stub_environment(stub.url))
    env.update({
        "HINDSIGHT_API_DATABASE_URL": os.environ.get("DEMO_DATABASE_URL", "pg0://jebe-demo:15599"),
        "HINDSIGHT_API_HOST": "127.0.0.1",
        "HINDSIGHT_API_PORT": str(PORT),
    })
    server = subprocess.Popen([str(Path(sys.executable).parent / "hindsight-api")], cwd=run_dir, env=env)
    try:
        for _ in range(360):
            if server.poll() is not None:
                raise RuntimeError(f"hindsight-api exited with code {server.returncode}")
            try:
                if httpx.get(f"{URL}/health", timeout=2).status_code == 200:
                    break
            except httpx.HTTPError:
                pass
            time.sleep(0.5)
        else:
            raise RuntimeError("hindsight-api did not become healthy")

        client = Hindsight(base_url=URL)
        for bank in ("yeldos-memory", "split-the-bill"):
            httpx.delete(f"{URL}/v1/default/banks/{bank}")  # start clean; 404 on first run is fine
            client.create_bank(bank_id=bank, name=bank)
        retain(client, DAY)
        print("day seeded; running the night pass")
        retain(client, NIGHT)
        for bank in ("yeldos-memory", "split-the-bill"):
            httpx.post(f"{URL}/v1/default/banks/{bank}/consolidate", json={}).raise_for_status()
            wait_idle(client, bank)
        if stubs.llm.unmatched:
            print(f"! unmatched LLM calls: {stubs.llm.unmatched[0].suggestion()}", file=sys.stderr)
        print(f"ready: HINDSIGHT_API_URL={URL}  (Ctrl-C to stop)")
        server.wait()
    except KeyboardInterrupt:
        pass
    finally:
        server.terminate()
        server.wait(timeout=30)
        stub.stop()


if __name__ == "__main__":
    main()
