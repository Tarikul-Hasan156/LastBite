# Preserve typed JSON timestamps. Never round-trip DateTime through culture text.
function ConvertTo-EmailPolicyUtc {
  param([Parameter(Mandatory=$true)][object]$Value)
  if($Value -is [DateTimeOffset]) { return $Value.ToUniversalTime() }
  if($Value -is [DateTime]) {
    if($Value.Kind -eq [DateTimeKind]::Unspecified){throw 'Policy timestamp has no explicit timezone; refusing activation.'}
    return [DateTimeOffset]::new($Value.ToUniversalTime())
  }
  if($Value -isnot [string] -or $Value -notmatch '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$') {
    throw 'Policy timestamp must contain an explicit RFC3339 timezone.'
  }
  return [DateTimeOffset]::Parse($Value,[Globalization.CultureInfo]::InvariantCulture,[Globalization.DateTimeStyles]::None).ToUniversalTime()
}

function Get-EmailPolicyTimeWindow {
  param([Parameter(Mandatory=$true)][object]$Policy,[DateTimeOffset]$Now=[DateTimeOffset]::UtcNow)
  $start=ConvertTo-EmailPolicyUtc $Policy.since
  $end=ConvertTo-EmailPolicyUtc $Policy.until
  if($end -le $start){throw 'Policy expiration must be after activation.'}
  [pscustomobject]@{
    ActivationUTC=$start.ToString('o')
    ExpirationUTC=$end.ToString('o')
    CurrentUTC=$Now.ToUniversalTime().ToString('o')
    WindowStarted=($start -le $Now.ToUniversalTime())
    WindowExpired=($end -le $Now.ToUniversalTime())
  }
}
