# Venator : choisit un proxy SOCKS5 gratuit ProxyScrape qui fonctionne (teste en parallele)
$api = 'https://api.proxyscrape.com/v4/free-proxy-list/get?request=display_proxies&protocol=socks5&proxy_format=ipport&format=text&timeout=3000'
try { $list = (Invoke-WebRequest -UseBasicParsing -TimeoutSec 20 $api).Content -split "`r?`n" | Where-Object { $_ -match '^[\d.]+:\d+$' } | Get-Random -Count 80 } catch { exit 1 }
$procs = foreach ($p in $list) { [pscustomobject]@{ P = $p; H = Start-Process curl.exe -ArgumentList "-fs -m 8 -o NUL --socks5-hostname $p https://api.ipify.org" -WindowStyle Hidden -PassThru } }
$end = (Get-Date).AddSeconds(10)
while ((Get-Date) -lt $end) {
  $ok = $procs | Where-Object { $_.H.HasExited -and $_.H.ExitCode -eq 0 } | Select-Object -First 1
  if ($ok) { $procs | ForEach-Object { if (-not $_.H.HasExited) { $_.H.Kill() } }; $ok.P; exit 0 }
  Start-Sleep -Milliseconds 300
}
exit 1
