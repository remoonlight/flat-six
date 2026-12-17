"""Offline diagnostic primitive metadata for the pinned 9x1 native kernel.

State and transition references carry a byte-counted attribute vector. Reading
them as ordinary references shifts subsequent fields. This reader preserves
that vector; it does not resolve a state, authorize a session, or run a service.
The response-suppression branch has not been qualified and remains rejected.
"""
from .piwis_database import RECORD_LIMIT
from .piwis_parameters import Reader, UnsupportedLayout, base_parameter_fields
from .piwis_tables import row_named_fields

SOURCE_KERNEL_SHA256 = '917bf402b50652476d5e30318ae918bc2bde0e35d0b03eeb52c3d1ac207cde0b'
SOURCE_EVIDENCE_RVAS = {
    'diagComPrimitiveLoader': 0x132310,
    'stateCollectionLoader': 0xf6b90,
    'stateCollectionBody': 0xdb9c0,
    'transitionCollectionLoader': 0xf6bb0,
    'transitionCollectionBody': 0xdbcc0,
    'attributedReferenceLoader': 0x6d990,
    'ecuStateLoader': 0x148310,
    'ecuStateChartLoader': 0x146c00,
    'ecuStateTransitionLoader': 0x1493e0,
    'sourceStateReferenceGetter': 0x149230,
    'targetStateReferenceGetter': 0x1492d0,
    'tableParameterLoader': 0x1c3870,
    'namedStreamLookup': 0x919d0,
    'namedStreamConstructor': 0x91130,
}
COLLECTION_LIMIT = 4096


def _named_references(reader, *, attributed):
    count = reader.uint(2)
    if count > COLLECTION_LIMIT:
        raise UnsupportedLayout('service-reference-count-limit')
    items = []
    for _ in range(count):
        name = reader.string('AStringData')
        if name.get('nullReference'):
            raise UnsupportedLayout('null-service-reference-name')
        items.append({'name': name, 'reference': reader.reference(attributed=attributed)})
    return {'declaredCount': count, 'items': items}


def diag_com_metadata(raw, start, tables, *, kernel_sha256):
    """Read a diagnostic-primitive body; return its end without scanning tails.

    The caller must establish the enclosing service type and body offset and
    check its own record framing. Unknown string IDs remain unresolved in the
    selected pool. Duplicate names and all attributes retain their source order.
    """
    if kernel_sha256 != SOURCE_KERNEL_SHA256:
        raise UnsupportedLayout('service-metadata-kernel-unqualified')
    if (not isinstance(raw, (bytes, bytearray)) or len(raw) > RECORD_LIMIT
            or type(start) is not int or start < 0 or start >= len(raw)):
        raise ValueError('service-metadata-input-bounds')
    reader = Reader(raw, start, tables)
    fields = {key: reader.string(pool) for key, pool in (
        ('id', 'AStringData'), ('longNameId', 'AStringData'),
        ('uniqueObjectId', 'AStringData'), ('description', 'UStringData'),
        ('longName', 'UStringData'), ('shortName', 'AStringData'))}
    fields['request'] = reader.reference() if reader.presence() else None
    for key in ('positiveResponses', 'negativeResponses', 'functionalClasses'):
        fields[key] = _named_references(reader, attributed=False)
    fields['semantic'] = reader.string('AStringData')
    fields['transmissionModeRaw'] = reader.uint(2)
    fields['apiExecutable'] = bool(reader.presence())
    fields['noOperation'] = bool(reader.presence())
    fields['diagnosticClassRaw'] = reader.uint(1)
    fields['transitions'] = _named_references(reader, attributed=True)
    fields['states'] = _named_references(reader, attributed=True)
    if reader.presence():
        raise UnsupportedLayout('service-response-suppression-unqualified')
    fields['responseSuppression'] = False
    return {'sourceKernelSha256': kernel_sha256, 'start': start, 'end': reader.pos,
            'fields': fields, 'stateBindingsVerified': False,
            'executionEnabled': False, 'deviceIO': False, 'vehicleIO': False}


