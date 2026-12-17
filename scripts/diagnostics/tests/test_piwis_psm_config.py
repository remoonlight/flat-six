import hashlib
import unittest
from unittest.mock import patch

from scripts.diagnostics import piwis_psm_config as source


def document(content=""):
    return ('<cts xmlns="ctsconfig.xml.pidt.dsa.de">' + content + '</cts>').encode()


def param(name="key", values=("first", "second")):
    return '<param><short-name>' + name + '</short-name><type>String</type>' + ''.join(
        '<value>' + value + '</value>' for value in values) + '</param>'


class PiwisPsmConfigTests(unittest.TestCase):
    def reader(self, *, bad_method=False, bad_identity=False):
        raw = document('<config-variables>' + param() + '</config-variables>')
        pins = {name: hashlib.sha256(value).hexdigest() for name, value in (
            ('SOURCE_CONFIG_SHA256', raw), ('FLOW_SHA256', b'workflow'),
            ('_CLASS_SHA256', b'class'), ('_SCHEMA_SHA256', b'schema'))}
        parsed = dict(name='wrong' if bad_identity else 'de/dsa/pidt/xml/CTSConfig', methods=[dict(
            name='getCtsConfigMap', descriptor='()Ljava/util/HashMap;',
            codeSha256='changed' if bad_method else source._METHOD_SHA256)])
        with patch.multiple(source, **pins), patch.object(source, 'inspect_class', return_value=parsed):
            return source.PsmRollerSourceConfig(raw, workflow=b'workflow', reader_class=b'class', schema_jar=b'schema')

    def test_all_values_and_empty_values_keep_order_and_exact_text(self):
        raw = document('<config-variables>' + param(values=('  a &#xD; b  ', '', 'Grüße &amp; 中文')) + '</config-variables>')
        self.assertEqual(source._read_values(raw), {'key.value[0]': '  a \r b  ', 'key.value[1]': '',
                                                  'key.value[2]': 'Grüße & 中文'})

    def test_duplicate_short_names_overwrite_only_present_indexes(self):
        raw = document('<config-variables>' + param(values=('old0', 'old1')) + param(values=('new0',)) + '</config-variables>')
        self.assertEqual(source._read_values(raw), {'key.value[0]': 'new0', 'key.value[1]': 'old1'})

    def test_empty_collections_and_parameters_without_values_return_no_entries(self):
        for content in ('', '<config-variables/>', '<config-variables>' + param(values=()) + '</config-variables>'):
            self.assertEqual(source._read_values(document(content)), {})

    def test_names_are_not_normalized_or_inferred_from_description(self):
        raw = document('<config-variables>' + param(name=' .[x] ', values=('value',)) + '</config-variables>')
        self.assertEqual(source._read_values(raw), {' .[x] .value[0]': 'value'})
        with self.assertRaisesRegex(ValueError, 'short-name-shape'):
            source._read_values(document('<config-variables><param><description>name</description><value>x</value></param></config-variables>'))

    def test_comments_and_processing_instructions_do_not_become_values(self):
        raw = document('<config-variables><!--comment-->' + param(values=('a',)) + '<?ignored value?></config-variables>')
        self.assertEqual(source._read_values(raw), {'key.value[0]': 'a'})

    def test_unit_objects_are_rejected_instead_of_becoming_strings(self):
        for unit in ('<unit/>', '<unit>bar</unit>', '<unit><label>bar</label></unit>'):
            with self.assertRaisesRegex(ValueError, 'unit-object-unsupported'):
                source._read_values(document('<config-variables>' + param().replace('</param>', unit + '</param>') + '</config-variables>'))

    def test_invalid_or_unsupported_xml_never_returns_a_partial_map(self):
        for raw in (b'<cts', b'<cts/>', document('<config-variables/><config-variables/>'),
                    document('<config-variables><other/></config-variables>'),
                    document('<config-variables>' + param().replace('<value>first</value>', '<value><other/></value>') + '</config-variables>'),
                    document('<config-variables>' + param().replace('<value>first</value>', '<value xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:nil="true"/>') + '</config-variables>')):
            with self.assertRaises(ValueError): source._read_values(raw)
        with self.assertRaises(ValueError): source._read_values('text')

    def test_doctype_and_entities_are_rejected_in_utf8_and_utf16(self):
        xml = '<!DOCTYPE cts [<!ENTITY x "expanded">]><cts xmlns="ctsconfig.xml.pidt.dsa.de"/>'
        for raw in (xml.encode(), xml.encode('utf-16')):
            with self.assertRaisesRegex(ValueError, 'xml-invalid'): source._read_values(raw)

    def test_reader_returns_fresh_maps_and_requires_exact_filename(self):
        reader = self.reader(); data = reader.values_for_filename(source.CONFIG_FILENAME); data.clear()
        self.assertEqual(len(reader.values_for_filename(source.CONFIG_FILENAME)), 2)
        for filename in (None, '', 'PSM_Rollenmodus_config.xml', '../' + source.CONFIG_FILENAME,
                         'C:\\config\\' + source.CONFIG_FILENAME):
            with self.assertRaisesRegex(ValueError, 'filename-unmatched'): reader.values_for_filename(filename)

    def test_wrong_source_identity_methods_and_fingerprints_are_rejected(self):
        with self.assertRaisesRegex(ValueError, 'reader-identity'): self.reader(bad_identity=True)
        with self.assertRaisesRegex(ValueError, 'reader-method'): self.reader(bad_method=True)
        with self.assertRaisesRegex(ValueError, 'source-fingerprint'):
            source.PsmRollerSourceConfig(b'changed', workflow=b'workflow', reader_class=b'class', schema_jar=b'schema')


if __name__ == '__main__':
    unittest.main()
