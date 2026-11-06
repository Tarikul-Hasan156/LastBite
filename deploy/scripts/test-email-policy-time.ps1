# No credentials, real recipients, Docker calls, policy writes or email sends.
$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'email-policy-time.ps1')
$checks=0
function Assert-Equal($Actual,$Expected,[string]$Label){if($Actual -ne $Expected){throw "Timestamp regression: $Label"};$script:checks++}
$instant=[DateTimeOffset]::Parse('2026-11-05T23:52:37.123Z',[Globalization.CultureInfo]::InvariantCulture)
$values=@(
  '2026-11-05T23:52:37.123Z',
  '2026-11-06T05:52:37.123+06:00',
  $instant,
  $instant.UtcDateTime,
  $instant.LocalDateTime,
  ('{"since":"2026-11-05T23:52:37.123Z"}'|ConvertFrom-Json).since,
  ('{"since":"2026-11-06T05:52:37.123+06:00"}'|ConvertFrom-Json).since
)
foreach($value in $values){Assert-Equal (ConvertTo-EmailPolicyUtc $value).ToUnixTimeMilliseconds() $instant.ToUnixTimeMilliseconds() 'same absolute instant'}
# Exercise JSON string-preservation as well as the runtime default typed conversion.
if((Get-Command ConvertFrom-Json).Parameters.ContainsKey('DateKind')) {
  $value=('{"since":"2026-11-05T23:52:37.123Z"}'|ConvertFrom-Json -DateKind String).since
  Assert-Equal (ConvertTo-EmailPolicyUtc $value).ToUnixTimeMilliseconds() $instant.ToUnixTimeMilliseconds() 'DateKind String'
}
$before=[Threading.Thread]::CurrentThread.CurrentCulture
try {
  foreach($culture in @('en-US','en-GB','bn-BD')) {
    [Threading.Thread]::CurrentThread.CurrentCulture=[Globalization.CultureInfo]::GetCultureInfo($culture)
    Assert-Equal (ConvertTo-EmailPolicyUtc $instant.UtcDateTime).ToUnixTimeMilliseconds() $instant.ToUnixTimeMilliseconds() 'typed DateTime culture independent'
  }
} finally {[Threading.Thread]::CurrentThread.CurrentCulture=$before}
$policy=[pscustomobject]@{since=$instant.UtcDateTime;until=$instant.AddMinutes(30).UtcDateTime}
$now=[DateTimeOffset]::Parse('2026-11-06T05:57:32+06:00',[Globalization.CultureInfo]::InvariantCulture)
$window=Get-EmailPolicyTimeWindow $policy $now
Assert-Equal $window.WindowExpired $false 'owner observed time within intended window'
Assert-Equal $window.WindowStarted $true 'window started'
Assert-Equal (ConvertTo-EmailPolicyUtc $policy.until).ToUnixTimeSeconds() $instant.AddMinutes(30).ToUnixTimeSeconds() '30 minute lifetime'
Assert-Equal (Get-EmailPolicyTimeWindow $policy $instant.AddMinutes(30)).WindowExpired $true 'exact expiry fails closed'
$broken=[pscustomobject]@{since='2026-11-05T17:52:37Z';until='2026-11-05T18:22:37Z'}
Assert-Equal (Get-EmailPolicyTimeWindow $broken $now).WindowExpired $true 'old incorrect policy remains expired'
foreach($bad in @('2026-11-06T05:52:37',[DateTime]::SpecifyKind($instant.DateTime,[DateTimeKind]::Unspecified))) {
  $rejected=$false;try {ConvertTo-EmailPolicyUtc $bad|Out-Null}catch{$rejected=$true}
  Assert-Equal $rejected $true 'timezone missing rejected'
}
Write-Output "Email policy UTC regression checks passed: $checks. No policy changed or email sent."
