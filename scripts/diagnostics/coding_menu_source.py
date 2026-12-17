"""Pinned X431 coding-menu field selectors; no transport or vehicle eligibility.

GetCodeCarData supplies the family index. GetCodeMenuData expands its ten-byte
rows into TOKEN arrays consumed by PorscheUseWriteCodeFunc. The two selector
bytes are retained as source values; this table alone supplies no field name,
legal edit, complete backup, session, write request or postcoding recipe.
"""
from copy import deepcopy
import hashlib
import struct

from .x431_coding_access import FILE_SHA256, LOGICAL_SHA256, RAW_SHA256

MENU_SHA256 = 'a8b0a1407883b72fedaa2e0be6c818a88f5f7754c089d6d8ab6788f678b21f58'


def _profile_field_matches(profile, selectors):
    """Retain every source-record match; neither group PID nor names select it."""
    records = []
    unsupported = []
    for group in (profile.get('coding') or {}).get('requestGroups', []):
        for field in group['fields']:
            try:
                raw = bytes.fromhex(field.get('originalPrefixHex', ''))
            except (TypeError, ValueError):
                raw = b''
            byte, bit = field.get('byteOffset'), field.get('bitOffset')
            if (len(raw) != 7 or type(byte) is not int or not -32768 <= byte <= 32767
                    or type(bit) is not int or not 0 <= bit <= 255):
                unsupported.append(field['sourceOffset'])
                continue
            records.append(dict(pid=int.from_bytes(raw[3:7], 'little'),
                                byteSelector=byte & 0xffff, bitSelector=bit,
                                sourceOffset=field['sourceOffset'],
                                sourceRecordIndex=field['sourceRecordIndex'],
                                originalReadSid=raw[0], readRequestHex=group['requestHex'],
                                nameCandidates=[deepcopy(n) for n in group.get('namedFields', [])
                                                if n.get('at') == field['sourceOffset']]))
    matches = []
    for selector in selectors:
        found = [deepcopy(r) for r in records
                 if (r['pid'], r['byteSelector'], r['bitSelector']) ==
                 (selector['pid'], selector['byteSelector'], selector['bitSelector'])]
        matches.append(dict(menuField=dict(selector), matches=found))
    return dict(selectorMatches=matches, unsupportedFieldRecords=unsupported,
                allSelectorsMatched=bool(matches) and all(r['matches'] for r in matches),
                everySelectorUnique=bool(matches) and all(len(r['matches']) == 1 for r in matches))


def _menu_tables(blob):
    """Structural reader, kept separate from the immutable source admission."""
    if len(blob) < 0x1d:
        raise ValueError('coding-menu-header-truncated')
    at = struct.unpack_from('<I', blob, 0x19)[0]
    if not 0x1d <= at < len(blob):
        raise ValueError('coding-menu-index-invalid')
    count = blob[at]
    if not 1 <= count <= 100 or at + 1 + count * 9 > len(blob):
        raise ValueError('coding-menu-index-truncated-or-overflow')
    families = []
    seen = set()
    for i in range(count):
        family, metadata, menu = struct.unpack_from('<BII', blob, at + 1 + i * 9)
        if family in seen or not at + 1 + count * 9 <= menu < len(blob):
            raise ValueError('coding-menu-family-ambiguous-or-offset-invalid')
        seen.add(family)
        rows = blob[menu]
        if rows > 100 or menu + 1 + rows * 10 > len(blob):
            raise ValueError('coding-menu-rows-truncated-or-overflow')
        fields = tuple((menu + 1 + j * 10,
                        *struct.unpack_from('<HIHBB', blob, menu + 1 + j * 10))
                       for j in range(rows))
        families.append((family, metadata, menu, fields))
    return tuple(families)


