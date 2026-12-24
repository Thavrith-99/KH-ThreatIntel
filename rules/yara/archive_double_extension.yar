rule KHTI_Archive_Double_Extension
{
    meta:
        author = "Sroas Thavrith (KH-ThreatIntel)"
        date = "2026-12-23"
        description = "ZIP holding a program whose name pretends to be a document, such as Salary.pdf.exe"
        reference = "https://attack.mitre.org/techniques/T1036/007/"
        attack_id = "T1036.007"
        known_false_positives = "Archives of security training material or badly named installers"
    strings:
        // Local file header, 26 fixed bytes, name length, extra length, then the name.
        $name = /PK\x03\x04[\x00-\xff]{26}[^\x00-\x1f]{1,120}\.(pdf|docx?|xlsx?|pptx?|jpe?g|png|txt)\.(exe|scr|com|bat|cmd|pif|vbs|js|msi|lnk)/ nocase
    condition:
        uint32(0) == 0x04034b50 and $name
}
