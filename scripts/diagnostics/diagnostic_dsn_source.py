"""Pinned ordinary-diagnosis DSN caller context; never current ECU eligibility.

PorscheDiagnoseMain enters an unnamed menu, which reads the one-byte iComCmt
object and forwards it to GetOdxXmlDsnInfoEx. Runtime bytes must be explicit;
neither the ELF GOT word nor the BSS initial value supplies current context.
"""
import hashlib

from .x431_definition_binding import audit_dsn_route_context
from .x431_version_response import SYSP_SHA256


def _caller_source(blob):
    if type(blob) is not bytes or hashlib.sha256(blob).hexdigest() != SYSP_SHA256:
        raise ValueError('diagnostic-dsn-source-unreviewed')
    from .x431_native_binding import _Elf
    elf = _Elf(blob)
    main = [s for s in elf.symbols if s['name'] == 'PorscheDiagnoseMain' and s['section']]
    selector = [s for s in elf.symbols if s['section'] and
                s['name'].startswith('_Z18GetOdxXmlDsnInfoEx')]
    if (len(main) != 1 or main[0]['type'] != 2 or main[0]['va'] != 0x19701
            or main[0]['bytes'] != 544 or len(selector) != 1
            or selector[0]['type'] != 2 or selector[0]['va'] != 0x2c645
            or selector[0]['bytes'] != 1784):
        raise ValueError('diagnostic-dsn-source-entry-unreviewed')
    regions = []
    for at, size, digest in [
            (0x1984e, 4, '150a12c7919681cdbf7327c9766c84744720171c76fee1b69151777c0296dc30'),
            (0x1a6a4, 58, 'adb11285fc94156fd9f2bd3d3545f26434f12dbedf085eacdbbf97524a32cfc0')]:
        if hashlib.sha256(elf.raw(at, size)).hexdigest() != digest:
            raise ValueError('diagnostic-dsn-source-call-chain-unreviewed')
        regions.append(dict(entry=at, bytes=size, sha256=digest))
    binding = elf.relocations.get(0x64ae8)
    symbol = (binding or {}).get('symbol', {})
    if (not binding or binding['type'] != 21 or symbol.get('name') != 'iComCmt'
            or symbol.get('type') != 1 or symbol.get('bytes') != 1
            or symbol.get('va') != 0x66110):
        raise ValueError('diagnostic-dsn-source-global-unreviewed')
    return dict(caller='PorscheDiagnoseMain', syspSourceSha256=SYSP_SHA256,
                sourceEntry=0x19700, sourceViaEntry=0x1a5c0,
                sourceOuterCallSite=0x1984e, sourceByteReadSite=0x1a6be,
                sourceArgumentMoveSite=0x1a6d8, sourceSelectorCallSite=0x1a6da,
                sourceSelectorPltTarget=0x17c50, sourceSelectorDefinitionCandidate=0x2c644,
                sourceGlobalName='iComCmt', sourceGlobalBytes=1,
                sourceGlobalGotSlot=0x64ae8, sourceGlobalObjectAddress=0x66110,
                sourceGlobalIsBss=True,
                sourceByteReadAndSelectorCallAreInViaEntry=True, sourceRegions=regions,
                onDiskGotWordIsRuntimeByte=False, actualLoaderBindingQualified=False,
                actualGlobalByteQualified=False, actualCurrentResponseMapQualified=False,
                actualCallerChainQualified=False)


def audit_diagnostic_dsn_context(blob, route_id, flags, system_key, context):
    """Apply existing family13 route predicates with an exact caller origin.

    These are explicit modeled/current observations supplied by the caller, not
    values recovered from an on-disk library. This helper never acquires them.
    """
    if (type(context) is not dict or set(context) != {'iComCmtByte', 'token63dByte'}
            or any(type(value) is not int or not 0 <= value <= 255
                   for value in context.values())):
        raise ValueError('diagnostic-dsn-context-bytes-required')
    proof = _caller_source(blob)
    report = audit_dsn_route_context(route_id, flags, system_key,
        {'secondArgumentByte': context['iComCmtByte'], 'token63dByte': context['token63dByte']})
    report['explicitContext'] = {'caller': 'PorscheDiagnoseMain', **context}
    report['sourceCallerAudit'] = proof
    return report