def ecu_state_metadata(raw, tables, *, kernel_sha256):
    """Read complete state, chart, or transition records, including framing.

    References remain source declarations. Neither a SESSION label nor a
    chart's initial state proves the vehicle's current diagnostic session.
    Transition condition objects have not been qualified and are rejected.
    """
    if kernel_sha256 != SOURCE_KERNEL_SHA256:
        raise UnsupportedLayout('service-metadata-kernel-unqualified')
    if not isinstance(raw, (bytes, bytearray)) or not 2 <= len(raw) <= RECORD_LIMIT:
        raise ValueError('ecu-state-input-bounds')
    reader = Reader(raw, 0, tables)
    kind = reader.uint(2)
    if kind not in (0x1a0, 0x1a3, 0x1ac):
        raise UnsupportedLayout('ecu-state-record-type-unqualified')
    fields = {key: reader.string(pool) for key, pool in (
        ('description', 'UStringData'), ('longName', 'UStringData'),
        ('shortName', 'AStringData'), ('id', 'AStringData'),
        ('longNameId', 'AStringData'), ('uniqueObjectId', 'AStringData'))}
    if kind == 0x1a0:
        fields['transitions'] = _named_references(reader, attributed=True)
    elif kind == 0x1a3:
        fields['semantic'] = reader.string('AStringData')
        fields['states'] = _named_references(reader, attributed=True)
        fields['initialStateName'] = reader.string('AStringData')
        fields['transitions'] = _named_references(reader, attributed=True)
    else:
        fields['sourceState'] = reader.reference(attributed=True)
        fields['targetState'] = reader.reference(attributed=True)
        if reader.presence():
            raise UnsupportedLayout('ecu-state-transition-condition-unqualified')
        fields['conditionPresent'] = False
    if reader.take(3) != b'#>\0' or reader.pos != len(raw):
        raise UnsupportedLayout('ecu-state-record-framing')
    return {'sourceKernelSha256': kernel_sha256, 'recordType': kind,
            'end': reader.pos, 'fields': fields, 'stateBindingsVerified': False,
            'executionEnabled': False, 'deviceIO': False, 'vehicleIO': False}


def table_row_stream_metadata(raw, start, tables, *, kernel_sha256):
    """Read the qualified A/B named substreams of a table parameter.

    The enclosing reader owns the fixed-field layout and must establish start.
    These source fields describe an API flag and empty precondition references;
    they neither authorize execution nor resolve vehicle conditions. Richer
    precondition bodies and other named streams remain rejected.
    """
    if kernel_sha256 != SOURCE_KERNEL_SHA256:
        raise UnsupportedLayout('service-metadata-kernel-unqualified')
    if (not isinstance(raw, (bytes, bytearray)) or not 2 <= len(raw) <= RECORD_LIMIT
            or type(start) is not int or not 2 <= start < len(raw)):
        raise ValueError('table-row-stream-input-bounds')
    if int.from_bytes(raw[:2], 'little') != 0xac:
        raise UnsupportedLayout('table-row-stream-record-type-unqualified')
    fields = row_named_fields(raw, start, tables)
    return {'sourceKernelSha256': kernel_sha256, 'start': start, 'end': len(raw),
            'fields': fields, 'enclosingRowLayoutVerified': False,
            'executionEnabled': False, 'deviceIO': False, 'vehicleIO': False}


def table_parameter_metadata(raw, tables, *, kernel_sha256):
    """Read reference-valued table rows with empty audience/precondition data.

    Reuse the established parameter and named-stream readers, with the current
    kernel bound explicitly. Rich audience objects, defaults, inline coded
    types and nonempty preconditions require their own source qualification.
    Resolving a DOP reference and constructing a wire request remain separate.
    """
    if kernel_sha256 != SOURCE_KERNEL_SHA256:
        raise UnsupportedLayout('service-metadata-kernel-unqualified')
    if not isinstance(raw, (bytes, bytearray)) or not 2 <= len(raw) <= RECORD_LIMIT:
        raise ValueError('table-parameter-input-bounds')
    reader = Reader(raw, 0, tables)
    if reader.uint(2) != 0xac:
        raise UnsupportedLayout('table-parameter-record-type-unqualified')
    key = reader.string('UStringData')
    if any(reader.presence() for _ in range(3)):
        raise UnsupportedLayout('table-parameter-audience-unqualified')
    fixed = base_parameter_fields(reader)
    if (fixed['nativeFlags'] not in (8, 0x28) or fixed['parameterType'] != 0x7001
            or fixed['nativeDataType'] != 27):
        raise UnsupportedLayout('table-parameter-reference-layout-unqualified')
    start = reader.pos
    named = table_row_stream_metadata(raw, start, tables, kernel_sha256=kernel_sha256)
    return {'sourceKernelSha256': kernel_sha256, 'recordType': 0xac,
            'key': key, 'fixedFields': fixed, 'fixedFieldsEnd': start,
            'namedFields': named['fields'], 'end': len(raw),
            'referenceBindingsVerified': False, 'runtimeConstructionQualified': False,
            'executionEnabled': False, 'deviceIO': False, 'vehicleIO': False}
