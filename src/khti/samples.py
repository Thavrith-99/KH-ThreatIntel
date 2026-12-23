"""Harmless byte strings for rule tests. Built in memory; none can run.

The "PE" samples hold only a header marker and text, with no code or sections.
"""

from __future__ import annotations

import io
import zipfile


def fake_pe(text: str = "") -> bytes:
    header = bytearray(0x80)
    header[0:2] = b"MZ"
    header[0x3C:0x40] = (0x80).to_bytes(4, "little")
    return bytes(header) + b"PE\0\0" + b"\0" * 32 + text.encode("utf-16-le")


def zip_with(name: str) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        z.writestr(zipfile.ZipInfo(name, (2026, 1, 1, 0, 0, 0)), b"harmless text")
    return buf.getvalue()


# rule id -> (files it must match, files it must not match)
SAMPLES: dict[str, tuple[list[bytes], list[bytes]]] = {
    "KHTI_Archive_Double_Extension": (
        [zip_with("Salary.pdf.exe"), zip_with("HR/Business Plan.DOCX.scr")],
        [zip_with("Salary.pdf"), zip_with("setup.exe"), b"Salary.pdf.exe is a bad name"],
    ),
    "KHTI_PE_Business_Document_Name": (
        [fake_pe("OriginalFilename\0Salary Schedule.exe"), fake_pe("Business Plan.exe")],
        [fake_pe("OriginalFilename\0notepad.exe"), b"Salary Schedule.exe", b"MZ is only text"],
    ),
}
