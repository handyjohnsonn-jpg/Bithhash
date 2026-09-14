from pathlib import Path

path = Path("dashboard.html")
source = path.read_text(encoding="utf-8")

old_copy = """        function copyReferralLink() {
            const referralLink = document.getElementById('referral-link-text').textContent;
            if (!referralLink || referralLink === 'Loading referral link...' || referralLink === 'Not available') {
                showNotification('error', 'Link Not Available', 'Referral link is still loading or unavailable.');
                return;
            }
            if (navigator.clipboard && window.isSecureContext) {
                navigator.clipboard.writeText(referralLink).then(() => showCopySuccess()).catch(err => fallbackCopyText(referralLink));
            } else {
                fallbackCopyText(referralLink);
            }
        }"""
new_copy = """        async function copyReferralLink() {
            const referralLinkElement = document.getElementById('referral-link-text');
            if (!referralLinkElement) return;
            let referralLink = referralLinkElement.textContent.trim();
            if (!referralLink || referralLink === 'Loading referral link...' || referralLink === 'Not available') {
                try {
                    if (typeof loadUserData === 'function') await loadUserData();
                } catch (_) {}
                referralLink = referralLinkElement.textContent.trim();
            }
            if (!referralLink || referralLink === 'Loading referral link...' || referralLink === 'Not available') {
                showNotification('error', 'Link Not Available', 'Your referral link could not be loaded. Please try again in a moment.');
                return;
            }
            if (navigator.clipboard && window.isSecureContext) {
                navigator.clipboard.writeText(referralLink).then(() => showCopySuccess()).catch(() => fallbackCopyText(referralLink));
            } else {
                fallbackCopyText(referralLink);
            }
        }"""
if old_copy not in source:
    raise SystemExit("copyReferralLink block not found")
source = source.replace(old_copy, new_copy, 1)

marker = "const response = await fetch('https://bithash-backend-hz1a.onrender.com/api/convert', {"
start = source.find(marker)
if start < 0:
    raise SystemExit("conversion fetch block not found")
response_end = source.find("const data = await response.json();", start)
if response_end < 0:
    raise SystemExit("conversion response parser not found")
guard = "if (response.status === 401 || response.status === 403)"
guard_start = source.rfind(guard, start, response_end)
if guard_start < 0:
    raise SystemExit("conversion session guard not found")
line_start = source.rfind("                ", start, guard_start)
old_end = response_end + len("const data = await response.json();")
replacement = """                const data = await response.json().catch(() => ({}));
                if (response.status === 401) {
                    if (data.requires2FA) {
                        throw new Error(data.message || 'Two-factor authentication is required for this conversion.');
                    }
                    handleSessionExpired();
                    throw new Error('Session expired. Please log in again.');
                }
                if (response.status === 403) {
                    throw new Error(data.message || 'Conversion is not authorized.');
                }"""
source = source[:line_start] + replacement + source[old_end:]
path.write_text(source, encoding="utf-8")
print("dashboard.html patched")
