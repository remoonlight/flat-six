"""Production AT configuration and release checks with injected byte ports only."""
import unittest

from scripts.diagnostics.adapter_check import command_accepted
from scripts.diagnostics.bench import FakeClock, VirtualElmPort
from scripts.diagnostics.elm import ElmClient, ElmError


class SettingPort(VirtualElmPort):
    def __init__(self, target=None, reply=b"OK\r\r>", *, echo=False):
        super().__init__(ecu_map={})
        self.target, self.reply, self.echo = target, reply, echo

    def write(self, data):
        if data == self.target or (self.echo and data.startswith(b"AT")):
            self.writes.append(bytes(data))
            self._rx.extend(data + self.reply if self.echo else self.reply)
            return len(data)
        return super().write(data)


class TestElmSettings(unittest.TestCase):
    bad_replies = (
        b"OK\rSTOPPED\r>", b"STOPPED\rOK\r>", b"OK\rNO DATA\r>",
        b"OK\rBUS BUSY\r>", b"OK\rBUFFER FULL\r>", b"OK\rUNKNOWN\r>",
        b"OK\rOK\r>", b"OK\r?\r>", b"OK\rERROR\r>",
        b"ATCSM1\rOK\r>", b"ATCSM0\rATCSM0\rOK\r>",
        b"OK\rATCSM0\r>", b"\xff\rOK\r>",
    )

    def client(self, *args, **kwargs):
        clock = FakeClock()
        port = SettingPort(*args, **kwargs)
        return ElmClient(port, clock=clock.time, sleeper=clock.sleep), port, clock

    def test_unclean_setting_reply_stops_named_and_standard_setup_before_any_request(self):
        for setup in ("named", "standard"):
            for reply in self.bad_replies:
                with self.subTest(setup=setup, reply=reply):
                    client, port, clock = self.client(b"ATCSM0\r", reply)
                    with self.assertRaisesRegex(ElmError, "at-failed:ATCSM0"):
                        if setup == "named":
                            client.configure_pair("7E0", "7E8", clock.time() + 5)
                        else:
                            client.configure_standard_engine(clock.time() + 5)
                    self.assertFalse(client._configured)
                    with self.assertRaisesRegex(ElmError, "not-configured"):
                        client.request("0100", clock.time() + 5)
                    self.assertTrue(all(data.startswith(b"AT") for data in port.writes))
                    self.assertEqual(client.close_restore(), {"errors": []})
                    self.assertEqual(port.writes[-1], b"ATPC\r")
                    self.assertTrue(port.closed)

    def test_reconfigure_cannot_reuse_previous_route_after_rejected_setting(self):
        client, port, clock = self.client()
        client.configure_pair("7E0", "7E8", clock.time() + 5)
        port.target, port.reply = b"ATSH 710\r", b"OK\rSTOPPED\r>"
        with self.assertRaisesRegex(ElmError, "at-failed:ATSH 710"):
            client.configure_pair("710", "77A", clock.time() + 5)
        before = list(port.writes)
        with self.assertRaisesRegex(ElmError, "not-configured"):
            client.request("22F190", clock.time() + 5)
        self.assertEqual(port.writes, before)
        client.close_restore()

    def test_clean_reply_with_optional_single_matching_echo_configures_both_routes(self):
        for echo in (False, True):
            for setup in ("named", "standard"):
                with self.subTest(echo=echo, setup=setup):
                    client, port, clock = self.client(echo=echo)
                    if setup == "named":
                        client.configure_pair("7E0", "7E8", clock.time() + 5)
                    else:
                        client.configure_standard_engine(clock.time() + 5)
                    self.assertTrue(client._configured)
                    self.assertEqual(client.close_restore(), {"errors": []})
                    self.assertTrue(port.closed)

    def test_unclean_protocol_close_is_sticky_and_not_replayed(self):
        for reply in self.bad_replies:
            with self.subTest(reply=reply):
                client, port, _ = self.client(b"ATPC\r", reply)
                first = client.close_restore()
                self.assertEqual(len(first["errors"]), 1)
                self.assertTrue(first["errors"][0].startswith("ATPC:at-failed:"))
                original = list(first["errors"])
                first["errors"].clear()
                self.assertEqual(client.close_restore()["errors"], original)
                self.assertEqual(port.writes, [b"ATPC\r"])
                self.assertTrue(port.closed)

    def test_adapter_preflight_rejects_unclean_settings_too(self):
        for reply in self.bad_replies:
            with self.subTest(reply=reply):
                self.assertFalse(command_accepted("ATCSM0", reply.decode("latin-1")))

    def test_adapter_preflight_accepts_single_matching_echo_only(self):
        for text in ("OK", "OK\r>", "ATCSM0\rOK\r>", "at csm 0\rOK\r\n>"):
            with self.subTest(text=text):
                self.assertTrue(command_accepted("ATCSM0", text))

