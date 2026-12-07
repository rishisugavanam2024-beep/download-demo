# Windows, PowerShell 7 with .NET 8+. Keep the server running locally.
param([switch]$Register,[string]$Package,[switch]$Raw,[string]$Portal='http://127.0.0.1:8764')
$ErrorActionPreference='Stop'
$provider=[Security.Cryptography.CngProvider]::new('Microsoft Platform Crypto Provider')
$name='DownloadMod.SampleLibrary.v1'
if(-not [Security.Cryptography.CngKey]::Exists($name,$provider)){
  if(-not $Register){throw 'Register this Windows TPM first.'}
  $opts=[Security.Cryptography.CngKeyCreationParameters]::new()
  $opts.Provider=$provider
  $opts.Parameters.Add([Security.Cryptography.CngProperty]::new('Length',[BitConverter]::GetBytes([int]2048),[Security.Cryptography.CngPropertyOptions]::None))
  $opts.ExportPolicy=[Security.Cryptography.CngExportPolicies]::None
  $opts.KeyUsage=[Security.Cryptography.CngKeyUsages]::Decryption
  $key=[Security.Cryptography.CngKey]::Create([Security.Cryptography.CngAlgorithm]::Rsa,$name,$opts)
}else{$key=[Security.Cryptography.CngKey]::Open($name,$provider)}
$rsa=[Security.Cryptography.RSACng]::new($key)
$spki=[Convert]::ToBase64String($rsa.ExportSubjectPublicKeyInfo())
if($Register){$spki;return}
$p=Get-Content -Raw -LiteralPath $Package | ConvertFrom-Json
$token=Invoke-RestMethod -Method Post -Uri "$Portal/unlock" -ContentType 'application/json' -Body (@{lic=$p.lic;sig=$p.sig;spki=$spki}|ConvertTo-Json)
$meta=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($p.lic))|ConvertFrom-Json
$bytes=[Convert]::FromBase64String($p.data)
$keyBytes=$rsa.Decrypt([Convert]::FromBase64String($token.wrapped),[Security.Cryptography.RSAEncryptionPadding]::OaepSHA256)
$plain=[byte[]]::new($bytes.Length)
$aes=[Security.Cryptography.AesGcm]::new($keyBytes,16)
try{
  $aes.Decrypt([Convert]::FromBase64String($meta.iv),$bytes,[Convert]::FromBase64String($meta.tag),$plain)
  if($Raw){$out=[Console]::OpenStandardOutput();$out.Write($plain,0,$plain.Length)}
  else{"Unlocked $($meta.name) in memory ($($plain.Length) bytes)."}
}finally{$aes.Dispose();[Array]::Clear($plain,0,$plain.Length);[Array]::Clear($keyBytes,0,$keyBytes.Length);$rsa.Dispose();$key.Dispose()}
