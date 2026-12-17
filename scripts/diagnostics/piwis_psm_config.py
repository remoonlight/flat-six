"""Read the retained PSM configuration values from supplied original bytes.

The original CTSConfig flattens every value to short-name.value[index], keeps
the XML text, and uses HashMap overwrite semantics. Its unit values are opaque
XMLBeans objects; this reader rejects those instead of converting them to text.
The pinned PSM file has no units. No path lookup, vendor engine, file write,
embedded building block, MCD or vehicle operation runs here.
"""
from __future__ import annotations

import hashlib
import xml.etree.ElementTree as ET

from .piwis_java import inspect_class
from .piwis_psm_flow import FLOW_SHA256
from .piwis_psm_roller import SOURCE_CONFIG_SHA256
from .piwis_research import xml


_CLASS_SHA256 = "33b72e654720dfc579d1895254b2c3c61355aed71e4b8d1463682e87be65c41c"
_SCHEMA_SHA256 = "37d07392a676a0ecdc30cd1fd7204fc854756569e58c2aa2e384a0f1fcbe5842"
_METHOD_SHA256 = "4c3d59af4640ddb140097de36f062c15a14d071b78a496fca6cea9ae5cae6bbf"
_NS = "{ctsconfig.xml.pidt.dsa.de}"
CONFIG_FILENAME = "psm_rollenmodus_config.xml"


def _read_values(raw: bytes) -> dict[str, str]:
    """Supported XML subset, also used for isolated source comparisons.

    Project validation is stricter than the original unvalidated XMLBeans
    getters: malformed shape, nil/structured strings and unit objects reject
    the complete read. It never returns a partial or previous map on failure.
    """
    if type(raw) is not bytes:
        raise ValueError("psm-config-bytes-required")
    try:
        root = xml(raw)
    except (ET.ParseError, ValueError) as error:
        raise ValueError("psm-config-xml-invalid") from error
    if root.tag != _NS + "cts":
        raise ValueError("psm-config-root")
    collections = root.findall(_NS + "config-variables")
    if len(collections) > 1:
        raise ValueError("psm-config-duplicate-collection")
    result = {}
    if not collections:
        return result
    for param in collections[0]:
        if not isinstance(param.tag, str):
            continue
        if param.tag != _NS + "param":
            raise ValueError("psm-config-parameter-shape")
        if param.find(_NS + "unit") is not None:
            raise ValueError("psm-config-unit-object-unsupported")
        names = param.findall(_NS + "short-name")
        if len(names) != 1 or names[0].attrib or list(names[0]):
            raise ValueError("psm-config-short-name-shape")
        name = names[0].text or ""
        for index, value in enumerate(param.findall(_NS + "value")):
            if value.attrib or list(value):
                raise ValueError("psm-config-string-shape")
            result[f"{name}.value[{index}]"] = value.text or ""
    return result


class PsmRollerSourceConfig:
    def __init__(self, config: bytes, *, workflow: bytes, reader_class: bytes, schema_jar: bytes):
        for raw, expected in ((config, SOURCE_CONFIG_SHA256), (workflow, FLOW_SHA256),
                              (reader_class, _CLASS_SHA256), (schema_jar, _SCHEMA_SHA256)):
            if type(raw) is not bytes or hashlib.sha256(raw).hexdigest() != expected:
                raise ValueError("psm-config-source-fingerprint")
        parsed = inspect_class(reader_class)
        if parsed["name"] != "de/dsa/pidt/xml/CTSConfig":
            raise ValueError("psm-config-reader-identity")
        method = next((m for m in parsed["methods"] if m["name"] == "getCtsConfigMap"
                       and m["descriptor"] == "()Ljava/util/HashMap;"), None)
        if method is None or method["codeSha256"] != _METHOD_SHA256:
            raise ValueError("psm-config-reader-method")
        values = _read_values(config)
        if not values:
            raise ValueError("psm-config-source-empty")
        self._values = tuple(values.items())

    def values_for_filename(self, filename: str) -> dict[str, str]:
        """Return a fresh map for this exact source filename; no path fallback."""
        if type(filename) is not str or filename != CONFIG_FILENAME:
            raise ValueError("psm-config-filename-unmatched")
        return dict(self._values)
