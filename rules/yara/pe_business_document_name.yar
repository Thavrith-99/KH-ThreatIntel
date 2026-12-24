rule KHTI_PE_Business_Document_Name
{
    meta:
        author = "Sroas Thavrith (KH-ThreatIntel)"
        date = "2026-12-23"
        description = "Windows program that contains a file name made to look like a business document, such as Salary Schedule.exe"
        reference = "https://www.khmertimeskh.com/501979323/cambodia-warns-of-malicious-telegram-links-files-and-account-theft/"
        attack_id = "T1036.005"
        known_false_positives = "Real payroll or planning tools that use these exact names; security tools that list them"
    strings:
        // Not confirmed yet: these four names must still be checked against the article in "reference".
        $a = "Salary Schedule.exe" ascii wide nocase
        $b = "Business Plan.exe" ascii wide nocase
        $c = "View Privately.exe" ascii wide nocase
        $d = "Latest National News.exe" ascii wide nocase
    condition:
        uint16(0) == 0x5a4d and uint32(uint32(0x3c)) == 0x00004550 and any of them
}
