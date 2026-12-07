# Fieldwork sample library
Start with Node.js 22+ using `node server.mjs` in this folder. Open http://127.0.0.1:8764. The server binds to loopback. The bundled samples require no package install. Use only these synthetic fixtures. The local operator owns the samples and server keys. Do not distribute the server directory to simulate sharing a download.

## Test access
1. Download either sample for a format and choose the resulting .fieldpack under **Open a downloaded package**. Keep the server running. Supported browser media and text render directly; other formats show their verified, decrypted byte count and initial bytes. Actual PDF/video rendering also depends on browser support.
2. Copy that **same downloaded file** into a second browser profile using the same portal URL. Opening should be denied. The second profile can request a *new* demo package because this test catalogue has open enrolment.
3. Select the 60-second test licence and download again. Wait one minute and reopen. The server denies release of the key. Altering the signed licence or encrypted payload also prevents opening. The standard dataset deadline is three calendar years from issuer setup, shared by all standard downloads.
4. The issuer persists under .local-state. Use the same issuer for both profiles. Removing issuer state invalidates previous downloads. Clearing browser storage loses that profile's key.

## Windows TPM
Run the server on the Windows test machine. Use PowerShell 7.4+ and a device supporting RSA-OAEP-SHA256 in Microsoft Platform Crypto Provider. Download the helper and run `pwsh -File ./windows-tpm.ps1 -Register`. Select Windows TPM and paste the printed public key before downloading. Run `pwsh -File ./windows-tpm.ps1 -Package ./north-ridge.png.fieldpack` to verify and decrypt in memory. The helper explicitly requests non-exportable hardware-provider storage. The portal accepts a pasted public key without remote TPM attestation. The option label alone cannot prove the submitted key came from hardware.

## Training
On Windows, macOS or Linux run `node training.mjs --register` and paste the public key under **Training software key**. This optional mode uses an exportable local software private key in the user's .fieldwork-demo folder. Keep it private. Download a training-bound package. For example, from this directory run:
```sh
node training.mjs /path/to/north-ridge.csv.fieldpack | python3 -c "import csv,sys; print(list(csv.DictReader(sys.stdin))[:2])"
```
An arbitrary training program can consume the original bytes through stdin. The Windows TPM helper supports the same binary output with -Raw (use a binary-preserving pipeline). Each demo sample is decrypted in memory as one unit. Training scripts can save data they receive.

## Scope
Browser mode uses a non-exportable WebCrypto private key stored in IndexedDB. It demonstrates profile binding without claiming hardware attestation. Signed licences, server-side time checks, AES-GCM, and RSA-OAEP protect these demo packages. Once released, plaintext and previously captured keys cannot be recalled. Expiry denies new unlocks. The browser does not erase downloaded packages, external copies, or training outputs. Production portal accounts, Purview/media DRM provisioning, native viewer interoperability, and cross-machine hosting are outside this standalone demo. Ordinary apps cannot open .fieldpack directly. The catalogue covers the extensions shown, with no claim to cover every possible format or proprietary legacy format.

Run `node verify.mjs` with the server running for the cryptographic roundtrip and expiry checks.

## Open any catalogue format from Finder
The Finder selector lists both samples for every extension. Only enable a download after testing a real DRM-protected artifact in the named Mac app using authorised and unauthorised accounts, required expiry and usage restrictions. Verify device binding separately. Confirm the actual format is preserved. A generic wrapper which exports plaintext is unsuitable for enforcing restrictions in an ordinary app.

Store validated artifacts in `.local-state/native/`. Its operator-managed `approved.json` maps each original sample name to an object with the protected artifact basename (`file`), the compatible Mac application (`viewer`), and its lowercase SHA-256 digest (`sha256`). Pinning the digest prevents accidentally serving a changed artifact. Identical raw sample bytes are rejected. The issuer and viewer enforce the embedded licence. The server cannot establish DRM validity by inspecting the filename or hash. Unprovisioned or unverified samples have disabled Finder downloads. The legacy JPG route remains for previously provisioned issuer files.

## Native Windows and Linux files
The desktop selector checks availability separately on Windows, Linux and macOS. For approved.json records, add a platforms array such as ["windows"] after verifying the original format, viewer permissions, expiry and recipient access on that OS. Existing records without platforms remain macOS-only. A tested viewer is a compatibility example; there is no app allowlist.

For organisations already licensed to issue Purview content, protect-windows-samples.ps1 prepares protected copies of both samples for JPG, JPEG, PNG, TIF, TIFF, TXT, XML, PDF, DOCX, PPTX and XLSX. Run it on the issuer's Windows machine with -LabelId and a new -OutputDirectory, using a published encryption label configured for the intended recipients and deadline. Confirm allowed/denied opening in the actual viewer before registering those files. The script stages synthetic files and does not change the originals. End users do not run this script. No tenant credentials are included.

## Companion desktop repository

Fieldwork Viewer is distributed from its own repository. Start this portal with
Node.js 22+ and `node server.mjs`. The viewer can connect to the same issuer.
Attach desktop builds to Releases in the viewer repository. To serve those ZIPs
from the local test portal, place them in the ignored releases directory using
the filenames expected by the download routes. Keep .local-state private.
