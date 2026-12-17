"""Signs one Windows binary in place with SSL.com eSigner (CodeSignTool).

Tauri calls this for the app .exe, the installers and the uninstaller (see bundle.windows.signCommand,
which CI sets up only when the SSL.com secrets exist). Fails loudly so an unsigned build never ships
looking signed. Mirrors the signing flow that works in orca: the one-time code goes in on stdin.

Env: CODESIGNTOOL_DIR, SSLCOM_USERNAME, SSLCOM_PASSWORD, SSLCOM_CREDENTIAL_ID, SSLCOM_TOTP_SECRET
"""

import base64
import glob
import hashlib
import hmac
import os
import struct
import subprocess
import sys
import time


def totp(secret: str, now: float | None = None) -> str:
    secret = secret.replace(" ", "").upper()
    secret += "=" * (-len(secret) % 8)
    key = base64.b32decode(secret)
    counter = int((now if now is not None else time.time()) // 30)
    digest = hmac.new(key, struct.pack(">Q", counter), hashlib.sha1).digest()
    offset = digest[-1] & 0x0F
    code = (struct.unpack(">I", digest[offset : offset + 4])[0] & 0x7FFFFFFF) % 1_000_000
    return f"{code:06d}"


def sign(path: str) -> None:
    tool_dir = os.environ["CODESIGNTOOL_DIR"]
    jar = glob.glob(os.path.join(tool_dir, "jar", "code_sign_tool-*.jar"))[0]
    for attempt in range(1, 4):
        # A code can only be used once; wait for a fresh 30-second window between attempts.
        if attempt > 1:
            time.sleep(31 - time.time() % 30)
        result = subprocess.run(
            [
                "java", "-jar", jar, "sign",
                f"-username={os.environ['SSLCOM_USERNAME']}",
                f"-password={os.environ['SSLCOM_PASSWORD']}",
                f"-credential_id={os.environ['SSLCOM_CREDENTIAL_ID']}",
                f"-input_file_path={os.path.abspath(path)}",
                "-override=true",
            ],
            input=totp(os.environ["SSLCOM_TOTP_SECRET"]) + "\n",
            text=True,
            capture_output=True,
            cwd=tool_dir,  # CodeSignTool reads conf/code_sign_tool.properties relative to cwd
        )
        out = result.stdout + result.stderr
        # CodeSignTool can exit 0 on failure, so also require its success message.
        if result.returncode == 0 and "signed successfully" in out.lower():
            print(f"Signed {path}")
            return
        print(f"Signing attempt {attempt} for {path} failed:\n{out}", file=sys.stderr)
    sys.exit(f"Could not sign {path}")


if __name__ == "__main__":
    if len(sys.argv) == 2 and sys.argv[1] == "--self-test":
        # RFC 6238 test vector (SHA-1, 59s → 94287082 truncated to 6 digits: 287082).
        assert totp(base64.b32encode(b"12345678901234567890").decode(), 59) == "287082"
        print("ok")
    else:
        sign(sys.argv[1])
