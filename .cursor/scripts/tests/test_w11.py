"""TESTS WF-11: статистика, интервалы, Markdown."""

from __future__ import annotations

import copy
import json
import unittest

import w08_support  # noqa: F401
import w09_support  # noqa: F401
import w10_support  # noqa: F401

from w11_support import (
    StatsStand,
    counter,
    factual_review_count,
    import_stats_port,
    interval,
    journal_w11_01_a,
    journal_w11_01_d,
    journal_w11_02_launches,
    journal_w11_02_x,
    metric,
    run_dedupe_paired_control,
    run_stats_cli,
    run_switch_paired_control,
    run_token_paired_control,
    test_exec,
)


class WorkflowW11Tests(unittest.TestCase):
    def case(self, variant_id: str):
        print(f"SUBTEST {variant_id}", flush=True)
        return self.subTest(variant_id)

    def test_W11_01_sensitivity(self) -> None:
        run_dedupe_paired_control("W11-01-sensitivity")

    def test_W11_02_sensitivity(self) -> None:
        run_switch_paired_control("W11-02-sensitivity")

    def test_W11_03_sensitivity(self) -> None:
        run_token_paired_control("W11-03-sensitivity")

    def test_W11_01(self) -> None:
        port = import_stats_port()

        with self.case("W11-01-a"):
            port = port or self.fail("workflow_v2.statistics отсутствует")
            events = journal_w11_01_a()
            scope = {"level": "launch", "launch": "L1"}
            s = port.summarize_events(events, scope=scope)
            mins = s["durationsMinutes"]
            self.assertEqual(
                mins,
                {"execution": 10, "review": 4, "user_wait": 6, "test_run": 5, "idle": 5},
            )
            self.assertEqual(s["totalMinutes"], 30)
            self.assertEqual(s["counters"]["launch"], 1)
            self.assertEqual(s["counters"]["review"], 1)
            self.assertEqual(s["workflow"], "STANDARD")
            epic = port.summarize_events(events, scope={"level": "epic"})
            self.assertEqual(epic["launches"], 1)

        with self.case("W11-01-b"):
            port = import_stats_port() or self.fail("statistics port required")
            dup = journal_w11_01_a() + [
                interval("w11-01-ex", "execution", "09:00", "09:10", launch="L1", workflow="STANDARD")
            ]
            s = port.summarize_events(dup, scope={"level": "launch", "launch": "L1"})
            self.assertEqual(s["durationsMinutes"]["execution"], 10)
            inflated = port.summarize_events(dup, scope={"level": "launch", "launch": "L1"}, raw=True)
            self.assertGreater(inflated["durationsMinutes"]["execution"], 10)

        with self.case("W11-01-c"):
            port = import_stats_port() or self.fail("statistics port required")
            partial = journal_w11_01_a() + [
                interval("open", "execution", "10:00", None, launch="L1", workflow="STANDARD")
            ]
            s = port.summarize_events(partial, scope={"level": "launch", "launch": "L1"})
            self.assertEqual(len(s["unknownIntervals"]), 1)
            self.assertIsNone(s["unknownIntervals"][0]["durationMs"])

        with self.case("W11-01-d"):
            port = import_stats_port() or self.fail("statistics port required")
            events = journal_w11_01_d()
            window = {"start": "2026-12-24T09:00:00Z", "end": "2026-12-24T09:30:00Z"}
            s = port.summarize_events(
                events, scope={"level": "launch", "launch": "L1"}, window=window
            )
            self.assertEqual(s["durationsMinutes"]["execution"], 8)
            self.assertEqual(s["durationsMinutes"]["test_run"], 7)
            self.assertEqual(s["testRunRepeats"], 2)
            self.assertEqual(s["totalMinutes"], 30)

        with self.case("W11-01-x"):
            port = import_stats_port() or self.fail("statistics port required")
            events = journal_w11_01_a()
            scope = {"level": "launch", "launch": "L1"}
            a = port.summarize_events(events, scope=scope, seq=3)
            b = port.summarize_events(events, scope=scope, seq=3)
            self.assertEqual(a["durationsMs"], b["durationsMs"])
            before = len(events)
            port.summarize_events(events, scope=scope)
            self.assertEqual(len(events), before)

    def test_W11_02(self) -> None:
        port = import_stats_port()

        with self.case("W11-02-a"):
            port = port or self.fail("statistics port required")
            events = journal_w11_02_launches()
            strict = port.summarize_events(
                events, scope={"level": "workflow", "workflow": "STRICT"}
            )
            self.assertEqual(strict["counters"]["missed"], 1)
            self.assertEqual(strict["counters"]["regression"], 1)
            self.assertEqual(strict["counters"]["return_tests"], 1)
            standard = port.summarize_events(
                events, scope={"level": "workflow", "workflow": "STANDARD"}
            )
            self.assertEqual(standard["counters"]["missed"], 0)
            epic = port.summarize_events(events, scope={"level": "epic"})
            self.assertEqual(epic["launches"], 3)

        with self.case("W11-02-b"):
            port = import_stats_port() or self.fail("statistics port required")
            events = journal_w11_02_launches()
            scope = {"level": "launch", "launch": "L-B"}
            first = port.summarize_events(events, scope=scope)
            again = port.summarize_events(
                events
                + [counter("lb-review", "review", launch="L-B", task="TB", workflow="STANDARD")],
                scope=scope,
            )
            self.assertEqual(first["counters"]["review"], again["counters"]["review"])

        with self.case("W11-02-c"):
            port = import_stats_port() or self.fail("statistics port required")
            events = journal_w11_02_launches() + [
                counter(
                    "ghost-switch",
                    "executor_switch",
                    launch="L-A",
                    workflow="STRICT",
                    confirmed=False,
                )
            ]
            scope = {"level": "workflow", "workflow": "STRICT"}
            s = port.summarize_events(events, scope=scope)
            self.assertEqual(s["counters"]["executor_switch"], 1)

        with self.case("W11-02-x"):
            port = import_stats_port() or self.fail("statistics port required")
            with_resync = journal_w11_02_x(include_resync=True)
            self.assertEqual(factual_review_count(port.summarize_events(with_resync, scope={"level": "epic"})["counters"]), 5)
            without = journal_w11_02_x(include_resync=False)
            self.assertEqual(
                factual_review_count(port.summarize_events(without, scope={"level": "epic"})["counters"]),
                4,
            )

    def test_W11_03(self) -> None:
        port = import_stats_port()

        with self.case("W11-03-a"):
            port = port or self.fail("statistics port required")
            events = [
                metric("tok", launch="L-token", assignment_words=120, tokens_in=40, tokens_out=12),
            ]
            s = port.summarize_events(events, scope={"level": "launch", "launch": "L-token"})
            self.assertEqual(s["metrics"]["assignmentWords"], 120)
            self.assertEqual(s["metrics"]["tokensIn"], 40)
            md = port.render_markdown(s)
            self.assertIn("40", md)
            self.assertTrue(port.summaries_match_json_markdown(s, md))

        with self.case("W11-03-b"):
            port = import_stats_port() or self.fail("statistics port required")
            events = [metric("no-tok", launch="L-no-token", assignment_words=80)]
            s = port.summarize_events(events, scope={"level": "launch", "launch": "L-no-token"})
            self.assertIsNone(s["metrics"]["tokensIn"])
            md = port.render_markdown(s)
            self.assertIn(port.NO_DATA, md)
            self.assertNotIn("входные токены: 0", md)

        with self.case("W11-03-c"):
            port = import_stats_port() or self.fail("statistics port required")
            zero = port.summarize_events(
                [metric("z", launch="L-zero", tokens_in=0, tokens_out=0)],
                scope={"level": "launch", "launch": "L-zero"},
            )
            absent = port.summarize_events(
                [metric("n", launch="L-no-token", assignment_words=80)],
                scope={"level": "launch", "launch": "L-no-token"},
            )
            self.assertEqual(zero["metrics"]["tokensIn"], 0)
            self.assertIsNone(absent["metrics"]["tokensIn"])

        with self.case("W11-03-x"):
            port = import_stats_port() or self.fail("statistics port required")
            events = [
                test_exec("e1", method="mA", variant="v1", attempt=1, seq=1),
                test_exec("e2", method="mA", variant="v2", attempt=1, seq=1),
                test_exec("e3", method="mB", variant="v3", attempt=2, seq=1),
                test_exec("e4", method="mB", variant="v3", attempt=2, seq=1),
            ]
            snap = port.summarize_events(events, scope={"level": "epic"}, seq=1)
            md = port.render_markdown(snap)
            self.assertEqual(snap["coverage"]["methodCount"], 2)
            self.assertEqual(snap["coverage"]["variantCount"], 3)
            self.assertEqual(snap["coverage"]["executions"], 4)
            self.assertEqual(snap["coverage"]["seq"], 1)
            events.append(test_exec("e5", method="mC", variant="v9", attempt=9, seq=2))
            frozen = port.summarize_events(events, scope={"level": "epic"}, seq=1)
            self.assertEqual(frozen["coverage"]["executions"], 4)
            self.assertIn("методы: 2", md)

        with self.case("W11-03-cli"):
            port = import_stats_port() or self.fail("statistics port required")
            stand = StatsStand("cli")
            self.addCleanup(stand.close)
            events = [
                metric("tok", launch="L-token", assignment_words=120, tokens_in=40, tokens_out=12),
                metric("no-tok", launch="L-no-token", assignment_words=80),
            ]
            from w11_support import run_stats_cli_journal, write_epic_journal_events

            write_epic_journal_events(stand.root, events)
            resp = run_stats_cli_journal(
                stand.root,
                scope={"level": "epic", "epic": "9001"},
                fmt="markdown",
            )
            if resp.get("reason") == "events_path":
                raise AssertionError(
                    f"W11-03-cli: RED — stats CLI должен читать журнал эпика, не требовать eventsPath: {resp!r}"
                )
            self.assertEqual(resp["status"], "OK", msg=resp)
            summary = resp["data"]["summary"]
            markdown = resp["data"]["markdown"]
            self.assertFalse(resp["data"]["queueModified"])
            self.assertTrue(port.summaries_match_json_markdown(summary, markdown))
            external = run_stats_cli(
                stand.root,
                events=events,
                scope={"level": "epic"},
                fmt="json",
            )
            self.assertNotEqual(external.get("status"), "OK", msg=external)

    def test_W11_prove_red(self) -> None:
        port = import_stats_port()
        with self.case("W11-prove-red"):
            port = port or self.fail("statistics port required")
            prove = getattr(port, "prove_stats_red", None)
            if not callable(prove):
                self.fail("prove_stats_red не опубликован")
            stand = StatsStand("red")
            self.addCleanup(stand.close)
            outcome = prove(fixture_root=str(stand.root))
            self.assertEqual(outcome.get("status"), "RED")


if __name__ == "__main__":
    unittest.main()