class CodingMenuSource:
    """Read exact raw selectors without equating family/system IDs to a car."""
    def __init__(self, logical):
        if (type(logical) is not bytes or len(logical) != 186584
                or hashlib.sha256(logical).hexdigest() != LOGICAL_SHA256):
            raise ValueError('coding-menu-source-unreviewed')
        self._families = _menu_tables(logical)

    def index(self):
        # Several original words exceed the source-file length. Keep them
        # opaque instead of treating every word as a file address.
        return [dict(familyId=family, metadataWord=metadata, sourceOffset=menu,
                     fieldSelectors=len(fields))
                for family, metadata, menu, fields in self._families]

    def resolve(self, family_id, system_selector, action_id):
        limits = ((family_id, 0xff), (system_selector, 0xffff), (action_id, 0xffffffff))
        if any(type(value) is not int or not 0 <= value <= limit for value, limit in limits):
            raise ValueError('coding-menu-selector-invalid')
        family = next((r for r in self._families if r[0] == family_id), None)
        if family is None:
            raise ValueError('coding-menu-family-missing')
        fields = [dict(sourceOffset=at, pid=pid, byteSelector=byte, bitSelector=bit)
                  for at, system, action, pid, byte, bit in family[3]
                  if (system, action) == (system_selector, action_id)]
        if not fields:
            raise ValueError('coding-menu-action-missing')
        return dict(kind='x431-coding-menu-source', familyId=family_id,
                    systemSelector=system_selector, actionId=action_id,
                    sourceFile='RESETSPEFUNMENU.BIN', sourceVersion='V24.58',
                    rawSha256=RAW_SHA256, logicalSha256=LOGICAL_SHA256,
                    fileSha256=FILE_SHA256, fields=fields,
                    vehicleApplicabilityQualified=False, codingWriteQualified=False,
                    codingRestoreQualified=False, executionEnabled=False)

    def profile_reference(self, menu_blob, *, generation, ecu_id, profile_id, action_id):
        """Correlate a canonical version with an exact target-menu node.

        MENU's complete downstream task word must match. Its low ECU byte is
        insufficient, including when another source family has a similar key.
        The immutable catalog supplies record prefixes and source annotations;
        an exact field match still establishes no current vehicle or recipe.
        """
        if (type(menu_blob) is not bytes or len(menu_blob) != 35223
                or hashlib.sha256(menu_blob).hexdigest() != MENU_SHA256):
            raise ValueError('coding-menu-target-source-unreviewed')
        if (generation not in ('981', '982') or type(ecu_id) is not int
                or not 0 <= ecu_id <= 255 or type(profile_id) is not str
                or type(action_id) is not int or not 0 <= action_id <= 0xffffffff):
            raise ValueError('coding-menu-profile-selector-invalid')
        from scripts.x431_re.menu import require_target_layout, walk_menu
        from .pdk_read import SOURCE_CATALOG, _source_profile
        walked = walk_menu(menu_blob)
        routes = require_target_layout(walked)
        nodes = [walked['nodes'][at] for at in routes['sys_select_children']
                 if walked['nodes'][at]['ecu_id'] == ecu_id]
        if len(nodes) != 1:
            raise ValueError('coding-menu-target-node-missing-or-ambiguous')
        node = nodes[0]
        reference = self.resolve(node['family'], node['down_task_u16'], action_id)
        profile = _source_profile(profile_id, ecu_id, generation=generation)
        if (profile.get('profileId') != profile_id or ecu_id not in profile.get('ecuIds', [])
                or generation not in profile.get('generations', [])):
            raise ValueError('coding-menu-profile-context-mismatch')
        return dict(**reference, generation=generation, ecuId=ecu_id, profileId=profile_id,
                    sourceCatalogId=SOURCE_CATALOG, sourceMenuSha256=MENU_SHA256,
                    sourceMenuOffset=node['off'], sourceMenuTaskWord=node['down_task_u16'],
                    sourceVersionReferenceOnly=True,
                    fullPerFunctionRecipeQualified=False,
                    **_profile_field_matches(profile, reference['fields']))
