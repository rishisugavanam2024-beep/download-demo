# Issuer-side only. Requires PurviewInformationProtection and a published encryption label.
param([Parameter(Mandatory=$true)][guid]$LabelId,[Parameter(Mandatory=$true)][string]$OutputDirectory)
$ErrorActionPreference='Stop'
Import-Module PurviewInformationProtection
if(Test-Path -LiteralPath $OutputDirectory){throw 'Choose a new output directory.'}
$out=(New-Item -ItemType Directory -Path $OutputDirectory).FullName
$exts=@('.jpg','.jpeg','.png','.tif','.tiff','.txt','.xml','.pdf','.docx','.pptx','.xlsx')
foreach($source in Get-ChildItem -LiteralPath (Join-Path $PSScriptRoot 'samples') -File){
  if($source.Extension -notin $exts){continue}
  $stage=(New-Item -ItemType Directory -Path (Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid()))).FullName
  try{
    $copy=Join-Path $stage $source.Name
    Copy-Item -LiteralPath $source.FullName -Destination $copy
    Set-FileLabel -Path $copy -LabelId $LabelId -ErrorAction Stop | Out-Null
    $artifacts=@(Get-ChildItem -LiteralPath $stage -File)
    if($artifacts.Count -ne 1){throw "Unexpected issuer output for $($source.Name)"}
    $artifact=$artifacts[0]
    $status=Get-FileStatus -Path $artifact.FullName
    if($status.IsRMSProtected -ne $true -or ($LabelId -ne $status.MainLabelId -and $LabelId -ne $status.SubLabelId)){throw "Required encryption label absent on $($source.Name)"}
    if($artifact.Extension -eq '.pfile'){throw "Generic protection does not establish native viewer enforcement for $($source.Name)"}
    Copy-Item -LiteralPath $artifact.FullName -Destination $out -ErrorAction Stop
  }finally{Remove-Item -LiteralPath $stage -Recurse -Force}
}
